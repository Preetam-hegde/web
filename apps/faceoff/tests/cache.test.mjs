'use strict';

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const { FACEOFF_VERSION, FACEOFF_SCRIPTS, FACEOFF_STYLES } = createRequire(
	import.meta.url,
)('../js/manifest.js');

const scope = 'http://localhost/apps/faceoff/';
const cacheName = `faceoff-v${FACEOFF_VERSION}`;
const request = (path, mode = 'cors') => ({
	method: 'GET',
	mode,
	url: new URL(path, scope).href,
});

function worker({
	network = new Response('online'),
	entries = new Map(),
} = {}) {
	const handlers = {},
		removed = [],
		added = [],
		stored = [],
		fetched = [];
	let context;
	const cache = {
		addAll: async (requests) => added.push(...requests),
		match: async (request) => entries.get(request.url),
		put: async (request, response) => {
			stored.push(request.url);
			entries.set(request.url, response);
		},
	};
	context = vm.createContext({
		URL,
		Request,
		Response,
		self: {
			registration: { scope },
			addEventListener: (event, handler) => {
				handlers[event] = handler;
			},
			clients: { claim() {} },
			skipWaiting() {},
		},
		importScripts: (path) =>
			vm.runInContext(
				readFileSync(
					new URL(`../${path.split('?')[0]}`, import.meta.url),
					'utf8',
				),
				context,
			),
		caches: {
			keys: async () => [
				'faceoff-old',
				`faceoff-v${FACEOFF_VERSION - 1}`,
				`faceoff-v${FACEOFF_VERSION}`,
				'another-app-v1',
			],
			delete: async (key) => removed.push(key),
			open: async () => cache,
			match: async (url, { cacheName: name }) => {
				assert.equal(name, cacheName);
				return entries.get(url);
			},
		},
		fetch: async (request, options) => {
			fetched.push({ url: request.url, ...options });
			if (network instanceof Error) throw network;
			return network;
		},
	});
	vm.runInContext(
		readFileSync(new URL('../sw.js', import.meta.url), 'utf8'),
		context,
	);
	return {
		removed,
		added,
		stored,
		fetched,
		async dispatch(type, extra = {}) {
			let pending;
			handlers[type]({
				...extra,
				waitUntil: (promise) => {
					pending = promise;
				},
				respondWith: (promise) => {
					pending = promise;
				},
			});
			return pending;
		},
	};
}

test('updating Faceoff preserves the current cache and other apps’ offline caches', async () => {
	const sw = worker();
	await sw.dispatch('activate');
	assert.deepEqual(sw.removed, [
		'faceoff-old',
		`faceoff-v${FACEOFF_VERSION - 1}`,
	]);
});

test('install caches the manifest, loader, split modules and every stylesheet at the same version', async () => {
	const sw = worker();
	await sw.dispatch('install');
	const paths = sw.added.map(({ url }) => url.slice(scope.length));
	for (const path of [
		'js/manifest.js',
		'js/boot.js',
		...FACEOFF_SCRIPTS,
		...FACEOFF_STYLES,
	]) {
		assert(
			paths.includes(`${path}?v=${FACEOFF_VERSION}`),
			`${path} must work offline`,
		);
	}
	assert.equal(new Set(paths).size, paths.length);
	assert(paths.includes('index.html'));
	assert(!paths.includes('data/words.txt'));
	assert(sw.added.every((request) => request.cache === 'reload'));
});

test('the large dictionary is fetched and cached only when a game asks for it', async () => {
	const sw = worker();
	await sw.dispatch('install');
	assert.equal(sw.fetched.length, 0);
	const dictionary = request('data/words.txt');
	await sw.dispatch('fetch', { request: dictionary });
	await sw.dispatch('fetch', { request: dictionary });
	assert.deepEqual(sw.fetched, [{ url: dictionary.url }]);
	assert.deepEqual(sw.stored, [dictionary.url]);
});

test('versioned assets use the installed cache without a network fetch', async () => {
	const script = request(`js/core.js?v=${FACEOFF_VERSION}`);
	const installed = new Response('installed script');
	const sw = worker({ entries: new Map([[script.url, installed]]) });
	assert.equal(await sw.dispatch('fetch', { request: script }), installed);
	assert.deepEqual(sw.fetched, []);
});

test('an online navigation revalidates HTML and preserves the installed offline page', async () => {
	const index = request('index.html');
	const installed = new Response('installed page');
	const online = new Response('new release page');
	const entries = new Map([[index.url, installed]]);
	const sw = worker({ network: online, entries });
	const page = request('?room=example', 'navigate');
	assert.equal(await sw.dispatch('fetch', { request: page }), online);
	assert.deepEqual(sw.fetched, [{ url: page.url, cache: 'no-cache' }]);
	assert.deepEqual(sw.stored, []);

	for (const network of [
		new Error('offline'),
		new Response(null, { status: 503 }),
	]) {
		const fallback = worker({ network, entries });
		for (const path of ['./', 'index.html?room=example']) {
			assert.equal(
				await fallback.dispatch('fetch', {
					request: request(path, 'navigate'),
				}),
				installed,
			);
		}
	}
});

test('older asset versions and unrelated paths bypass Faceoff caching', async () => {
	const sw = worker();
	for (const entry of [
		request(`js/core.js?v=${FACEOFF_VERSION - 1}`),
		request('test.html', 'navigate'),
		request('/projects.js'),
	]) {
		assert.equal(await sw.dispatch('fetch', { request: entry }), undefined);
	}
	assert.deepEqual(sw.fetched, []);
});
