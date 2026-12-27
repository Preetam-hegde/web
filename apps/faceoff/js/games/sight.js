(() => {
	'use strict';

	/* Ten more perception duels: Tunnel, Balance Point, Vanishing Point, Average Size, Spin Match, Spirit Level, Drift,
   Keep Tabs, Cube Count and Dim to Bright. Every score is an error or a time, so lower wins. Both players get the same
   setup each round. */

	Object.assign(GAME_ICONS, {
		tunnel:
			'<path d="M4 20v-8a8 8 0 0 1 16 0v8"/><path d="M2 20h20"/><circle cx="12" cy="16" r="2"/>',
		balance:
			'<path d="M12 5v11"/><path d="M4 8h16"/><path d="m12 16-4 5h8z"/><circle cx="4" cy="8" r="2"/><circle cx="20" cy="8" r="2"/>',
		vanish:
			'<path d="M3 21 9 11"/><path d="m21 21-6-10"/><circle cx="12" cy="5" r="2"/>',
		average:
			'<circle cx="6" cy="15" r="3"/><circle cx="16" cy="9" r="6"/><circle cx="17" cy="20" r="2"/>',
		spin: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
		level:
			'<rect x="2" y="8" width="20" height="8" rx="4"/><circle cx="12" cy="12" r="2"/>',
		drift:
			'<path d="M4 7h10"/><path d="M8 12h12"/><path d="M4 17h10"/><path d="m17 9 3 3-3 3"/>',
		tabs: '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="1"/><circle cx="7" cy="17" r="1"/><circle cx="17" cy="17" r="3"/>',
		cubes:
			'<path d="m12 2 8 5v10l-8 5-8-5V7z"/><path d="m4 7 8 5 8-5"/><path d="M12 12v10"/>',
		shadesort: '<path d="M4 20v-5"/><path d="M12 20v-10"/><path d="M20 20V4"/>',
	});

	const WALL = '#5b5580';
	const percent = (err) => `${err.toFixed(1)}% off`;

	/* ── Tunnel: the ball goes out of sight; tap when it reaches the flag ─ */
	registerGame({
		id: 'tunnel',
		name: 'Tunnel',
		icon: '🚇',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'A ball rolls into a tunnel. Tap as it reaches the far end.',
		config: (i) => ({
			enter: pick([0.46, 0.42, 0.38, 0.34, 0.3], i), // a shorter look each round
			exit: rand(0.7, 0.82), // clear of the Rules button in landscape split screen
			ms: rand(1900, 3200), // to cross the whole width
		}),
		intro: () =>
			'The ball keeps its <b>speed</b> in the tunnel<br><small>Tap the moment it reaches the flag.</small>',
		play(ctx) {
			const { stage, cfg } = ctx;
			const [W, H, dpr] = sized(stage, 0.42, 440, 70);
			stage.innerHTML = `<div class="lbl">Watch its speed…</div>${canvasHtml(W, H, dpr)}`;
			const g = $('canvas', stage).getContext('2d'),
				lbl = $('.lbl', stage),
				color = ink(stage);
			g.scale(dpr, dpr);
			const r = 8,
				y = H * 0.72,
				flag = cfg.exit * W,
				due = cfg.exit * cfg.ms;
			const t0 = performance.now();
			ctx.loop(() => {
				const x = ((performance.now() - t0) / cfg.ms) * W,
					gone = x > cfg.enter * W + r;
				g.clearRect(0, 0, W, H);
				g.fillStyle = WALL;
				g.fillRect(0, y + r, W, 3);
				g.fillStyle = '#fff';
				if (!gone) dotAt(g, x, y, r);
				g.fillStyle = '#14104a'; // the tunnel hides whatever is under it
				g.fillRect(cfg.enter * W, y - 3 * r, flag - cfg.enter * W, 4 * r);
				g.fillStyle = color;
				g.fillRect(flag - 1, H * 0.1, 3, y + r - H * 0.1);
				g.fillRect(flag, H * 0.1, 18, 12);
				if (!gone) return;
				lbl.innerHTML = 'Tap when it reaches the <b>flag</b>';
				return false;
			});
			stage.onpointerdown = (e) => {
				const t = tsOf(e) - t0;
				if (t < cfg.enter * cfg.ms) return; // still in plain sight
				const off = t - due;
				ctx.done(
					Math.abs(off),
					`${Math.round(Math.abs(off))} ms <small>${off > 0 ? 'late' : 'early'}</small>`,
				);
			};
			ctx.after(due + 4000, () => ctx.fail('No tap'));
		},
	});

	/* A square board for the tap-a-point games: returns the canvas, its context and side, and a tap reader. */
	function board(stage, label) {
		const [S, , dpr] = sized(stage, 1, 340, 70);
		stage.innerHTML = `<div class="lbl">${label}</div>${canvasHtml(S, S, dpr)}<div class="bar"><i></i></div>`;
		const cv = $('canvas', stage),
			g = cv.getContext('2d'),
			flip = flippedStage(stage);
		g.scale(dpr, dpr);
		return {
			cv,
			g,
			S,
			color: ink(stage),
			lbl: $('.lbl', stage),
			spot: (e) => unitIn(cv, e, flip).map(clamp01),
		};
	}

	/* One tap decides it: the score is how far it lands from `at`, as a % of the board's side. */
	function tapNear(ctx, { cv, spot }, at) {
		cv.onpointerdown = (e) => {
			const [x, y] = spot(e);
			const err = Math.hypot(x - at[0], y - at[1]) * 100;
			ctx.done(err, percent(err));
		};
		limit(ctx, PERC_MS, () => ctx.fail('No tap'));
	}

	/* ── Balance Point: tap the middle of the crowd ─────── */
	registerGame({
		id: 'balance',
		name: 'Balance Point',
		icon: '⚖️',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'A scatter of dots. Tap the one spot where it would balance.',
		config() {
			// a tight knot off to one side plus loose strays, so the middle of the frame is rarely right
			const knot = [rand(0.2, 0.8), rand(0.2, 0.8)],
				dots = [];
			while (dots.length < 9) {
				const d =
					dots.length < 5
						? knot.map((k) => k + rand(-0.16, 0.16))
						: [rand(0.06, 0.94), rand(0.06, 0.94)];
				if (dots.every((q) => Math.hypot(q[0] - d[0], q[1] - d[1]) > 0.07))
					dots.push(d);
			}
			return { dots };
		},
		intro: () =>
			`Every dot weighs the same<br><small>Tap the point they would all <b>balance</b> on. ${PERC_MS / 1000}s.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const b = board(stage, 'Tap the <b>balance point</b>');
			b.g.fillStyle = b.color;
			cfg.dots.forEach(([x, y]) => dotAt(b.g, x * b.S, y * b.S, b.S * 0.028));
			tapNear(ctx, b, balancePoint(cfg.dots));
		},
	});

	/* ── Vanishing Point: where would the lines meet? ───── */
	registerGame({
		id: 'vanish',
		name: 'Vanishing Point',
		icon: '🛤️',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Short lines, one hidden target. Tap where they would all meet.',
		config: (i) =>
			vanishPuzzle(
				pick([3, 2, 2, 2, 2], i),
				pick([0.4, 0.36, 0.32, 0.28, 0.24], i),
			),
		intro: () =>
			`Carry the lines on in your head<br><small>Tap where they <b>meet</b>. ${PERC_MS / 1000}s.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const b = board(stage, 'Tap where the lines <b>meet</b>');
			b.g.strokeStyle = b.color;
			b.g.lineWidth = 3;
			b.g.lineCap = 'round';
			cfg.lines.forEach((ends) =>
				strokePath(b.g, ...ends.map(([x, y]) => [x * b.S, y * b.S])),
			);
			tapNear(ctx, b, cfg.at);
		},
	});

	/* The shell of a "set it with the slider, then lock it" game. */
	const sliderHtml = (label, start, aria) =>
		`<div class="lbl">${label}</div><canvas width="0" height="0"></canvas><label class="sl big"><span>−</span><input type="range" min="0" max="1000" value="${start}" aria-label="${aria}"><span>+</span></label><div class="bar"><i></i></div><button class="btn" type="button" disabled>Lock</button>`;

	/* Lock stays off until the slider has moved; running out of time takes whatever it shows. */
	function lockIn(ctx, redraw, grade) {
		const slider = $('input', ctx.stage),
			btn = $('button', ctx.stage);
		let moved = false;
		slider.oninput = () => {
			moved = true;
			btn.disabled = false;
			redraw();
		};
		const submit = () => (moved ? grade() : ctx.fail('No answer'));
		btn.onclick = submit;
		limit(ctx, PERC_MS, submit);
	}

	/* ── Average Size: six circles flash; make one of average size ─ */
	const AVERAGE_SHOW_MS = 2500;
	registerGame({
		id: 'average',
		name: 'Average Size',
		icon: '🫧',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Six circles flash by. Make one of their average size.',
		config() {
			// radii as a share of the board's width
			const radii = Array.from({ length: 6 }, () => rand(0.035, 0.15));
			return {
				radii,
				mean: radii.reduce((a, b) => a + b) / radii.length,
				start: rint(0, 1000),
			};
		},
		intro: () =>
			'Six circles flash up<br><small>Then size one circle to their <b>average</b>.</small>',
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.innerHTML = sliderHtml(
				'Take in the sizes',
				cfg.start,
				'Set the average size',
			);
			const [W, H, g] = fitCanvas(stage, 0.7, 340),
				slider = $('input', stage),
				color = ink(stage);
			slider.disabled = true;
			const mine = () => 0.03 + (0.14 * slider.value) / 1000;
			g.fillStyle = '#fff';
			cfg.radii.forEach((r, i) =>
				dotAt(
					g,
					(((i % 3) + 0.5) * W) / 3,
					((Math.floor(i / 3) + 0.5) * H) / 2,
					r * W,
				),
			);
			const redraw = () => {
				g.clearRect(0, 0, W, H);
				g.fillStyle = color;
				dotAt(g, W / 2, H / 2, mine() * W);
			};
			ctx.after(AVERAGE_SHOW_MS, () => {
				$('.lbl', stage).innerHTML = 'Set the <b>average</b> size';
				slider.disabled = false;
				redraw();
				lockIn(ctx, redraw, () => {
					const off = (mine() / cfg.mean - 1) * 100;
					ctx.done(
						Math.abs(off),
						`${percent(Math.abs(off))} <small>${off > 0 ? 'too big' : 'too small'}</small>`,
					);
				});
			});
		},
	});

	/* ── Spin Match: watch a dot circle, then set the same speed ─ */
	const SPIN_SHOW_MS = 3000;
	registerGame({
		id: 'spin',
		name: 'Spin Match',
		icon: '🎡',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Watch a dot circle round, then set yours to the same speed.',
		config: () => ({
			rate: rand(0.3, 0.9), // turns a second
			start: rint(0, 1000),
		}),
		intro: () =>
			'Watch how fast the dot goes <b>round</b><br><small>It stops after 3 seconds. Then set yours to match.</small>',
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.innerHTML = sliderHtml(
				'Watch the speed',
				cfg.start,
				'Set the spin speed',
			);
			const [W, , g] = fitCanvas(stage, 1, 260),
				slider = $('input', stage),
				color = ink(stage);
			slider.disabled = true;
			const mine = () => 0.15 + (1.05 * slider.value) / 1000;
			let set = false,
				turns = 0,
				last = performance.now();
			ctx.loop(() => {
				const now = performance.now();
				// added up frame by frame, so moving the slider changes the speed without the dot jumping
				turns += ((now - last) / 1000) * (set ? mine() : cfg.rate);
				last = now;
				const a = turns * 2 * Math.PI,
					c = W / 2,
					R = W * 0.38;
				g.clearRect(0, 0, W, W);
				g.strokeStyle = WALL;
				g.lineWidth = 2;
				g.beginPath();
				g.arc(c, c, R, 0, 6.2832);
				g.stroke();
				g.fillStyle = set ? color : '#fff';
				dotAt(g, c + R * Math.cos(a), c + R * Math.sin(a), W * 0.055);
			});
			ctx.after(SPIN_SHOW_MS, () => {
				set = true;
				slider.disabled = false;
				$('.lbl', stage).innerHTML = 'Match that <b>speed</b>';
				lockIn(
					ctx,
					() => {},
					() => {
						const off = (mine() / cfg.rate - 1) * 100;
						ctx.done(
							Math.abs(off),
							`${percent(Math.abs(off))} <small>${off > 0 ? 'too fast' : 'too slow'}</small>`,
						);
					},
				);
			});
		},
	});

	/* ── Spirit Level: level a line while a tilted frame argues ─ */
	const sign = () => (Math.random() < 0.5 ? -1 : 1);
	registerGame({
		id: 'level',
		name: 'Spirit Level',
		icon: '🫗',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Level the line. The crooked frame round it will not help.',
		// degrees: how far the line starts from level, and how far the frame leans
		config: () => ({
			off: sign() * rand(7, 22),
			frame: sign() * rand(12, 28),
		}),
		intro: () =>
			`Make the line <b>level</b> with your screen<br><small>Ignore the frame. Slide, then lock. ${PERC_MS / 1000}s.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.innerHTML = sliderHtml(
				'Make the line <b>level</b>',
				500,
				'Turn the line',
			);
			const [S, , g] = fitCanvas(stage, 1, 300),
				slider = $('input', stage),
				color = ink(stage);
			// a square backdrop or edge would give level away
			Object.assign($('canvas', stage).style, {
				background: 'none',
				outline: 'none',
			});
			const deg = () => cfg.off + (slider.value - 500) * 0.08;
			const turned = (angle, draw) => {
				g.save();
				g.translate(S / 2, S / 2);
				g.rotate((angle * Math.PI) / 180);
				draw();
				g.restore();
			};
			const redraw = () => {
				g.clearRect(0, 0, S, S);
				g.fillStyle = 'rgba(0, 0, 0, 0.25)';
				dotAt(g, S / 2, S / 2, S * 0.48);
				turned(cfg.frame, () => {
					g.strokeStyle = '#fff';
					g.lineWidth = 4;
					g.strokeRect(-S * 0.28, -S * 0.28, S * 0.56, S * 0.56);
				});
				turned(deg(), () => {
					g.strokeStyle = color;
					g.lineWidth = 5;
					strokePath(g, [-S * 0.21, 0], [S * 0.21, 0]);
				});
			};
			redraw();
			lockIn(ctx, redraw, () => {
				const err = Math.abs(deg());
				ctx.done(err, `${err.toFixed(1)}° off`);
			});
		},
	});

	/* Timed boards shared by Drift, Cube Count and Dim to Bright: total time plus a penalty for each wrong tap. */
	const PENALTY_MS = 3000;
	const ANSWER_MS = 60000;
	const timed = (ctx, t0, wrong) => {
		const ms = performance.now() - t0 + wrong * PENALTY_MS;
		ctx.done(ms, `${secs(ms, 1)}s <small>${wrong} wrong</small>`);
	};
	const oops = () => {
		sfx.bad();
		buzz(30);
	};

	/* ── Drift: most dots wander; which way are the rest heading? ─ */
	// screen angles for right, down, left and up
	const HEADINGS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
	const ARROWS = [
		[2, '←', 'Left'],
		[3, '↑', 'Up'],
		[1, '↓', 'Down'],
		[0, '→', 'Right'],
	];
	registerGame({
		id: 'drift',
		name: 'Drift',
		icon: '🌬️',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'A swarm of dots, a few drifting together. Which way?',
		config: () => ({
			// share = how many of the dots head the same way; fewer each time
			trials: [0.55, 0.42, 0.32, 0.25, 0.19, 0.14].map((share) => ({
				share,
				dir: rint(0, 3),
			})),
		}),
		intro: () =>
			`Some dots drift <b>one way</b>. The rest wander.<br><small>Say which way, six times. A wrong answer adds ${PENALTY_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const [S, , dpr] = sized(stage, 1, 300, 105);
			stage.innerHTML = `<div class="lbl"></div>${canvasHtml(S, S, dpr)}<div class="quad">${ARROWS.map(([d, a, name]) => `<button type="button" data-d="${d}" aria-label="${name}">${a}</button>`).join('')}</div>`;
			const g = $('canvas', stage).getContext('2d'),
				lbl = $('.lbl', stage);
			g.scale(dpr, dpr);
			g.fillStyle = ink(stage);
			const t0 = performance.now();
			let t = 0,
				wrong = 0,
				last = t0,
				dots;
			// each dot lives a fraction of a second, so no single one can be followed to the answer
			const born = () => {
				const { share, dir } = cfg.trials[t];
				const a = Math.random() < share ? HEADINGS[dir] : rand(0, 6.2832);
				return {
					x: Math.random(),
					y: Math.random(),
					vx: Math.cos(a),
					vy: Math.sin(a),
					life: rand(150, 450),
				};
			};
			const show = (note = '') => {
				dots = Array.from({ length: 80 }, born);
				lbl.innerHTML = `Which way? <b>${t + 1}/${cfg.trials.length}</b> ${note}`;
			};
			show();
			ctx.loop(() => {
				const now = performance.now(),
					dt = Math.min(now - last, 50);
				last = now;
				g.clearRect(0, 0, S, S);
				dots.forEach((d, i) => {
					d.life -= dt;
					if (d.life <= 0) d = dots[i] = born();
					d.x = (d.x + (d.vx * dt * 0.35) / 1000 + 1) % 1;
					d.y = (d.y + (d.vy * dt * 0.35) / 1000 + 1) % 1;
					dotAt(g, d.x * S, d.y * S, S * 0.012);
				});
			});
			$('.quad', stage).onpointerdown = (e) => {
				const b = e.target.closest('button');
				if (!b) return;
				const right = +b.dataset.d === cfg.trials[t].dir;
				if (right) sfx.key();
				else {
					wrong++;
					oops();
				}
				if (++t < cfg.trials.length) return show(right ? '✓' : '✗');
				timed(ctx, t0, wrong);
			};
			ctx.after(ANSWER_MS, () => ctx.fail('Too slow'));
		},
	});

	/* ── Keep Tabs: follow the marked dots as they move ─── */
	const TABS_SHOW_MS = 1600;
	const TABS_MOVE_MS = 4000;
	const MISS = 1e6; // outranks any time, so most found wins and speed only breaks a tie
	registerGame({
		id: 'tabs',
		name: 'Keep Tabs',
		icon: '👀',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Mark, shuffle, find. Keep your eyes on several dots at once.',
		config: (i) => ({
			marked: pick([3, 3, 4, 4, 4], i), // the first ones in the list
			dots: tabsPuzzle(8, TABS_MOVE_MS / 1000),
		}),
		intro: (c) =>
			`Follow the <b>${c.marked} marked dots</b><br><small>When everything stops, tap them. Most found wins, then speed.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const b = board(stage, 'Remember the coloured ones');
			const { g, S, color, lbl } = b;
			const pad = S * 0.05,
				at = (dot, s) => tabAt(dot, s).map((v) => pad + v * (S - 2 * pad));
			const picked = [];
			const draw = (s, lit) => {
				g.clearRect(0, 0, S, S);
				cfg.dots.forEach((dot, i) => {
					const [x, y] = at(dot, s);
					g.fillStyle = lit(i) ? color : '#fff';
					dotAt(g, x, y, S * 0.04);
				});
			};
			const end = TABS_MOVE_MS / 1000;
			draw(0, (i) => i < cfg.marked);
			ctx.after(TABS_SHOW_MS, () => {
				const t0 = performance.now();
				lbl.innerHTML = 'Keep your eyes on them';
				ctx.loop(() => {
					const s = Math.min(end, (performance.now() - t0) / 1000);
					draw(s, () => false);
					if (s < end) return;
					ask();
					return false;
				});
			});
			const ask = () => {
				const t1 = performance.now();
				const count = () =>
					(lbl.innerHTML = `Which were marked? <b>${picked.length}/${cfg.marked}</b>`);
				const finish = () => {
					if (!picked.length) return ctx.fail('No picks');
					const hit = picked.filter((i) => i < cfg.marked).length,
						ms = performance.now() - t1;
					ctx.done(
						(cfg.marked - hit) * MISS + ms,
						`${hit}/${cfg.marked} <small>found · ${secs(ms, 1)}s</small>`,
					);
				};
				count();
				b.cv.onpointerdown = (e) => {
					if (picked.length >= cfg.marked) return;
					const [x, y] = b.spot(e).map((v) => v * S);
					const near = cfg.dots.findIndex((dot, i) => {
						const [dx, dy] = at(dot, end);
						return (
							!picked.includes(i) && Math.hypot(dx - x, dy - y) < S * 0.075
						);
					});
					if (near < 0) return;
					picked.push(near);
					sfx.key();
					buzz(8);
					draw(end, (i) => picked.includes(i));
					count();
					if (picked.length === cfg.marked) ctx.after(400, finish);
				};
				limit(ctx, PERC_MS, finish);
			};
		},
	});

	/* ── Cube Count: how many cubes, hidden ones included ─ */
	// a corner of the cube grid on screen, in cube edges: c runs down-right, r down-left, z up
	const iso = (c, r, z) => [(c - r) * 0.866, (c + r) / 2 - z];
	function drawPile(g, S, pile) {
		const n = pile.length,
			tallest = pile[0][0],
			u = S / (n + tallest + 0.4),
			ox = S / 2,
			oy = S / 2 - ((n - tallest) / 2) * u;
		const face = (fill, ...corners) => {
			g.beginPath();
			corners.forEach((corner, i) => {
				const [x, y] = iso(...corner);
				g[i ? 'lineTo' : 'moveTo'](ox + x * u, oy + y * u);
			});
			g.closePath();
			g.fillStyle = fill;
			g.fill();
			g.stroke();
		};
		g.clearRect(0, 0, S, S);
		g.strokeStyle = '#1b1a80';
		g.lineWidth = 1.5;
		g.lineJoin = 'round';
		face('rgba(0, 0, 0, 0.25)', [0, 0, 0], [n, 0, 0], [n, n, 0], [0, n, 0]);
		pile.forEach((row, r) =>
			row.forEach((height, c) => {
				for (let z = 0; z < height; z++) {
					const top = z + 1;
					face(
						'#b9bcf5',
						[c, r + 1, top],
						[c + 1, r + 1, top],
						[c + 1, r + 1, z],
						[c, r + 1, z],
					);
					face(
						'#7d81d6',
						[c + 1, r, top],
						[c + 1, r + 1, top],
						[c + 1, r + 1, z],
						[c + 1, r, z],
					);
					face(
						'#fff',
						[c, r, top],
						[c + 1, r, top],
						[c + 1, r + 1, top],
						[c, r + 1, top],
					);
				}
			}),
		);
	}

	registerGame({
		id: 'cubes',
		name: 'Cube Count',
		icon: '🧊',
		group: 'perception',
		lowerIsBetter: true,
		blurb:
			'Stacks of cubes. Count them all, including the ones you cannot see.',
		config: () => ({
			boards: [
				[3, 3],
				[3, 4],
				[4, 4],
			].map(([n, tallest]) => {
				const pile = cubePile(n, tallest),
					answer = cubeCount(pile);
				// four numbers in a row, with the answer anywhere among them
				return { pile, answer, from: Math.max(1, answer - rint(0, 3)) };
			}),
		}),
		intro: () =>
			`How many <b>cubes</b>? Stacks have no gaps underneath.<br><small>Three piles. A wrong tap adds ${PENALTY_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const [S, , dpr] = sized(stage, 1, 300, 105);
			stage.innerHTML = `<div class="lbl"></div>${canvasHtml(S, S, dpr)}<div class="quad"></div>`;
			const g = $('canvas', stage).getContext('2d'),
				lbl = $('.lbl', stage),
				picks = $('.quad', stage);
			g.scale(dpr, dpr);
			const t0 = performance.now();
			let t = 0,
				wrong = 0;
			const show = () => {
				const { pile, from } = cfg.boards[t];
				lbl.innerHTML = `How many cubes? <b>${t + 1}/${cfg.boards.length}</b>`;
				drawPile(g, S, pile);
				picks.innerHTML = [0, 1, 2, 3]
					.map((k) => `<button type="button">${from + k}</button>`)
					.join('');
			};
			show();
			picks.onpointerdown = (e) => {
				const b = e.target.closest('button');
				if (!b || b.disabled) return;
				if (+b.textContent !== cfg.boards[t].answer) {
					wrong++;
					b.classList.add('bad');
					b.disabled = true;
					return oops();
				}
				sfx.key();
				if (++t < cfg.boards.length) return show();
				timed(ctx, t0, wrong);
			};
			ctx.after(ANSWER_MS, () => ctx.fail('Too slow'));
		},
	});

	/* ── Dim to Bright: tap the tiles from darkest to lightest ─ */
	registerGame({
		id: 'shadesort',
		name: 'Dim to Bright',
		icon: '🔅',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'One colour, many shades. Tap them from darkest to lightest.',
		config: () => ({
			// [tiles, lightness between neighbours]: more tiles, closer together each board
			boards: [
				[5, 9],
				[6, 6.5],
				[7, 4.5],
			].map(([n, step]) => {
				const low = rand(22, 82 - step * (n - 1));
				return {
					hue: rint(0, 359),
					tones: shuffle(Array.from({ length: n }, (_, k) => low + k * step)),
				};
			}),
		}),
		intro: () =>
			`Tap from <b>darkest</b> to <b>lightest</b><br><small>Three boards. A wrong tap adds ${PENALTY_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.innerHTML = '<div class="lbl"></div><div class="lum"></div>';
			const lbl = $('.lbl', stage),
				grid = $('.lum', stage);
			const t0 = performance.now();
			let t = 0,
				wrong = 0,
				left;
			const show = () => {
				const { hue, tones } = cfg.boards[t];
				left = [...tones].sort((a, b) => a - b);
				lbl.innerHTML = `Darkest first <b>${t + 1}/${cfg.boards.length}</b>`;
				grid.style.setProperty('--cols', Math.ceil(tones.length / 2)); // two even rows
				grid.innerHTML = tones
					.map(
						(l, i) =>
							`<button type="button" data-i="${i}" aria-label="Tile ${i + 1}" style="background:hsl(${hue} 70% ${l}%)"></button>`,
					)
					.join('');
			};
			show();
			grid.onpointerdown = (e) => {
				const b = e.target.closest('button');
				if (!b || b.disabled) return;
				const { tones } = cfg.boards[t];
				$$('.bad', grid).forEach((tile) => tile.classList.remove('bad'));
				if (tones[+b.dataset.i] !== left[0]) {
					wrong++;
					b.classList.add('bad');
					return oops();
				}
				left.shift();
				b.disabled = true;
				b.textContent = tones.length - left.length;
				sfx.key();
				if (left.length) return;
				if (++t < cfg.boards.length) return show();
				timed(ctx, t0, wrong);
			};
			ctx.after(ANSWER_MS, () => ctx.fail('Too slow'));
		},
	});
})();
