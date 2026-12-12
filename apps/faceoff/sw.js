'use strict';

/* The same ordered manifest powers startup and the offline shell. The dictionary is cached on demand. */
importScripts('./js/manifest.js?v=35');
const CACHE = `faceoff-v${FACEOFF_VERSION}`;
const ROOT = new URL(self.registration.scope);
const INDEX = new URL('index.html', ROOT);
const SHELL = [
	'index.html',
	...[
		'js/manifest.js',
		'js/boot.js',
		...FACEOFF_SCRIPTS,
		...FACEOFF_STYLES,
	].map((path) => `${path}?v=${FACEOFF_VERSION}`),
].map((path) => new URL(path, ROOT).href);
const ASSETS = new Set([
	...SHELL.slice(1),
	new URL('data/words.txt', ROOT).href,
	new URL('js/vendor/qrcode.js?v=17', ROOT).href,
]);

self.addEventListener('install', (e) => {
	e.waitUntil(
		caches
			.open(CACHE)
			.then((cache) =>
				cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))),
			)
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((k) => k.startsWith('faceoff-') && k !== CACHE)
						.map((k) => caches.delete(k)),
				),
			)
			.then(() => self.clients.claim()),
	);
});

async function loadPage(request) {
	let response;
	try {
		response = await fetch(request, { cache: 'no-cache' });
		if (response.status < 500) return response;
	} catch {
		// The network may be unavailable. Use the installed page with its matching assets.
	}
	return (
		(await caches.match(INDEX.href, { cacheName: CACHE })) ||
		response ||
		Response.error()
	);
}

async function loadAsset(request) {
	const cache = await caches.open(CACHE);
	const hit = await cache.match(request);
	if (hit) return hit;

	const response = await fetch(request);
	if (response.ok) {
		await cache.put(request, response.clone()).catch(() => {
			// The response can still be used if the browser cannot write to the cache.
		});
	}
	return response;
}

self.addEventListener('fetch', (e) => {
	if (e.request.method !== 'GET') return;
	const url = new URL(e.request.url);
	if (e.request.mode === 'navigate') {
		if (
			url.origin === ROOT.origin &&
			(url.pathname === ROOT.pathname || url.pathname === INDEX.pathname)
		)
			e.respondWith(loadPage(e.request));
		return;
	}
	if (ASSETS.has(url.href)) e.respondWith(loadAsset(e.request));
});
