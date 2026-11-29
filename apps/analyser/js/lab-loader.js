'use strict';

const loadStudyLab = (() => {
	const scripts = new Map();

	function loadScript(path) {
		if (!scripts.has(path)) {
			scripts.set(path, new Promise((resolve, reject) => {
				const script = document.createElement('script');
				script.src = path;
				script.onload = resolve;
				script.onerror = () => {
					script.remove();
					scripts.delete(path);
					reject(new Error(`Could not load ${path}`));
				};
				document.head.append(script);
			}));
		}
		return scripts.get(path);
	}

	return async (paths) => {
		for (const path of paths) await loadScript(path);
	};
})();
