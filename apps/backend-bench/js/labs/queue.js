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

	/* A mail server for tests: fails for the names you list. */
	function fakeMailer(failFor = []) {
		const calls = [];
		return {
			calls,
			async send(to, options) {
				calls.push({ to, options });
				await Promise.resolve();
				if (failFor.includes(to)) throw new Error("mail server said no");
			},
		};
	}

	const starter = `// A job queue. clock() returns the current time in milliseconds.

function createQueue(clock) {
	return {
		enqueue(type, data) {
			// Step 1. Add a job { id, type, data, attempts: 0 } and return its id.
		},
		take() {
			// Step 2. Hand out the oldest ready job, or null.
		},
		ack(id) {
			// Step 3. The job is done.
		},
		fail(id) {
			// Step 3. Try it again later.
		},
		waiting() {
			// Step 1. The jobs still waiting, oldest first.
		},
		dead() {
			// Step 4. Jobs that ran out of tries.
		},
	};
}

// Step 1. The handler for POST /signup. Returns { status, jobId }.
function signup(queue, user) {

}

// Step 3. Takes one job and sends it. Resolves to 'sent', 'failed' or 'idle'.
async function runOnce(queue, mailer) {

}
`;

	const solution = `function createQueue(clock) {
	const MAX_ATTEMPTS = 3;
	const LEASE_MS = 30000;
	let nextId = 1;
	const waiting = [];
	const inFlight = new Map();
	const dead = [];

	// Jobs whose worker went quiet come back, or die if they have had enough tries.
	function reclaim() {
		for (const [id, job] of inFlight) {
			if (job.leaseUntil > clock()) continue;
			inFlight.delete(id);
			(job.attempts >= MAX_ATTEMPTS ? dead : waiting).push(job);
		}
	}

	return {
		enqueue(type, data) {
			const job = { id: 'job-' + nextId++, type, data, attempts: 0, runAt: clock() };
			waiting.push(job);
			return job.id;
		},
		take() {
			reclaim();
			const index = waiting.findIndex((job) => job.runAt <= clock());
			if (index === -1) return null;
			const [job] = waiting.splice(index, 1);
			job.attempts++; // counted at hand-out, so a crash still counts
			job.leaseUntil = clock() + LEASE_MS;
			inFlight.set(job.id, job);
			return job;
		},
		ack(id) {
			inFlight.delete(id);
		},
		fail(id) {
			const job = inFlight.get(id);
			if (!job) return;
			inFlight.delete(id);
			if (job.attempts >= MAX_ATTEMPTS) {
				dead.push(job);
				return;
			}
			job.runAt = clock() + 1000 * 2 ** (job.attempts - 1); // 1 s, 2 s, 4 s
			waiting.push(job);
		},
		waiting: () => [...waiting],
		dead: () => [...dead],
	};
}

function signup(queue, user) {
	const jobId = queue.enqueue('send_email', { to: user });
	return { status: 202, jobId };
}

async function runOnce(queue, mailer) {
	const job = queue.take();
	if (!job) return 'idle';
	try {
		await mailer.send(job.data.to, { key: job.id }); // same job, same key
		queue.ack(job.id);
		return 'sent';
	} catch (error) {
		queue.fail(job.id);
		return 'failed';
	}
}
`;

	const open = (m, t, clock) => {
		const queue = m.createQueue(clock);
		t.ok(
			queue && typeof queue.enqueue === "function",
			"createQueue(clock) should return an object with enqueue, take, ack, fail, waiting and dead.",
		);
		return queue;
	};

	const waitingNames = (queue, t) => {
		const list = queue.waiting();
		t.ok(
			Array.isArray(list),
			"waiting() should return an array, got " + Bench.show(list),
		);
		return list.map((job) => job.data.to);
	};

	const fill = (queue, names) =>
		names.map((to) => queue.enqueue("send_email", { to }));

	const steps = [
		{
			id: "enqueue",
			title: "Reply before the work",
			needs: ["createQueue", "signup"],
			brief: `<p><code>enqueue(type, data)</code> stores <code>{ id, type, data, attempts: 0 }</code> and returns a unique id. <code>waiting()</code> returns the waiting jobs. <code>signup(queue, user)</code> enqueues a <code>send_email</code> job with <code>{ to: user }</code> and returns <code>{ status: 202, jobId }</code> without sending anything.</p>`,
			hints: [
				`A counter gives unique ids: <code>'job-' + nextId++</code>.`,
				`202 means accepted: the work has not happened yet.`,
			],
			tests: [
				{
					name: "Answers 202 straight away",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						const reply = m.signup(queue, "ana");
						t.ok(
							!(reply && typeof reply.then === "function"),
							"signup should return at once, not a promise.",
						);
						t.equal(reply?.status, 202, "status");
						t.ok(reply.jobId !== undefined, "Return the jobId from enqueue.");
					},
				},
				{
					name: "Puts one email job in the queue",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						const reply = m.signup(queue, "ana");
						const jobs = queue.waiting();
						t.equal(jobs?.length, 1, "waiting jobs");
						t.equal(jobs[0].type, "send_email", "type");
						t.equal(jobs[0].data?.to, "ana", "data.to");
						t.equal(jobs[0].id, reply.jobId, "id");
						t.equal(jobs[0].attempts, 0, "attempts");
					},
				},
				{
					name: "Gives every job its own id",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						const ids = fill(queue, ["ana", "kai", "lee"]);
						t.equal(new Set(ids).size, 3, "different ids");
						t.ok(
							ids.every((id) => id !== undefined),
							"enqueue should return the id.",
						);
					},
				},
			],
		},
		{
			id: "fifo",
			title: "First in, first out",
			needs: ["createQueue"],
			brief: `<p><code>take()</code> removes the oldest waiting job and returns it, or <code>null</code> when nothing is waiting. Remember it as in progress: the worker has not finished yet.</p>`,
			hints: [
				`<code>shift()</code> removes the first item of an array.`,
				`Keep taken jobs in a <code>Map</code> by id. You need them again in step 3.`,
			],
			tests: [
				{
					name: "Hands out jobs in arrival order",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						fill(queue, ["ana", "kai", "lee", "sam"]);
						const order = [1, 2, 3, 4].map(() => queue.take()?.data.to);
						t.equal(order, ["ana", "kai", "lee", "sam"], "order");
					},
				},
				{
					name: "Gives null when empty",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						t.equal(queue.take(), null, "take() on an empty queue");
					},
				},
				{
					name: "Removes a taken job from waiting",
					run(m, t) {
						const queue = open(m, t, fakeClock());
						fill(queue, ["ana", "kai"]);
						queue.take();
						t.equal(waitingNames(queue, t), ["kai"], "waiting");
					},
				},
			],
		},
		{
			id: "worker",
			title: "A worker that retries",
			needs: ["createQueue", "runOnce"],
			brief: `<p><code>runOnce</code> takes one job and awaits <code>mailer.send(job.data.to)</code>. On success call <code>ack(id)</code> and return <code>'sent'</code>. If it throws, call <code>fail(id)</code> and return <code>'failed'</code>. With nothing to take, return <code>'idle'</code>. A failed job goes to the back of the line with one more attempt.</p>`,
			hints: [
				`Without <code>await</code>, a failed send is acknowledged before it fails. Put the send inside <code>try</code>.`,
				`<code>fail(id)</code> moves the job from your in-progress Map back to the end of the waiting array.`,
			],
			tests: [
				{
					name: "Sends a job and finishes it",
					async run(m, t) {
						const queue = open(m, t, fakeClock());
						const mailer = fakeMailer();
						fill(queue, ["ana"]);
						t.equal(await m.runOnce(queue, mailer), "sent", "result");
						t.equal(
							mailer.calls.map((c) => c.to),
							["ana"],
							"emails sent",
						);
						t.equal(waitingNames(queue, t), [], "waiting");
					},
				},
				{
					name: "Sends a failed job to the back of the line",
					async run(m, t) {
						const queue = open(m, t, fakeClock());
						const mailer = fakeMailer(["kai"]);
						fill(queue, ["kai", "lee"]);
						t.equal(await m.runOnce(queue, mailer), "failed", "result");
						t.equal(waitingNames(queue, t), ["lee", "kai"], "waiting order");
						t.equal(queue.waiting()[1].attempts, 1, "attempts for kai");
					},
				},
				{
					name: "Reports idle when there is no work",
					async run(m, t) {
						t.equal(
							await m.runOnce(open(m, t, fakeClock()), fakeMailer()),
							"idle",
							"result",
						);
					},
				},
			],
		},
		{
			id: "backoff",
			title: "Back off, then give up",
			needs: ["createQueue"],
			brief: `<p>Retrying at once hammers a service that is already struggling. After the first failure a job waits 1 second, after the second 2 seconds. <code>take()</code> skips jobs that are not ready. The third failure moves the job to <code>dead()</code>.</p>`,
			hints: [
				`Give each job a <code>runAt</code> time. <code>take()</code> picks the first job with <code>runAt &lt;= clock()</code>: try <code>findIndex</code> and <code>splice</code>.`,
				`The wait in milliseconds is <code>1000 * 2 ** (attempts - 1)</code>.`,
			],
			tests: [
				{
					name: "Skips a job that is still waiting out its delay",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["kai", "lee"]);
						queue.fail(queue.take().id);
						t.equal(queue.take()?.data.to, "lee", "the next job handed out");
						t.equal(queue.take(), null, "kai before its delay is over");
						clock.advance(999);
						t.equal(queue.take(), null, "kai after 999 ms");
						clock.advance(1);
						t.equal(queue.take()?.data.to, "kai", "kai after 1000 ms");
					},
				},
				{
					name: "Doubles the wait",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["kai"]);
						queue.fail(queue.take().id);
						clock.advance(1000);
						queue.fail(queue.take().id);
						clock.advance(1999);
						t.equal(queue.take(), null, "kai 1999 ms after the second failure");
						clock.advance(1);
						t.ok(
							queue.take(),
							"kai should be ready 2000 ms after the second failure.",
						);
					},
				},
				{
					name: "Gives up after the third failure",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["kai"]);
						for (let i = 0; i < 3; i++) {
							const job = queue.take();
							t.ok(job, `Attempt ${i + 1} should be handed out.`);
							queue.fail(job.id);
							clock.advance(60000);
						}
						t.equal(queue.take(), null, "a fourth attempt");
						t.equal(
							queue.dead()?.map((j) => j.data.to),
							["kai"],
							"dead()",
						);
						t.equal(queue.waiting().length, 0, "waiting");
					},
				},
			],
		},
		{
			id: "lease",
			title: "Break it: the worker dies",
			needs: ["createQueue"],
			brief: `<p>A worker takes a job and crashes. No <code>ack</code>, no <code>fail</code>, and the job is stuck forever. Treat <code>take()</code> as a 30 second lease: once it runs out, the job is available again. A job that has already had three tries goes to <code>dead()</code> instead.</p>`,
			hints: [
				`In <code>take()</code>, set <code>job.leaseUntil = clock() + 30000</code> and add one to <code>attempts</code> there, so a crash counts as a try.`,
				`Before choosing a job, look through the in-progress ones and move every expired lease back.`,
			],
			tests: [
				{
					name: "Keeps a leased job hidden",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["ana"]);
						t.ok(queue.take(), "The first take should return the job.");
						clock.advance(29999);
						t.equal(queue.take(), null, "the same job during its lease");
					},
				},
				{
					name: "Hands the job out again when the lease ends",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["ana"]);
						const first = queue.take();
						clock.advance(30000);
						const second = queue.take();
						t.equal(second?.id, first.id, "job id");
						t.equal(second.attempts, 2, "attempts");
					},
				},
				{
					name: "Buries a job that keeps killing workers",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["poison"]);
						for (let i = 0; i < 3; i++) {
							t.ok(queue.take(), `Attempt ${i + 1} should be handed out.`);
							clock.advance(30000);
						}
						t.equal(queue.take(), null, "a fourth attempt");
						t.equal(queue.dead().length, 1, "dead jobs");
					},
				},
				{
					name: "Does not bring back a finished job",
					run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						fill(queue, ["ana"]);
						queue.ack(queue.take().id);
						clock.advance(60000);
						t.equal(queue.take(), null, "an acknowledged job");
					},
				},
			],
		},
		{
			id: "once",
			title: "Send it once",
			needs: ["createQueue", "runOnce"],
			brief: `<p>The email goes out, then the worker dies before <code>ack</code>. The lease ends and the job runs again, so a queue like this delivers <em>at least</em> once. Pass an idempotency key as the second argument: <code>mailer.send(to, { key: job.id })</code>. The mail service ignores a key it has already seen.</p>`,
			hints: [
				`The key must be the same on every attempt of one job and different between jobs. The job id fits.`,
			],
			tests: [
				{
					name: "Passes the same key on every attempt",
					async run(m, t) {
						const clock = fakeClock();
						const queue = open(m, t, clock);
						const mailer = fakeMailer();
						fill(queue, ["ana"]);
						/* The worker dies between sending and acknowledging. */
						const crashing = { take: () => queue.take(), ack() {}, fail() {} };
						await m.runOnce(crashing, mailer);
						clock.advance(30000);
						await m.runOnce(queue, mailer);
						t.equal(mailer.calls.length, 2, "send calls");
						const [a, b] = mailer.calls;
						t.ok(
							a.options && a.options.key !== undefined,
							"Pass { key } as the second argument of send.",
						);
						t.equal(b.options.key, a.options.key, "key on the second attempt");
					},
				},
				{
					name: "Uses a different key for each job",
					async run(m, t) {
						const queue = open(m, t, fakeClock());
						const mailer = fakeMailer();
						fill(queue, ["ana", "kai"]);
						await m.runOnce(queue, mailer);
						await m.runOnce(queue, mailer);
						const keys = mailer.calls.map((c) => c.options?.key);
						t.ok(
							keys[0] !== undefined && keys[0] !== keys[1],
							`Two jobs need two keys, got ${Bench.show(keys)}.`,
						);
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	const NAMES = ["ana", "kai", "lee", "sam"];

	const sim = {
		intro:
			"Sign people up, then drive the worker by hand. Break the mail server, or kill the worker at the worst moment.",
		create(m) {
			const s = {
				m,
				now: 0,
				outbox: [],
				seen: new Set(),
				failing: "",
				crash: false,
				taken: new Map(),
				finished: new Set(),
				log: [],
			};
			s.queue = m.createQueue(() => s.now);
			s.mailer = {
				async send(to, options) {
					if (to === s.failing) {
						s.log.push({ tone: "bad", text: `Mail server refused ${to}.` });
						throw new Error("mail server said no");
					}
					const key = options && options.key;
					if (key !== undefined && s.seen.has(key)) {
						s.log.push({
							tone: "cool",
							text: `Mail server saw key ${key} before and sent nothing.`,
						});
						return;
					}
					if (key !== undefined) s.seen.add(key);
					s.outbox.push(to);
					s.log.push({ tone: "ok", text: `Email delivered to ${to}.` });
				},
			};
			return s;
		},
		actions: {
			signup(s, p) {
				const names = p.user === "all" ? NAMES : [p.user];
				for (const user of names) {
					const reply = s.m.signup(s.queue, user);
					s.log.push({
						tone: "plain",
						text: `POST /signup ${user}: answered ${reply.status} at once.`,
					});
				}
			},
			async work(s) {
				const crash = s.crash;
				s.crash = false;
				const queue = s.queue;
				const watched = {
					take() {
						const job = queue.take();
						if (job) s.taken.set(job.id, job);
						return job;
					},
					enqueue: (...a) => queue.enqueue(...a),
					waiting: () => queue.waiting(),
					dead: () => queue.dead(),
					ack(id) {
						if (crash) return;
						queue.ack(id);
						s.finished.add(id);
					},
					fail(id) {
						if (!crash) queue.fail(id);
					},
				};
				const result = await s.m.runOnce(watched, s.mailer);
				if (result === "idle")
					s.log.push({ tone: "plain", text: "Worker found nothing ready." });
				else if (crash)
					s.log.push({
						tone: "bad",
						text: "The worker crashed before it could report back.",
					});
				else
					s.log.push({
						tone: result === "sent" ? "ok" : "bad",
						text: `Worker reports: ${result}.`,
					});
			},
			failing(s, p) {
				s.failing = p.failing || "";
			},
			crashNext(s, p) {
				s.crash = Boolean(p.crash);
			},
			wait(s, p) {
				s.now += Number(p.ms);
				s.log.push({ tone: "plain", text: `${Number(p.ms) / 1000} s passed.` });
			},
		},
		view(s) {
			const waiting = s.queue.waiting() || [];
			const dead = s.queue.dead() || [];
			const parked = new Set([...waiting, ...dead].map((j) => j.id));
			const flying = [...s.taken.values()].filter(
				(j) => !parked.has(j.id) && !s.finished.has(j.id),
			);
			const brief = (j) => ({
				id: j.id,
				to: j.data.to,
				attempts: j.attempts,
				runIn: Math.max(0, (j.runAt || 0) - s.now),
				leaseIn: Math.max(0, (j.leaseUntil || 0) - s.now),
			});
			return {
				time: s.now,
				waiting: waiting.map(brief),
				flying: flying.map(brief),
				dead: dead.map(brief),
				outbox: [...s.outbox],
				failing: s.failing,
				crash: s.crash,
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const signups = NAMES.map(
			(n) =>
				`<button type="button" class="btn btn-small" data-act="signup" data-user="${n}">${n}</button>`,
		).join("");
		const options = ["", ...NAMES]
			.map(
				(n) =>
					`<option value="${n}"${v.failing === n ? " selected" : ""}>${n ? `Refuses ${n}` : "Works for everyone"}</option>`,
			)
			.join("");
		const job = (j, note) =>
			`<li><span class="job-name">${h.esc(j.to)}</span><span class="measured">${h.esc(j.id)}</span><span class="job-note">${note}</span></li>`;
		const tries = (n) => `${n} ${n === 1 ? "try" : "tries"}`;
		const list = (items, empty) =>
			items.length ? `<ol class="jobs">${items.join("")}</ol>` : h.empty(empty);
		return `
<div class="sim">
	<section class="panel">
		<header class="panel-head"><h2>Controls</h2><span class="measured">t = ${v.time / 1000} s</span></header>
		<div class="panel-body">
			<h3>POST /signup</h3>
			<div class="button-row">${signups}<button type="button" class="btn btn-small" data-act="signup" data-user="all">All four</button></div>
			<h3>Worker</h3>
			<div class="button-row">
				<button type="button" class="btn btn-primary" data-act="work">Run the worker once</button>
				<button type="button" class="btn" data-act="wait" data-ms="1000">Wait 1 s</button>
				<button type="button" class="btn" data-act="wait" data-ms="30000">Wait 30 s</button>
			</div>
			<label class="field">Mail server
				<select name="failing" class="input" data-change="failing">${options}</select>
			</label>
			<label class="check"><input type="checkbox" name="crash" data-change="crashNext"${v.crash ? " checked" : ""}> Crash the worker before it reports on the next job</label>
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>The queue</h2></header>
		<div class="panel-body">
			<h3>Waiting, next at the top</h3>
			${list(
				v.waiting.map((j) =>
					job(
						j,
						j.runIn
							? `ready in ${j.runIn / 1000} s`
							: j.attempts
								? tries(j.attempts)
								: "new",
					),
				),
				"Nothing waiting. Sign someone up.",
			)}
			<h3>In progress</h3>
			${list(
				v.flying.map((j) =>
					job(
						j,
						j.leaseIn ? `lease ends in ${j.leaseIn / 1000} s` : "lease over",
					),
				),
				"No job is out with a worker.",
			)}
			<h3>Dead letters</h3>
			${list(
				v.dead.map((j) => job(j, tries(j.attempts))),
				"No job has run out of tries.",
			)}
			<h3>Emails delivered</h3>
			${v.outbox.length ? h.code(v.outbox.join("\n")) : h.empty("No email sent yet.")}
		</div>
	</section>
	<section class="panel sim-wide">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log, "Sign someone up to start.")}</div>
	</section>
</div>`;
	}

	/* ---------- Real server ---------- */

	function harness() {
		const http = require("node:http");

		const queue = createQueue(Date.now);
		const seen = new Set();
		const mailer = {
			async send(to, options = {}) {
				await new Promise((resolve) => setTimeout(resolve, 1500)); // a slow mail server
				if (Math.random() < 0.3) throw new Error("mail server said no");
				if (options.key && seen.has(options.key))
					return console.log(`  skipped a duplicate for ${to}`);
				if (options.key) seen.add(options.key);
				console.log(`  email delivered to ${to}`);
			},
		};

		const server = http.createServer((req, res) => {
			const url = new URL(req.url, "http://localhost");
			if (req.method !== "POST" || url.pathname !== "/signup") {
				res.writeHead(404).end("Try POST /signup?user=ana\n");
				return;
			}
			const user = url.searchParams.get("user") || "someone";
			const started = Date.now();
			const reply = signup(queue, user);
			res
				.writeHead(reply.status, { "Content-Type": "application/json" })
				.end(JSON.stringify(reply) + "\n");
			console.log(`signup ${user} answered in ${Date.now() - started} ms`);
		});

		const reported = new Set();
		async function work() {
			const result = await runOnce(queue, mailer);
			if (result !== "idle") console.log(`worker: ${result}`);
			for (const job of queue.dead()) {
				if (reported.has(job.id)) continue;
				reported.add(job.id);
				console.log(`gave up on ${job.data.to} after ${job.attempts} tries`);
			}
			setTimeout(work, result === "idle" ? 200 : 0);
		}

		server.listen(8081, () => {
			console.log("POST http://localhost:8081/signup?user=ana");
			work();
		});
	}

	Bench.lab({
		id: "queue",
		number: 3,
		title: "Job queue with retries",
		short: "Job queue",
		summary:
			"Answer the signup at once, send the email later, and survive failures.",
		file: "queue.js",
		exports: ["createQueue", "signup", "runOnce"],
		read: {
			intro: `
<p class="lead">A signup that sends an email inside the request makes your user wait for someone else’s server. A queue lets you answer first and do the slow part afterwards.</p>
<h2>Move the slow part out of the request</h2>
<p><code>POST /signup</code> adds a <code>send_email</code> job and replies <code>202 Accepted</code> in a millisecond. A worker, running separately, takes jobs from the front of the line.</p>`,
			caption:
				"Four signups wait for one worker. A failed send is retried, and after three tries the job is set aside.",
			body: `
<h2>Order and retries</h2>
<dl class="terms">
<dt>First in, first out</dt><dd>The oldest job goes next, so nobody waits forever.</dd>
<dt>Retry with backoff</dt><dd>A failed job waits 1 s, then 2 s, then 4 s. A struggling service gets room to recover.</dd>
<dt>Dead letters</dt><dd>After the last try, the job moves to a separate list for a person to look at.</dd>
<dt>Lease</dt><dd>A taken job is on loan. If the worker goes quiet, the job comes back.</dd>
</dl>
<p>In production, add a little randomness to each delay, called jitter, so hundreds of failed jobs do not all return in the same instant.</p>
<h2>Every job may run twice</h2>
<p>Suppose the email goes out and the worker crashes before saying so. The queue cannot know, so it hands the job out again. This is at-least-once delivery, and most real queues work this way.</p>
<p>So each job has to be safe to run twice. An idempotency key is a name for the job that the receiver remembers. A payment or email service that has seen the key does nothing the second time.</p>`,
			checks: [
				{
					q: "The worker sends the email, then crashes before ack. What happens?",
					options: [
						"The job is lost",
						"The job runs again",
						"The queue knows the email went out",
					],
					answer: 1,
					why: "The queue only hears ack. Silence until the lease ends looks the same as a worker that died before sending.",
				},
				{
					q: "Why wait longer after each failure?",
					options: [
						"To give a struggling service room to recover",
						"To keep jobs in order",
					],
					answer: 0,
					why: "Immediate retries add load exactly when the other side has the least to spare.",
				},
				{
					q: "Where should a job go after its last attempt?",
					options: [
						"Back to the front",
						"Delete it",
						"A dead-letter list someone checks",
					],
					answer: 2,
					why: "Deleting loses the work silently, and retrying forever blocks the line. Keep it, and alert on it.",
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
				"Your queue behind a real POST /signup, with a mail server that is slow and fails three times in ten.",
			build: (code) =>
				Bench.nodeFile({
					name: "queue.js",
					about: "your job queue behind a small signup server.",
					code,
					harness,
				}),
			commands: [
				{ run: "node queue.js", note: "Start the server and worker." },
				{
					run: 'for user in ana kai lee sam; do curl -s -X POST "http://localhost:8081/signup?user=$user"; done',
					note: "All four answers come back before the first email goes out. Watch the server log.",
				},
				{
					run: 'curl -s -X POST "http://localhost:8081/signup?user=mia"',
					note: "Send one more while the worker is busy.",
				},
			],
			next: [
				"This queue lives in memory, so a restart drops every job. Save it with the log from lab 2.",
				"Run two workers at once and check that no job goes to both.",
				"Add jitter to the backoff delay.",
			],
		},
	});
})();
