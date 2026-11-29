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

	const header = (headers, name) => {
		const key = Object.keys(headers || {}).find(
			(k) => k.toLowerCase() === name.toLowerCase(),
		);
		return key ? String(headers[key]) : undefined;
	};

	const starter = `// A rate limiter: one token bucket per client.
// clock() returns the current time in milliseconds.

function createLimiter({ capacity, perSecond }, clock) {
	return {
		allow(key) {
			// Steps 1 to 4. Returns { ok, remaining, retryAfter }.
		},
		sweep() {
			// Step 6. Forget clients whose bucket is full again.
		},
		size() {
			// Step 6. How many buckets are stored.
		},
	};
}

// Step 5. Returns { status, headers } for one request from this client.
function respond(limiter, key) {

}
`;

	const solution = `function createLimiter({ capacity, perSecond }, clock) {
	const buckets = new Map();

	// No timers: top the bucket up for the time that has passed, when asked.
	function refill(bucket) {
		const now = clock();
		const earned = ((now - bucket.seen) / 1000) * perSecond;
		bucket.tokens = Math.min(capacity, bucket.tokens + earned);
		bucket.seen = now;
		return bucket;
	}

	return {
		allow(key) {
			if (!buckets.has(key)) buckets.set(key, { tokens: capacity, seen: clock() });
			const bucket = refill(buckets.get(key));
			if (bucket.tokens >= 1) {
				bucket.tokens -= 1;
				return { ok: true, remaining: Math.floor(bucket.tokens), retryAfter: 0 };
			}
			return { ok: false, remaining: 0, retryAfter: Math.ceil((1 - bucket.tokens) / perSecond) };
		},
		sweep() {
			// A full bucket behaves exactly like no bucket, so it is safe to drop.
			for (const [key, bucket] of buckets) {
				if (refill(bucket).tokens >= capacity) buckets.delete(key);
			}
		},
		size: () => buckets.size,
	};
}

function respond(limiter, key) {
	const result = limiter.allow(key);
	if (result.ok) return { status: 200, headers: { 'X-RateLimit-Remaining': String(result.remaining) } };
	return { status: 429, headers: { 'Retry-After': String(result.retryAfter) } };
}
`;

	const open = (m, t, options, clock) => {
		const limiter = m.createLimiter(options, clock);
		t.ok(
			limiter && typeof limiter.allow === "function",
			"createLimiter should return an object with allow, sweep and size.",
		);
		return limiter;
	};

	const drain = (limiter, key, times) =>
		Array.from({ length: times }, () => limiter.allow(key));

	const steps = [
		{
			id: "count",
			title: "Spend tokens",
			needs: ["createLimiter"],
			brief: `<p>A new client starts with <code>capacity</code> tokens. Each <code>allow(key)</code> spends one and returns <code>{ ok: true, remaining }</code>. With none left it returns <code>{ ok: false, remaining: 0 }</code>.</p>`,
			hints: [
				`Keep a <code>Map</code> from key to <code>{ tokens }</code>. Create the entry the first time you see a key.`,
			],
			tests: [
				{
					name: "Allows a burst up to the capacity",
					run(m, t) {
						const results = drain(
							open(m, t, { capacity: 3, perSecond: 1 }, fakeClock()),
							"ana",
							3,
						);
						t.equal(
							results.map((r) => r?.ok),
							[true, true, true],
							"ok",
						);
						t.equal(
							results.map((r) => r.remaining),
							[2, 1, 0],
							"remaining",
						);
					},
				},
				{
					name: "Refuses the next one",
					run(m, t) {
						const limiter = open(
							m,
							t,
							{ capacity: 3, perSecond: 1 },
							fakeClock(),
						);
						drain(limiter, "ana", 3);
						const fourth = limiter.allow("ana");
						t.equal(fourth?.ok, false, "ok");
						t.equal(fourth.remaining, 0, "remaining");
					},
				},
			],
		},
		{
			id: "refill",
			title: "Refill as time passes",
			needs: ["createLimiter"],
			brief: `<p>Tokens come back at <code>perSecond</code>, never above <code>capacity</code>. Do not use timers: on each call, add <code>elapsed seconds × perSecond</code>. Fractions count, and <code>remaining</code> is the whole part.</p>`,
			hints: [
				`Store <code>seen</code>, the time of the last refill, next to the tokens.`,
				`<code>tokens = Math.min(capacity, tokens + (now - seen) / 1000 * perSecond)</code>.`,
			],
			tests: [
				{
					name: "Gives one token back after one second",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 2, perSecond: 1 }, clock);
						drain(limiter, "ana", 2);
						clock.advance(1000);
						t.equal(limiter.allow("ana").ok, true, "after 1 s");
						t.equal(limiter.allow("ana").ok, false, "the one after");
					},
				},
				{
					name: "Adds up fractions",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 1, perSecond: 2 }, clock);
						limiter.allow("ana");
						clock.advance(250);
						t.equal(limiter.allow("ana").ok, false, "with half a token");
						clock.advance(250);
						t.equal(limiter.allow("ana").ok, true, "with a whole token");
					},
				},
				{
					name: "Never overfills",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 3, perSecond: 1 }, clock);
						limiter.allow("ana");
						clock.advance(3600 * 1000);
						t.equal(
							limiter.allow("ana").remaining,
							2,
							"remaining after an hour away",
						);
					},
				},
			],
		},
		{
			id: "clients",
			title: "One bucket per client",
			needs: ["createLimiter"],
			brief: `<p>Each key has its own bucket. One greedy client must not use up another’s tokens.</p>`,
			hints: [`If step 1 used a Map, this may already pass.`],
			tests: [
				{
					name: "Keeps clients apart",
					run(m, t) {
						const limiter = open(
							m,
							t,
							{ capacity: 2, perSecond: 1 },
							fakeClock(),
						);
						drain(limiter, "bot", 5);
						const ana = limiter.allow("ana");
						t.equal(ana.ok, true, "ana");
						t.equal(ana.remaining, 1, "remaining for ana");
						t.equal(limiter.allow("bot").ok, false, "bot");
					},
				},
				{
					name: "Starts a late client with a full bucket",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 4, perSecond: 1 }, clock);
						limiter.allow("ana");
						clock.advance(500);
						t.equal(limiter.allow("kai").remaining, 3, "remaining for kai");
					},
				},
			],
		},
		{
			id: "retry",
			title: "Say when to come back",
			needs: ["createLimiter"],
			brief: `<p>Add <code>retryAfter</code>: whole seconds until a token will be ready, rounded up. It is <code>0</code> when the request is allowed.</p>`,
			hints: [
				`The missing part of a token is <code>1 - tokens</code>. Divide by <code>perSecond</code>, then <code>Math.ceil</code>.`,
			],
			tests: [
				{
					name: "Is zero when allowed",
					run(m, t) {
						t.equal(
							open(m, t, { capacity: 2, perSecond: 1 }, fakeClock()).allow(
								"ana",
							).retryAfter,
							0,
							"retryAfter",
						);
					},
				},
				{
					name: "Counts the seconds to the next token",
					run(m, t) {
						const slow = open(
							m,
							t,
							{ capacity: 1, perSecond: 0.5 },
							fakeClock(),
						);
						slow.allow("ana");
						t.equal(slow.allow("ana").retryAfter, 2, "at one token every 2 s");
					},
				},
				{
					name: "Rounds up",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 1, perSecond: 0.5 }, clock);
						limiter.allow("ana");
						clock.advance(500);
						t.equal(limiter.allow("ana").retryAfter, 2, "1.5 s still to wait");
					},
				},
			],
		},
		{
			id: "respond",
			title: "Answer with 429",
			needs: ["createLimiter", "respond"],
			brief: `<p><code>respond(limiter, key)</code> returns <code>{ status: 200, headers }</code> with <code>X-RateLimit-Remaining</code>, or <code>{ status: 429, headers }</code> with <code>Retry-After</code>. Header values are strings.</p>`,
			hints: [
				`Call <code>limiter.allow(key)</code> once and build the answer from what it returns.`,
			],
			tests: [
				{
					name: "Reports what is left",
					run(m, t) {
						const r = m.respond(
							open(m, t, { capacity: 3, perSecond: 1 }, fakeClock()),
							"ana",
						);
						t.equal(r?.status, 200, "status");
						t.equal(
							header(r.headers, "x-ratelimit-remaining"),
							"2",
							"X-RateLimit-Remaining",
						);
					},
				},
				{
					name: "Sends 429 and Retry-After",
					run(m, t) {
						const limiter = open(
							m,
							t,
							{ capacity: 1, perSecond: 0.25 },
							fakeClock(),
						);
						m.respond(limiter, "ana");
						const r = m.respond(limiter, "ana");
						t.equal(r.status, 429, "status");
						t.equal(header(r.headers, "retry-after"), "4", "Retry-After");
					},
				},
				{
					name: "Spends one token per response",
					run(m, t) {
						const limiter = open(
							m,
							t,
							{ capacity: 3, perSecond: 1 },
							fakeClock(),
						);
						m.respond(limiter, "ana");
						t.equal(
							limiter.allow("ana").remaining,
							1,
							"remaining after one response and one allow",
						);
					},
				},
			],
		},
		{
			id: "sweep",
			title: "Break it: a million clients",
			needs: ["createLimiter"],
			brief: `<p>Every new key adds a bucket, so a bot that changes address fills your memory. A full bucket behaves exactly like no bucket. <code>sweep()</code> refills each one and deletes those that are full. <code>size()</code> counts what is left.</p>`,
			hints: [
				`Reuse your refill code inside <code>sweep()</code>. Deleting from a <code>Map</code> while looping over it is allowed.`,
			],
			tests: [
				{
					name: "Counts the buckets",
					run(m, t) {
						const limiter = open(
							m,
							t,
							{ capacity: 2, perSecond: 1 },
							fakeClock(),
						);
						["a", "b", "c", "a"].forEach((k) => limiter.allow(k));
						t.equal(limiter.size(), 3, "size");
					},
				},
				{
					name: "Forgets clients who have been quiet",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 2, perSecond: 1 }, clock);
						["a", "b", "c"].forEach((k) => limiter.allow(k));
						limiter.sweep();
						t.equal(limiter.size(), 3, "size right after the requests");
						clock.advance(5000);
						limiter.sweep();
						t.equal(limiter.size(), 0, "size 5 s later");
					},
				},
				{
					name: "Keeps a client who still owes tokens",
					run(m, t) {
						const clock = fakeClock();
						const limiter = open(m, t, { capacity: 10, perSecond: 1 }, clock);
						limiter.allow("quiet");
						drain(limiter, "busy", 10);
						clock.advance(2000);
						limiter.sweep();
						t.equal(limiter.size(), 1, "size");
						t.equal(limiter.allow("busy").remaining, 1, "remaining for busy");
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	const CLIENTS = ["ana", "bot"];
	const SETTINGS = { capacity: 5, perSecond: 1 };

	function hit(s, key, times) {
		const statuses = [];
		for (let i = 0; i < times; i++) statuses.push(s.m.respond(s.limiter, key));
		s.seen.add(key);
		const ok = statuses.filter((r) => r.status === 200).length;
		const refused = statuses.filter((r) => r.status !== 200);
		const wait = refused.length
			? ` Retry-After: ${header(refused[0].headers, "retry-after")}.`
			: "";
		s.log.push({
			tone: refused.length ? "bad" : "ok",
			text: `${key} sent ${times}: ${ok} served, ${refused.length} refused.${wait}`,
		});
		for (let i = 0; i < times; i++) s.shadow(key, statuses[i].status === 200);
	}

	const sim = {
		intro:
			"Five tokens per client, one back each second. Send bursts, wait, and watch who gets refused.",
		create(m) {
			const s = { m, now: 0, seen: new Set(), log: [], tokens: new Map() };
			s.limiter = m.createLimiter(SETTINGS, () => s.now);
			/* The simulator keeps its own estimate of each bucket, to draw it. */
			s.shadow = (key, spent) => {
				const bucket = s.tokens.get(key) || {
					value: SETTINGS.capacity,
					at: s.now,
				};
				bucket.value = Math.min(
					SETTINGS.capacity,
					bucket.value + (s.now - bucket.at) / 1000,
				);
				bucket.at = s.now;
				if (spent) bucket.value = Math.max(0, bucket.value - 1);
				s.tokens.set(key, bucket);
			};
			return s;
		},
		actions: {
			hit(s, p) {
				hit(s, p.client, Number(p.times));
			},
			wait(s, p) {
				s.now += Number(p.ms);
				s.log.push({ tone: "plain", text: `${Number(p.ms) / 1000} s passed.` });
			},
			flood(s) {
				for (let i = 1; i <= 500; i++) s.limiter.allow(`ip-${s.now}-${i}`);
				s.log.push({
					tone: "bad",
					text: "500 requests arrived from 500 new addresses.",
				});
			},
			sweep(s) {
				s.limiter.sweep();
				s.log.push({ tone: "cool", text: "Swept idle clients." });
			},
		},
		view(s) {
			const buckets = CLIENTS.map((key) => {
				const b = s.tokens.get(key);
				const value = b
					? Math.min(SETTINGS.capacity, b.value + (s.now - b.at) / 1000)
					: SETTINGS.capacity;
				return { key, value };
			});
			return {
				time: s.now,
				buckets,
				stored: s.limiter.size(),
				capacity: SETTINGS.capacity,
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const buckets = v.buckets
			.map((b) => {
				const width = (b.value / v.capacity) * 100;
				return `<div class="bucket"><div class="bucket-label"><span>${h.esc(b.key)}</span><span class="measured">${b.value.toFixed(1)} of ${v.capacity} tokens</span></div>
<svg class="meter" role="img" aria-label="${h.esc(b.key)} has ${b.value.toFixed(1)} tokens" preserveAspectRatio="none" viewBox="0 0 100 10"><rect class="meter-track" width="100" height="10" rx="2"/><rect class="meter-fill" width="${width}" height="10" rx="2"/></svg>
<div class="button-row"><button type="button" class="btn btn-small" data-act="hit" data-client="${b.key}" data-times="1">Send 1</button><button type="button" class="btn btn-small" data-act="hit" data-client="${b.key}" data-times="10">Send 10 at once</button></div></div>`;
			})
			.join("");
		return `
<div class="sim">
	<section class="panel">
		<header class="panel-head"><h2>Two clients</h2><span class="measured">t = ${v.time / 1000} s</span></header>
		<div class="panel-body">
			${buckets}
			<h3>Time</h3>
			<div class="button-row">
				<button type="button" class="btn btn-primary" data-act="wait" data-ms="1000">Wait 1 s</button>
				<button type="button" class="btn" data-act="wait" data-ms="10000">Wait 10 s</button>
			</div>
			<h3>Break it</h3>
			<div class="button-row">
				<button type="button" class="btn" data-act="flood">500 new addresses</button>
				<button type="button" class="btn" data-act="sweep">Sweep</button>
			</div>
			${h.facts([["Buckets held in memory", v.stored ?? "size() returned nothing"]])}
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log, "Send a request.")}</div>
	</section>
</div>`;
	}

	/* ---------- Real server ---------- */

	function harness() {
		const http = require("node:http");
		const limiter = createLimiter({ capacity: 5, perSecond: 1 }, Date.now);
		setInterval(() => limiter.sweep(), 10000).unref();

		http
			.createServer((req, res) => {
				// Behind a proxy this is the proxy's address: configure that first.
				const client = req.socket.remoteAddress;
				const { status, headers } = respond(limiter, client);
				res
					.writeHead(status, headers)
					.end(status === 200 ? "ok\n" : "slow down\n");
				console.log(`${client}: ${status}`);
			})
			.listen(8082, () => console.log("listening on http://localhost:8082"));
	}

	Bench.lab({
		id: "rate",
		number: 4,
		title: "Rate limiter with token buckets",
		short: "Rate limiter",
		summary:
			"Refuse the client who asks too often, before the server falls over.",
		file: "rate.js",
		exports: ["createLimiter", "respond"],
		read: {
			intro: `
<p class="lead">One client stuck in a loop can use up a server that a thousand others share. A rate limiter turns that client away before its requests cost you much.</p>
<h2>A bucket of tokens</h2>
<p>Give each client a bucket that holds a few tokens. Tokens drip back at a steady rate. Each request takes one, and an empty bucket means <code>429 Too Many Requests</code>.</p>`,
			caption: "What happens to each request.",
			body: `
<h2>The problem with counting per minute</h2>
<p>A counter that resets every minute lets a client send the whole allowance at 11:59:59 and again at 12:00:00. That is twice the limit in two seconds. A token bucket refills continuously, so it has no reset to aim for.</p>
<dl class="terms">
<dt>Capacity</dt><dd>The largest burst you accept.</dd>
<dt>Refill rate</dt><dd>The steady speed you accept over time.</dd>
<dt>Retry-After</dt><dd>A header telling a polite client how many seconds to wait.</dd>
<dt>Key</dt><dd>Who is being limited: an address, a user id or an API key.</dd>
</dl>
<h2>Refill only when asked</h2>
<p>A server with a million buckets should not top them all up every second. Store when you last looked, and when the next request arrives, add what has dripped in since then.</p>
<h2>More than one server</h2>
<p>With several servers, each holds its own buckets, so a client gets the limit several times over. Real systems keep the buckets in a shared store such as Redis and update them atomically.</p>`,
			checks: [
				{
					q: "Capacity 10, refill 2 a second. After a long quiet spell, how many requests can arrive at once?",
					options: ["2", "10", "As many as the quiet spell earned"],
					answer: 1,
					why: "The bucket stops filling at its capacity.",
				},
				{
					q: "A counter allows 100 a minute and resets on the minute. What is the worst burst?",
					options: ["100", "200 within a couple of seconds"],
					answer: 1,
					why: "100 just before the reset and 100 just after.",
				},
				{
					q: "When is it safe to delete a client’s bucket?",
					options: ["After any request", "Once it has refilled to full"],
					answer: 1,
					why: "A new bucket starts full, so a full one holds no information.",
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
				"Your limiter in front of a real server, keyed by the caller’s address.",
			build: (code) =>
				Bench.nodeFile({
					name: "rate.js",
					about: "your rate limiter in front of a real server.",
					code,
					harness,
				}),
			commands: [
				{ run: "node rate.js", note: "Start the server." },
				{
					run: 'for i in $(seq 1 8); do curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8082/; done',
					note: "Five requests pass, the rest get 429.",
				},
				{
					run: "curl -i http://localhost:8082/",
					note: "Read the Retry-After or the remaining count.",
				},
			],
			next: [
				"Put the buckets in Redis so that two servers share one limit.",
				"Charge expensive routes more than one token.",
				"Compare against a sliding-window counter under the same traffic.",
			],
		},
	});
})();
