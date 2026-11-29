"use strict";

/* The worker. Learner code runs here, away from the page, so an endless loop
   can be stopped by throwing the worker away. */
const version = self.location.search;
importScripts(
	`core.js${version}`,
	`labs/http.js${version}`,
	`labs/kv.js${version}`,
	`labs/queue.js${version}`,
	`labs/rate.js${version}`,
	`labs/cache.js${version}`,
	`labs/balancer.js${version}`,
);

/* new Function gives no line number for a syntax error, and its message can
   point at our wrapper. Loading the text as a plain script gives both. */
function locate(code) {
	return new Promise((resolve) => {
		const url = URL.createObjectURL(
			new Blob([`'use strict';\n${code}`], { type: "text/javascript" }),
		);
		let timer = 0;
		function finish(found) {
			self.removeEventListener("error", onError);
			clearTimeout(timer);
			URL.revokeObjectURL(url);
			resolve(found);
		}
		function onError(event) {
			event.preventDefault();
			finish({
				line: event.lineno > 1 ? event.lineno - 1 : null,
				message: String(event.message || "")
					.replace(/^Uncaught /, "")
					.replace(
						/Failed to execute 'importScripts' on 'WorkerGlobalScope': /,
						"",
					),
			});
		}
		self.addEventListener("error", onError);
		timer = setTimeout(() => finish(null), 300);
		setTimeout(() => importScripts(url), 0);
	});
}

/* A forgotten await leaves a rejected promise behind. The checks report it. */
self.addEventListener("unhandledrejection", (event) => event.preventDefault());

self.addEventListener("message", async ({ data }) => {
	const { id, type, labId, code, action, payload } = data;
	try {
		let result;
		if (type === "test") {
			result = await Bench.runTests(labId, code);
			if (result.syntax) {
				const found = await locate(code);
				if (found && found.line) {
					result.line = found.line;
					result.fatal = `${found.message} (line ${found.line} of your code)`;
				}
			}
		} else {
			result = await Bench.simulate(labId, code, action, payload);
		}
		self.postMessage({ id, ...result });
	} catch (error) {
		self.postMessage({
			id,
			fatal: String((error && error.message) || error),
			logs: [],
			steps: [],
		});
	}
});

self.postMessage({ ready: true });
