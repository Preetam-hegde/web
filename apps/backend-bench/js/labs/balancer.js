"use strict";

(function () {
	const NAMES = ["a", "b", "c"];

	const starter = `// A load balancer. names is a list of backends, such as ['a', 'b', 'c'].

function createBalancer(names) {
	return {
		pick(skip = []) {
			// Steps 1, 4 and 5. The next backend name, or null.
		},
		setHealth(name, up) {
			// Step 2.
		},
		report(name, ok) {
			// Step 3. The result of one health check.
		},
		healthy() {
			// Step 3. Names that are up.
		},
		start(name) {
			// Step 4. A request was sent to this backend.
		},
		done(name) {
			// Step 4. That request finished.
		},
		active(name) {
			// Step 4. Requests in progress on this backend.
		},
	};
}

// Step 5 and 6. send(name, request) resolves to a response or throws.
async function forward(balancer, request, send) {

}
`;

	const solution = `function createBalancer(names) {
	const backends = names.map((name) => ({ name, up: true, fails: 0, passes: 0, active: 0 }));
	const find = (name) => backends.find((b) => b.name === name);
	let cursor = 0;

	return {
		pick(skip = []) {
			let best = null;
			let bestAt = 0;
			// Start where we left off, so equal backends take turns.
			for (let step = 0; step < backends.length; step++) {
				const at = (cursor + step) % backends.length;
				const backend = backends[at];
				if (!backend.up || skip.includes(backend.name)) continue;
				if (!best || backend.active < best.active) {
					best = backend;
					bestAt = at;
				}
			}
			if (!best) return null;
			cursor = bestAt + 1;
			return best.name;
		},
		setHealth(name, up) {
			Object.assign(find(name), { up, fails: 0, passes: 0 });
		},
		report(name, ok) {
			const backend = find(name);
			if (ok) {
				backend.passes++;
				backend.fails = 0;
				if (backend.passes >= 2) backend.up = true;
			} else {
				backend.fails++;
				backend.passes = 0;
				if (backend.fails >= 3) backend.up = false;
			}
		},
		healthy: () => backends.filter((b) => b.up).map((b) => b.name),
		start(name) {
			find(name).active++;
		},
		done(name) {
			find(name).active--;
		},
		active: (name) => find(name).active,
	};
}

async function forward(balancer, request, send) {
	// Doing these twice has the same effect as doing them once.
	const safeToRepeat = ['GET', 'HEAD', 'PUT', 'DELETE'].includes(request.method);
	const tried = [];
	while (true) {
		const name = balancer.pick(tried);
		if (!name) return { status: tried.length ? 502 : 503 };
		tried.push(name);
		balancer.start(name);
		try {
			const response = await send(name, request);
			balancer.report(name, true);
			return response;
		} catch (error) {
			balancer.report(name, false); // real traffic is a health check too
			if (!safeToRepeat) return { status: 502 };
		} finally {
			balancer.done(name);
		}
	}
}
`;

	const open = (m, t) => {
		const balancer = m.createBalancer([...NAMES]);
		t.ok(
			balancer && typeof balancer.pick === "function",
			"createBalancer should return an object with pick, setHealth, report and the rest.",
		);
		return balancer;
	};

	const picks = (balancer, n) =>
		Array.from({ length: n }, () => balancer.pick());

	/* A fake network: the names in down throw. */
	function network(down = []) {
		const calls = [];
		const send = async (name, request) => {
			calls.push(name);
			if (down.includes(name)) throw new Error("connection refused");
			return { status: 200, from: name, method: request.method };
		};
		send.calls = calls;
		return send;
	}

	const steps = [
		{
			id: "turns",
			title: "Take turns",
			needs: ["createBalancer"],
			brief: `<p><code>pick()</code> returns the backend names in order, then starts again. This is round robin.</p>`,
			hints: [
				`Keep a counter. <code>names[counter % names.length]</code> wraps around.`,
			],
			tests: [
				{
					name: "Goes round in order",
					run(m, t) {
						t.equal(
							picks(open(m, t), 7),
							["a", "b", "c", "a", "b", "c", "a"],
							"picks",
						);
					},
				},
				{
					name: "Keeps its own place",
					run(m, t) {
						const one = open(m, t);
						one.pick();
						t.equal(open(m, t).pick(), "a", "first pick of a second balancer");
					},
				},
			],
		},
		{
			id: "skip",
			title: "Skip the dead",
			needs: ["createBalancer"],
			brief: `<p><code>setHealth(name, false)</code> takes a backend out of rotation and <code>true</code> puts it back. The others keep taking turns. With none healthy, <code>pick()</code> returns <code>null</code>.</p>`,
			hints: [
				`Try up to <code>names.length</code> positions from your counter and return the first healthy one.`,
			],
			tests: [
				{
					name: "Shares the work among the rest",
					run(m, t) {
						const balancer = open(m, t);
						balancer.setHealth("b", false);
						t.equal(
							picks(balancer, 4),
							["a", "c", "a", "c"],
							"picks with b down",
						);
					},
				},
				{
					name: "Gives null when all are down",
					run(m, t) {
						const balancer = open(m, t);
						NAMES.forEach((n) => balancer.setHealth(n, false));
						t.equal(balancer.pick(), null, "pick");
					},
				},
				{
					name: "Brings a backend back",
					run(m, t) {
						const balancer = open(m, t);
						balancer.setHealth("a", false);
						balancer.setHealth("a", true);
						t.equal(
							[...picks(balancer, 3)].sort(),
							["a", "b", "c"],
							"one full round",
						);
					},
				},
			],
		},
		{
			id: "checks",
			title: "Do not trust one check",
			needs: ["createBalancer"],
			brief: `<p><code>report(name, ok)</code> records one health check. Three failures in a row mark a backend down. Two successes in a row bring it back. <code>healthy()</code> lists the names that are up.</p>`,
			hints: [
				`Count failures and successes per backend, and reset one count whenever the other goes up.`,
			],
			tests: [
				{
					name: "Forgives two failures",
					run(m, t) {
						const balancer = open(m, t);
						balancer.report("b", false);
						balancer.report("b", false);
						t.equal(balancer.healthy(), NAMES, "healthy");
					},
				},
				{
					name: "Marks down after three in a row",
					run(m, t) {
						const balancer = open(m, t);
						for (let i = 0; i < 3; i++) balancer.report("b", false);
						t.equal(balancer.healthy(), ["a", "c"], "healthy");
						t.ok(!picks(balancer, 6).includes("b"), "pick() should skip b.");
					},
				},
				{
					name: "Resets the count on a success",
					run(m, t) {
						const balancer = open(m, t);
						[false, false, true, false, false].forEach((ok) =>
							balancer.report("b", ok),
						);
						t.equal(balancer.healthy(), NAMES, "healthy");
					},
				},
				{
					name: "Needs two successes to return",
					run(m, t) {
						const balancer = open(m, t);
						for (let i = 0; i < 3; i++) balancer.report("b", false);
						balancer.report("b", true);
						t.equal(balancer.healthy(), ["a", "c"], "after one success");
						balancer.report("b", true);
						t.equal(balancer.healthy(), NAMES, "after two");
					},
				},
			],
		},
		{
			id: "least",
			title: "Send work where there is room",
			needs: ["createBalancer"],
			brief: `<p>Requests do not all take the same time. <code>start(name)</code> and <code>done(name)</code> count requests in progress, and <code>active(name)</code> reports them. <code>pick()</code> now chooses the healthy backend with the fewest. Equal backends still take turns.</p>`,
			hints: [
				`Walk the backends starting at your counter and keep the one with the smallest count. Replace it only on a strictly smaller count, so ties go in turn.`,
			],
			tests: [
				{
					name: "Picks the idle backend",
					run(m, t) {
						const balancer = open(m, t);
						balancer.start("a");
						balancer.start("a");
						balancer.start("b");
						t.equal(
							picks(balancer, 2),
							["c", "c"],
							"picks while c has nothing to do",
						);
					},
				},
				{
					name: "Counts finished requests",
					run(m, t) {
						const balancer = open(m, t);
						["a", "b", "b", "c"].forEach((n) => balancer.start(n));
						balancer.done("b");
						balancer.done("b");
						t.equal(balancer.active("b"), 0, "active b");
						t.equal(balancer.pick(), "b", "pick");
					},
				},
				{
					name: "Still takes turns when equal",
					run(m, t) {
						t.equal(picks(open(m, t), 4), ["a", "b", "c", "a"], "picks");
					},
				},
			],
		},
		{
			id: "retry",
			title: "Retry what is safe",
			needs: ["createBalancer", "forward"],
			brief: `<p><code>forward(balancer, request, send)</code> picks a backend and resolves to what <code>send(name, request)</code> returns. If it throws, a <code>GET</code> is tried on another backend, each at most once. A <code>POST</code> is not repeated: answer <code>{ status: 502 }</code>. Use <code>pick(skip)</code> to leave out the names already tried.</p>`,
			hints: [
				`Keep a list of tried names and pass it to <code>pick</code>. Skip those names inside <code>pick</code>.`,
				`Loop until a send succeeds or <code>pick</code> returns <code>null</code>.`,
			],
			tests: [
				{
					name: "Passes the response back",
					async run(m, t) {
						const r = await m.forward(open(m, t), { method: "GET" }, network());
						t.equal(r?.status, 200, "status");
						t.equal(r.from, "a", "backend");
					},
				},
				{
					name: "Retries a GET somewhere else",
					async run(m, t) {
						const send = network(["a"]);
						const r = await m.forward(open(m, t), { method: "GET" }, send);
						t.equal(r?.status, 200, "status");
						t.equal(send.calls, ["a", "b"], "backends tried");
					},
				},
				{
					name: "Never repeats a POST",
					async run(m, t) {
						const send = network(["a"]);
						const r = await m.forward(open(m, t), { method: "POST" }, send);
						t.equal(r?.status, 502, "status");
						t.equal(send.calls, ["a"], "backends tried");
					},
				},
				{
					name: "Stops after trying everyone once",
					async run(m, t) {
						const send = network(NAMES);
						const r = await m.forward(open(m, t), { method: "GET" }, send);
						t.equal(r?.status, 502, "status");
						t.equal([...send.calls].sort(), ["a", "b", "c"], "backends tried");
					},
				},
			],
		},
		{
			id: "honest",
			title: "Break it: everything fails",
			needs: ["createBalancer", "forward"],
			brief: `<p>With no healthy backend, answer <code>{ status: 503 }</code> without calling <code>send</code>. Call <code>done</code> after every attempt, failed ones too, or a broken backend looks busy forever. Report each result with <code>report</code>, so failing real traffic counts as a failed check.</p>`,
			hints: [
				`<code>try { ... } finally { balancer.done(name) }</code> runs on both outcomes.`,
			],
			tests: [
				{
					name: "Says 503 when nothing is healthy",
					async run(m, t) {
						const balancer = open(m, t);
						NAMES.forEach((n) => balancer.setHealth(n, false));
						const send = network();
						const r = await m.forward(balancer, { method: "GET" }, send);
						t.equal(r?.status, 503, "status");
						t.equal(send.calls, [], "sends");
					},
				},
				{
					name: "Leaves no request counted as active",
					async run(m, t) {
						const balancer = open(m, t);
						await m.forward(balancer, { method: "GET" }, network(["a", "b"]));
						await m.forward(balancer, { method: "POST" }, network(NAMES));
						t.equal(
							NAMES.map((n) => balancer.active(n)),
							[0, 0, 0],
							"active counts",
						);
					},
				},
				{
					name: "Learns from failing traffic",
					async run(m, t) {
						const balancer = open(m, t);
						const send = network(["b"]);
						for (let i = 0; i < 12; i++)
							await m.forward(balancer, { method: "GET" }, send);
						t.equal(balancer.healthy(), ["a", "c"], "healthy");
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	const SERVERS = ["api-1", "api-2", "api-3"];

	const sim = {
		intro:
			"Three servers behind your balancer. Kill one, slow one down, and see where requests go.",
		create(m) {
			const s = {
				m,
				balancer: m.createBalancer([...SERVERS]),
				state: {},
				held: [],
				log: [],
			};
			for (const name of SERVERS)
				s.state[name] = { killed: false, slow: false, served: 0 };
			s.send = (name, request) => {
				const server = s.state[name];
				if (!server)
					return Promise.reject(new Error(`pick() returned ${name}`));
				if (server.killed) {
					s.trail.push(`${name} refused`);
					return Promise.reject(new Error("connection refused"));
				}
				if (server.slow) {
					s.trail.push(`${name} is working`);
					return new Promise((resolve) => {
						s.held.push({
							name,
							finish: () => resolve({ status: 200, from: name }),
						});
					});
				}
				server.served++;
				return Promise.resolve({ status: 200, from: name });
			};
			return s;
		},
		actions: {
			async request(s, p) {
				const times = Number(p.times);
				for (let i = 0; i < times; i++) {
					s.trail = [];
					const trail = s.trail;
					let reply = null;
					const work = Promise.resolve(
						s.m.forward(s.balancer, { method: p.method }, s.send),
					).then((r) => {
						reply = r;
					});
					work.catch((error) =>
						s.log.push({
							tone: "bad",
							text: `forward() threw: ${error.message}`,
						}),
					);
					await Promise.race([
						work,
						new Promise((resolve) => setTimeout(resolve, 0)),
					]);
					const path = trail.length ? ` ${trail.join(", then ")}.` : "";
					if (!reply)
						s.log.push({
							tone: "cool",
							text: `${p.method} still waiting.${path}`,
						});
					else
						s.log.push({
							tone: reply.status < 400 ? "ok" : "bad",
							text: `${p.method} answered ${reply.status}${reply.from ? ` by ${reply.from}` : ""}.${path}`,
						});
				}
			},
			kill(s, p) {
				const server = s.state[p.name];
				server.killed = !server.killed;
				s.log.push({
					tone: "plain",
					text: `${p.name} ${server.killed ? "was switched off" : "came back up"}.`,
				});
			},
			slow(s, p) {
				const server = s.state[p.name];
				server.slow = !server.slow;
				s.log.push({
					tone: "plain",
					text: `${p.name} is now ${server.slow ? "slow" : "quick"}.`,
				});
			},
			check(s) {
				for (const name of SERVERS)
					s.balancer.report(name, !s.state[name].killed);
				s.log.push({ tone: "cool", text: "One round of health checks ran." });
			},
			async finish(s) {
				const held = s.held.splice(0);
				for (const job of held) {
					s.state[job.name].served++;
					job.finish();
				}
				await new Promise((resolve) => setTimeout(resolve, 0));
				s.log.push({
					tone: "ok",
					text: `${held.length} slow ${held.length === 1 ? "request" : "requests"} finished.`,
				});
			},
		},
		view(s) {
			const up = s.balancer.healthy() || [];
			return {
				servers: SERVERS.map((name) => ({
					name,
					...s.state[name],
					up: up.includes(name),
					active: s.balancer.active(name) ?? 0,
				})),
				waiting: s.held.length,
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const rows = v.servers
			.map(
				(s) => `<tr>
<td>${s.name}</td>
<td>${s.up ? h.chip("In rotation", "ok") : h.chip("Out", "bad")}</td>
<td class="measured">${s.active}</td>
<td class="measured">${s.served}</td>
<td><div class="button-row"><button type="button" class="btn btn-small" data-act="kill" data-name="${s.name}">${s.killed ? "Start" : "Kill"}</button><button type="button" class="btn btn-small" data-act="slow" data-name="${s.name}">${s.slow ? "Speed up" : "Slow down"}</button></div></td>
</tr>`,
			)
			.join("");
		return `
<div class="sim">
	<section class="panel sim-wide">
		<header class="panel-head"><h2>Backends</h2></header>
		<div class="panel-body">
			<div class="table-scroll"><table class="table"><thead><tr><th scope="col">Server</th><th scope="col">Balancer says</th><th scope="col">In progress</th><th scope="col">Served</th><th scope="col">What you do to it</th></tr></thead><tbody>${rows}</tbody></table></div>
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>Traffic</h2></header>
		<div class="panel-body">
			<div class="button-row">
				<button type="button" class="btn btn-primary" data-act="request" data-method="GET" data-times="1">Send a GET</button>
				<button type="button" class="btn" data-act="request" data-method="GET" data-times="6">Six GETs</button>
				<button type="button" class="btn" data-act="request" data-method="POST" data-times="1">Send a POST</button>
			</div>
			<div class="button-row">
				<button type="button" class="btn" data-act="check">Run health checks</button>
				<button type="button" class="btn" data-act="finish"${v.waiting ? "" : " disabled"}>Finish slow requests</button>
			</div>
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log, "Send a request.")}</div>
	</section>
</div>`;
	}

	/* ---------- Real servers ---------- */

	function harness() {
		const http = require("node:http");
		const PORTS = { "api-1": 9001, "api-2": 9002, "api-3": 9003 };

		for (const [name, port] of Object.entries(PORTS)) {
			let down = false;
			http
				.createServer((req, res) => {
					if (req.method === "POST" && req.url === "/toggle") {
						down = !down;
						return res.end(`${name} is now ${down ? "down" : "up"}\n`);
					}
					if (down) return req.socket.destroy();
					res.end(`hello from ${name}\n`);
				})
				.listen(port);
		}

		const balancer = createBalancer(Object.keys(PORTS));

		const send = (name, request) =>
			new Promise((resolve, reject) => {
				const upstream = http.request(
					{
						host: "127.0.0.1",
						port: PORTS[name],
						path: request.url,
						method: request.method,
						timeout: 1000,
					},
					(res) => {
						let body = "";
						res.setEncoding("utf8");
						res.on("data", (chunk) => (body += chunk));
						res.on("end", () => resolve({ status: res.statusCode, body }));
					},
				);
				upstream.on("timeout", () => upstream.destroy(new Error("timed out")));
				upstream.on("error", reject);
				upstream.end(request.body);
			});

		setInterval(() => {
			for (const name of Object.keys(PORTS)) {
				const before = balancer.healthy().includes(name);
				send(name, { method: "GET", url: "/health" })
					.then(
						() => true,
						() => false,
					)
					.then((ok) => {
						balancer.report(name, ok);
						const after = balancer.healthy().includes(name);
						if (before !== after)
							console.log(`${name} ${after ? "is back" : "taken out"}`);
					});
			}
		}, 1000);

		http
			.createServer((req, res) => {
				let body = "";
				req.on("data", (chunk) => (body += chunk));
				req.on("end", async () => {
					const reply = await forward(
						balancer,
						{ method: req.method, url: req.url, body },
						send,
					);
					res.writeHead(reply.status).end(reply.body || `${reply.status}\n`);
				});
			})
			.listen(8083, () =>
				console.log(
					"balancer on http://localhost:8083, backends on 9001 to 9003",
				),
			);
	}

	Bench.lab({
		id: "balancer",
		number: 6,
		title: "Load balancer with health checks",
		short: "Load balancer",
		summary:
			"Share requests across three servers and route around the one that died.",
		file: "balancer.js",
		exports: ["createBalancer", "forward"],
		read: {
			intro: `
<p class="lead">A single server has a limit, and when it crashes your service is down. A load balancer sits in front of several servers and picks one for each request.</p>
<h2>Choosing a server</h2>
<p>Round robin gives each server a turn. It is simple and works when requests cost about the same. Least connections sends work to whoever has the fewest requests in progress, which copes better when some are slow.</p>`,
			caption: "Traffic flows to healthy servers only.",
			body: `
<h2>Health checks</h2>
<p>The balancer calls each server every second or so. One failed check proves little, so servers leave after several failures in a row and return after several successes. Without that gap, a server on the edge flips in and out.</p>
<h2>When to try again</h2>
<dl class="terms">
<dt>GET</dt><dd>Reads only. Safe to send to a second server.</dd>
<dt>POST</dt><dd>May have created an order before the connection broke. Repeating it can create two.</dd>
<dt>503</dt><dd>No healthy server to ask.</dd>
<dt>502</dt><dd>The balancer asked, and what came back was a failure.</dd>
</dl>
<p>Retries multiply load. If every layer retries three times, one failing request at the bottom of three layers becomes twenty-seven. Real systems set a retry budget.</p>`,
			checks: [
				{
					q: "Why not remove a server after a single failed check?",
					options: [
						"One lost packet would remove a good server",
						"Checks cannot fail",
					],
					answer: 0,
					why: "Requiring several in a row filters out blips.",
				},
				{
					q: "A POST that charges a card times out. Should the balancer send it elsewhere?",
					options: [
						"Yes, the customer is waiting",
						"No, the first server may have charged it",
					],
					answer: 1,
					why: "A timeout does not say whether the work happened. This is where idempotency keys from lab 3 help.",
				},
				{
					q: "Every server is down. What does the client get?",
					options: ["503", "404", "Nothing until one returns"],
					answer: 0,
					why: "Fail fast and say the service is unavailable.",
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
				"One file that starts three tiny servers and your balancer in front of them.",
			build: (code) =>
				Bench.nodeFile({
					name: "balancer.js",
					about: "your balancer in front of three small servers.",
					code,
					harness,
				}),
			commands: [
				{ run: "node balancer.js", note: "Starts everything." },
				{
					run: "for i in 1 2 3 4 5 6; do curl -s http://localhost:8083/; done",
					note: "The servers take turns.",
				},
				{
					run: "curl -s -X POST http://localhost:9002/toggle",
					note: "Knock out the second server, then run the loop again. Run this once more to revive it.",
				},
			],
			next: [
				"Add draining: stop sending new requests to a server but let its current ones finish.",
				"Give some servers a higher weight.",
				"Add a retry budget so retries stay below a tenth of traffic.",
			],
		},
	});
})();
