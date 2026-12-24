'use strict';

/* 3+ rooms: two-player games played by two teams, each phone its own browser context. Every such game is played to its
   result through real taps on the players' phones, then every all-play game is run through the room. */
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { phones } = require('./phones.cjs');

const only = process.env.FACEOFF_GAMES?.split(',');

/* One tap (or two) on this phone's half, the way a player would. Returns nothing: the host decides what counts. */
const act = (seat) => {
	const stage = document.querySelector(`#pane${seat} .stage`);
	if (!stage || document.body.dataset.screen !== 'match') return;
	const all = (selector) =>
		[...stage.querySelectorAll(selector)].filter((el) => !el.disabled);
	const any = (list) => list[Math.floor(Math.random() * list.length)];
	const down = (el) =>
		el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
	const tap = (el) => {
		if (!el) return;
		down(el);
		el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
		el.click();
	};
	const phase = stage.dataset.phase;
	if (phase === 'result' || phase === 'locked') return;
	if (phase === 'ready') return tap(any(all('button')));
	const input = stage.querySelector('input');
	if (input) {
		const lock = stage.querySelector('[data-a="lock"]');
		window.typed = ((window.typed || 0) + 1) % 26;
		input.value = lock ? 'planet' : 'planetbcdfghijkmoqrsuvwxyz'[window.typed];
		input.dispatchEvent(new Event('input', { bubbles: true }));
		return tap(lock);
	}
	if (stage.querySelector('.memgrid')) {
		// remember what has been seen, so the board gets cleared
		const known = (window.known ||= {});
		const cards = all('.mem:not(.got)');
		const open = cards.filter((card) => card.classList.contains('up'));
		open.forEach((card) => (known[card.dataset.i] = card.innerHTML));
		const shut = cards.filter((card) => !card.classList.contains('up'));
		const pair = (a) =>
			shut.find((b) => b !== a && known[b.dataset.i] === known[a.dataset.i]);
		const matching =
			open.length === 1
				? shut.find((b) => known[b.dataset.i] === open[0].innerHTML)
				: shut.find((a) => known[a.dataset.i] && pair(a));
		return tap(
			matching || any(shut.filter((b) => !known[b.dataset.i])) || any(shut),
		);
	}
	const pick = (selector) => {
		const list = all(selector);
		if (list.length) tap(any(list));
		return list.length > 0;
	};
	if (stage.querySelector('.tug, .rhythm-stage')) return down(stage);
	if (pick('.chaos-btn, .bomb:not([hidden]), .card')) return;
	if (pick('.hint-sq') || pick('.edge:not(.on)')) return;
	if (pick('.five .sq:not(:has(.disc))')) return;
	if (pick('.cell:not(:has(svg))')) return;
	if (pick('[data-i="bank"]:not(:disabled)') && Math.random() < 0.6) return;
	if (pick('[data-a="done"], [data-a="truth"], [data-a="spin"]')) return;
	pick('button:not([data-pass]):not([data-a^="mode:"]):not([data-act])');
};

(async () => {
	const browser = await chromium.launch({
		channel: process.env.FACEOFF_BROWSER_CHANNEL || undefined,
	});
	const errors = [];
	const phone = phones(browser, errors);
	const until = (page, fn, arg, timeout = 30000) =>
		page.waitForFunction(fn, arg, { timeout, polling: 100 });
	const step = (text) => console.log(`  ✓ ${text}`);

	try {
		const host = await phone('Asha'),
			ben = await phone('Ben'),
			cy = await phone('Cy'),
			dev = await phone('Dev');
		const all = [host, ben, cy, dev];
		const reload = async (page) => {
			await page.reload();
			await page.evaluate(() => window.faceoffReady);
		};
		const bar = (page) =>
			page.evaluate(
				() => document.querySelector('#linkbar span')?.textContent || '',
			);
		const cut = (page, on) =>
			page.evaluate((on) => (window.fakeNet.cut = on), on);
		const seatOn = (page) => page.evaluate(() => document.body.dataset.seat);
		const screenOn = (page) =>
			page.evaluate(() => document.body.dataset.screen);
		const text = (page, selector) =>
			page.evaluate(
				(selector) => document.querySelector(selector)?.textContent || '',
				selector,
			);
		const final = () => host.evaluate(() => !!m?.final);
		/* sides by player index: Asha, Ben, Cy, Dev */
		const start = (id, sides) =>
			host.evaluate(
				({ id, sides }) =>
					pairStart(
						GAMES.find((g) => g.id === id),
						sides,
					),
				{ id, sides },
			);
		const hub = async () => {
			await host.evaluate(() => quit());
			for (const page of all)
				await until(page, () => document.body.dataset.screen === 'hub');
		};
		/* Everyone who is on a team taps until the host has a result. */
		const playOut = async (sides, ms = 100000) => {
			const end = Date.now() + ms;
			while (!(await final())) {
				assert(Date.now() < end, 'the match must reach its result');
				for (const [i, page] of all.entries()) {
					if (sides[i] < 0) continue;
					const seat = await page.evaluate(() => document.body.dataset.seat);
					await page.evaluate(act, Number(seat));
				}
				await host.waitForTimeout(130);
			}
		};
		/* Every phone shows the finished match: players their result, anyone sitting out the same line as the host. */
		const results = async (sides) => {
			const line = await host.evaluate(() => pairView().line);
			for (const [i, page] of all.entries())
				await until(
					page,
					({ sitting, line }) =>
						sitting
							? document.querySelector('#watch .res')?.textContent === line
							: [...document.querySelectorAll('.pane:not(#watch) .stage')].some(
									(stage) =>
										stage.offsetParent !== null &&
										stage.dataset.phase === 'result',
								),
					{ sitting: sides[i] < 0, line },
				);
		};

		await host.evaluate(() => {
			store.groupRounds = 1;
			store.adult = true; // switched on for two-phone play: a room still never shows it
			save();
			go('room', { mode: 'group' });
			grHost();
		});
		await until(host, () => grp?.code);
		const room = await host.evaluate(() => grp.code);
		for (const page of [ben, cy, dev]) {
			await page.evaluate((room) => {
				go('room', { mode: 'group' });
				grJoin(room);
			}, room);
			await until(page, () => grp && grp.me > 0);
		}
		await until(host, () => grp.names.length === 4);
		await host.locator('[data-a="gstart"]').click();
		for (const page of all) {
			await until(page, () => !!$('#roomboard .rb-who'));
			assert.deepEqual(
				await page.evaluate(() =>
					$$('#modes [aria-pressed="true"]').map((el) => el.textContent.trim()),
				),
				['3 or more', 'Own phones'],
			);
		}

		const listed = await host.evaluate(() => {
			catId = 'all';
			renderHub();
			return $$('#games [data-game]').map((el) => el.dataset.game);
		});
		const games = await host.evaluate(() =>
			GAMES.map((g) => ({
				id: g.id,
				all: groupOk(g),
				teams: pairOk(g),
				dark: g.group === 'dark',
			})),
		);
		assert.deepEqual(
			listed.sort(),
			games
				.filter((g) => g.all || g.teams)
				.map((g) => g.id)
				.sort(),
		);
		assert(!games.some((g) => g.dark && listed.includes(g.id)));
		step(
			`a room offers ${listed.length} games: ${games.filter((g) => g.all).length} all at once, ${games.filter((g) => g.teams).length} in two teams`,
		);

		/* ── the team picker, then a match tapped through by hand ── */
		await host.locator('#games [data-game="ttt"]').click();
		const chips = () => host.locator('#rules [data-i]').allTextContents();
		assert.deepEqual(await chips(), ['AshaA', 'BenB', 'CyA', 'DevB']);
		await host.locator('#rules [data-i="1"]').click(); // Ben: B → sits out
		await host.locator('#rules [data-i="3"]').click(); // Dev too: team B is empty
		assert(await host.locator('#rules [data-go]').isDisabled());
		await host.locator('#rules [data-i="1"]').click(); // Ben → A
		await host.locator('#rules [data-i="1"]').click(); // Ben → B
		await host.locator('#rules [data-i="3"]').click(); // Dev → A
		await host.locator('#rules [data-i="3"]').click(); // Dev → B
		assert.deepEqual(await chips(), ['AshaA', 'BenB', 'CyA', 'DevB']);
		await host.locator('#rules [data-go]').click();
		for (const page of all)
			await until(page, () => document.body.dataset.screen === 'match');
		assert.deepEqual(await Promise.all(all.map(seatOn)), ['0', '1', '0', '1']);
		step('the host picks two teams and every phone takes its side');

		await cy.locator('#pane0 .stage button').click();
		await dev.locator('#pane1 .stage button').click();
		const cell = (page, seat, i) =>
			page.locator(`#pane${seat} .cell[data-i="${i}"]`);
		const marked = (i, mark) =>
			until(
				host,
				({ i, mark }) =>
					document
						.querySelector(`#pane0 .cell[data-i="${i}"]`)
						?.getAttribute('aria-label')
						.endsWith(mark),
				{ i, mark },
			);
		await cell(cy, 0, 0).click();
		await marked(0, 'X');
		await until(dev, () => /your move/.test($('#pane1 .dhead')?.textContent));
		await cell(cy, 0, 1).click(); // not their turn
		await cell(dev, 1, 3).click();
		await marked(3, 'O');
		assert.equal(
			await host.evaluate(() =>
				$('#pane0 .cell[data-i="1"]').getAttribute('aria-label'),
			),
			'Row 1, column 2: empty',
		);
		await cell(host, 0, 1).click(); // the other member of team A
		await marked(1, 'X');
		await until(ben, () => /your move/.test($('#pane1 .dhead')?.textContent));
		await cell(ben, 1, 4).click(); // the other member of team B
		await marked(4, 'O');
		await cell(cy, 0, 2).click();
		await until(host, () => !!m.final);
		await results([0, 1, 0, 1]);
		for (const [page, seat, words] of [
			[host, 0, /You win the match/],
			[cy, 0, /You win the match/],
			[ben, 1, /Asha & Cy wins the match/],
			[dev, 1, /Asha & Cy wins the match/],
		])
			assert.match(await text(page, `#pane${seat} .stage .res`), words);
		for (const page of all) {
			await until(page, () => grp.board.rows.length === 1);
			assert.deepEqual(
				await page.evaluate(() => {
					const row = grp.board.rows[0];
					return [row.sides, row.champ];
				}),
				[['Asha & Cy', 'Ben & Dev'], 0],
			);
		}
		for (const page of [ben, cy, dev])
			await until(page, () => store.history.some((x) => x.g === 'ttt'));
		step('any teammate can move; both sides get the result and scoreboard');

		// a tap made on the board, arriving after the result replaced it, must not press what is there now
		const path = await cy.evaluate(() =>
			pathOf($('#pane0 [data-act="hub"]'), pane(0)),
		);
		await cy.evaluate(
			(path) => grTell({ t: 'p-ev', type: 'click', path, paint: '1' }),
			path,
		);
		await host.waitForTimeout(500);
		assert.equal(await screenOn(host), 'match');
		assert.equal(await final(), true);
		step('a late tap from an old screen is ignored');

		await ben.locator('#pane1 [data-act="again"]').click();
		for (const page of all)
			await until(
				page,
				() => !!$('.pane:not(#watch) .stage[data-phase="ready"]'),
			);
		await hub();
		assert.match(
			await host.evaluate(() => $('#roomboard').textContent),
			/Asha & Cy 1–0 Ben & Dev.*WIN/s,
		);
		assert.match(
			await ben.evaluate(() => $('#roomboard').textContent),
			/Asha & Cy 1–0 Ben & Dev.*LOSS/s,
		);
		assert.deepEqual(
			await cy.evaluate(() => $$('.rb-who b').map((el) => el.textContent)),
			['1', '1', '0', '0'],
		);
		step('a player can rematch, and the win counts for the whole team');

		/* ── sitting out, and a host who only watches ── */
		await start('ttt', [-1, 0, 1, -1]);
		for (const page of all)
			await until(page, () => document.body.dataset.screen === 'match');
		assert.deepEqual(await Promise.all(all.map(seatOn)), [
			'watch',
			'0',
			'1',
			'watch',
		]);
		await ben.locator('#pane0 .stage button').click();
		await cy.locator('#pane1 .stage button').click();
		for (const page of [host, dev]) {
			await until(page, () => !!$('#watch .watch-board .ttt'));
			assert.equal(await page.locator('#pane0').isVisible(), false);
			assert.equal(await page.locator('#watch').isVisible(), true);
		}
		// a phone that is sitting out cannot move, even if it tries
		await dev.evaluate(() =>
			grTell({ t: 'p-ev', type: 'click', path: [1, 1, 0] }),
		);
		await host.waitForTimeout(500);
		assert.equal(await host.evaluate(() => $$('#pane0 .cell svg').length), 0);
		for (const [page, seat, i] of [
			[ben, 0, 0],
			[cy, 1, 3],
			[ben, 0, 1],
			[cy, 1, 4],
			[ben, 0, 2],
		]) {
			await until(page, () =>
				/your move/.test(
					document.querySelector(`#pane${document.body.dataset.seat} .dhead`)
						?.textContent,
				),
			);
			await cell(page, seat, i).click();
		}
		await until(host, () => !!m.final);
		await results([-1, 0, 1, -1]);
		assert.match(await text(dev, '#watch .res'), /Ben wins the match/);
		await host.locator('#watch [data-act="again"]').click();
		await until(ben, () => !!$('#pane0 .stage[data-phase="ready"]'));
		await until(dev, () => !$('#watch [data-act]') && !!$('#watch .gtitle'));
		step('phones sitting out watch the board and the result');
		await hub();

		/* ── phones that lock, reload, join late and leave ── */
		await start('ttt', [0, 1, -1, 1]);
		await host.locator('#pane0 .stage button').click();
		await ben.locator('#pane1 .stage button').click();
		await cell(host, 0, 0).click();
		await cut(ben, true);
		await until(host, () => grp.players[1].off);
		assert.equal(await bar(host), '', 'a teammate is still there');
		await cut(dev, true);
		await until(host, () => grp.players[3].off);
		assert.match(await bar(host), /Waiting for Ben, Dev/);
		await until(cy, () =>
			/Waiting for Ben, Dev/.test($('#linkbar')?.textContent),
		);
		await cut(ben, false);
		await cut(dev, false);
		await until(host, () => !grp.players[1].off && !grp.players[3].off);
		await until(host, () => !$('#linkbar'));
		await until(cy, () => !$('#linkbar'));
		await reload(ben);
		await until(ben, () => grp?.view?.seat === 1 && !!$('#pane1 .ttt'));
		await cell(ben, 1, 4).click();
		await until(host, () => $$('#pane0 .cell svg').length === 2);
		await reload(cy);
		await until(cy, () => !!$('#watch .watch-board .ttt'));
		step('a locked or reloaded phone gets its side back, a watcher the board');

		const eve = await phone('Eve');
		await eve.evaluate((room) => {
			go('room', { mode: 'group' });
			grJoin(room);
		}, room);
		await until(eve, () => !!$('#watch .watch-board .ttt'));
		step('a late joiner watches the match in progress');

		await ben.evaluate(() => grLeave());
		await until(host, () => grp.gone[1]);
		assert.equal(await screenOn(host), 'match');
		await until(dev, () => /Dev/.test($('#pane1 .pname').textContent));
		await dev.evaluate(() => grLeave());
		for (const page of [host, cy, eve])
			await until(page, () => document.body.dataset.screen === 'hub');
		assert.match(await text(host, '.egg-toast'), /Dev left/);
		await eve.evaluate(() => grLeave());
		step('a team plays on without one of them, and ends when it has nobody');

		for (const page of [ben, dev]) {
			await page.evaluate((room) => {
				go('room', { mode: 'group' });
				grJoin(room);
			}, room);
			await until(page, () => grp && grp.me > 0);
		}
		// Dev and Ben rejoined, so they hold new seats: index them as the host sees them
		const seats = await host.evaluate(() =>
			['Asha', 'Ben', 'Cy', 'Dev'].map((name) =>
				grp.players.findIndex((p) => p.name === name && !p.gone),
			),
		);
		const startFour = (id, sides) => {
			const bySeat = [];
			seats.forEach((seat, i) => (bySeat[seat] = sides[i]));
			return host.evaluate(
				({ id, bySeat }) =>
					pairStart(
						GAMES.find((g) => g.id === id),
						Array.from(bySeat, (side) => side ?? -1),
					),
				{ id, bySeat },
			);
		};

		/* ── every two-player game, to its result ── */
		const teamGames = games
			.filter((g) => g.teams && (!only || only.includes(g.id)))
			.map((g) => g.id);
		const failed = [];
		for (const [n, id] of teamGames.entries()) {
			// alternate: the host playing in a 2 v 2, and the host and one other watching two guests
			const sides = n % 2 ? [-1, 0, 1, -1] : [0, 1, 0, 1];
			const began = Date.now();
			try {
				for (const page of all)
					await page.evaluate(() => ((window.known = {}), (window.typed = 0)));
				const rows = await host.evaluate(() => grp.board.rows.length);
				await startFour(id, sides);
				for (const page of all)
					await until(page, () => document.body.dataset.screen === 'match');
				await playOut(sides);
				await results(sides);
				for (const page of all)
					await until(page, (rows) => grp.board.rows.length === rows + 1, rows);
				assert.deepEqual(errors, []);
				console.log(
					`    ${id}: ${sides[0] < 0 ? 'host watching' : '2 v 2'}, ${Math.round((Date.now() - began) / 1000)}s`,
				);
			} catch (error) {
				for (const [i, page] of [host, ben, cy, dev].entries())
					if (process.env.FACEOFF_DEBUG)
						console.log(
							i,
							await page.evaluate(() =>
								[
									document.body.dataset.screen,
									document.body.dataset.seat,
									...[0, 1].map(
										(p) =>
											`${p}:${$(`#pane${p} .stage`).dataset.phase} ${$(`#pane${p} .stage`).textContent.replace(/\s+/g, ' ').slice(0, 160)}`,
									),
								].join(' | '),
							),
						);
				failed.push(`${id}: ${error.message.split('\n')[0]}`);
				console.log(`    ✗ ${id}: ${error.message.split('\n')[0]}`);
				errors.length = 0;
			}
			await hub();
		}
		assert.deepEqual(failed, []);
		step(`${teamGames.length} two-player games reach a result on every phone`);

		/* ── a long evening: the scoreboard outgrows one JSON message ── */
		const long = await host.evaluate(() => {
			const row = grp.board.rows[0];
			for (let i = 0; i < 120; i++) grp.board.rows.push({ ...row });
			grSend({ t: 'board', b: grp.board });
			return [grp.board.rows.length, JSON.stringify(grp.board).length];
		});
		assert(long[1] > 16300);
		await until(ben, (rows) => grp.board.rows.length === rows, long[0]);
		await host.evaluate(() => (grp.board.rows.length = 0));
		step(`a ${Math.round(long[1] / 1024)} KB scoreboard still arrives`);

		/* ── everyone at once: every one-score game through the room ── */
		const together = games
			.filter((g) => g.all && (!only || only.includes(g.id)))
			.map((g) => g.id);
		for (const id of together) {
			await host.evaluate((id) => grStart(GAMES.find((g) => g.id === id)), id);
			for (const page of all) {
				await until(
					page,
					(id) => m?.game.id === id && !!$('#pane0 .stage button'),
					id,
				);
				await page.locator('#pane0 .stage button').click();
			}
			for (const page of all)
				await until(page, () => $('#pane0 .stage').dataset.phase === 'playing');
			for (const [i, page] of all.entries())
				await page.evaluate((score) => {
					makeCtx(0).done(score, String(score));
				}, i + 1);
			for (const page of all)
				await until(page, () => !!$('#pane0 .stage[data-phase="result"]'));
			assert.deepEqual(errors, [], id);
			await hub();
		}
		step(`${together.length} games run with all four playing at once`);

		/* ── the host reloading mid-match ── */
		await startFour('connect4', [0, 1, 0, 1]);
		await until(ben, () => document.body.dataset.screen === 'match');
		await reload(host);
		await until(host, () => grp?.role === 'host');
		for (const page of [ben, cy, dev])
			await until(
				page,
				() => grp && !grp.down && document.body.dataset.screen === 'hub',
				undefined,
				40000,
			);
		step('a host who reloads keeps the room and brings everyone back');

		assert.deepEqual(errors, []);
		console.log('PASS: rooms play every game, all at once or in two teams');
	} finally {
		await browser.close();
	}
})().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
