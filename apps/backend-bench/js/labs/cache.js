"use strict";

(function () {
	function fakeClock() {
		let now = 0;
		const clock = () => now;
		clock.advance = (ms) => {
			now += ms;
		};
		return clock;
	}

	/* A loader the test controls: nothing finishes until resolve or reject. */
	function slowLoader() {
		const calls = [];
		const loader = (key) =>
			new Promise((resolve, reject) => {
				calls.push({ key, resolve, reject });
			});
		loader.calls = calls;
		return loader;
	}

	const starter = `// A cache with expiry and a size limit. clock() returns milliseconds.

function createCache({ capacity, ttlMs }, clock) {
	return {
		get(key) {
			// Steps 1 to 3.
		},
		set(key, value) {
			// Steps 1 to 3.
		},
		delete(key) {
			// Steps 1 and 6.
		},
		keys() {
			// Step 3. Cached keys, least recently used first.
		},
		getOrLoad(key, loader) {
			// Steps 4 to 6. Returns a promise for the value.
		},
	};
}
`;

	const solution = `function createCache({ capacity, ttlMs }, clock) {
	const entries = new Map(); // a Map keeps insertion order: oldest use first
	const loading = new Map(); // key -> the promise everyone is waiting on

	function get(key) {
		const entry = entries.get(key);
		if (!entry) return undefined;
		entries.delete(key);
		if (clock() >= entry.expires) return undefined;
		entries.set(key, entry); // used just now: move to the back
		return entry.value;
	}

	function store(key, value) {
		entries.delete(key);
		entries.set(key, { value, expires: clock() + ttlMs });
		if (entries.size > capacity) entries.delete(entries.keys().next().value);
	}

	function forget(key) {
		loading.delete(key); // a load already running is now out of date
		entries.delete(key);
	}

	return {
		get,
		set(key, value) {
			forget(key);
			store(key, value);
		},
		delete: forget,
		keys: () => [...entries.keys()],
		getOrLoad(key, loader) {
			const cached = get(key);
			if (cached !== undefined) return Promise.resolve(cached);
			if (loading.has(key)) return loading.get(key);

			const promise = Promise.resolve()
				.then(() => loader(key))
				.then(
					(value) => {
						// Keep it only if nobody changed the key while we were loading.
						if (loading.get(key) === promise) {
							loading.delete(key);
							store(key, value);
						}
						return value;
					},
					(error) => {
						if (loading.get(key) === promise) loading.delete(key);
						throw error; // never cache a failure
					},
				);
			loading.set(key, promise);
			return promise;
		},
	};
}
`;

	const open = (m, t, options, clock) => {
		const cache = m.createCache(
			{ capacity: 10, ttlMs: 1000, ...options },
			clock || fakeClock(),
		);
		t.ok(
			cache &&
				typeof cache.get === "function" &&
				typeof cache.set === "function",
			"createCache should return an object with get, set, delete, keys and getOrLoad.",
		);
		return cache;
	};

	const steps = [
		{
			id: "store",
			title: "Store and read",
			needs: ["createCache"],
			brief: `<p><code>set(key, value)</code>, <code>get(key)</code> and <code>delete(key)</code>. A missing key gives <code>undefined</code>.</p>`,
			hints: [
				`A <code>Map</code> is enough for now. Store an object per key, because step 2 needs a time next to the value.`,
			],
			tests: [
				{
					name: "Reads back what was set",
					run(m, t) {
						const cache = open(m, t);
						cache.set("ana", "admin");
						t.equal(cache.get("ana"), "admin", "ana");
						t.equal(cache.get("kai"), undefined, "kai");
					},
				},
				{
					name: "Deletes",
					run(m, t) {
						const cache = open(m, t);
						cache.set("ana", "admin");
						t.equal(cache.get("ana"), "admin", "ana before delete");
						cache.delete("ana");
						t.equal(cache.get("ana"), undefined, "ana after delete");
					},
				},
			],
		},
		{
			id: "ttl",
			title: "Expire old entries",
			needs: ["createCache"],
			brief: `<p>An entry lives for <code>ttlMs</code> after it is set. At that age or older, <code>get</code> returns <code>undefined</code>. Reading does not extend its life.</p>`,
			hints: [
				`Save <code>expires: clock() + ttlMs</code> in <code>set</code>, and compare it in <code>get</code>.`,
			],
			tests: [
				{
					name: "Is fresh just before the limit",
					run(m, t) {
						const clock = fakeClock();
						const cache = open(m, t, { ttlMs: 1000 }, clock);
						cache.set("a", 1);
						clock.advance(999);
						t.equal(cache.get("a"), 1, "a at 999 ms");
					},
				},
				{
					name: "Is gone at the limit",
					run(m, t) {
						const clock = fakeClock();
						const cache = open(m, t, { ttlMs: 1000 }, clock);
						cache.set("a", 1);
						clock.advance(600);
						t.equal(cache.get("a"), 1, "a at 600 ms");
						clock.advance(400);
						t.equal(cache.get("a"), undefined, "a at 1000 ms");
					},
				},
				{
					name: "Starts again when set again",
					run(m, t) {
						const clock = fakeClock();
						const cache = open(m, t, { ttlMs: 1000 }, clock);
						cache.set("a", 1);
						clock.advance(900);
						cache.set("a", 2);
						clock.advance(900);
						t.equal(cache.get("a"), 2, "a");
					},
				},
			],
		},
		{
			id: "lru",
			title: "Evict the least recently used",
			needs: ["createCache"],
			brief: `<p>Keep at most <code>capacity</code> entries. When a new one would go over, drop the entry used longest ago. Both <code>get</code> and <code>set</code> count as a use. <code>keys()</code> lists cached keys, oldest use first.</p>`,
			hints: [
				`A <code>Map</code> remembers insertion order. Delete a key and set it again to move it to the back.`,
				`The first key is <code>map.keys().next().value</code>.`,
			],
			tests: [
				{
					name: "Never grows past the capacity",
					run(m, t) {
						const cache = open(m, t, { capacity: 2 });
						["a", "b", "c", "d"].forEach((k) => cache.set(k, k));
						t.equal(cache.keys(), ["c", "d"], "keys");
					},
				},
				{
					name: "Spares a key that was just read",
					run(m, t) {
						const cache = open(m, t, { capacity: 2 });
						cache.set("a", 1);
						cache.set("b", 2);
						cache.get("a");
						cache.set("c", 3);
						t.equal(cache.get("b"), undefined, "b");
						t.equal(cache.get("a"), 1, "a");
					},
				},
				{
					name: "Treats a rewrite as a use",
					run(m, t) {
						const cache = open(m, t, { capacity: 2 });
						cache.set("a", 1);
						cache.set("b", 2);
						cache.set("a", 10);
						cache.set("c", 3);
						t.equal(cache.keys(), ["a", "c"], "keys");
					},
				},
			],
		},
		{
			id: "load",
			title: "Load on a miss",
			needs: ["createCache"],
			brief: `<p><code>getOrLoad(key, loader)</code> resolves to the cached value. On a miss it awaits <code>loader(key)</code>, stores the result and resolves to it. This is a read-through cache.</p>`,
			hints: [
				`An <code>async</code> function that checks <code>get</code> first is enough for this step.`,
			],
			tests: [
				{
					name: "Loads once, then serves from memory",
					async run(m, t) {
						const cache = open(m, t);
						let calls = 0;
						const loader = async (key) => {
							calls++;
							return `row for ${key}`;
						};
						t.equal(
							await cache.getOrLoad("ana", loader),
							"row for ana",
							"first read",
						);
						t.equal(
							await cache.getOrLoad("ana", loader),
							"row for ana",
							"second read",
						);
						t.equal(calls, 1, "loader calls");
					},
				},
				{
					name: "Loads again after expiry",
					async run(m, t) {
						const clock = fakeClock();
						const cache = open(m, t, { ttlMs: 50 }, clock);
						let calls = 0;
						const loader = async () => ++calls;
						await cache.getOrLoad("a", loader);
						clock.advance(51);
						t.equal(
							await cache.getOrLoad("a", loader),
							2,
							"value after expiry",
						);
					},
				},
			],
		},
		{
			id: "stampede",
			title: "Break it: the stampede",
			needs: ["createCache"],
			brief: `<p>A popular key expires and twenty requests miss at once. All twenty query the database. Remember the load in progress for each key, and hand the same promise to everyone who asks while it runs.</p>`,
			hints: [
				`Keep a second Map from key to promise. Put the promise in it before anything is awaited.`,
				`Remove it when the load finishes, with <code>.then</code> on both outcomes or <code>finally</code>.`,
			],
			tests: [
				{
					name: "Calls the loader once for twenty readers",
					async run(m, t) {
						const cache = open(m, t);
						const loader = slowLoader();
						const reads = Array.from({ length: 20 }, () =>
							cache.getOrLoad("hot", loader),
						);
						await t.tick();
						t.equal(loader.calls.length, 1, "loader calls");
						loader.calls[0].resolve("value");
						const values = await Promise.all(reads);
						t.ok(
							values.every((v) => v === "value"),
							"All twenty readers should get the value.",
						);
					},
				},
				{
					name: "Loads different keys separately",
					async run(m, t) {
						const cache = open(m, t);
						const loader = slowLoader();
						const a = cache.getOrLoad("a", loader);
						const b = cache.getOrLoad("b", loader);
						await t.tick();
						t.equal(
							loader.calls.map((c) => c.key),
							["a", "b"],
							"keys loaded",
						);
						loader.calls.forEach((c) => c.resolve(c.key.toUpperCase()));
						t.equal(await Promise.all([a, b]), ["A", "B"], "values");
					},
				},
			],
		},
		{
			id: "races",
			title: "Failures and late arrivals",
			needs: ["createCache"],
			brief: `<p>If the loader fails, every waiting reader gets the error and nothing is cached, so the next read tries again. If <code>set</code> or <code>delete</code> touches a key while it is loading, the late result is already stale: do not store it.</p>`,
			hints: [
				`Clear the in-progress entry on failure too, or the key fails forever.`,
				`Have <code>set</code> and <code>delete</code> remove the in-progress entry. When the load returns, store it only if the entry is still your own promise.`,
			],
			tests: [
				{
					name: "Does not cache a failure",
					async run(m, t) {
						const cache = open(m, t);
						const loader = slowLoader();
						const first = cache.getOrLoad("a", loader);
						const second = cache.getOrLoad("a", loader);
						await t.tick();
						t.equal(loader.calls.length, 1, "loader calls");
						loader.calls[0].reject(new Error("database down"));
						await t.rejects(first, "The first reader should get the error.");
						await t.rejects(second, "The second reader should get the error.");
						t.equal(cache.get("a"), undefined, "cached value");
						const retry = cache.getOrLoad("a", loader);
						await t.tick();
						t.equal(loader.calls.length, 2, "loader calls after the failure");
						loader.calls[1].resolve("back");
						t.equal(await retry, "back", "value");
					},
				},
				{
					name: "Ignores a load that finished after a delete",
					async run(m, t) {
						const cache = open(m, t);
						const loader = slowLoader();
						const read = cache.getOrLoad("a", loader);
						await t.tick();
						cache.delete("a");
						loader.calls[0].resolve("old");
						await read;
						t.equal(
							cache.get("a"),
							undefined,
							"cached value after the late load",
						);
					},
				},
				{
					name: "Does not overwrite a newer set",
					async run(m, t) {
						const cache = open(m, t);
						const loader = slowLoader();
						const read = cache.getOrLoad("a", loader);
						await t.tick();
						cache.set("a", "new");
						loader.calls[0].resolve("old");
						await read;
						t.equal(cache.get("a"), "new", "cached value");
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	const KEYS = ["ana", "kai", "lee", "sam"];
	const TTL = 10000;

	function read(s, key, times) {
		let hits = 0;
		for (let i = 0; i < times; i++) {
			const before = s.queries;
			const promise = s.cache.getOrLoad(key, s.loader);
			if (!promise || typeof promise.then !== "function")
				throw new Error("getOrLoad should return a promise.");
			promise.then(
				(value) => {
					s.answers.push(`${key}: ${value}`);
				},
				() => {
					s.answers.push(`${key}: error`);
				},
			);
			if (s.queries === before) hits++;
		}
		return hits;
	}

	const sim = {
		intro:
			"Three slots, entries that live ten seconds, and a database that answers only when you tell it to.",
		create(m) {
			const s = {
				m,
				now: 0,
				queries: 0,
				version: {},
				pending: [],
				answers: [],
				loadedAt: {},
				log: [],
			};
			s.cache = m.createCache({ capacity: 3, ttlMs: TTL }, () => s.now);
			s.loader = (key) => {
				s.queries++;
				const version = s.version[key] || 1;
				return new Promise((resolve, reject) => {
					s.pending.push({ key, version, resolve, reject });
				});
			};
			return s;
		},
		actions: {
			async read(s, p) {
				const times = Number(p.times);
				const before = s.queries;
				const answered = s.answers.length;
				read(s, p.key, times);
				await new Promise((resolve) => setTimeout(resolve, 0));
				const served = s.answers.length - answered;
				const sent = s.queries - before;
				const text = `${times} read${times > 1 ? "s" : ""} of ${p.key}: ${served} answered from cache, ${sent} sent to the database.`;
				s.log.push({ tone: sent > 1 ? "bad" : sent ? "cool" : "ok", text });
			},
			async answer(s, p) {
				const failing = p.result === "fail";
				const batch = s.pending.splice(0);
				const before = s.answers.length;
				for (const q of batch) {
					if (failing) q.reject(new Error("database down"));
					else {
						q.resolve(`version ${q.version}`);
						s.loadedAt[q.key] = s.now;
					}
				}
				await new Promise((resolve) => setTimeout(resolve, 0));
				const readers = s.answers.length - before;
				s.log.push({
					tone: failing ? "bad" : "ok",
					text: batch.length
						? `Database ${failing ? "failed" : "answered"} ${batch.length} ${batch.length === 1 ? "query" : "queries"}. ${readers} ${readers === 1 ? "reader" : "readers"} heard back.`
						: "No query was waiting.",
				});
			},
			update(s, p) {
				s.version[p.key] = (s.version[p.key] || 1) + 1;
				s.cache.delete(p.key);
				s.log.push({
					tone: "plain",
					text: `${p.key} changed in the database to version ${s.version[p.key]}, and the cache entry was deleted.`,
				});
			},
			wait(s, p) {
				s.now += Number(p.ms);
				s.log.push({ tone: "plain", text: `${Number(p.ms) / 1000} s passed.` });
			},
			pick(s, p) {
				s.key = p.key;
			},
		},
		view(s) {
			const keys = s.cache.keys() || [];
			const rows = keys.map((key) => {
				const left = Math.max(0, TTL - (s.now - (s.loadedAt[key] ?? s.now)));
				return { key, left };
			});
			return {
				time: s.now,
				key: s.key || "ana",
				rows,
				pending: s.pending.map((q) => `${q.key} (version ${q.version})`),
				queries: s.queries,
				answers: s.answers.slice(-5),
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const options = KEYS.map(
			(k) =>
				`<option value="${k}"${v.key === k ? " selected" : ""}>${k}</option>`,
		).join("");
		const rows = v.rows.length
			? `<div class="table-scroll"><table class="table"><thead><tr><th scope="col">Key, oldest use first</th><th scope="col">Expires in</th></tr></thead><tbody>${v.rows
					.map(
						(r) =>
							`<tr><td>${h.esc(r.key)}</td><td class="measured">${r.left ? `${r.left / 1000} s` : "expired"}</td></tr>`,
					)
					.join("")}</tbody></table></div>`
			: h.empty("The cache is empty.");
		return `
<div class="sim">
	<section class="panel">
		<header class="panel-head"><h2>Requests</h2><span class="measured">t = ${v.time / 1000} s</span></header>
		<div class="panel-body">
			<label class="field">Key<select name="key" class="input" data-change="pick">${options}</select></label>
			<div class="button-row">
				<button type="button" class="btn btn-primary" data-act="read" data-times="1">Read it</button>
				<button type="button" class="btn" data-act="read" data-times="20">20 reads at once</button>
				<button type="button" class="btn" data-act="update">Change it in the database</button>
			</div>
			<h3>The database</h3>
			<div class="button-row">
				<button type="button" class="btn" data-act="answer" data-result="ok"${v.pending.length ? "" : " disabled"}>Answer waiting queries</button>
				<button type="button" class="btn" data-act="answer" data-result="fail"${v.pending.length ? "" : " disabled"}>Fail them</button>
			</div>
			<div class="button-row">
				<button type="button" class="btn" data-act="wait" data-ms="1000">Wait 1 s</button>
				<button type="button" class="btn" data-act="wait" data-ms="10000">Wait 10 s</button>
			</div>
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>Your cache</h2>${h.chip(`${v.queries} database ${v.queries === 1 ? "query" : "queries"}`, "cool")}</header>
		<div class="panel-body">
			${rows}
			<h3>Queries waiting on the database</h3>
			${v.pending.length ? h.code(v.pending.join("\n")) : h.empty("None waiting.")}
			<h3>Latest answers to readers</h3>
			${v.answers.length ? h.code(v.answers.join("\n")) : h.empty("No reader has been answered.")}
		</div>
	</section>
	<section class="panel sim-wide">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log, "Read a key.")}</div>
	</section>
</div>`;
	}

	/* ---------- Real run ---------- */

	function harness() {
		const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
		const cache = createCache({ capacity: 100, ttlMs: 1000 }, Date.now);
		let queries = 0;
		const database = async (key) => {
			queries++;
			await sleep(200); // a slow query
			return `profile of ${key}`;
		};

		async function timed(label, work) {
			const started = Date.now();
			await work();
			console.log(
				`${label}: ${Date.now() - started} ms. Database queries so far: ${queries}`,
			);
		}

		(async () => {
			await timed("20 reads at once, cold cache", () =>
				Promise.all(
					Array.from({ length: 20 }, () => cache.getOrLoad("ana", database)),
				),
			);
			await timed("one more read", () => cache.getOrLoad("ana", database));
			await sleep(1100);
			await timed("20 reads after expiry", () =>
				Promise.all(
					Array.from({ length: 20 }, () => cache.getOrLoad("ana", database)),
				),
			);
		})();
	}

	Bench.lab({
		id: "cache",
		number: 5,
		title: "Cache with expiry and eviction",
		short: "Cache",
		summary:
			"Keep recent answers in memory, drop stale ones, and send one query where twenty would go.",
		file: "cache.js",
		exports: ["createCache"],
		read: {
			intro: `
<p class="lead">A cache keeps a recent answer in memory so the next request can skip the database. The hard parts are knowing when the answer is stale and what to do on a miss.</p>
<h2>Read through the cache</h2>
<p>Ask the cache. If it holds a fresh copy, return it. If not, query the database, keep the result and return it.</p>`,
			caption:
				"One read, with one database query per key however many readers arrive.",
			body: `
<h2>Two reasons to drop an entry</h2>
<dl class="terms">
<dt>Time to live</dt><dd>An entry expires after a set time, which caps how stale an answer can be.</dd>
<dt>Eviction</dt><dd>Memory is limited. Least recently used (LRU) drops whatever has been ignored longest.</dd>
<dt>Invalidation</dt><dd>When you change the data, delete the cached copy.</dd>
</dl>
<h2>The stampede</h2>
<p>A popular key expires. Hundreds of requests miss in the same moment and each queries the database, which was only coping because of the cache. The fix is to let one request load and the others wait for its promise. This is called request coalescing, or single flight.</p>
<h2>Late answers</h2>
<p>A load starts, the data changes, then the old answer arrives. Store it and your cache is wrong until it expires. Remember which load is current, and ignore the rest.</p>`,
			checks: [
				{
					q: "What does a time to live guarantee?",
					options: [
						"The answer is always current",
						"The answer is no older than the limit",
						"The key is never evicted",
					],
					answer: 1,
					why: "It bounds staleness. The data may still have changed a moment after you cached it.",
				},
				{
					q: "Capacity 2 holds a and b. You read a, then add c. Which goes?",
					options: ["a", "b", "c"],
					answer: 1,
					why: "Reading a made b the least recently used.",
				},
				{
					q: "A load fails. What should the cache keep?",
					options: [
						"The error, for the full time to live",
						"Nothing, so the next read tries again",
					],
					answer: 1,
					why: "Caching an error turns a brief fault into a long one. Some systems cache it very briefly on purpose.",
				},
			],
		},
		steps,
		starter,
		solution,
		sim,
		panel,
		ship: {
			intro:
				"Your cache in front of a pretend slow database, so you can time the difference.",
			build: (code) =>
				Bench.nodeFile({
					name: "cache.js",
					about: "your cache in front of a slow database.",
					code,
					harness,
				}),
			commands: [
				{
					run: "node cache.js",
					note: "Twenty reads should cost one query, and the repeat read almost no time.",
				},
			],
			next: [
				"Add random jitter to each time to live so keys do not all expire together.",
				"Serve a stale value while one request refreshes it.",
				"Put it behind your server from lab 1.",
			],
		},
	});
})();
