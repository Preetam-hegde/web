"use strict";

(function () {
	const { esc, labs } = Bench;
	const version = new URL(document.currentScript.src).search;
	const view = document.getElementById("view");
	const picker = document.getElementById("lab-pick");
	const languagePick = document.getElementById("lang-pick");
	const tabs = document.getElementById("tabs");
	const status = document.getElementById("progress");

	const STAGES = [
		["read", "Read"],
		["build", "Build"],
		["run", "Run"],
		["ship", "Ship"],
	];
	const WORDS = [
		"no",
		"one",
		"two",
		"three",
		"four",
		"five",
		"six",
		"seven",
		"eight",
		"nine",
	];
	const CHECK =
		'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
	const CROSS =
		'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';

	/* ---------- Saved work (this browser only) ---------- */

	const KEY = "backend-bench.v1";
	const saved = { code: {}, passed: {}, answers: {}, language: "js" };
	try {
		Object.assign(saved, JSON.parse(localStorage.getItem(KEY) || "{}"));
	} catch {
		/* Private windows may refuse storage. The labs still work. */
	}

	function persist() {
		try {
			localStorage.setItem(KEY, JSON.stringify(saved));
		} catch {
			/* See above. */
		}
	}

	const inPython = () => saved.language === "py";
	/* Code and progress are kept apart for each language. */
	const keyOf = (lab) => lab.key || (inPython() ? `${lab.id}:py` : lab.id);
	const codeFor = (lab) => saved.code[keyOf(lab)] ?? lab.starter;
	const passedFor = (lab) =>
		(saved.passed[keyOf(lab)] || []).filter((id) =>
			lab.steps.some((s) => s.id === id),
		);
	const complete = (lab) => passedFor(lab).length === lab.steps.length;
	/* Check names and messages are written for JavaScript. */
	const worded = (lab) =>
		lab.language === "py" ? Bench.py.say : (text) => text;

	/* Which code the Run and Ship stages use, chosen per lab for this visit. */
	const chosen = {};
	const sourceFor = (lab) =>
		chosen[keyOf(lab)] || (complete(lab) ? "mine" : "reference");

	/* ---------- Talking to the worker ---------- */

	function makeRunner(script, options) {
		let worker = null;
		let counter = 0;
		const waiting = new Map();
		const runner = { onStop() {} };

		function settle(id, data) {
			const job = waiting.get(id);
			if (!job) return;
			waiting.delete(id);
			clearTimeout(job.timer);
			job.resolve(data);
		}

		function stop(data) {
			if (worker) worker.terminate();
			worker = null;
			runner.onStop();
			[...waiting.keys()].forEach((id) => settle(id, data));
		}

		function spawn() {
			let ready = false;
			worker = new Worker(`${script}${version}`, options);
			worker.onmessage = ({ data }) => {
				if (data.ready) ready = true;
				else settle(data.id, data);
			};
			worker.onerror = (event) => {
				event.preventDefault();
				if (!ready) stop({ failed: true });
			};
		}

		runner.send = (message, timeout) =>
			new Promise((resolve) => {
				if (!worker) spawn();
				const id = ++counter;
				const timer = setTimeout(() => stop({ timeout: true }), timeout);
				waiting.set(id, { resolve, timer });
				worker.postMessage({ ...message, id });
			});
		runner.stop = () => stop({ failed: true });
		return runner;
	}

	const tester = makeRunner("js/runtime.js");
	const simulator = makeRunner("js/runtime.js");
	/* One Python worker does both jobs, because each copy takes seconds to start. */
	const python = makeRunner("js/py-runtime.js", { type: "module" });
	let pythonBoot = null;
	let pythonUp = false;
	python.onStop = () => {
		pythonBoot = null;
		pythonUp = false;
	};

	/* Loading is timed apart from the learner's code, which gets far less time. */
	function bootPython() {
		if (!pythonBoot)
			pythonBoot = python.send({ type: "boot" }, 90000).then((reply) => {
				if (reply.booted) pythonUp = true;
				else pythonBoot = null;
				return reply;
			});
		return pythonBoot;
	}

	async function execute(lab, message) {
		const test = message.type === "test";
		if (lab.language !== "py")
			return (test ? tester : simulator).send(message, test ? 8000 : 5000);
		const boot = await bootPython();
		if (!boot.booted) return { noPython: true };
		const reply = await python.send(message, test ? 12000 : 6000);
		if (reply.crashed) python.stop();
		return reply;
	}

	const trouble = (reply) =>
		reply.timeout
			? "Your code ran for too long and was stopped. Look for a loop that never ends."
			: reply.noPython
				? "Python could not load. It comes from cdn.jsdelivr.net, so check your connection and try again."
				: reply.failed
					? "The code runner could not start. Serve this folder over HTTP and reload the page."
					: null;

	/* ---------- Pieces used by several screens ---------- */

	const helpers = {
		esc,
		chip: (text, tone) => `<span class="chip chip-${tone}">${esc(text)}</span>`,
		empty: (text) => `<p class="empty">${text}</p>`,
		facts: (pairs) =>
			`<dl class="facts">${pairs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`,
		code: (text, tone) =>
			`<pre class="output-code${tone ? ` output-code-${tone}` : ""}"><code>${esc(text)}</code></pre>`,
		wire: (text, label) => {
			const marked = esc(text).replace(/\r\n|\r|\n/g, (m) =>
				m === "\r\n"
					? "<b>\\r\\n</b>\n"
					: m === "\n"
						? "<b>\\n</b>\n"
						: "<b>\\r</b>",
			);
			return `<pre class="wire" aria-label="${esc(label)}"><code>${marked}</code></pre>`;
		},
		log: (entries, empty = "Nothing yet.") =>
			entries.length
				? `<ol class="log">${[...entries]
						.reverse()
						.map((e) => `<li class="log-${e.tone}">${esc(e.text)}</li>`)
						.join("")}</ol>`
				: `<p class="empty">${empty}</p>`,
	};

	const sourcePicker = (lab) => {
		const current = sourceFor(lab);
		const option = (value, label) =>
			`<input type="radio" name="source" id="source-${value}" value="${value}"${current === value ? " checked" : ""}><label for="source-${value}">${label}</label>`;
		return `<fieldset class="segmented"><legend>Code in use</legend>${option("mine", "Mine")}${option("reference", "Reference")}</fieldset>`;
	};

	async function copy(button, text) {
		const label = button.textContent;
		try {
			await navigator.clipboard.writeText(text);
			button.textContent = "Copied";
		} catch {
			button.textContent = "Select and copy";
		}
		setTimeout(() => {
			button.textContent = label;
		}, 1600);
	}

	/* Asks in place before something is thrown away. */
	function confirmInline(host, question, yes, action) {
		host.innerHTML = `<p>${question}</p><div class="button-row"><button type="button" class="btn btn-small" data-yes>${yes}</button><button type="button" class="btn btn-small" data-no>Cancel</button></div>`;
		host.hidden = false;
		host.querySelector("[data-yes]").addEventListener("click", () => {
			host.hidden = true;
			action();
		});
		host.querySelector("[data-no]").addEventListener("click", () => {
			host.hidden = true;
		});
		host.querySelector("[data-no]").focus();
	}

	/* ---------- Home ---------- */

	function showHome() {
		const next = labs.find((lab) => !complete(lab)) || labs[0];
		const started = labs.some((lab) => passedFor(lab).length);
		const row = (lab) => {
			const done = passedFor(lab).length;
			const state =
				done === lab.steps.length
					? "All steps pass"
					: done
						? `${done} of ${lab.steps.length} steps pass`
						: `${lab.steps.length} steps`;
			return `
<li class="trail-row${done === lab.steps.length ? " is-done" : ""}">
	<span class="trail-number">${done === lab.steps.length ? CHECK : lab.number}</span>
	<a class="trail-link" href="#/lab/${lab.id}/read">${esc(lab.title)}</a>
	<p class="trail-summary">${esc(lab.summary)}</p>
	<span class="trail-state">${state}</span>
</li>`;
		};
		const group = (title, list) =>
			list.length
				? `<h2>${title}</h2><ol class="trail">${list.map(row).join("")}</ol>`
				: "";

		view.innerHTML = `
<div class="home container">
	<section class="home-top">
		<div class="home-intro">
			<h1>Build the backend yourself</h1>
			<p class="lead">Write each part, break it, then run it in ${inPython() ? "Python" : "Node"}.</p>
			<a class="btn btn-primary" href="#/lab/${next.id}/${started ? "build" : "read"}">${started ? `Continue lab ${next.number}` : "Start lab 1"}</a>
		</div>
		<section class="panel demo" aria-labelledby="demo-title">
			<header class="panel-head"><h2 id="demo-title">What your server receives</h2></header>
			<div class="panel-body">
				<div class="demo-fields">
					<label class="field">Request line<input class="input input-code" id="demo-line" value="GET / HTTP/1.1" autocomplete="off" spellcheck="false"></label>
					<label class="field">Host header<input class="input input-code" id="demo-host" value="localhost:8080" autocomplete="off" spellcheck="false"></label>
				</div>
				<div id="demo-out" aria-live="polite"></div>
			</div>
		</section>
	</section>
	<section class="home-labs">
		${group(
			"Three to start with",
			labs.filter((l) => l.number <= 3),
		)}
		${group(
			"Then protect and scale it",
			labs.filter((l) => l.number > 3),
		)}
	</section>
	<footer class="foot">
		<p>Your code and progress stay in this browser. <a href="../../index.html">More projects by Preetam Hegde</a></p>
		<button type="button" class="btn btn-small" id="reset-all">Reset progress</button>
		<div id="reset-ask" class="ask" hidden></div>
	</footer>
</div>`;

		const parser = Bench.load(
			Bench.find("http").solution,
			Bench.find("http").exports,
		);
		const line = view.querySelector("#demo-line");
		const host = view.querySelector("#demo-host");
		const out = view.querySelector("#demo-out");
		function demo() {
			const text = `${line.value}\r\nHost: ${host.value}\r\n\r\n`;
			const request = parser.readRequest(Bench.encode(text));
			out.innerHTML =
				helpers.wire(text, "Raw request bytes") +
				(request && !request.error
					? helpers.facts([
							["Method", request.method],
							["Path", request.path],
							["Version", request.version],
							["Host", request.headers.host],
						])
					: '<p class="verdict-bad">400 Bad Request: the server cannot read this.</p>');
		}
		line.addEventListener("input", demo);
		host.addEventListener("input", demo);
		demo();

		view.querySelector("#reset-all").addEventListener("click", () => {
			confirmInline(
				view.querySelector("#reset-ask"),
				"Delete all your code and progress in this browser?",
				"Delete it",
				() => {
					saved.code = {};
					saved.passed = {};
					saved.answers = {};
					Object.keys(chosen).forEach((k) => delete chosen[k]);
					persist();
					route();
				},
			);
		});
	}

	/* ---------- Read ---------- */

	function showRead(lab) {
		const done = passedFor(lab);
		const checks = lab.read.checks
			.map((check, i) => {
				const picked = saved.answers[`${lab.id}.${i}`];
				const options = check.options
					.map(
						(option, j) =>
							`<label class="choice"><input type="radio" name="check-${i}" value="${j}"${picked === j ? " checked" : ""}> <span>${esc(option)}</span></label>`,
					)
					.join("");
				return `<li><fieldset data-check="${i}"><legend>${esc(check.q)}</legend>${options}<p class="verdict" aria-live="polite"></p></fieldset></li>`;
			})
			.join("");

		view.innerHTML = `
<div class="read container">
	<article class="prose">
		<h1>${esc(lab.title)}</h1>
		${lab.read.intro}
		<figure class="figure">
			<div class="diagram-scroll" tabindex="0" role="group" aria-label="Diagram">${lab.language === "py" ? Bench.py.rename(Bench.diagrams[lab.id]) : Bench.diagrams[lab.id]}</div>
			<figcaption>${esc(lab.read.caption)}</figcaption>
		</figure>
		${lab.read.body}
		<h2>Check yourself</h2>
		<ol class="checks">${checks}</ol>
		<a class="btn btn-primary" href="#/lab/${lab.id}/build">Open the editor</a>
	</article>
	<aside class="outline" aria-labelledby="outline-title">
		<h2 id="outline-title">What you will build</h2>
		<ol>${lab.steps.map((s) => `<li class="${done.includes(s.id) ? "is-done" : ""}">${esc(s.title)}${done.includes(s.id) ? '<span class="visually-hidden">, passed</span>' : ""}</li>`).join("")}</ol>
	</aside>
</div>`;

		const grade = (fieldset) => {
			const i = Number(fieldset.dataset.check);
			const picked = saved.answers[`${lab.id}.${i}`];
			if (picked === undefined) return;
			const check = lab.read.checks[i];
			const right = picked === check.answer;
			const verdict = fieldset.querySelector(".verdict");
			verdict.className = `verdict ${right ? "verdict-ok" : "verdict-bad"}`;
			verdict.textContent = right
				? `Right. ${check.why}`
				: "Not quite. Try another answer.";
		};
		view.querySelectorAll("fieldset[data-check]").forEach((fieldset) => {
			grade(fieldset);
			fieldset.addEventListener("change", (event) => {
				saved.answers[`${lab.id}.${fieldset.dataset.check}`] = Number(
					event.target.value,
				);
				persist();
				grade(fieldset);
			});
		});
	}

	/* ---------- Build ---------- */

	function showBuild(lab) {
		const say = worded(lab);
		const results = new Map();
		const hintsShown = new Map();
		let open = (
			lab.steps.find((s) => !passedFor(lab).includes(s.id)) || lab.steps[0]
		).id;
		let running = false;

		view.innerHTML = `
<div class="build">
	<section class="steps" aria-labelledby="build-title">
		<h1 id="build-title">${esc(lab.title)}</h1>
		<ol class="step-list" id="step-list"></ol>
	</section>
	<section class="workbench" aria-label="Editor">
		<div class="toolbar">
			<span class="filename">${esc(lab.file)}</span>
			<button type="button" class="btn btn-primary" id="run">Run checks</button>
			<button type="button" class="btn" id="solution-toggle" aria-expanded="false">Show solution</button>
			<button type="button" class="btn" id="reset">Reset code</button>
		</div>
		<div id="ask" class="ask" hidden></div>
		<div id="editor"></div>
		<p class="note editor-note">Ctrl or ⌘ with Enter runs the checks. Press Esc, then Tab, to leave the editor.</p>
		<div class="output" id="output" aria-live="polite"><p class="empty">Run the checks to see what passes.</p></div>
		<div class="solution" id="solution" hidden>
			<div class="toolbar"><h2>Reference solution</h2><button type="button" class="btn" id="use-solution">Put it in the editor</button></div>
			<pre class="source" tabindex="0"><code>${Bench.editor.highlight(lab.solution, lab.language)}</code></pre>
		</div>
	</section>
</div>`;

		const list = view.querySelector("#step-list");
		const output = view.querySelector("#output");
		const runButton = view.querySelector("#run");
		const ask = view.querySelector("#ask");
		const editor = Bench.editor.create(view.querySelector("#editor"), {
			value: codeFor(lab),
			label: `Your code, ${lab.file}`,
			language: lab.language,
			onChange(code) {
				saved.code[keyOf(lab)] = code;
				persist();
			},
			onRun: run,
		});

		function drawSteps() {
			const passed = passedFor(lab);
			list.innerHTML = lab.steps
				.map((step, index) => {
					const checks = results.get(step.id);
					const pass = passed.includes(step.id);
					const isOpen = open === step.id;
					const state = pass
						? "Passed"
						: checks
							? `${checks.filter((c) => c.pass).length} of ${checks.length} pass`
							: "Not passed yet";
					const shown = hintsShown.get(step.id) || 0;
					const hints = step.hints
						.slice(0, shown)
						.map((h) => `<p class="hint">${h}</p>`)
						.join("");
					const items = step.tests
						.map((test, i) => {
							/* A step passed on an earlier visit shows ticks without a new run. */
							const result = checks ? checks[i] : pass ? { pass: true } : null;
							const mark = !result
								? '<span class="check-mark"></span>'
								: `<span class="check-mark">${result.pass ? CHECK : CROSS}</span>`;
							const word = !result
								? ""
								: result.pass
									? '<span class="visually-hidden">Passed: </span>'
									: '<span class="visually-hidden">Failed: </span>';
							return `<li class="${result ? (result.pass ? "is-pass" : "is-fail") : ""}">${mark}<span>${word}${esc(test.name)}${result && !result.pass ? `<span class="check-why">${esc(say(result.message))}</span>` : ""}</span></li>`;
						})
						.join("");
					return `
<li class="step${pass ? " is-pass" : ""}${isOpen ? " is-open" : ""}">
	<button type="button" class="step-head" data-step="${step.id}" aria-expanded="${isOpen}">
		<span class="step-number">${pass ? CHECK : index + 1}</span>
		<span class="step-title">${esc(step.title)}</span>
		<span class="step-state">${state}</span>
	</button>
	<div class="step-body"${isOpen ? "" : " hidden"}>
		${step.brief}
		<ul class="check-list">${items}</ul>
		${hints}
		${shown < step.hints.length ? `<button type="button" class="btn btn-small" data-hint="${step.id}">${shown ? "Another hint" : "Show a hint"}</button>` : ""}
	</div>
</li>`;
				})
				.join("");
		}

		list.addEventListener("click", (event) => {
			const head = event.target.closest("[data-step]");
			const hint = event.target.closest("[data-hint]");
			if (head) {
				open = open === head.dataset.step ? null : head.dataset.step;
				drawSteps();
				list.querySelector(`[data-step="${head.dataset.step}"]`).focus();
			} else if (hint) {
				const id = hint.dataset.hint;
				hintsShown.set(id, (hintsShown.get(id) || 0) + 1);
				drawSteps();
				(
					list.querySelector(`[data-hint="${id}"]`) ||
					list.querySelector(`[data-step="${id}"]`)
				).focus();
			}
		});

		const logBlock = (logs) =>
			logs && logs.length
				? `<h2>${lab.language === "py" ? "Printed by your code" : "console.log"}</h2>${helpers.code(logs.join("\n"))}`
				: "";

		async function run() {
			if (running) return;
			running = true;
			runButton.disabled = true;
			runButton.setAttribute("aria-busy", "true");
			if (lab.language === "py" && !pythonUp) {
				runButton.textContent = "Loading Python…";
				output.innerHTML =
					'<p class="empty">Python is loading. The first time it downloads about 6 MB.</p>';
				await bootPython();
			}
			runButton.textContent = "Running…";
			const reply = await execute(lab, {
				type: "test",
				labId: lab.id,
				code: editor.get(),
			});
			running = false;
			if (!list.isConnected) return; // the learner moved to another screen
			runButton.disabled = false;
			runButton.removeAttribute("aria-busy");
			runButton.textContent = "Run checks";

			const problem = trouble(reply) || reply.fatal;
			if (problem) {
				results.clear();
				saved.passed[keyOf(lab)] = [];
				persist();
				const jump = reply.line
					? `<button type="button" class="btn btn-small" data-line="${reply.line}">Go to line ${reply.line}</button>`
					: "";
				output.innerHTML = `<div class="problem" role="alert"><p>${esc(say(problem))}</p>${jump}</div>${logBlock(reply.logs)}`;
			} else {
				reply.steps.forEach((s) => results.set(s.id, s.results));
				const passed = reply.steps.filter((s) => s.pass).map((s) => s.id);
				saved.passed[keyOf(lab)] = passed;
				persist();
				const count = passed.length;
				const failing = lab.steps.find((s) => !passed.includes(s.id));
				open = failing ? failing.id : null;
				const total = lab.steps.length;
				output.innerHTML =
					(count === total
						? `<div class="success"><p>All ${WORDS[total] || total} steps pass. Now break it, then run it on a real machine.</p><div class="button-row"><a class="btn" href="#/lab/${lab.id}/run">Run and break it</a><a class="btn" href="#/lab/${lab.id}/ship">Ship it</a></div></div>`
						: `<p class="summary">${count} of ${total} steps pass. Next: ${esc(failing.title)}.</p>`) +
					logBlock(reply.logs);
				if (count === total) delete chosen[keyOf(lab)];
			}
			drawSteps();
			drawStatus(lab);
		}

		output.addEventListener("click", (event) => {
			const jump = event.target.closest("[data-line]");
			if (jump) editor.goToLine(Number(jump.dataset.line));
		});
		runButton.addEventListener("click", run);
		view.querySelector("#reset").addEventListener("click", () => {
			confirmInline(
				ask,
				"Replace your code with the starting file? Your changes will be lost.",
				"Replace my code",
				() => {
					editor.set(lab.starter);
					delete saved.code[keyOf(lab)];
					saved.passed[keyOf(lab)] = [];
					persist();
					results.clear();
					open = lab.steps[0].id;
					output.innerHTML =
						'<p class="empty">Run the checks to see what passes.</p>';
					drawSteps();
					drawStatus(lab);
				},
			);
		});
		const solution = view.querySelector("#solution");
		const toggle = view.querySelector("#solution-toggle");
		toggle.addEventListener("click", () => {
			solution.hidden = !solution.hidden;
			toggle.setAttribute("aria-expanded", String(!solution.hidden));
			toggle.textContent = solution.hidden ? "Show solution" : "Hide solution";
			if (!solution.hidden) solution.scrollIntoView({ block: "nearest" });
		});
		view.querySelector("#use-solution").addEventListener("click", () => {
			confirmInline(
				ask,
				"Replace your code with the reference solution?",
				"Replace my code",
				() => {
					editor.set(lab.solution);
					solution.hidden = true;
					toggle.setAttribute("aria-expanded", "false");
					toggle.textContent = "Show solution";
					run();
				},
			);
			ask.scrollIntoView({ block: "nearest" });
		});

		drawSteps();
	}

	/* ---------- Run ---------- */

	function showRun(lab) {
		const say = worded(lab);
		const wait =
			lab.language === "py" && !pythonUp
				? '<p class="note">Python is loading. The first time it downloads about 6 MB.</p>'
				: "";
		view.innerHTML = `
<div class="run container">
	<header class="screen-head">
		<div>
			<h1>Run and break it</h1>
			<p>${esc(lab.sim.intro)}</p>
		</div>
		<div class="screen-actions">${sourcePicker(lab)}<button type="button" class="btn" id="start-over">Start over</button></div>
	</header>
	<div id="sim-problem" class="problem" role="alert" hidden></div>
	<div id="sim-host">${wait}<div class="skeleton" aria-label="Loading the simulator"></div></div>
</div>`;

		const host = view.querySelector("#sim-host");
		const problem = view.querySelector("#sim-problem");
		let queue = Promise.resolve();

		const payloadFrom = (trigger) => {
			const payload = {};
			host
				.querySelectorAll("input[name], select[name], textarea[name]")
				.forEach((field) => {
					payload[field.name] =
						field.type === "checkbox" ? field.checked : field.value;
				});
			if (trigger) Object.assign(payload, trigger.dataset);
			return payload;
		};

		const selectorFor = (element) => {
			if (!element || !host.contains(element)) return null;
			if (element.name) return `[name="${element.name}"]`;
			if (!element.dataset.act) return null;
			return Object.entries(element.dataset)
				.map(
					([k, v]) =>
						`[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(v)}"]`,
				)
				.join("");
		};

		function send(action, payload) {
			queue = queue
				.then(async () => {
					if (!host.isConnected) return;
					const source = sourceFor(lab);
					const code = source === "mine" ? codeFor(lab) : lab.solution;
					const reply = await execute(lab, {
						type: "sim",
						labId: lab.id,
						code,
						action,
						payload,
					});
					if (!host.isConnected) return;
					const message = trouble(reply) || reply.error || reply.fatal;
					problem.hidden = !message;
					if (message) {
						problem.innerHTML = `<p>${esc(say(message))}</p>${source === "mine" ? "<p>Fix it in the Build stage, or switch to the reference code to see how it should behave.</p>" : ""}`;
					}
					if (reply.view) {
						const focus = selectorFor(document.activeElement);
						host.innerHTML = lab.panel(reply.view, helpers);
						if (focus)
							host.querySelector(focus)?.focus({ preventScroll: true });
					} else if (!host.querySelector(".sim")) {
						host.innerHTML =
							'<p class="empty">The simulator will appear once the code loads.</p>';
					}
				})
				.catch(() => {
					/* Odd values from half-written code must not jam later clicks. */
					problem.hidden = false;
					problem.innerHTML =
						"<p>The simulator could not draw what your code returned. Press Start over, or switch to the reference code.</p>";
				});
		}

		host.addEventListener("click", (event) => {
			const trigger = event.target.closest("[data-act]");
			if (trigger && !trigger.disabled)
				send(trigger.dataset.act, payloadFrom(trigger));
		});
		host.addEventListener("change", (event) => {
			const trigger = event.target.closest("[data-change]");
			if (trigger) send(trigger.dataset.change, payloadFrom());
		});
		host.addEventListener("keydown", (event) => {
			if (event.key !== "Enter" || !event.target.dataset.enter) return;
			event.preventDefault();
			send(event.target.dataset.enter, payloadFrom());
		});
		view
			.querySelector("#start-over")
			.addEventListener("click", () => send("reset"));
		view.querySelector(".segmented").addEventListener("change", (event) => {
			chosen[keyOf(lab)] = event.target.value;
			send("reset");
		});

		send("reset");
	}

	/* ---------- Ship ---------- */

	function showShip(lab) {
		const mine = sourceFor(lab) === "mine";
		const file = lab.ship.build(mine ? codeFor(lab) : lab.solution);
		const warning =
			mine && !complete(lab)
				? '<p class="warning">Some steps do not pass yet, so this file may not behave. Switch to the reference code to compare.</p>'
				: "";

		view.innerHTML = `
<div class="ship container">
	<section class="ship-guide">
		<h1>Run it for real</h1>
		<p>${esc(lab.ship.intro)}</p>
		${sourcePicker(lab)}
		${warning}
		<p class="note">${lab.ship.needs || "Needs Node 18 or newer. The commands use a macOS or Linux shell."}</p>
		<ol class="commands">${lab.ship.commands
			.map(
				(c, i) =>
					`<li><p>${esc(c.note)}</p><div class="command"><pre tabindex="0"><code>${esc(c.run)}</code></pre><button type="button" class="btn btn-small" data-command="${i}">Copy</button></div></li>`,
			)
			.join("")}</ol>
		<h2>Where to take it next</h2>
		<ul class="next">${lab.ship.next.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
		${lab.number < labs.length ? `<a class="btn" href="#/lab/${labs[lab.number].id}/read">Go to lab ${lab.number + 1}</a>` : '<a class="btn" href="#/">Back to all labs</a>'}
	</section>
	<section class="ship-file" aria-label="The file to run">
		<div class="toolbar">
			<span class="filename">${esc(lab.file)}</span>
			<button type="button" class="btn btn-primary" id="download">Download file</button>
			<button type="button" class="btn" id="copy-file">Copy file</button>
		</div>
		<pre class="source" tabindex="0"><code>${Bench.editor.highlight(file, lab.language)}</code></pre>
	</section>
</div>`;

		view.querySelector(".segmented").addEventListener("change", (event) => {
			chosen[keyOf(lab)] = event.target.value;
			showShip(lab);
			view
				.querySelector(`#source-${event.target.value}`)
				.focus({ preventScroll: true });
		});
		view.querySelectorAll("[data-command]").forEach((button) => {
			button.addEventListener("click", () =>
				copy(button, lab.ship.commands[Number(button.dataset.command)].run),
			);
		});
		view
			.querySelector("#copy-file")
			.addEventListener("click", (event) => copy(event.currentTarget, file));
		view.querySelector("#download").addEventListener("click", () => {
			const link = document.createElement("a");
			link.href = URL.createObjectURL(
				new Blob([file], {
					type: lab.language === "py" ? "text/x-python" : "text/javascript",
				}),
			);
			link.download = lab.file;
			link.click();
			setTimeout(() => URL.revokeObjectURL(link.href), 1000);
		});
	}

	/* ---------- Shell and routing ---------- */

	function drawStatus(lab) {
		if (lab) {
			status.textContent = `${passedFor(lab).length} of ${lab.steps.length} steps pass`;
		} else {
			status.textContent = `${labs.filter(complete).length} of ${labs.length} labs complete`;
		}
	}

	picker.innerHTML = `<option value="">All labs</option>${labs.map((l) => `<option value="${l.id}">${l.number}. ${esc(l.short)}</option>`).join("")}`;

	let stage = "read";
	picker.addEventListener("change", () => {
		location.hash = picker.value ? `#/lab/${picker.value}/${stage}` : "#/";
	});

	const screens = {
		read: showRead,
		build: showBuild,
		run: showRun,
		ship: showShip,
	};

	let visit = 0;

	async function route() {
		const turn = ++visit;
		const [kind, id, wanted] = location.hash.replace(/^#\/?/, "").split("/");
		const base = kind === "lab" ? Bench.find(id) : null;
		document.body.dataset.screen = base
			? screens[wanted]
				? wanted
				: "read"
			: "home";
		picker.value = base ? base.id : "";
		tabs.hidden = !base;
		drawStatus(base);
		window.scrollTo(0, 0);
		if (!base) {
			tabs.innerHTML = "";
			showHome();
			document.title = "Backend Bench: build the backend yourself";
			return;
		}
		stage = screens[wanted] ? wanted : "read";
		tabs.innerHTML = STAGES.map(
			([key, label]) =>
				`<a href="#/lab/${base.id}/${key}"${key === stage ? ' aria-current="page"' : ""}>${label}</a>`,
		).join("");
		document.title = `${base.short}: ${STAGES.find(([k]) => k === stage)[1]} | Backend Bench`;

		if (!inPython()) {
			screens[stage](base);
			return;
		}
		bootPython(); // start early, so the first run is quick
		if (!Bench.py.ready()) {
			view.innerHTML =
				'<div class="run container"><div class="skeleton" aria-label="Loading the Python files"></div></div>';
			try {
				await Bench.py.load(version);
			} catch {
				if (turn === visit)
					view.innerHTML =
						'<div class="run container"><div class="problem" role="alert"><p>The Python files did not load. Reload the page, or switch to JavaScript in the top bar.</p></div></div>';
				return;
			}
			if (turn !== visit) return; // the learner has moved on
		}
		screens[stage](Bench.py.localize(base));
	}

	saved.language = saved.language === "py" ? "py" : "js";
	languagePick.value = saved.language;
	languagePick.addEventListener("change", () => {
		saved.language = languagePick.value;
		persist();
		if (inPython()) bootPython();
		route();
	});

	/* The skip link must not change the hash, which would change the screen. */
	document.querySelector(".skip").addEventListener("click", (event) => {
		event.preventDefault();
		view.focus();
	});

	window.addEventListener("hashchange", route);
	route();
})();
