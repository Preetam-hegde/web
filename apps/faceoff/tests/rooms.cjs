'use strict';

/* Rooms must survive the things phones do: locking, switching apps, losing signal, reloading. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { phones } = require('./phones.cjs');

(async () => {
	const browser = await chromium.launch({
		channel: process.env.FACEOFF_BROWSER_CHANNEL || undefined,
	});
	const errors = [];
	const phone = phones(browser, errors);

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
