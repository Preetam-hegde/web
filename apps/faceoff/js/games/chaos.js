(() => {
	'use strict';

	/* The Chaos shelf: loud, silly, short. Everything is plain DOM with tap input, so two-phone mirroring works. */

	Object.assign(GAME_ICONS, {
		sumo: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="12" r="2.5"/><circle cx="15.5" cy="12" r="2.5"/>',
		potato:
			'<circle cx="10" cy="14" r="7"/><path d="m15 9 3-3M18 3v1M21 6h-1M20.5 3.500 19.500 4.500"/>',
		snap: '<rect x="3" y="6" width="11" height="15" rx="2"/><path d="M9 3h10a2 2 0 0 1 2 2v12"/>',
		chicken:
			'<path d="M3 18h11v4M14 18l3 4M5 13h7M3 9h6"/><circle cx="17" cy="11" r="4"/>',
		mayhem:
			'<path d="m12 2 2.500 6 6.500-2-3 6 4 4-6.500 1-1 5-3.500-4.500L5 21l1-6.500L2 11l6.500-1z"/>',
	});

	const stamp = (word, note = '') =>
		`<div class="chaos-stamp" role="status"><b>${word}</b>${note ? `<small>${note}</small>` : ''}</div>`;
	/* Both halves end on the same beat, after a moment to take in what happened. */
	function settle(cs, winner, stampFor, label) {
		cs.forEach((c) =>
			$('.chaos', c.stage).insertAdjacentHTML('beforeend', stampFor(c.p)),
		);
		cs[0].after(1100, () =>
			cs.forEach((c) => c.done(winner === c.p ? 1 : 0, label(c.p))),
		);
	}
	function arena(c, cls, html) {
		c.stage.classList.add('chaos-stage');
		c.stage.innerHTML = `<div class="chaos ${cls}">${html}</div>`;
		return $('.chaos', c.stage);
	}

	/* ── Sumo Smash ──────────────────────────────────────── */
	const SUMO_MS = 20000;
	const needleAt = (ms) => 1 - Math.abs(((ms / 650) % 2) - 1); // 0..1..0
	registerGame({
		id: 'sumo',
		name: 'Sumo Smash',
		icon: '🍑',
		group: 'chaos',
		lowerIsBetter: false,
		duel: true,
		splitOnly: true,
		blurb: 'Time your belly bumps. Shove your rival off the ring.',
		config: () => ({ phase: rand(0, 1300) }),
		intro: () =>
			'Tap <b>SHOVE</b> when the needle is in the gold<br><small>Gold is a mega bump. Red makes you slip. Out of the ring loses.</small>',
		play(...cs) {
			let push = 0, // +1: player 1 is out, -1: player 0 is out
				over = false;
			const t0 = performance.now(),
				ready = [0, 0];
			const boxes = cs.map((c) =>
				arena(
					c,
					'sumo',
					'<div class="sumo-ring"><i class="wrestler foe">😤</i><i class="wrestler me">😠</i></div><output class="chaos-call">Push them out!</output><div class="meter" aria-hidden="true"><i></i></div><button type="button" class="chaos-btn">SHOVE</button>',
				),
			);
			function draw() {
				cs.forEach((c) => {
					const mine = c.p ? -push : push;
					$('.sumo-ring', c.stage).style.setProperty('--push', mine.toFixed(3));
				});
			}
			function end() {
				if (over) return;
				over = true;
				const winner = Math.abs(push) < 0.001 ? -1 : push > 0 ? 0 : 1;
				sfx.boom();
				settle(
					cs,
					winner,
					(p) =>
						stamp(
							winner < 0 ? 'STUCK!' : 'KO!',
							winner < 0
								? 'Dead centre'
								: winner === p
									? 'You win'
									: 'Out you go',
						),
					(p) =>
						winner < 0
							? 'Dead centre'
							: winner === p
								? 'Ring champion'
								: 'Bounced out',
				);
			}
			cs.forEach((c, i) => {
				$('.chaos-btn', c.stage).onpointerdown = (e) => {
					const now = tsOf(e);
					if (over || now < ready[i]) return;
					ready[i] = now + 320;
					const k = needleAt(now - t0 + c.cfg.phase),
						off = Math.abs(k - 0.5),
						power = off < 0.11 ? 0.26 : off < 0.3 ? 0.1 : -0.12;
					push = Math.max(-1, Math.min(1, push + (i ? -power : power)));
					$('.chaos-call', c.stage).textContent =
						power > 0.2 ? 'MEGA BUMP!' : power > 0 ? 'bonk' : 'whoops, slipped';
					boxes[i].dataset.hit =
						power > 0.2 ? 'mega' : power > 0 ? 'ok' : 'slip';
					c.after(260, () => delete boxes[i].dataset.hit);
					buzz(power > 0.2 ? 30 : 8);
					power > 0 ? sfx.stack() : sfx.bad();
					draw();
					if (Math.abs(push) >= 1) end();
				};
			});
			draw();
			cs[0].loop(() => {
				if (over) return false;
				const k = needleAt(performance.now() - t0 + cs[0].cfg.phase);
				cs.forEach((c) => ($('.meter i', c.stage).style.left = `${k * 100}%`));
			});
			cs[0].after(SUMO_MS, end);
		},
	});

	/* ── Hot Potato ──────────────────────────────────────── */
	const TAPS = 3;
	registerGame({
		id: 'potato',
		name: 'Hot Potato',
		icon: '💣',
		group: 'chaos',
		lowerIsBetter: false,
		duel: true,
		splitOnly: true,
		rounds: 3,
		blurb: 'Smack the bomb three times to lob it over. Don’t hold the boom.',
		config: (i) => ({
			first: i % 2,
			fuse: rand(7000, 14000),
			spots: Array.from({ length: 60 }, () => [rand(0, 1), rand(0, 1)]),
		}),
		intro: (c) =>
			`Smack the bomb <b>${TAPS} times</b> to throw it<br><small>The fuse is secret. Whoever holds it at BOOM loses. ${esc(nameOf(c.first))} catches first.</small>`,
		play(...cs) {
			const { fuse, spots, first } = cs[0].cfg;
			let holder = first,
				hits = 0,
				jump = 0,
				throws = 0,
				over = false;
			cs.forEach((c) => {
				arena(
					c,
					'potato',
					'<output class="chaos-call"></output><div class="yard"><button type="button" class="bomb" aria-label="Smack the bomb">💣<span></span></button><div class="incoming" aria-hidden="true">😬</div></div>',
				);
				$('.bomb', c.stage).onpointerdown = () => {
					if (over || holder !== c.p) return;
					hits++;
					jump++;
					sfx.key();
					buzz(10);
					if (hits === TAPS) {
						hits = 0;
						throws++;
						holder = 1 - holder;
						sfx.gate();
					}
					draw();
				};
			});
			function draw() {
				const [x, y] = spots[jump % spots.length];
				cs.forEach((c) => {
					const mine = holder === c.p,
						box = $('.chaos', c.stage);
					box.dataset.holding = mine;
					$('.chaos-call', box).textContent = mine
						? 'YOU’VE GOT IT!'
						: 'Phew… wait for it';
					const bomb = $('.bomb', box);
					bomb.hidden = !mine;
					bomb.style.setProperty('--x', x);
					bomb.style.setProperty('--y', y);
					$('span', bomb).textContent = TAPS - hits;
					$('.incoming', box).hidden = mine;
				});
			}
			draw();
			cs[0].after(fuse * 0.65, () =>
				cs.forEach((c) => ($('.chaos', c.stage).dataset.panic = 'true')),
			);
			cs[0].after(fuse, () => {
				over = true;
				const winner = 1 - holder;
				sfx.boom();
				buzz(120);
				settle(
					cs,
					winner,
					(p) =>
						stamp('BOOM!', p === holder ? 'You’re toast' : 'They’re toast'),
					(p) =>
						`${p === winner ? 'Survived' : 'Got toasted'}<small>${throws} throws before the blast</small>`,
				);
			});
		},
	});

	/* ── Monster Snap ────────────────────────────────────── */
	const MONSTERS = ['👾', '🐙', '🦖', '👻', '🐸', '🦄'];
	const SNAP_GOAL = 4;
	const CARD_MS = 1100;
	registerGame({
		id: 'snap',
		name: 'Monster Snap',
		icon: '👾',
		group: 'chaos',
		lowerIsBetter: false,
		duel: true,
		splitOnly: true,
		rounds: 1,
		blurb: 'Two monsters in a row match? Slap it before they do.',
		config: () => {
			const cards = [Math.floor(rand(0, MONSTERS.length))];
			while (cards.length < 36) {
				const last = cards[cards.length - 1];
				cards.push(
					Math.random() < 0.3
						? last
						: (last + 1 + Math.floor(rand(0, MONSTERS.length - 1))) %
								MONSTERS.length,
				);
			}
			return { cards };
		},
		intro: () =>
			`<b>SLAP</b> when a monster appears twice in a row<br><small>First to ${SNAP_GOAL}. A wrong slap costs a point.</small>`,
		play(...cs) {
			const { cards } = cs[0].cfg,
				score = [0, 0];
			let at = -1,
				claimed = false,
				over = false;
			const frozen = [false, false];
			cs.forEach((c) => {
				arena(
					c,
					'snap',
					'<output class="chaos-call">Watch the cards…</output><button type="button" class="card" aria-label="Slap">❔</button><div class="chaos-score"></div>',
				);
				$('.card', c.stage).onpointerdown = () => {
					const p = c.p;
					if (over || at < 1 || frozen[p]) return;
					const match = cards[at] === cards[at - 1];
					if (match && claimed) return;
					if (match) {
						claimed = true;
						score[p]++;
						sfx.correct();
						say(p, 'SNAP! +1', `${nameOf(p)} got it`);
					} else {
						score[p] = Math.max(0, score[p] - 1);
						frozen[p] = true;
						sfx.bad();
						$('.chaos-call', c.stage).textContent = 'Nope! −1';
					}
					buzz(20);
					tally();
					if (score[p] >= SNAP_GOAL) end();
				};
			});
			function say(p, mine, theirs) {
				cs.forEach(
					(c) =>
						($('.chaos-call', c.stage).textContent = c.p === p ? mine : theirs),
				);
			}
			function tally() {
				cs.forEach(
					(c) =>
						($('.chaos-score', c.stage).textContent =
							`You ${score[c.p]} · Rival ${score[1 - c.p]}`),
				);
			}
			function end() {
				if (over) return;
				over = true;
				const winner = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
				settle(
					cs,
					winner,
					(p) =>
						stamp(
							winner < 0 ? 'TIE!' : winner === p ? 'CHOMP!' : 'EATEN!',
							`${score[p]} – ${score[1 - p]}`,
						),
					(p) => `${score[p]} snaps`,
				);
			}
			function deal() {
				if (over) return;
				if (++at >= cards.length) return end();
				claimed = false;
				frozen.fill(false);
				cs.forEach((c) => {
					const card = $('.card', c.stage);
					card.textContent = MONSTERS[cards[at]];
					card.dataset.tone = cards[at];
					card.dataset.flip = at % 2;
					$('.chaos-call', c.stage).textContent = 'Same as last?';
				});
				sfx.step();
				cs[0].after(CARD_MS, deal);
			}
			tally();
			cs[0].after(700, deal);
		},
	});

	/* ── Cliff Chicken ───────────────────────────────────── */
	const CLIFF = 100; // metres of runway
	const BRAKES = 30; // m/s²
	registerGame({
		id: 'chicken',
		name: 'Cliff Chicken',
		icon: '🐔',
		group: 'chaos',
		lowerIsBetter: true,
		blurb: 'Sprint at the cliff. Brake late, skid close, don’t fly.',
		config: () => ({ accel: rand(8, 15) }),
		intro: () =>
			'Tap <b>BRAKE</b> to skid to a stop<br><small>The chicken keeps sliding. Closest to the edge wins. Over the edge scores nothing.</small>',
		play(ctx) {
			const box = arena(
				ctx,
				'chicken',
				'<output class="chaos-call">Here we go…</output><div class="runway"><div class="road"><i class="bird">🐔</i></div><i class="edge" aria-hidden="true"></i></div><button type="button" class="chaos-btn">BRAKE!</button>',
			);
			const { accel } = ctx.cfg,
				bird = $('.bird', box),
				call = $('.chaos-call', box),
				t0 = performance.now();
			let braked = null,
				over = false;
			const at = (t) => {
				if (braked === null || t < braked)
					return { x: (accel * t * t) / 2, stopped: false };
				const v = accel * braked,
					dt = Math.min(t - braked, v / BRAKES);
				return {
					x: (accel * braked * braked) / 2 + v * dt - (BRAKES * dt * dt) / 2,
					stopped: dt >= v / BRAKES,
				};
			};
			const finish = (score, word, label) => {
				over = true;
				box.insertAdjacentHTML('beforeend', stamp(word, label));
				ctx.after(1000, () =>
					score === null ? ctx.fail(label) : ctx.done(score, label),
				);
			};
			function update() {
				if (over) return false;
				const { x, stopped } = at((performance.now() - t0) / 1000);
				bird.style.setProperty('--x', Math.min(1, x / CLIFF).toFixed(4));
				if (x > CLIFF) {
					box.dataset.fell = 'true';
					sfx.bad();
					finish(null, 'SPLAT!', 'Flew off the cliff');
					return false;
				}
				if (stopped) {
					const gap = Math.round((CLIFF - x) * 100);
					sfx.correct();
					finish(
						gap,
						gap < 300 ? 'INSANE!' : gap < 1200 ? 'BOLD!' : 'CHICKEN!',
						`${(gap / 100).toFixed(2)} m from the edge`,
					);
					return false;
				}
			}
			$('.chaos-btn', box).onpointerdown = (e) => {
				if (braked !== null || over) return;
				braked = Math.max(0, (tsOf(e) - t0) / 1000);
				box.dataset.braking = 'true';
				call.textContent = 'SKRRRT';
				sfx.lock();
				buzz(25);
			};
			ctx.loop(update);
			ctx.after(Math.sqrt((2 * CLIFF) / accel) * 1000 + 100, update); // the fall still lands if frames stall
		},
	});

	/* ── Micro Mayhem ────────────────────────────────────── */
	const MICRO_COUNT = 8;
	const MICRO_MS = 3200;
	const ODD_PAIRS = [
		['🙂', '🙃'],
		['🐶', '🐺'],
		['🌕', '🌖'],
		['🍎', '🍅'],
		['🕐', '🕑'],
	];
	const MICRO = ['smash', 'odd', 'freeze', 'pop', 'biggest'];
	function microTask(type) {
		if (type === 'odd')
			return {
				type,
				pair: Math.floor(rand(0, ODD_PAIRS.length)),
				at: Math.floor(rand(0, 9)),
			};
		if (type === 'pop')
			return {
				type,
				at: shuffle([...Array(9).keys()]).slice(0, 4),
			};
		if (type === 'biggest')
			return {
				type,
				nums: shuffle(Array.from({ length: 90 }, (_, i) => i + 10)).slice(0, 4),
			};
		return { type };
	}
	const MICRO_UI = {
		smash: {
			shout: 'SMASH ×8!',
			html: () =>
				'<button type="button" class="chaos-btn" data-i="0">🔨 8</button>',
		},
		odd: {
			shout: 'ODD ONE!',
			html: (t) =>
				`<div class="micro-grid">${Array.from({ length: 9 }, (_, i) => `<button type="button" data-i="${i}">${ODD_PAIRS[t.pair][Number(i === t.at)]}</button>`).join('')}</div>`,
		},
		freeze: {
			shout: 'DON’T TOUCH!',
			html: () =>
				'<button type="button" class="chaos-btn tempt" data-i="0">FREE CAKE 🍰</button>',
		},
		pop: {
			shout: 'POP ALL 4!',
			html: (t) =>
				`<div class="micro-grid">${Array.from({ length: 9 }, (_, i) => (t.at.includes(i) ? `<button type="button" data-i="${i}">🎈</button>` : '<span></span>')).join('')}</div>`,
		},
		biggest: {
			shout: 'BIGGEST!',
			html: (t) =>
				`<div class="micro-grid two">${t.nums.map((n, i) => `<button type="button" data-i="${i}">${n}</button>`).join('')}</div>`,
		},
	};
	registerGame({
		id: 'mayhem',
		name: 'Micro Mayhem',
		icon: '🤪',
		group: 'chaos',
		lowerIsBetter: false,
		rounds: 1,
		blurb: 'Eight tiny challenges, three seconds each. Keep up!',
		config: () => {
			const types = shuffle(MICRO);
			while (types.length < MICRO_COUNT)
				types.push(choice(MICRO.filter((t) => t !== types[types.length - 1])));
			return { tasks: types.map(microTask) };
		},
		intro: () =>
			'Read the shout. Do it. <b>Fast.</b><br><small>8 challenges. Most cleared wins; speed breaks ties.</small>',
		play(ctx) {
			const box = arena(
				ctx,
				'mayhem',
				'<div class="micro-dots" aria-hidden="true"></div><output class="chaos-call">Ready?</output><div class="micro-play"></div><div class="micro-fuse" aria-hidden="true"><i></i></div>',
			);
			const call = $('.chaos-call', box),
				play = $('.micro-play', box),
				dots = $('.micro-dots', box),
				fuse = $('.micro-fuse i', box),
				{ tasks } = ctx.cfg,
				results = [];
			let n = 0,
				live = null,
				spent = 0;
			const paintDots = () =>
				(dots.innerHTML = tasks
					.map(
						(_, i) =>
							`<i class="${results[i] === undefined ? '' : results[i] ? 'ok' : 'no'}"></i>`,
					)
					.join(''));
			function start() {
				const task = tasks[n];
				live = { task, t0: performance.now(), count: 0, id: n };
				box.dataset.task = task.type;
				delete box.dataset.verdict;
				call.textContent = MICRO_UI[task.type].shout;
				play.innerHTML = MICRO_UI[task.type].html(task);
				sfx.tick();
				const mine = live;
				ctx.after(MICRO_MS, () => {
					if (live === mine) close(task.type === 'freeze');
				});
			}
			function close(won) {
				spent += live.task.type === 'freeze' ? 0 : performance.now() - live.t0;
				live = null;
				results[n] = won;
				paintDots();
				box.dataset.verdict = won ? 'ok' : 'no';
				call.textContent = won
					? choice(['NAILED IT!', 'YESSS!', 'WOW!'])
					: choice(['OOF!', 'NOPE!', 'YIKES!']);
				play.innerHTML = `<div class="micro-face">${won ? '🤩' : '🫠'}</div>`;
				won ? sfx.correct() : sfx.bad();
				ctx.after(650, () => {
					if (++n < tasks.length) return start();
					const cleared = results.filter(Boolean).length;
					ctx.done(
						cleared * 100000 - Math.round(spent),
						`${cleared} / ${tasks.length} cleared`,
					);
				});
			}
			play.onpointerdown = (e) => {
				const b = e.target.closest('button[data-i]');
				if (!b || !live) return;
				const { task } = live,
					i = +b.dataset.i;
				buzz(8);
				if (task.type === 'freeze') return close(false);
				if (task.type === 'odd') return close(i === task.at);
				if (task.type === 'biggest')
					return close(task.nums[i] === Math.max(...task.nums));
				if (task.type === 'smash') {
					b.textContent = `🔨 ${8 - ++live.count}`;
					sfx.key();
					if (live.count === 8) close(true);
					return;
				}
				if (b.disabled) return;
				b.disabled = true;
				b.textContent = '💥';
				sfx.key();
				if (++live.count === task.at.length) close(true);
			};
			ctx.loop(() => {
				fuse.style.width = live
					? `${Math.max(0, 1 - (performance.now() - live.t0) / MICRO_MS) * 100}%`
					: '0%';
			});
			paintDots();
			ctx.after(500, start);
		},
	});
})();
