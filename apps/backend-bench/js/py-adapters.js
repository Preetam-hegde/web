"use strict";

/* The checks and simulators speak JavaScript. These adapters give the learner's
   Python the same shape: camelCase outside, snake_case and plain dicts inside.
   Loaded only by the Python worker. */
(function (root) {
	const Bench = root.Bench;
	let pyodide = null;
	let bridge = null;
	let logger = null;
	let thrown = null; // the last error a JavaScript callback raised inside Python

	const isProxy = (value) => value instanceof pyodide.ffi.PyProxy;

	function learnerError(message, line) {
		const error = new Error(
			line ? `${message} (line ${line} of your code)` : message,
		);
		error.learner = true;
		error.line = line || null;
		error.syntax = /^(SyntaxError|IndentationError|TabError)/.test(message);
		return error;
	}

	/* ---------- Moving values across ---------- */

	function plain(value) {
		if (!isProxy(value)) return value;
		const kind = value.type;
		try {
			return value.toJs({
				dict_converter: Object.fromEntries,
				create_pyproxies: false,
			});
		} catch {
			throw learnerError(
				`TypeError: return a dict, list, str, bytes or number here, not ${kind}`,
			);
		}
	}

	const toPy = (value) =>
		value === null || value === undefined
			? undefined
			: typeof value === "object"
				? pyodide.toPy(value)
				: value;

	const orNull = (value) => (value === undefined ? null : value);

	function rekey(value, names) {
		if (!value || typeof value !== "object" || Array.isArray(value))
			return value;
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [names[key] || key, item]),
		);
	}

	/* ---------- Calling ---------- */

	function call(fn, args = []) {
		thrown = null;
		const reply = bridge.invoke(fn, ...args);
		const ok = reply.get(0);
		const value = reply.get(1);
		const line = reply.get(2);
		reply.destroy();
		if (ok) return value;
		const original = thrown;
		thrown = null;
		/* An error that started in JavaScript goes back as itself. */
		throw original || learnerError(value, line);
	}

	function run(fn, args) {
		return new Promise((resolve, reject) => {
			bridge.start(
				fn,
				(value) => {
					try {
						resolve(plain(value));
					} catch (error) {
						reject(error);
					}
				},
				(message, line) => reject(learnerError(message, line)),
				...args,
			);
		});
	}

	/* Runs a JavaScript call that finishes later and tells Python how it went.
	   Python's two callbacks are only borrowed for this call, so keep copies. */
	function report(done, failed, work) {
		const ok = done.copy();
		const bad = failed.copy();
		let promise;
		try {
			promise = Promise.resolve(work());
		} catch (error) {
			promise = Promise.reject(error);
		}
		promise
			.then(
				(value) => ok(toPy(value)),
				(error) => bad(String((error && error.message) || error)),
			)
			.finally(() => {
				ok.destroy();
				bad.destroy();
			});
	}

	const guard =
		(work) =>
		(...args) => {
			try {
				return work(...args);
			} catch (error) {
				thrown = error;
				throw error;
			}
		};

	/* A Python object, seen from JavaScript. Missing methods stay missing. */
	function object(owner, methods) {
		if (!isProxy(owner)) return owner === undefined ? null : owner;
		const out = { __py: owner };
		for (const [name, [pyName, wrap]] of Object.entries(methods)) {
			const fn = bridge.member_of(owner, pyName);
			if (fn) out[name] = wrap ? wrap(fn) : (...args) => plain(call(fn, args));
		}
		return out;
	}

	/* ---------- Jobs, queues and the rest, seen from Python ---------- */

	const jobOut = (job) =>
		rekey(job, { run_at: "runAt", lease_until: "leaseUntil" });
	const jobIn = (job) =>
		rekey(job, { runAt: "run_at", leaseUntil: "lease_until" });
	const jobsOut = (jobs) => (Array.isArray(jobs) ? jobs.map(jobOut) : jobs);

	const diskIn = (disk) => ({
		read: guard(() => disk.read()),
		append: guard((text) => disk.append(text)),
		fsync: guard(() => disk.fsync()),
		truncate_to: guard((text) => disk.truncateTo(text)),
		write_temp: guard((text) => disk.writeTemp(text)),
		fsync_temp: guard(() => disk.fsyncTemp()),
		rename_temp: guard(() => disk.renameTemp()),
	});

	/* A queue that one of our adapters made goes back as the Python object itself.
	   A stand-in written in JavaScript gets translated call by call. */
	const queueIn = (queue) =>
		queue.__py || {
			enqueue: (kind, data) => queue.enqueue(kind, plain(data)),
			take: () => {
				const job = queue.take();
				return job ? toPy(jobIn(job)) : undefined;
			},
			ack: (id) => queue.ack(id),
			fail: (id) => queue.fail(id),
			waiting: () => toPy(queue.waiting().map(jobIn)),
			dead: () => toPy(queue.dead().map(jobIn)),
		};

	const mailerIn = (mailer) =>
		bridge.Mailer((done, failed, to, key) => {
			const options = key === undefined ? undefined : { key: plain(key) };
			report(done, failed, () => mailer.send(to, options));
		});

	const loaderIn = (loader) =>
		bridge.later((done, failed, key) =>
			report(done, failed, () => loader(key)),
		);

	const senderIn = (send) =>
		bridge.later((done, failed, name, request) => {
			const given = plain(request);
			report(done, failed, () => send(name, given));
		});

	const limiterIn = (limiter) =>
		limiter.__py || {
			allow: (key) =>
				toPy(rekey(limiter.allow(key), { retryAfter: "retry_after" })),
			sweep: () => limiter.sweep(),
			size: () => limiter.size(),
		};

	const balancerIn = (balancer) =>
		balancer.__py || {
			pick: (skip) => balancer.pick(plain(skip)) ?? undefined,
			set_health: (name, up) => balancer.setHealth(name, up),
			report: (name, ok) => balancer.report(name, ok),
			healthy: () => toPy(balancer.healthy()),
			start: (name) => balancer.start(name),
			done: (name) => balancer.done(name),
			active: (name) => balancer.active(name),
		};

	/* ---------- One table per lab: JavaScript name, Python name, shape ---------- */

	const LABS = {
		http: {
			parseRequestLine: [
				"parse_request_line",
				(fn) => (line) => orNull(plain(call(fn, [line]))),
			],
			parseHeaders: [
				"parse_headers",
				(fn) => (lines) => orNull(plain(call(fn, [toPy(lines)]))),
			],
			readRequest: [
				"read_request",
				(fn) => (buffer) => orNull(plain(call(fn, [bridge.to_bytes(buffer)]))),
			],
			writeResponse: [
				"write_response",
				(fn) => (status, headers, body) =>
					plain(call(fn, [status, toPy(headers), body])),
			],
			handle: ["handle", (fn) => (request) => plain(call(fn, [toPy(request)]))],
		},
		kv: {
			createStore: [
				"create_store",
				(fn) => (disk) =>
					object(call(fn, [diskIn(disk)]), {
						get: ["get"],
						set: ["set"],
						del: ["delete"],
						compact: ["compact"],
					}),
			],
		},
		queue: {
			createQueue: [
				"create_queue",
				(fn) => (clock) =>
					object(call(fn, [clock]), {
						enqueue: [
							"enqueue",
							(f) => (kind, data) => plain(call(f, [kind, toPy(data)])),
						],
						take: [
							"take",
							(f) => () => {
								const job = plain(call(f));
								return job === undefined ? null : jobOut(job);
							},
						],
						ack: ["ack"],
						fail: ["fail"],
						waiting: ["waiting", (f) => () => jobsOut(plain(call(f)))],
						dead: ["dead", (f) => () => jobsOut(plain(call(f)))],
					}),
			],
			signup: [
				"signup",
				(fn) => (queue, user) => {
					const reply = call(fn, [queueIn(queue), user]);
					/* An async signup hands back a coroutine, which the check rejects. */
					if (isProxy(reply) && reply.type === "coroutine")
						return { then() {} };
					return rekey(plain(reply), { job_id: "jobId" });
				},
			],
			runOnce: [
				"run_once",
				(fn) => (queue, mailer) => run(fn, [queueIn(queue), mailerIn(mailer)]),
			],
		},
		rate: {
			createLimiter: [
				"create_limiter",
				(fn) =>
					({ capacity, perSecond }, clock) =>
						object(call(fn, [capacity, perSecond, clock]), {
							allow: [
								"allow",
								(f) => (key) =>
									rekey(plain(call(f, [key])), { retry_after: "retryAfter" }),
							],
							sweep: ["sweep"],
							size: ["size"],
						}),
			],
			respond: [
				"respond",
				(fn) => (limiter, key) => plain(call(fn, [limiterIn(limiter), key])),
			],
		},
		cache: {
			createCache: [
				"create_cache",
				(fn) =>
					({ capacity, ttlMs }, clock) =>
						object(call(fn, [capacity, ttlMs, clock]), {
							get: ["get"],
							set: [
								"set",
								(f) => (key, value) => plain(call(f, [key, toPy(value)])),
							],
							delete: ["delete"],
							keys: ["keys"],
							getOrLoad: [
								"get_or_load",
								(f) => (key, loader) => run(f, [key, loaderIn(loader)]),
							],
						}),
			],
		},
		balancer: {
			createBalancer: [
				"create_balancer",
				(fn) => (names) =>
					object(call(fn, [toPy(names)]), {
						pick: [
							"pick",
							(f) => (skip) =>
								orNull(plain(call(f, skip === undefined ? [] : [toPy(skip)]))),
						],
						setHealth: ["set_health"],
						report: ["report"],
						healthy: ["healthy"],
						start: ["start"],
						done: ["done"],
						active: ["active"],
					}),
			],
			forward: [
				"forward",
				(fn) => (balancer, request, send) =>
					run(fn, [balancerIn(balancer), toPy(request), senderIn(send)]),
			],
		},
	};

	/* Runs the learner's file fresh and returns it with the JavaScript names. */
	Bench.loaders.py = (item, code, sink) => {
		logger = sink;
		const table = Object.entries(LABS[item.id]);
		const found = call(bridge.load_code, [
			code,
			toPy(table.map(([, [pyName]]) => pyName)),
		]);
		const module = {};
		table.forEach(([name, [, wrap]], index) => {
			const fn = found.get(index);
			if (fn) module[name] = wrap(fn);
		});
		return module;
	};

	Bench.pythonRuntime = {
		start(instance, bridgeSource) {
			pyodide = instance;
			pyodide.FS.writeFile("bench_bridge.py", bridgeSource);
			bridge = pyodide.pyimport("bench_bridge");
			const print = { batched: (line) => logger && logger.log(line) };
			pyodide.setStdout(print);
			pyodide.setStderr(print);
		},
		/* After a crash inside the interpreter, every later call fails too. */
		alive() {
			try {
				pyodide.runPython("0");
				return true;
			} catch {
				return false;
			}
		},
	};
})(globalThis);
