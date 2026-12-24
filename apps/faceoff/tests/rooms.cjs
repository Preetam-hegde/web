'use strict';

/* Rooms must survive the things phones do: locking, switching apps, losing signal, reloading. Each "phone" is its own
   browser context running the real app; only PeerJS is replaced, by a stand-in relayed through this process. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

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
			if (this.open)
				post({
					to: this.remote,
					kind: 'data',
					id: this.id,
					body: JSON.stringify(msg),
				});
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
		connect(target) {
			const conn = new Conn(this, uid());
			this.conns.set(conn.id, conn);
			window.__find(target).then((remote) => {
				if (!remote) return this.emit('error', { type: 'peer-unavailable' });
				conn.remote = remote;
				post({ to: remote, kind: 'offer', id: conn.id, from: this.uid });
			});
			return conn;
		}
		take(msg) {
			if (msg.kind === 'offer') {
				const conn = new Conn(this, msg.id, msg.from);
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

(async () => {
	const browser = await chromium.launch({
		channel: process.env.FACEOFF_BROWSER_CHANNEL || undefined,
	});
	const registry = new Map(),
		pages = [],
		errors = [];

	async function phone(name) {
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
	}

	const until = (page, fn, arg, timeout = 30000) =>
		page.waitForFunction(fn, arg, { timeout, polling: 100 });
	const linked = async (...phones) => {
		for (const page of phones)
			await until(page, () => net && !net.down && !net.away);
	};
	const reload = async (page) => {
		await page.reload();
		await page.evaluate(() => window.faceoffReady);
	};
	const bar = (page) =>
		page.evaluate(
			() => document.querySelector('#linkbar span')?.textContent || '',
		);
	const lock = async (page) => {
		await page.evaluate(() => {
			window.fakeHidden = true;
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await page.waitForTimeout(300); // the goodbye gets out before the phone sleeps
		await page.evaluate(() => (window.fakeNet.cut = true));
	};
	const unlock = (page) =>
		page.evaluate(() => {
			window.fakeNet.cut = false;
			window.fakeHidden = false;
			document.dispatchEvent(new Event('visibilitychange'));
		});
	const step = (text) => console.log(`  ✓ ${text}`);

	try {
		const host = await phone('Asha'),
			guest = await phone('Ben');

		await host.evaluate(() => netHost());
		await until(host, () => lobby.state === 'hosting');
		const code = await host.evaluate(() => lobby.code);

		// the host leaves to send the code before anyone has joined
		await lock(host);
		await host.waitForTimeout(1500);
		await unlock(host);
		await guest.evaluate((code) => netJoin(code), code);
		await linked(host, guest);
		assert.deepEqual(await guest.evaluate(() => net.names), ['Asha', 'Ben']);
		step('the room is still there after the host switches away to share it');

		await lock(guest);
		await until(host, () => net.away);
		assert.match(await bar(host), /Ben is in another app/);
		await host.waitForTimeout(12000);
		assert(await host.evaluate(() => !!net && !net.down), 'the seat is held');
		await unlock(guest);
		await linked(host, guest);
		assert.equal(await bar(host), '');
		assert.equal(await bar(guest), '');
		step('a locked guest is waited for and carries straight on');

		await guest.evaluate(() => (window.fakeNet.cut = true));
		await until(host, () => net.down);
		assert.match(await bar(host), /Waiting for Ben/);
		await until(guest, () => net.down);
		assert.match(await bar(guest), /Reconnecting to room/);
		await guest.evaluate(() => (window.fakeNet.cut = false));
		await linked(host, guest);
		assert.equal(await host.evaluate(() => net.code), code);
		step('lost signal reconnects by itself, same room');

		// mid-game: turn-based, mirrored
		await host.evaluate(() =>
			startMatch(
				GAMES.find((g) => g.id === 'ttt'),
				1,
			),
		);
		await host.locator('#pane0 .stage button').click();
		await guest.locator('#pane1 .stage button').click();
		await host.locator('#pane0 .cell[data-i="0"]').click();
		await until(guest, () => marked(1, 0, 'X'));
		await reload(guest);
		await linked(host, guest);
		await guest.locator('#pane1 .cell[data-i="4"]').click();
		await until(host, () => marked(0, 4, 'O'));
		step('a guest who reloads mid-game gets the board back and plays on');

		await reload(host);
		await linked(host, guest);
		assert.equal(await host.evaluate(() => net.code), code);
		assert.deepEqual(await host.evaluate(() => net.names), ['Asha', 'Ben']);
		await until(guest, () => document.body.dataset.screen === 'hub');
		step('a host who reloads gets the same room back and the guest follows');

		// mid-game: a plain game, running on the guest's own clock
		const playStop = async () => {
			await host.evaluate(() =>
				startMatch(
					GAMES.find((g) => g.id === 'stop'),
					1,
				),
			);
			await host.locator('#pane0 .stage button').click();
			await guest.locator('#pane1 .stage button').click();
			await until(guest, () => net.local);
		};
		await playStop();
		await reload(guest);
		await linked(host, guest);
		await until(guest, () => net.local);
		await guest.waitForTimeout(600);
		await guest.locator('#pane1 .stage').click();
		await host.locator('#pane0 .stage').click();
		await until(host, () => !!m.final);
		step('a turn interrupted by a reload is dealt again');

		await host.evaluate(() => quit());
		await until(guest, () => document.body.dataset.screen === 'hub');
		await playStop();
		await guest.evaluate(() => (window.fakeNet.cut = true));
		await guest.waitForTimeout(600);
		await guest.locator('#pane1 .stage').click();
		await host.locator('#pane0 .stage').click();
		await until(host, () => net.down);
		await guest.evaluate(() => (window.fakeNet.cut = false));
		await until(host, () => !!m.final);
		assert.equal(await host.evaluate(() => net.board.rows.length), 2);
		await until(guest, () => net.board.rows.length === 2);
		step('a result sent into a dead connection is delivered on reconnecting');

		const history = await guest.evaluate(() => store.history.length);
		await reload(guest);
		await linked(host, guest);
		await guest.waitForTimeout(500);
		assert.equal(await guest.evaluate(() => store.history.length), history);
		step('reconnecting does not record matches twice');

		await guest.evaluate(() => netLeave());
		await until(host, () => !net && lobby.state === 'hosting');
		assert.equal(await host.evaluate(() => lobby.code), code);
		assert.equal(
			await guest.evaluate(() => loadRoom('sessionStorage')),
			null,
			'leaving forgets the room',
		);
		await guest.evaluate(() => go('room', { mode: 'online' }));
		assert.equal(await guest.locator('#joinCode').inputValue(), code);
		await guest.locator('[data-a="join"]').click();
		await linked(host, guest);
		await host.evaluate(() => netLeave());
		await until(guest, () => !net);
		assert.match(await guest.evaluate(() => lobby.note), /closed the room/);
		assert.equal(await guest.evaluate(() => loadRoom('localStorage')), null);
		step('only Leave ends a room; rejoining needs no retyping');

		await host.evaluate(() => netHost());
		await until(host, () => lobby.state === 'hosting');
		assert.equal(await host.evaluate(() => lobby.code), code);
		await host.evaluate(() => netCancel());
		step('a phone keeps its room code');

		/* ── 3 or more ── */
		const cy = await phone('Cy');
		await host.evaluate(() => {
			go('room', { mode: 'group' });
			grHost();
		});
		await until(host, () => grp?.code);
		const room = await host.evaluate(() => grp.code);
		for (const page of [guest, cy]) {
			await page.evaluate((room) => {
				go('room', { mode: 'group' });
				grJoin(room);
			}, room);
			await until(page, () => grp && grp.me > 0);
		}
		await until(host, () => grp.names.length === 3);
		await host.locator('[data-a="gstart"]').click();

		await reload(cy);
		await until(cy, () => grp && !grp.down && grp.me === 2);
		assert.deepEqual(await host.evaluate(() => grp.names), [
			'Asha',
			'Ben',
			'Cy',
		]);
		step('a player who reloads keeps their seat and name');

		await host.evaluate(() => grStart(GAMES.find((g) => g.id === 'stop')));
		await cy.evaluate(() => (window.fakeNet.cut = true));
		await until(host, () => grp.players[2].off);
		assert.match(await bar(host), /Waiting for Cy/);
		await host.locator('#pane0 .stage button').click();
		await guest.locator('#pane0 .stage button').click();
		await host.locator('#linkbar button').click();
		for (const page of [host, guest])
			await until(page, () => $('#pane0 .stage').dataset.phase === 'playing');
		step('the host can play on without a dropped player');

		await cy.evaluate(() => (window.fakeNet.cut = false));
		await until(cy, () => !grp.down && m?.group);
		await until(cy, () => $('#pane0 .stage').dataset.phase === 'playing');
		for (const page of [host, guest, cy]) {
			await page.waitForTimeout(400);
			await page.locator('#pane0 .stage').click();
		}
		await until(host, () => grp.r.phase === 'reveal');
		assert.equal(
			await host.evaluate(() => grp.r.res[2].label === 'away'),
			false,
		);
		step('the dropped player comes back into the same round');

		await host.evaluate(() => {
			grp.r.round++;
			grNext();
		});
		await guest.locator('#pane0 .stage button').click();
		await reload(guest);
		await until(guest, () => grp && !grp.down && m?.group);
		assert.equal(await guest.evaluate(() => grp.me), 1);
		step('a reload between Ready and the round does not stall it');

		await reload(host);
		await until(host, () => grp?.role === 'host');
		for (const page of [guest, cy])
			await until(
				page,
				() => grp && !grp.down && document.body.dataset.screen === 'hub',
				undefined,
				40000,
			);
		await until(host, () => grp.players.every((p, i) => !i || !p.off));
		assert.deepEqual(await host.evaluate(() => [grp.code, grp.names.length]), [
			room,
			3,
		]);
		step('a host who reloads gets the room and every seat back');

		await cy.evaluate(() => grLeave());
		await until(host, () => grp.gone[2]);
		await host.evaluate(() => grLeave());
		await until(guest, () => !grp);
		assert.equal(await guest.evaluate(() => loadRoom('sessionStorage')), null);
		step('leaving and closing a group room');

		assert.deepEqual(errors, []);
		console.log(
			'PASS: rooms survive locks, app switches, lost signal and reloads',
		);
	} finally {
		await browser.close();
	}
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
