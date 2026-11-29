/* The Python worker. Pyodide is CPython compiled to WebAssembly, and it needs a
   module worker. As with JavaScript, an endless loop is stopped by throwing the
   worker away. */
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.7/full/";
const version = self.location.search;
const SCRIPTS = [
	"core.js",
	"labs/http.js",
	"labs/kv.js",
	"labs/queue.js",
	"labs/rate.js",
	"labs/cache.js",
	"labs/balancer.js",
	"py-adapters.js",
];

let booting = null;

async function start() {
	/* One at a time: each file expects the ones before it. */
	for (const file of SCRIPTS) await import(`./${file}${version}`);
	const { loadPyodide } = await import(`${PYODIDE}pyodide.mjs`);
	const [pyodide, response] = await Promise.all([
		loadPyodide({ indexURL: PYODIDE }),
		fetch(`../py/bridge.py${version}`),
	]);
	if (!response.ok) throw new Error(`bridge.py: ${response.status}`);
	globalThis.Bench.pythonRuntime.start(pyodide, await response.text());
}

function boot() {
	if (!booting)
		booting = start().catch((error) => {
			booting = null;
			throw error;
		});
	return booting;
}

self.addEventListener("unhandledrejection", (event) => event.preventDefault());

self.addEventListener("message", async ({ data }) => {
	const { id, type, labId, code, action, payload } = data;
	try {
		await boot();
	} catch (error) {
		self.postMessage({ id, failed: true, why: String(error.message || error) });
		return;
	}
	const { Bench } = globalThis;
	try {
		const result =
			type === "boot"
				? { booted: true }
				: type === "test"
					? await Bench.runTests(labId, code, "py")
					: await Bench.simulate(labId, code, action, payload, "py");
		const crashed = !Bench.pythonRuntime.alive();
		self.postMessage({ id, crashed, ...result });
	} catch (error) {
		self.postMessage({
			id,
			crashed: !Bench.pythonRuntime.alive(),
			fatal: String((error && error.message) || error),
			logs: [],
			steps: [],
		});
	}
});

self.postMessage({ ready: true });
