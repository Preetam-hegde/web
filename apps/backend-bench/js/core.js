"use strict";

/* Shared by the page and the worker (and by plain Node when checking labs):
   the lab registry, loading the learner's code, the test runner and the simulator host. */
(function (root) {
	const Bench = root.Bench || (root.Bench = {});
	const labs = [];

	const encode = (text) => new TextEncoder().encode(text);
	const decode = (bytes) => new TextDecoder().decode(bytes);

	const esc = (value) =>
		String(value).replace(
			/[&<>"']/g,
			(c) =>
				({
					"&": "&amp;",
					"<": "&lt;",
					">": "&gt;",
					'"': "&quot;",
					"'": "&#39;",
				})[c],
		);

	function lab(definition) {
		labs.push(definition);
		labs.sort((a, b) => a.number - b.number);
	}

	const find = (id) => labs.find((item) => item.id === id);

	/* ---------- Loading learner code ---------- */

	function load(code, names, logger) {
		const exported = names
			.map((n) => `${n}: typeof ${n} === 'function' ? ${n} : undefined`)
			.join(", ");
		const body = `const { encode, decode } = helpers; return (function () { 'use strict';\n${code}\n;return { ${exported} }; })();`;
		const factory = new Function("console", "helpers", body);
		return factory(logger || console, { encode, decode });
	}

	/* How to run the learner's file, per language. The Python worker adds its own. */
	const loaders = {
		js: (item, code, logger) => load(code, item.exports, logger),
	};

	const FRAME = /(?:<anonymous>|Function):(\d+):\d+/;
	let lineOffset = null;

	/* Engines number lines inside `new Function` differently, so measure once. */
	function errorLine(error) {
		if (lineOffset === null) {
			lineOffset = false;
			try {
				load('function probe() { throw new Error("probe"); }', [
					"probe",
				]).probe();
			} catch (probe) {
				const found = FRAME.exec(probe.stack || "");
				if (found) lineOffset = Number(found[1]) - 1;
			}
		}
		const found = FRAME.exec((error && error.stack) || "");
		if (lineOffset === false || !found) return null;
		const line = Number(found[1]) - lineOffset;
		return line > 0 ? line : null;
	}

	/* ---------- Assertions ---------- */

	class Failure extends Error {}

	/* A value written the way Python would write it. */
	function asPython(value) {
		if (value === undefined || value === null) return "None";
		if (value === true) return "True";
		if (value === false) return "False";
		if (typeof value === "string") return JSON.stringify(value);
		if (typeof value === "function") return "a function";
		if (value instanceof Uint8Array)
			return `bytes ${JSON.stringify(decode(value))}`;
		if (Array.isArray(value)) return `[${value.map(asPython).join(", ")}]`;
		if (typeof value.then === "function") return "a coroutine";
		if (typeof value === "object")
			return `{${Object.entries(value)
				.filter(([key]) => key !== "__py")
				.map(([key, item]) => `${JSON.stringify(key)}: ${asPython(item)}`)
				.join(", ")}}`;
		return String(value);
	}

	const clip = (text) => (text.length > 140 ? `${text.slice(0, 139)}…` : text);

	function show(value) {
		if (Bench.language === "py") return clip(asPython(value));
		if (value === undefined) return "undefined";
		if (typeof value === "function") return "a function";
		if (value instanceof Uint8Array)
			return `bytes ${JSON.stringify(decode(value))}`;
		if (value && typeof value.then === "function") return "a promise";
		let text;
		try {
			text = JSON.stringify(value);
		} catch {
			text = String(value);
		}
		return clip(String(text));
	}

	function same(a, b) {
		if (Object.is(a, b)) return true;
		if (
			typeof a !== "object" ||
			typeof b !== "object" ||
			a === null ||
			b === null
		)
			return false;
		if (Array.isArray(a) !== Array.isArray(b)) return false;
		const keys = Object.keys(a);
		return (
			keys.length === Object.keys(b).length &&
			keys.every(
				(k) => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]),
			)
		);
	}

	const assert = {
		ok(value, message) {
			if (!value) throw new Failure(message);
		},
		equal(actual, expected, what) {
			if (!same(actual, expected))
				throw new Failure(
					`${what}: expected ${show(expected)}, got ${show(actual)}`,
				);
		},
		throws(fn, message) {
			try {
				fn();
			} catch (error) {
				return error;
			}
			throw new Failure(message);
		},
		async rejects(promise, message) {
			try {
				await promise;
			} catch (error) {
				return error;
			}
			throw new Failure(message);
		},
		/* Lets pending promise callbacks run. */
		tick() {
			return new Promise((resolve) => setTimeout(resolve, 0));
		},
	};

	function describe(error) {
		if (error instanceof Failure) return error.message;
		/* A Python error arrives already worded, with its line number. */
		if (error && error.learner) return error.message;
		if (!error || !error.message) return `Your code threw ${show(error)}`;
		const line = errorLine(error);
		const text = `${error.name || "Error"}: ${error.message}`;
		return line ? `${text} (line ${line} of your code)` : text;
	}

	function makeLogger(sink) {
		const write = (...args) => {
			const list = sink();
			if (list.length < 100)
				list.push(
					args.map((a) => (typeof a === "string" ? a : show(a))).join(" "),
				);
		};
		return {
			log: write,
			info: write,
			warn: write,
			error: write,
			debug: write,
			table: write,
		};
	}

	function limit(promise, ms) {
		let timer;
		const late = new Promise((resolve, reject) => {
			timer = setTimeout(
				() =>
					reject(
						new Failure(
							"This check never finished. A promise your code returned never settled.",
						),
					),
				ms,
			);
		});
		return Promise.race([promise, late]).finally(() => clearTimeout(timer));
	}

	/* ---------- Test runner ---------- */

	async function runTests(id, code, language = "js") {
		const item = find(id);
		const logs = [];
		const logger = makeLogger(() => logs);
		Bench.language = language;
		const open = () => loaders[language](item, code, logger);
		try {
			open();
		} catch (error) {
			return {
				fatal: describe(error),
				syntax: error instanceof SyntaxError || Boolean(error.syntax),
				line: error.line || undefined,
				logs,
				steps: [],
			};
		}
		const steps = [];
		for (const step of item.steps) {
			const results = [];
			for (const test of step.tests) {
				try {
					/* A fresh copy of the code for every check, so state never leaks between them. */
					const mod = open();
					for (const name of step.needs)
						assert.ok(
							typeof mod[name] === "function",
							`Define a function called ${name}.`,
						);
					await limit(
						Promise.resolve().then(() => test.run(mod, assert)),
						600,
					);
					results.push({ name: test.name, pass: true });
				} catch (error) {
					results.push({
						name: test.name,
						pass: false,
						message: describe(error),
					});
				}
			}
			steps.push({ id: step.id, pass: results.every((r) => r.pass), results });
		}
		return { steps, logs };
	}

	/* ---------- Simulator host ---------- */

	const sessions = new Map();

	async function simulate(id, code, action, payload, language = "js") {
		const item = find(id);
		let session = sessions.get(id);
		const logs = [];
		Bench.language = language;
		try {
			if (!session || session.code !== code || action === "reset") {
				session = { code, sink: logs };
				const mod = loaders[language](
					item,
					code,
					makeLogger(() => session.sink),
				);
				const missing = item.exports.filter(
					(name) => typeof mod[name] !== "function",
				);
				if (missing.length)
					return {
						error: `The simulator needs these functions first: ${missing.join(", ")}.`,
						logs,
					};
				session.state = item.sim.create(mod);
				sessions.set(id, session);
			}
			session.sink = logs;
			let error = null;
			if (action !== "reset" && action !== "init") {
				try {
					await limit(
						Promise.resolve(
							item.sim.actions[action](session.state, payload || {}),
						),
						1500,
					);
				} catch (thrown) {
					error = describe(thrown);
				}
			}
			await assert.tick();
			return { view: item.sim.view(session.state), error, logs };
		} catch (thrown) {
			sessions.delete(id);
			return { error: describe(thrown), logs };
		}
	}

	/* ---------- Building the file the learner runs in Node ---------- */

	/* The body of a function as source text, with its indentation removed. */
	function sourceOf(fn) {
		const lines = fn.toString().split("\n").slice(1, -1);
		const indents = lines
			.filter((l) => l.trim())
			.map((l) => l.match(/^\t*/)[0].length);
		const cut = indents.length ? Math.min(...indents) : 0;
		return lines.map((l) => l.slice(cut)).join("\n");
	}

	function nodeFile({ name, about, code, harness }) {
		return `// ${name}: ${about}
// Run it with: node ${name}
'use strict';

const encode = (text) => new TextEncoder().encode(text);
const decode = (bytes) => new TextDecoder().decode(bytes);

/* ---------- your code ---------- */

${code.trim()}

/* ---------- the real world ---------- */

${sourceOf(harness)}
`;
	}

	Object.assign(Bench, {
		labs,
		lab,
		find,
		load,
		loaders,
		language: "js",
		runTests,
		simulate,
		encode,
		decode,
		esc,
		show,
		nodeFile,
	});
})(globalThis);
