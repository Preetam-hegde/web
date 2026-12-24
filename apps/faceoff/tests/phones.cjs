'use strict';

/* Phones for the room tests: each is its own browser context running the real app. Only PeerJS is replaced, by a
   stand-in relayed through this process. */
const base = process.env.FACEOFF_URL || 'http://127.0.0.1:4173/apps/faceoff/';

const fakePeer = () => {
	const uid = () => Math.random().toString(36).slice(2, 10);
	const peers = new Map();
	window.fakeNet = { cut: false };
	window.marked = (pane, cell, mark) =>
		!!document
			.querySelector(`#pane${pane} .cell[data-i="${cell}"]`)
			?.getAttribute('aria-label')
			.endsWith(mark);
	window.fakeHidden = false;
	Object.defineProperty(document, 'hidden', { get: () => window.fakeHidden });
	const post = (msg) => !window.fakeNet.cut && window.__post(msg);
	window.__deliver = (msg) => {
		if (!window.fakeNet.cut) peers.get(msg.to)?.take(msg);
	};
	class Emitter {
		handlers = {};
		on(type, fn) {
			(this.handlers[type] ||= []).push(fn);
		}
		emit(type, ...args) {
			(this.handlers[type] || []).forEach((fn) => fn(...args));
		}
	}
	class Conn extends Emitter {
		constructor(peer, id, remote) {
			super();
			Object.assign(this, { peer, id, remote, open: false, closed: false });
		}
		send(msg) {
			if (!this.open) return;
			const body = JSON.stringify(msg);
			// PeerJS's JSON channel refuses a message this big; its default one sends it in pieces
			if (this.json && new TextEncoder().encode(body).length >= 16300)
				return this.emit('error', { type: 'message-too-big' });
			post({ to: this.remote, kind: 'data', id: this.id, body });
		}
		close() {
			if (this.closed) return;
			if (this.remote) post({ to: this.remote, kind: 'close', id: this.id });
			this.end();
		}
		end() {
			if (this.closed) return;
			Object.assign(this, { closed: true, open: false });
			this.emit('close');
		}
	}
	window.Peer = class extends Emitter {
		constructor(id, options) {
			super();
			Object.assign(this, {
				id: id || uid(),
				token: options?.token || uid(),
				uid: uid(),
				conns: new Map(),
				destroyed: false,
				disconnected: false,
			});
			peers.set(this.uid, this);
			this.register();
		}
		async register() {
			if (window.fakeNet.cut) {
				this.disconnected = true;
				return setTimeout(() => this.emit('error', { type: 'network' }), 50);
			}
			const ok = await window.__claim(this.id, this.token, this.uid);
			if (this.destroyed) return;
			if (ok) return this.emit('open');
			this.emit('error', { type: 'unavailable-id' });
			this.destroy();
		}
		connect(target, options) {
			const conn = new Conn(this, uid());
			conn.json = options?.serialization === 'json';
			this.conns.set(conn.id, conn);
			window.__find(target).then((remote) => {
				if (!remote) return this.emit('error', { type: 'peer-unavailable' });
				conn.remote = remote;
				post({
					to: remote,
					kind: 'offer',
					id: conn.id,
					from: this.uid,
					json: conn.json,
				});
			});
			return conn;
		}
		take(msg) {
			if (msg.kind === 'offer') {
				const conn = new Conn(this, msg.id, msg.from);
				conn.json = msg.json;
				this.conns.set(msg.id, conn);
				this.emit('connection', conn);
				post({ to: msg.from, kind: 'answer', id: msg.id });
				conn.open = true;
				return setTimeout(() => conn.emit('open'), 0);
			}
			const conn = this.conns.get(msg.id);
			if (!conn || conn.closed) return;
			if (msg.kind === 'answer') {
				conn.open = true;
				conn.emit('open');
			} else if (msg.kind === 'data') conn.emit('data', JSON.parse(msg.body));
			else conn.end();
		}
		disconnect() {
			this.disconnected = true;
			window.__release(this.id, this.uid);
		}
		reconnect() {
			if (!this.disconnected || this.destroyed) return;
			this.disconnected = false;
			this.register();
		}
		destroy() {
			if (this.destroyed) return;
			this.destroyed = true;
			this.conns.forEach((conn) => conn.close());
			window.__release(this.id, this.uid);
			peers.delete(this.uid);
		}
	};
};

/* Returns phone(name): a fresh page with that player's name saved. */
function phones(browser, errors) {
	const registry = new Map(),
		pages = [];
	return async function phone(name) {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			serviceWorkers: 'block',
			reducedMotion: 'reduce',
		});
		await context.exposeBinding('__post', ({ page }, msg) => {
			for (const other of pages)
				if (other !== page)
					other.evaluate((msg) => window.__deliver?.(msg), msg).catch(() => {});
		});
		await context.exposeBinding('__claim', (_, id, token, uid) => {
			const holder = registry.get(id);
			if (holder && holder.token !== token) return false;
			registry.set(id, { token, uid });
			return true;
		});
		await context.exposeBinding(
			'__find',
			(_, id) => registry.get(id)?.uid || null,
		);
		await context.exposeBinding('__release', (_, id, uid) => {
			if (registry.get(id)?.uid === uid) registry.delete(id);
		});
		await context.addInitScript(fakePeer);
		const page = await context.newPage();
		page.setDefaultTimeout(8000);
		page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`));
		page.on('dialog', (dialog) => dialog.accept());
		await page.route(/fonts\.google|gc\.zgo/, (route) => route.abort());
		pages.push(page);
		await page.goto(base);
		await page.evaluate(() => window.faceoffReady);
		await page.evaluate((name) => {
			store.names[0] = name;
			store.rounds = 1;
			store.groupRounds = 2;
			store.timed = false;
			store.dares = false;
			save();
		}, name);
		return page;
	};
}

module.exports = { phones };
