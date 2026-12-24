(() => {
	'use strict';

	/* Five more perception duels: Trick Eye, Ricochet, Flash Spots, Twin Shape and How Full.
   Every score is an error or a time, so lower wins. Both players get the same setup each round. */

	Object.assign(GAME_ICONS, {
		illusion:
			'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
		ricochet:
			'<path d="M3 3h18"/><path d="M3 21h18"/><path d="m3 15 6 6 9-18 3 6"/>',
		spots:
			'<circle cx="6" cy="6" r="2.5"/><circle cx="17" cy="8" r="2.5"/><circle cx="9" cy="17" r="2.5"/><path d="M17 16v4"/><path d="M15 18h4"/>',
		twin: '<path d="M4 3h5v13h5v5H4z"/><path d="M11 3h9v5h-4v5h-5z"/>',
		howfull: '<path d="M5 3h14l-2 18H7z"/><path d="M6 12h12"/>',
	});

	const clamp01 = (v) => Math.min(1, Math.max(0, v));
	const circle = (g, x, y, r) => {
		g.beginPath();
		g.arc(x, y, r, 0, 6.2832);
		g.fill();
	};
	const line = (g, ...points) => {
		g.beginPath();
		points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
		g.stroke();
	};

	/* Sizes the stage's canvas into whatever the text and controls around it leave free, so Lock stays on screen
   in short and landscape split screens. Returns [width, height, context]. */
	function fitCanvas(stage, aspect, maxW) {
		const cv = $('canvas', stage),
			css = getComputedStyle(stage);
		const free = [...stage.children]
			.filter((el) => el !== cv)
			.reduce(
				(left, el) => left - el.offsetHeight - (parseFloat(css.rowGap) || 0),
				stage.clientHeight -
					parseFloat(css.paddingTop) -
					parseFloat(css.paddingBottom),
			);
		const W = Math.round(
				Math.max(88, Math.min(stage.clientWidth - 24, maxW, free / aspect)),
			),
			H = Math.round(W * aspect),
			dpr = Math.min(devicePixelRatio || 1, 2);
		cv.width = W * dpr;
		cv.height = H * dpr;
		cv.style.cssText = `width:${W}px;height:${H}px`;
		const g = cv.getContext('2d');
		g.scale(dpr, dpr);
		return [W, H, g];
	}

	/* ── Trick Eye: make two things match while an illusion argues ─ */
	// ref and mine are [smallest, largest] as a share of the canvas width; mine is the one the slider sets
	const ILLUSIONS = [
		{
			ask: 'Make the <b>bottom line</b> as long as the top',
			ref: [0.4, 0.58],
			mine: [0.2, 0.8],
			draw(g, W, H, ref, mine, cfg, color) {
				// fins pointing out make a line look longer, fins pointing in shorter
				const finned = (y, len, mid, out) => {
					const fin = W * 0.065;
					line(g, [mid - len / 2, y], [mid + len / 2, y]);
					for (const end of [-1, 1]) {
						const x = mid + (end * len) / 2,
							dx = x + end * (out ? fin : -fin);
						line(g, [dx, y - fin], [x, y], [dx, y + fin]);
					}
				};
				finned(H * 0.3, ref * W, W * (0.5 - cfg.shift), cfg.flip);
				g.strokeStyle = color;
				finned(H * 0.72, mine * W, W * (0.5 + cfg.shift), !cfg.flip);
			},
		},
		{
			ask: 'Make the <b>right dot</b> as big as the left',
			ref: [0.05, 0.078],
			mine: [0.022, 0.115],
			draw(g, W, H, ref, mine, cfg, color) {
				// big neighbours shrink a circle, small ones swell it
				const ringed = (x, r, count, petal, gap) => {
					g.fillStyle = '#6a63a0';
					for (let k = 0; k < count; k++) {
						const a = (k / count) * 6.2832;
						circle(
							g,
							x + Math.cos(a) * (r + gap),
							H / 2 + Math.sin(a) * (r + gap),
							petal,
						);
					}
				};
				ringed(W * 0.27, ref * W, 6, W * 0.08, W * 0.1);
				g.fillStyle = '#fff';
				circle(g, W * 0.27, H / 2, ref * W);
				ringed(W * 0.77, mine * W, 9, W * 0.022, W * 0.036);
				g.fillStyle = color;
				circle(g, W * 0.77, H / 2, mine * W);
			},
		},
		{
			ask: 'Make the <b>upright</b> as long as the base',
			ref: [0.24, 0.4],
			mine: [0.08, 0.5],
			draw(g, W, H, ref, mine, cfg, color) {
				const base = H * 0.9,
					x = W * (0.5 + cfg.shift);
				line(g, [x - (ref * W) / 2, base], [x + (ref * W) / 2, base]);
				g.strokeStyle = color;
				line(g, [x, base - 3], [x, base - 3 - mine * W]);
			},
		},
		{
			ask: 'Make the <b>lower bar</b> as long as the upper',
			ref: [0.18, 0.27],
			mine: [0.08, 0.52],
			draw(g, W, H, ref, mine, cfg, color) {
				// converging rails make the far bar look longer
				g.strokeStyle = '#6a63a0';
				line(g, [W * 0.1, H], [W * 0.43, 0]);
				line(g, [W * 0.9, H], [W * 0.57, 0]);
				g.lineWidth = 6;
				g.strokeStyle = '#fff';
				line(g, [(W - ref * W) / 2, H * 0.28], [(W + ref * W) / 2, H * 0.28]);
				g.strokeStyle = color;
				line(g, [(W - mine * W) / 2, H * 0.76], [(W + mine * W) / 2, H * 0.76]);
			},
		},
	];

	registerGame({
		id: 'illusion',
		name: 'Trick Eye',
		icon: '🪞',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Optical illusions. Make the two match while your eyes lie to you.',
		config(i) {
			const k = i % ILLUSIONS.length,
				[lo, hi] = ILLUSIONS[k].ref;
			return {
				k,
				ref: rand(lo, hi),
				start: rint(0, 1000),
				shift: rand(-0.07, 0.07),
				flip: Math.random() < 0.5,
			};
		},
		intro: (c) =>
			`${ILLUSIONS[c.k].ask}<br><small>Your eyes will try to fool you. Slide, then lock. ${PERC_MS / 1000}s.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const art = ILLUSIONS[cfg.k],
				[lo, hi] = art.mine;
			stage.innerHTML = `<div class="lbl">Make <b>yours</b> match the white</div><canvas width="0" height="0"></canvas><label class="sl big"><span>−</span><input type="range" min="0" max="1000" value="${cfg.start}" aria-label="Adjust the size"><span>+</span></label><div class="bar"><i></i></div><button class="btn" type="button" disabled>Lock</button>`;
			const [W, H, g] = fitCanvas(stage, 0.62, 380),
				slider = $('input', stage),
				btn = $('button', stage),
				color = ink(stage);
			const mine = () => lo + ((hi - lo) * slider.value) / 1000;
			const draw = () => {
				g.clearRect(0, 0, W, H);
				g.lineWidth = 3;
				g.strokeStyle = g.fillStyle = '#fff';
				art.draw(g, W, H, cfg.ref, mine(), cfg, color);
			};
			draw();
			let moved = false;
			slider.oninput = () => {
				moved = true;
				btn.disabled = false;
				draw();
			};
			const submit = () => {
				if (!moved) return ctx.fail('No answer');
				const off = (mine() / cfg.ref - 1) * 100;
				ctx.done(
					Math.abs(off),
					`${Math.abs(off).toFixed(1)}% off <small>${off > 0 ? 'too big' : 'too small'}</small>`,
				);
			};
			btn.onclick = submit;
			limit(ctx, PERC_MS, submit);
		},
	});

	/* ── Ricochet: a ball bounces off the walls; call where it ends ─ */
	const RICO_MS = 800; // how long you watch the ball before it vanishes

	registerGame({
		id: 'ricochet',
		name: 'Ricochet',
		icon: '🎱',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'A ball sets off between two walls. Where will it end up?',
		config(i) {
			const bounces = pick([1, 2, 2, 3, 3], i),
				into = rand(0.12, 0.88);
			return {
				from: rand(0.15, 0.85),
				// where it would reach the far side with no walls in the way
				to: Math.random() < 0.5 ? bounces + into : 1 - bounces - into,
				seen: pick([0.34, 0.3, 0.27, 0.25, 0.23], i),
			};
		},
		intro: () =>
			`The ball <b>bounces</b> off the top and bottom<br><small>It vanishes early. Tap where it reaches the right-hand side.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const [W, H, dpr] = sized(stage, 0.66, 440, 70);
			stage.innerHTML = `<div class="lbl">Watch the ball…</div>${canvasHtml(W, H, dpr)}`;
			const cv = $('canvas', stage),
				g = cv.getContext('2d'),
				lbl = $('.lbl', stage),
				color = ink(stage),
				flip = flippedStage(stage);
			g.scale(dpr, dpr);
			const pad = 9;
			const at = (s) => [
				pad + s * (W - 2 * pad),
				pad + foldWall(cfg.from + (cfg.to - cfg.from) * s) * (H - 2 * pad),
			];
			const t0 = performance.now();
			let armed = false;
			ctx.loop(() => {
				const s = Math.min(1, (performance.now() - t0) / RICO_MS) * cfg.seen;
				g.clearRect(0, 0, W, H);
				g.fillStyle = '#5b5580';
				g.fillRect(0, pad - 9, W, 3);
				g.fillRect(0, H - 3, W, 3);
				g.fillStyle = color;
				g.fillRect(W - 4, pad, 4, H - 2 * pad); // the side to tap
				g.globalAlpha = 0.45;
				for (let k = 0; k < s; k += 0.012) circle(g, ...at(k), 2.5);
				g.globalAlpha = 1;
				if (s < cfg.seen) return circle(g, ...at(s), 7);
				armed = true;
				lbl.innerHTML = 'Tap where it <b>ends up</b>';
				return false;
			});
			cv.onpointerdown = (e) => {
				if (!armed) return;
				const y = clamp01((unitIn(cv, e, flip)[1] * H - pad) / (H - 2 * pad));
				const err = Math.abs(y - foldWall(cfg.to)) * 100; // % of the height
				ctx.done(err, `${err.toFixed(1)}% off`);
			};
			ctx.after(RICO_MS + PERC_MS, () => ctx.fail('No tap'));
		},
	});

	/* ── Flash Spots: dots blink, then tap where they were ── */
	const SPOTS_SHOW_MS = 1400;

	registerGame({
		id: 'spots',
		name: 'Flash Spots',
		icon: '📍',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Dots blink on and off. Tap where every one of them was.',
		config(i) {
			const n = pick([3, 4, 4, 5, 5], i),
				spots = [];
			while (spots.length < n) {
				const d = [rand(0.1, 0.9), rand(0.1, 0.9)];
				if (spots.every((q) => Math.hypot(q[0] - d[0], q[1] - d[1]) > 0.22))
					spots.push(d);
			}
			return { spots };
		},
		intro: (c) =>
			`<b>${c.spots.length} dots</b> flash for a moment<br><small>Then tap where each one was. Any order.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const [S, , dpr] = sized(stage, 1, 340, 70);
			stage.innerHTML = `<div class="lbl">Remember these</div>${canvasHtml(S, S, dpr)}<div class="bar"><i></i></div>`;
			const cv = $('canvas', stage),
				g = cv.getContext('2d'),
				lbl = $('.lbl', stage),
				color = ink(stage),
				flip = flippedStage(stage);
			g.scale(dpr, dpr);
			const taps = [];
			const draw = (dots, fill) => {
				g.clearRect(0, 0, S, S);
				g.strokeStyle = '#5b5580';
				g.lineWidth = 2;
				g.strokeRect(1, 1, S - 2, S - 2);
				g.fillStyle = fill;
				dots.forEach(([x, y]) => circle(g, x * S, y * S, S * 0.035));
			};
			const finish = () => {
				if (!taps.length) return ctx.fail('No taps');
				const err = spotErr(cfg.spots, taps);
				ctx.done(err, `${err.toFixed(1)}% off`);
			};
			const count = () => {
				lbl.innerHTML = `Tap where they were <b>${taps.length}/${cfg.spots.length}</b>`;
			};
			draw(cfg.spots, '#fff');
			ctx.after(SPOTS_SHOW_MS, () => {
				draw(taps, color);
				count();
				cv.onpointerdown = (e) => {
					if (taps.length >= cfg.spots.length) return;
					const [x, y] = unitIn(cv, e, flip);
					taps.push([clamp01(x), clamp01(y)]);
					draw(taps, color);
					count();
					sfx.key();
					buzz(8);
					if (taps.length === cfg.spots.length) ctx.after(400, finish);
				};
				limit(ctx, PERC_MS, finish);
			});
		},
	});

	/* ── Twin Shape: which one is the same shape, only turned? ─ */
	const TWIN_PENALTY_MS = 3000;
	const shapeSvg = (cells, span) => {
		const mid = (k) =>
			(Math.min(...cells.map((c) => c[k])) +
				Math.max(...cells.map((c) => c[k])) +
				1) /
			2;
		return `<svg viewBox="${mid(0) - span / 2} ${mid(1) - span / 2} ${span} ${span}" aria-hidden="true">${cells.map(([x, y]) => `<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="0.14"/>`).join('')}</svg>`;
	};

	registerGame({
		id: 'twin',
		name: 'Twin Shape',
		icon: '🧩',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Find the same shape turned round. Watch for mirror fakes.',
		config: () => ({
			boards: [4, 5, 5, 6, 6].map((size) => twinPuzzle(size)),
		}),
		intro: () =>
			`Tap the <b>same shape</b>, turned round<br><small>Mirror images do not count. Five boards. A wrong tap adds ${TWIN_PENALTY_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.innerHTML =
				'<div class="lbl"></div><div class="twin-target"></div><div class="twin-options"></div>';
			const lbl = $('.lbl', stage),
				target = $('.twin-target', stage),
				grid = $('.twin-options', stage);
			const t0 = performance.now();
			let t = 0,
				wrong = 0;
			const show = () => {
				const { shape, options } = cfg.boards[t];
				// one scale for the whole board, so size on screen gives nothing away
				const span = Math.max(
					...[shape, ...options].flatMap((cells) =>
						[0, 1].map(
							(k) =>
								Math.max(...cells.map((c) => c[k])) -
								Math.min(...cells.map((c) => c[k])) +
								1,
						),
					),
				);
				lbl.innerHTML = `Which is this, turned? <b>${t + 1}/${cfg.boards.length}</b>`;
				target.innerHTML = shapeSvg(shape, span);
				grid.innerHTML = options
					.map(
						(cells, i) =>
							`<button type="button" data-i="${i}" aria-label="Choice ${i + 1}">${shapeSvg(cells, span)}</button>`,
					)
					.join('');
			};
			show();
			grid.onpointerdown = (e) => {
				const b = e.target.closest('button');
				if (!b || b.disabled) return;
				if (+b.dataset.i !== cfg.boards[t].answer) {
					wrong++;
					b.classList.add('bad');
					b.disabled = true;
					sfx.bad();
					buzz(30);
					return;
				}
				sfx.key();
				if (++t < cfg.boards.length) return show();
				const ms = performance.now() - t0 + wrong * TWIN_PENALTY_MS;
				ctx.done(ms, `${secs(ms, 1)}s <small>${wrong} wrong</small>`);
			};
			ctx.after(60000, () => ctx.fail('Too slow'));
		},
	});

	/* ── How Full: judge the share of an odd-shaped glass ──── */
	const arc = (from, to, cx, cy, r, steps) =>
		Array.from({ length: steps + 1 }, (_, i) => {
			const a = from + ((to - from) * i) / steps;
			return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
		});
	// outlines in a 0..1 square, y downwards
	const VESSELS = [
		arc(0, (47 / 48) * 2 * Math.PI, 0.5, 0.5, 0.46, 47), // ball
		[
			[0.06, 0.08],
			[0.94, 0.08],
			[0.5, 0.94],
		], // cone
		[
			[0.5, 0.06],
			[0.95, 0.92],
			[0.05, 0.92],
		], // pyramid
		[
			[0.39, 0.05],
			[0.61, 0.05],
			[0.61, 0.36],
			[0.93, 0.95],
			[0.07, 0.95],
			[0.39, 0.36],
		], // flask
		[
			[0.5, 0.04],
			[0.96, 0.5],
			[0.5, 0.96],
			[0.04, 0.5],
		], // diamond
		arc(0, Math.PI, 0.5, 0.26, 0.47, 30), // bowl
	];

	registerGame({
		id: 'howfull',
		name: 'How Full?',
		icon: '🥛',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Odd-shaped glasses. What percentage is filled?',
		config: () => ({
			kind: rint(0, VESSELS.length - 1),
			pct: rint(8, 92),
		}),
		intro: () =>
			`How much of the shape is <b>filled</b>?<br><small>Judge the area, not the height. Slide, then lock. ${PERC_MS / 1000}s.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx;
			const poly = VESSELS[cfg.kind];
			stage.innerHTML = `<div class="lbl">How full? <b>?</b></div><canvas width="0" height="0"></canvas><label class="sl big"><span>0</span><input type="range" min="0" max="100" value="50" aria-label="Percent filled"><span>100</span></label><div class="bar"><i></i></div><button class="btn" type="button" disabled>Lock</button>`;
			const [S, , g] = fitCanvas(stage, 1, 300),
				slider = $('input', stage),
				btn = $('button', stage),
				out = $('.lbl b', stage);
			const trace = () => {
				g.beginPath();
				poly.forEach(([x, y], i) =>
					i ? g.lineTo(x * S, y * S) : g.moveTo(x * S, y * S),
				);
				g.closePath();
			};
			g.save();
			trace();
			g.clip();
			g.fillStyle = ink(stage);
			g.fillRect(0, fillLine(poly, cfg.pct / 100) * S, S, S);
			g.restore();
			trace();
			g.strokeStyle = '#fff';
			g.lineWidth = 2.5;
			g.lineJoin = 'round';
			g.stroke();
			let moved = false;
			slider.oninput = () => {
				moved = true;
				btn.disabled = false;
				out.textContent = `${slider.value}%`;
			};
			const submit = () => {
				if (!moved) return ctx.fail('No answer');
				const err = Math.abs(slider.value - cfg.pct);
				ctx.done(
					err,
					`${+slider.value}% <small>was ${cfg.pct}% · ${err} off</small>`,
				);
			};
			btn.onclick = submit;
			limit(ctx, PERC_MS, submit);
		},
	});
})();
