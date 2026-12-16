'use strict';

(() => {
	'use strict';

	/* Six more head-to-head games: two boards, a take-away puzzle, a dice gamble, a penalty duel and a tap tug. */

	/* Both halves draw the same turn-based board. view(p) returns the markup; tap(p, key) handles a data-i button. */
	function drawBoth(cs, view, tap) {
		cs.forEach((c) => {
			c.stage.innerHTML = view(c.p);
			c.stage.onclick = (e) => {
				const b = e.target.closest('button[data-i]');
				if (b) tap(c.p, b.dataset.i);
			};
		});
	}
	const status = (p, turn, mine) =>
		turn === p
			? `<b>${esc(nameOf(p))}</b>, ${mine}`
			: `${esc(nameOf(turn))} is up…`;
	const finish = (cs, winner, label) =>
		cs.forEach((c) => c.done(winner === c.p ? 1 : 0, label(c.p)));
	const outcome = (winner, won) => (p) =>
		winner < 0 ? 'Draw' : winner === p ? won : 'Beaten';
	const disc = (v) => (v === null ? '' : `<span class="disc p${v}"></span>`);
	const grid = (cls, size, board, hints, line) =>
		`<div class="grid ${cls}" style="--n:${size}">${board.map((v, i) => `<button type="button" class="sq${hints.has(i) ? ' hint-sq' : ''}${line?.includes(i) ? ' win' : ''}" data-i="${i}" aria-label="Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}: ${v === null ? 'empty' : esc(nameOf(v))}">${disc(v)}</button>`).join('')}</div>`;

	/* ── Reversi ─────────────────────────────────────────── */
	registerGame({
		id: 'reversi',
		turnBased: true,
		name: 'Reversi',
		icon: '⚫',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		blurb: 'Trap a line of discs to flip it. Most discs wins.',
		config: (i) => ({ first: i % 2 }),
		intro: (c) =>
			`Place a disc so it traps theirs in a line<br><small>Trapped discs flip to you. ${esc(nameOf(c.first))} starts.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			const N = REVERSI_SIZE;
			const board = reversiStart();
			let turn = c0.cfg.first;
			let over = false;
			const count = (p) => board.filter((v) => v === p).length;

			function render() {
				const moves = new Set(over ? [] : reversiMoves(board, turn));
				drawBoth(
					cs,
					(p) =>
						`<div class="dhead">${over ? 'Board closed' : status(p, turn, 'place a disc')} · discs <b>${count(p)}</b> – <b>${count(1 - p)}</b></div>${grid('rev', N, board, p === turn ? moves : new Set())}`,
					move,
				);
			}
			function move(p, key) {
				const i = +key;
				const flips = reversiFlips(board, i, p);
				if (over || p !== turn || !flips.length) return;
				[i, ...flips].forEach((k) => (board[k] = p));
				sfx.key();
				if (reversiMoves(board, 1 - p).length) turn = 1 - p;
				else if (!reversiMoves(board, p).length) over = true;
				render();
				if (!over) return focus(turn);
				const a = count(0),
					b = count(1);
				const winner = a === b ? -1 : a > b ? 0 : 1;
				cs[0].after(1400, () => finish(cs, winner, (q) => `${count(q)} discs`));
			}

			render();
			focus(turn);
		},
	});

	/* ── Five in a Row ───────────────────────────────────── */
	const FIVE_SIZE = 9;
	registerGame({
		id: 'five',
		turnBased: true,
		name: 'Five in a Row',
		icon: '✳️',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		blurb: 'Gomoku on a small board. Line up five before they do.',
		config: (i) => ({ first: i % 2 }),
		intro: (c) =>
			`Get <b>five in a row</b>, any direction<br><small>${esc(nameOf(c.first))} places first.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			const board = Array(FIVE_SIZE * FIVE_SIZE).fill(null);
			let turn = c0.cfg.first;
			let line = null;
			let over = false;

			function render() {
				drawBoth(
					cs,
					(p) =>
						`<div class="dhead">${over ? (line ? `<b>${esc(nameOf(turn))}</b> wins!` : 'A draw') : status(p, turn, 'place a stone')}</div>${grid('five', FIVE_SIZE, board, new Set(), line)}`,
					move,
				);
			}
			function move(p, key) {
				const i = +key;
				if (over || p !== turn || board[i] !== null) return;
				board[i] = p;
				sfx.key();
				line = fiveLine(board, i, FIVE_SIZE);
				over = !!line || board.every((v) => v !== null);
				if (!over) turn = 1 - p;
				render();
				if (!over) return focus(turn);
				const winner = line ? p : -1;
				cs[0].after(1400, () =>
					finish(cs, winner, outcome(winner, 'Five in a row')),
				);
			}

			render();
			focus(turn);
		},
	});

	/* ── Last Match ──────────────────────────────────────── */
	registerGame({
		id: 'nim',
		turnBased: true,
		name: 'Last Match',
		icon: '🔥',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		blurb: 'Take one, two or three. Whoever takes the last match loses.',
		config: (i) => ({ first: i % 2, matches: 15 + Math.floor(rand(0, 7)) }),
		intro: (c) =>
			`<b>${c.matches}</b> matches. Take 1, 2 or 3 each turn<br><small>Take the last one and you lose. ${esc(nameOf(c.first))} starts.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			let left = c0.cfg.matches;
			let turn = c0.cfg.first;

			function render() {
				drawBoth(
					cs,
					(p) =>
						`<div class="dhead">${left ? status(p, turn, 'take some') : 'All gone'} · <b>${left}</b> left</div><div class="matches" aria-hidden="true">${'<i></i>'.repeat(left)}</div>${p === turn && left ? `<div class="btns">${[1, 2, 3].map((n) => `<button class="btn" type="button" data-i="${n}"${n > left ? ' disabled' : ''}>Take ${n}</button>`).join('')}</div>` : ''}`,
					take,
				);
			}
			function take(p, key) {
				const n = +key;
				if (!left || p !== turn || n > left) return;
				left -= n;
				sfx.key();
				turn = 1 - p;
				render();
				if (left) return focus(turn);
				const winner = turn; // the other player took the last one
				cs[0].after(900, () =>
					finish(cs, winner, outcome(winner, 'Left them the last match')),
				);
			}

			render();
			focus(turn);
		},
	});

	/* ── Pig Dice ────────────────────────────────────────── */
	const PIG_GOAL = 30;
	const PIPS = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
	registerGame({
		id: 'pig',
		turnBased: true,
		name: 'Pig Dice',
		icon: '🎲',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		blurb: 'Roll to build a pot, bank it before a one wipes it out.',
		config: (i) => ({ first: i % 2 }),
		intro: () =>
			`First to <b>${PIG_GOAL}</b> wins<br><small>Keep rolling to grow your pot, or bank it. Roll a 1 and the pot is gone.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			const score = [0, 0];
			let turn = c0.cfg.first;
			let pot = 0;
			let face = 0;
			let note = 'Roll the die';
			let over = false;

			function render() {
				drawBoth(
					cs,
					(p) =>
						`<div class="dhead">${over ? 'Game over' : status(p, turn, 'your roll')} · <b>${score[p]}</b> – <b>${score[1 - p]}</b></div><div class="die" aria-label="${face ? `Rolled ${face}` : 'Die'}">${face ? PIPS[face - 1] : '🎲'}</div><div class="lbl">${esc(note)} · pot <b>${pot}</b></div>${p === turn && !over ? `<div class="btns"><button class="btn" type="button" data-i="roll">Roll</button><button class="btn ghost" type="button" data-i="bank"${pot ? '' : ' disabled'}>Bank ${pot}</button></div>` : ''}`,
					act,
				);
			}
			function act(p, what) {
				if (over || p !== turn) return;
				if (what === 'roll') {
					face = 1 + Math.floor(Math.random() * 6);
					sfx.tick();
					if (face === 1) {
						note = `${nameOf(p)} rolled a 1`;
						pot = 0;
						turn = 1 - p;
					} else {
						pot += face;
						note = `${nameOf(p)} rolled ${face}`;
						if (score[p] + pot >= PIG_GOAL) return bank(p);
					}
				} else if (pot) return bank(p);
				render();
				focus(turn);
			}
			function bank(p) {
				score[p] += pot;
				note = `${nameOf(p)} banked ${pot}`;
				pot = 0;
				sfx.lock();
				over = score[p] >= PIG_GOAL;
				if (!over) turn = 1 - p;
				render();
				if (!over) return focus(turn);
				cs[0].after(1200, () => finish(cs, p, (q) => `${score[q]} points`));
			}

			render();
			focus(turn);
		},
	});

	/* ── Penalty Shootout ────────────────────────────────── */
	const GOAL_SPOTS = ['🔴 Red post', '⚪ Middle', '🔵 Blue post']; // colours, because the far player sees left and right swapped
	registerGame({
		id: 'penalty',
		name: 'Penalty Shootout',
		icon: '⚽',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		quickNext: true,
		rounds: 6,
		blurb: 'Secretly aim and dive. Outguess the keeper, then swap.',
		config: (i) => ({ shooter: i % 2 }),
		intro: (c) =>
			`<b>${esc(nameOf(c.shooter))}</b> shoots, <b>${esc(nameOf(1 - c.shooter))}</b> keeps<br><small>Both pick in secret. Same spot means a save.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			const { shooter } = c0.cfg;
			const pick = [null, null];
			turns(
				(p, next) => {
					const st = cs[p].stage;
					st.innerHTML = `<div class="gname">${p === shooter ? 'Shoot' : 'Dive'}</div><div class="lbl"><b>${esc(nameOf(p))}</b>, ${p === shooter ? 'where do you shoot?' : 'which way do you dive?'}</div><div class="choices">${GOAL_SPOTS.map((t, i) => `<button class="choice" type="button" data-i="${i}">${t}</button>`).join('')}</div>`;
					$$('.choice', st).forEach((b) => {
						b.onclick = () => {
							if (pick[p] !== null) return;
							pick[p] = +b.dataset.i;
							sfx.lock();
							st.innerHTML = `<div class="res tie">Locked in ✓</div><div class="hint">Waiting for ${esc(nameOf(1 - p))}…</div>`;
							next();
						};
					});
				},
				() => {
					const saved = pick[0] === pick[1];
					const winner = saved ? 1 - shooter : shooter;
					finish(
						cs,
						winner,
						() =>
							`${saved ? '🧤 Saved' : '⚽ Goal'} · shot ${GOAL_SPOTS[pick[shooter]]}, dive ${GOAL_SPOTS[pick[1 - shooter]]}`,
					);
				},
			);
		},
	});

	/* ── Tug of War ──────────────────────────────────────── */
	const TUG_LEAD = 12; // taps ahead that wins outright
	const TUG_MS = 15000;
	registerGame({
		id: 'tug',
		name: 'Tug of War',
		icon: '🪢',
		group: 'reflex',
		lowerIsBetter: false,
		duel: true,
		splitOnly: true,
		blurb: `Tap to drag the knot. Get ${TUG_LEAD} taps ahead to win.`,
		config: () => ({}),
		intro: () =>
			`Tap your half to pull<br><small>Lead by ${TUG_LEAD} taps to win, or be ahead after ${TUG_MS / 1000} seconds.</small>`,
		play(c0, c1) {
			const cs = [c0, c1];
			const taps = [0, 0];
			let open = false;
			let over = false;
			cs.forEach((c) => {
				c.stage.innerHTML =
					'<div class="gname">Get ready</div><div class="tug" role="img" aria-label="Rope"><i class="knot"></i></div><div class="lbl">Pull the knot to your side</div>';
				c.stage.onpointerdown = () => {
					if (!open || over) return;
					taps[c.p]++;
					buzz(6);
					sfx.key();
					move();
					if (Math.abs(taps[0] - taps[1]) >= TUG_LEAD) end();
				};
			});
			function move() {
				cs.forEach((c) => {
					const lead = taps[c.p] - taps[1 - c.p];
					$('.knot', c.stage).style.top = `${50 + (lead / TUG_LEAD) * 46}%`;
				});
			}
			function end() {
				if (over) return;
				over = true;
				const lead = taps[0] - taps[1];
				const winner = lead ? (lead > 0 ? 0 : 1) : -1;
				finish(cs, winner, (p) => `${taps[p]} pulls`);
			}
			c0.after(1500, () => {
				open = true;
				cs.forEach((c) => ($('.gname', c.stage).textContent = 'PULL!'));
				sfx.go();
			});
			c0.after(1500 + TUG_MS, end);
		},
	});

	registerGame({
		id: 'auction',
		name: 'Blind Auction',
		icon: '🪙',
		group: 'brain',
		lowerIsBetter: false,
		duel: true,
		rounds: 1,
		blurb: 'Spend ten coins across five secret bids. Win the most lots.',
		config: () => ({}),
		intro: () =>
			'Both bids are spent, even on a tie.<br><small>Higher bid wins the lot. Equal bids leave it unsold. Look away while your rival bids.</small>',
		play(...cs) {
			const coins = [10, 10],
				won = [0, 0];
			let lot = 1,
				note = '10 coins each';
			function bid() {
				const picks = [null, null];
				turns(
					(p, next) => {
						const st = cs[p].stage;
						st.innerHTML = `<div class="dhead">Lot ${lot}/5 · You won ${won[p]} · ${coins[p]} coins left</div><div class="bid-pad">${Array.from({ length: coins[p] + 1 }, (_, i) => '<button type="button" class="choice">' + i + '</button>').join('')}</div><small>Tap your bid · ${note}</small>`;
						$$('.choice', st).forEach(
							(button, i) =>
								(button.onclick = () => {
									if (picks[p] !== null) return;
									picks[p] = i;
									coins[p] -= i;
									sfx.lock();
									st.innerHTML = '<div class="lbl">Bid sealed ✓</div>';
									next();
								}),
						);
					},
					() => {
						const winner =
							picks[0] === picks[1] ? -1 : Number(picks[1] > picks[0]);
						if (winner >= 0) won[winner]++;
						note = 'Bids ' + picks.join(' : ');
						cs.forEach(
							({ p, stage }) =>
								(stage.innerHTML = `<div class="gname">${winner < 0 ? 'Unsold' : winner === p ? 'You won' : 'Rival won'}</div><div class="lbl">You bid ${picks[p]} · Rival bid ${picks[1 - p]}<br>Lots ${won[p]} – ${won[1 - p]}<br>Coins left ${coins[p]} – ${coins[1 - p]}</div>`),
						);
						cs[0].after(1600, () => {
							if (++lot <= 5) return bid();
							cs.forEach((c) =>
								c.done(
									won[c.p],
									won[c.p] + ' lots · ' + coins[c.p] + ' coins left',
								),
							);
						});
					},
					lot > 1,
				);
			}
			bid();
		},
	});

	registerGame({
		id: 'territory',
		name: 'Territory',
		icon: '🏁',
		group: 'reflex',
		duel: true,
		splitOnly: true,
		lowerIsBetter: false,
		blurb: 'Race to claim the same 16 squares. First to nine wins.',
		config: () => ({}),
		intro: () =>
			'Tap empty squares after GO.<br><small>Each numbered square belongs to the first player to tap it. Most squares after 12 seconds wins.</small>',
		play(...cs) {
			const cells = Array(16).fill(null),
				scores = [0, 0];
			let open = false;
			const end = (square = null) => {
				open = false;
				const reason =
					square === null
						? 'Time up'
						: `Square ${Number(square) + 1} was the last claim`;
				cs.forEach((c) =>
					c.done(scores[c.p], `${scores[c.p]} squares<small>${reason}</small>`),
				);
			};
			function draw() {
				drawBoth(
					cs,
					(p) =>
						`<div class="dhead">${open ? 'GO' : 'Ready…'} · You ${scores[p]} – ${scores[1 - p]}</div><div class="claim-grid">${cells.map((v, i) => `<button type="button" data-i="${i}" ${v === null ? '' : 'disabled'} style="background:${v === null ? '#ffffff23' : 'var(--p' + v + ')'}">${v === null ? i + 1 : v === p ? '✓' : '×'}</button>`).join('')}</div>`,
					(p, i) => {
						if (!open || cells[i] !== null) return;
						cells[i] = p;
						scores[p]++;
						sfx.key();
						if (scores[p] === 9 || !cells.includes(null)) return end(i);
						draw();
					},
				);
			}
			draw();
			cs[0].after(1200, () => {
				open = true;
				sfx.go();
				draw();
			});
			cs[0].after(13200, end);
		},
	});

	registerGame({
		id: 'fakeout',
		name: 'Fake Out',
		icon: '🎭',
		group: 'reflex',
		duel: true,
		splitOnly: true,
		rounds: 4,
		lowerIsBetter: false,
		blurb: 'Send decoys to bait a false start. Swap roles each round.',
		config: (i) => ({ caller: i % 2 }),
		intro: ({ caller }) =>
			esc(nameOf(caller)) +
			' calls the signal.<br><small>Caller gets two decoys before automatic GO at 6s. Rival taps only on GO, within 900 ms.</small>',
		play(...cs) {
			const caller = cs[0].cfg.caller,
				other = 1 - caller;
			let left = 2,
				go = false,
				locked = false;
			const signal = (text) =>
				($('.gname', cs[other].stage).textContent = text);
			const end = (hit) =>
				finish(cs, hit ? other : caller, () =>
					hit
						? 'Reacted to GO in time'
						: go
							? 'Missed GO · 900 ms elapsed'
							: 'False start · tapped before GO',
				);
			cs[caller].stage.innerHTML =
				'<div class="lbl">Trick your rival</div><div class="btns"><button class="btn ghost">Decoy ×2</button><button class="btn">Send GO</button></div>';
			cs[other].stage.innerHTML =
				'<div class="gname">Wait…</div><button class="btn">React</button>';
			const [fake, real] = $$('button', cs[caller].stage);
			function send() {
				if (go) return;
				go = true;
				fake.disabled = real.disabled = true;
				signal('GO!');
				sfx.tick();
				cs[0].after(900, () => end(false));
			}
			fake.onclick = () => {
				if (!left || go || locked) return;
				locked = true;
				fake.disabled = real.disabled = true;
				fake.textContent = 'Decoy ×' + --left;
				signal(left ? 'NO!' : 'G0?');
				sfx.tick();
				cs[0].after(450, () => {
					if (go) return;
					signal('Wait…');
					locked = false;
					fake.disabled = !left;
					real.disabled = false;
				});
			};
			real.onclick = () => {
				if (!locked) send();
			};
			$('button', cs[other].stage).onclick = () => end(go);
			cs[0].after(6000, send);
		},
	});
})();
