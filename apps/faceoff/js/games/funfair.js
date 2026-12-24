(() => {
	'use strict';

	/* The Arcade shelf: five animated one-finger games. Each is drawn on a canvas 100 units wide, so a short split screen
	   and a big phone play the same game, and both players get the same setup. */

	Object.assign(GAME_ICONS, {
		balloon:
			'<ellipse cx="12" cy="9" rx="6" ry="7"/><path d="m12 16-1.5 2.5h3z"/><path d="M12 18.5c-2 1.5 2 2 0 3.5"/>',
		candles:
			'<path d="M4 21v-7h16v7z"/><path d="M8 14v-4M12 14v-4M16 14v-4"/><path d="M8 6v1M12 5v2M16 6v1"/>',
		leap: '<path d="M2 20h6M16 20h6"/><path d="M5 16c2-13 12-13 14 0"/><path d="m16 13 3 3 2-4"/>',
		lander:
			'<path d="M12 2c4 3 5 8 3 13H9C7 10 8 5 12 2z"/><path d="m9 13-4 6 5-2M15 13l4 6-5-2"/><circle cx="12" cy="8" r="1.5"/><path d="M12 18v4"/>',
		fishing: '<path d="M14 2v13a5 5 0 0 1-10 0v-3"/><path d="m1 15 3-3 3 3"/>',
	});

	const INK = '#14104a';
	const TAU = Math.PI * 2;
	const CANDY = ['#ffd22e', '#ff5da2', '#5ee6c8', '#7aa7ff', '#ff8a4c'];

	/* ── drawing ─────────────────────────────────────────── */
	function paintPath(g, fill, line) {
		if (fill) {
			g.fillStyle = fill;
			g.fill();
		}
		if (line) {
			g.lineWidth = line;
			g.strokeStyle = INK;
			g.stroke();
		}
	}
	function oval(g, x, y, rx, ry, fill, line = 0, turn = 0) {
		g.beginPath();
		g.ellipse(x, y, rx, ry, turn, 0, TAU);
		paintPath(g, fill, line);
	}
	const disc = (g, x, y, r, fill, line) => oval(g, x, y, r, r, fill, line);
	function poly(g, points, fill, line = 0) {
		g.beginPath();
		points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
		g.closePath();
		paintPath(g, fill, line);
	}
	function stroke(g, color, width, points) {
		g.beginPath();
		points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
		g.lineWidth = width;
		g.strokeStyle = color;
		g.stroke();
	}
	function slab(g, x, y, w, h, round, fill, line = 0) {
		const r = Math.max(0, Math.min(round, w / 2, h / 2));
		g.beginPath();
		g.moveTo(x + r, y);
		g.arcTo(x + w, y, x + w, y + h, r);
		g.arcTo(x + w, y + h, x, y + h, r);
		g.arcTo(x, y + h, x, y, r);
		g.arcTo(x, y, x + w, y, r);
		g.closePath();
		paintPath(g, fill, line);
	}
	function words(g, text, x, y, size, fill = '#fff') {
		g.font = `800 ${size}px system-ui, sans-serif`;
		g.textAlign = 'center';
		g.textBaseline = 'middle';
		g.lineWidth = size * 0.24;
		g.strokeStyle = INK;
		g.strokeText(text, x, y);
		g.fillStyle = fill;
		g.fillText(text, x, y);
	}
	function backdrop(g, H, top, bottom) {
		const sky = g.createLinearGradient(0, 0, 0, H);
		sky.addColorStop(0, top);
		sky.addColorStop(1, bottom);
		g.fillStyle = sky;
		g.fillRect(0, 0, 100, H);
	}
	function eyes(g, x, y, apart, r, look = 0) {
		for (const side of [-1, 1]) {
			disc(g, x + side * apart, y, r, '#fff', 0.6);
			disc(g, x + side * apart + look, y, r * 0.52, INK);
		}
	}
	function timeBar(g, left) {
		slab(g, 2, 1.5, 96, 2, 1, '#ffffff33');
		if (left > 0) slab(g, 2, 1.5, 96 * left, 2, 1, '#ffd22e');
	}

	/* Confetti and floating score text. Confetti is decoration, so it stays off when motion is unwelcome. */
	function effects() {
		const bits = [],
			notes = [];
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		return {
			burst(x, y, colors = CANDY, n = 22, speed = 55) {
				if (calm) return;
				for (let i = 0; i < n; i++) {
					const a = Math.random() * TAU,
						v = speed * (0.3 + Math.random() * 0.7);
					bits.push({
						x,
						y,
						vx: Math.cos(a) * v,
						vy: Math.sin(a) * v - speed * 0.35,
						life: 0.4 + Math.random() * 0.5,
						r: 0.7 + Math.random() * 1.3,
						color: choice(colors),
					});
				}
			},
			note(text, x, y, color = '#fff', size = 8) {
				notes.push({ text, x, y, color, size, life: 1 });
			},
			draw(g, dt) {
				for (let i = bits.length - 1; i >= 0; i--) {
					const b = bits[i];
					if ((b.life -= dt) <= 0) {
						bits.splice(i, 1);
						continue;
					}
					b.vy += 90 * dt;
					b.x += b.vx * dt;
					b.y += b.vy * dt;
					g.globalAlpha = Math.min(1, b.life * 2.5);
					disc(g, b.x, b.y, b.r, b.color);
				}
				for (let i = notes.length - 1; i >= 0; i--) {
					const n = notes[i];
					if ((n.life -= dt) <= 0) {
						notes.splice(i, 1);
						continue;
					}
					g.globalAlpha = Math.min(1, n.life * 2.5);
					words(g, n.text, n.x, n.y - (1 - n.life) * 10, n.size, n.color);
				}
				g.globalAlpha = 1;
			},
		};
	}

	/* A canvas 100 units wide and `tall` times that high, as big as the stage allows.
	   at() turns a pointer event into world units, the right way round on the flipped half. */
	function scene(ctx, tall) {
		const { stage } = ctx;
		stage.classList.add('toy-stage');
		stage.innerHTML = '<canvas class="toy" width="0" height="0"></canvas>';
		const cv = $('canvas', stage),
			css = getComputedStyle(stage),
			roomW =
				stage.clientWidth -
				parseFloat(css.paddingLeft) -
				parseFloat(css.paddingRight),
			roomH =
				stage.clientHeight -
				parseFloat(css.paddingTop) -
				parseFloat(css.paddingBottom);
		const W = Math.max(120, Math.floor(Math.min(roomW, 460, roomH / tall))),
			dpr = Math.min(devicePixelRatio || 1, 2);
		cv.width = Math.round(W * dpr);
		cv.height = Math.round(W * tall * dpr);
		cv.style.cssText = `width:${W}px;height:${W * tall}px`;
		const g = cv.getContext('2d');
		g.scale((W * dpr) / 100, (W * dpr) / 100);
		g.lineJoin = g.lineCap = 'round';
		const flip = flippedStage(stage);
		return {
			cv,
			g,
			H: 100 * tall,
			color: ink(stage),
			at: (e) => {
				const [x, y] = unitIn(cv, e, flip);
				return [x * 100, y * 100 * tall];
			},
		};
	}
	/* Calls fn(seconds since the start, seconds since the last frame) until it returns false or the turn ends. */
	function frames(ctx, fn) {
		const start = performance.now();
		let last = start;
		ctx.loop(() => {
			const now = performance.now(),
				dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			return fn((now - start) / 1000, dt);
		});
	}
	/* Lets the last animation land before the engine takes the screen. A null score means no attempt was made. */
	function ending(ctx) {
		let over = false;
		return {
			get over() {
				return over;
			},
			now(score, label, wait = 1100) {
				if (over) return;
				over = true;
				ctx.after(wait, () =>
					score === null ? ctx.fail(label) : ctx.done(score, label),
				);
			},
		};
	}

	/* ── Pop Point: pump, bank, don't burst ───────────────── */
	const PUMP_RATE = 30; // size gained per second of holding
	const BALLOONS = 3;
	const BALLOON_MS = 30000;

	registerGame({
		id: 'balloon',
		name: 'Pop Point',
		icon: '🎈',
		group: 'arcade',
		lowerIsBetter: false,
		blurb: 'Pump the balloon as big as you dare. Let go before it bursts.',
		config: () => ({
			pops: Array.from({ length: BALLOONS }, () => rand(32, 98)),
		}),
		intro: () =>
			`<b>Hold</b> to pump, <b>let go</b> to bank it<br><small>Bigger is worth more. If it bursts you get nothing. ${BALLOONS} balloons.</small>`,
		play(ctx) {
			const { cfg } = ctx;
			const { cv, g, H, color } = scene(ctx, 1.05);
			const fx = effects(),
				end = ending(ctx);
			let k = 0,
				total = 0,
				burst = 0,
				since = null,
				rest = 0,
				away = null,
				ticked = 0,
				touched = false;
			// The same three limits for both players, met in a different order, so the other half gives little away.
			const limit = () => cfg.pops[(k + ctx.p) % BALLOONS];
			const size = () =>
				since === null ? 0 : ((performance.now() - since) / 1000) * PUMP_RATE;
			const finish = () =>
				end.now(
					touched ? total : null,
					touched
						? `${total} <small>banked · ${burst} burst</small>`
						: 'No pumps',
				);
			const next = () => {
				since = null;
				ticked = 0;
				rest = 0.7;
				if (++k >= BALLOONS) finish();
			};
			const pop = () => {
				burst++;
				fx.burst(50, 44, [color, '#fff', '#ffd22e'], 34, 80);
				fx.note('POP!', 50, 46, '#ff5da2', 20);
				sfx.boom();
				buzz(80);
				next();
			};
			const release = () => {
				if (since === null || end.over) return;
				const s = size();
				if (s >= limit()) return pop();
				const points = Math.round(s);
				total += points;
				away = { s, y: 46 };
				fx.note(`+${points}`, 50, 32, '#ffd22e', 14);
				sfx.correct();
				buzz(12);
				next();
			};
			cv.onpointerdown = (e) => {
				if (end.over || rest > 0 || since !== null) return;
				cv.setPointerCapture?.(e.pointerId);
				since = performance.now();
				touched = true;
				sfx.step();
			};
			cv.onpointerup = cv.onpointercancel = release;
			const balloon = (x, y, s, wobble) => {
				const r = 8 + s * 0.29,
					rx = r * (1 + wobble),
					ry = r * 1.12 * (1 - wobble);
				oval(g, x, y, rx, ry, color, 1.3);
				poly(
					g,
					[
						[x, y + ry - 0.4],
						[x - 3, y + ry + 3.5],
						[x + 3, y + ry + 3.5],
					],
					color,
					1,
				);
				oval(
					g,
					x - rx * 0.45,
					y - ry * 0.45,
					rx * 0.16,
					ry * 0.25,
					'#ffffff99',
					0,
					0.5,
				);
				// a face that looks more worried the bigger it gets
				const worry = Math.min(1, s / 90);
				eyes(g, x, y - r * 0.12, r * 0.3, r * (0.12 + worry * 0.08));
				oval(
					g,
					x,
					y + r * 0.34,
					r * (0.2 - worry * 0.08),
					r * (0.05 + worry * 0.2),
					INK,
				);
			};
			frames(ctx, (t, dt) => {
				rest -= dt;
				if (since !== null && size() >= limit()) pop();
				const s = size();
				if (Math.floor(s / 12) > ticked) {
					ticked = Math.floor(s / 12);
					sfx.tick();
				}
				backdrop(g, H, '#3b2f8f', '#8a57c4');
				for (let i = 0; i < 3; i++) {
					const x = ((t * (3 + i) + i * 47) % 140) - 20,
						y = 20 + i * 26;
					g.globalAlpha = 0.18;
					oval(g, x, y, 13, 5, '#fff');
					oval(g, x + 6, y - 3, 8, 5, '#fff');
					g.globalAlpha = 1;
				}
				// pump and hose, which ends at the knot of whatever balloon is on it
				const stroking = since !== null ? Math.abs(Math.sin(t * 9)) * 6 : 0,
					knot =
						k < BALLOONS && rest <= 0
							? 46 + (8 + s * 0.29) * 1.12 + 3.5
							: H - 14;
				g.beginPath();
				g.moveTo(78, H - 4);
				g.quadraticCurveTo(52, H + 3, 50, knot);
				g.lineWidth = 2;
				g.strokeStyle = INK;
				g.stroke();
				stroke(g, '#cfc8ff', 2.5, [
					[83, H - 16],
					[83, H - 24 + stroking],
				]);
				slab(g, 76, H - 26 + stroking, 14, 3.5, 1.5, '#ff5da2', 1);
				slab(g, 78, H - 18, 10, 15, 2, '#ffd22e', 1.2);
				slab(g, 74, H - 4, 18, 3, 1.5, '#ff8a4c', 1);
				if (away) {
					away.y -= 75 * dt;
					balloon(50 + Math.sin(away.y / 9) * 6, away.y, away.s, 0);
					if (away.y < -50) away = null;
				}
				if (k < BALLOONS && rest <= 0) {
					const shake = since !== null ? s * 0.0011 : 0.02;
					balloon(50, 46, s, Math.sin(t * (since !== null ? 32 : 3)) * shake);
				}
				words(g, `${total}`, 14, 10, 11, '#ffd22e');
				for (let i = 0; i < BALLOONS; i++)
					oval(g, 92 - i * 7, 10, 2.6, 3.2, i < k ? '#ffffff30' : color, 0.7);
				if (!touched) words(g, 'HOLD', 24, H - 12, 9);
				fx.draw(g, dt);
			});
			ctx.after(BALLOON_MS, () => {
				release();
				finish();
			});
		},
	});

	/* ── Candle Cake: stick candles into a spinning cake ──── */
	const CAKE_MS = 20000;
	const CANDLE_GAP = 0.25; // radians two candles need between them
	const CANDLE_FLIGHT = 0.12; // seconds
	const CAKE_LIVES = 3;

	registerGame({
		id: 'candles',
		name: 'Candle Cake',
		icon: '🎂',
		group: 'arcade',
		lowerIsBetter: false,
		blurb: 'Stick candles into a spinning cake without hitting another.',
		config: () => ({
			spin: {
				speed: rand(1.3, 1.9),
				sway: rand(0.8, 1.5),
				beat: rand(1.1, 1.7),
				phase: rand(0, TAU),
				way: Math.random() < 0.5 ? -1 : 1,
			},
			lit: [0, 1, 2].map((i) => (i * TAU) / 3 + rand(-0.6, 0.6)),
		}),
		intro: () =>
			`<b>Tap</b> to throw a candle onto the spinning cake<br><small>Hit another candle and you lose one of ${CAKE_LIVES} lives. ${CAKE_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { cfg } = ctx;
			const { cv, g, H, color } = scene(ctx, 1.1);
			const fx = effects(),
				end = ending(ctx);
			const CX = 50,
				CY = 46,
				R = 25;
			const candles = cfg.lit.map((a) => ({ a, mine: false }));
			const sprinkles = Array.from({ length: 36 }, (_, i) => ({
				a: Math.random() * TAU,
				d: Math.sqrt(Math.random()) * (R - 6),
				color: CANDY[i % CANDY.length],
			}));
			const start = performance.now();
			let thrown = null,
				stuck = 0,
				lives = CAKE_LIVES,
				knocked = null,
				shake = 0,
				touched = false;
			const finish = (message) => {
				if (end.over) return;
				fx.note(message, 50, 24, '#ffd22e', 10);
				if (lives) fx.burst(CX, CY, CANDY, 40, 70);
				end.now(
					touched ? stuck : null,
					touched ? `${stuck} candle${stuck === 1 ? '' : 's'}` : 'No candles',
				);
			};
			cv.onpointerdown = () => {
				if (end.over || thrown !== null) return;
				thrown = performance.now();
				touched = true;
				sfx.step();
			};
			const land = () => {
				const when = (thrown - start) / 1000 + CANDLE_FLIGHT,
					a = Math.PI / 2 - cakeTurn(cfg.spin, when);
				thrown = null;
				if (candles.some((c) => angleBetween(c.a, a) < CANDLE_GAP)) {
					lives--;
					shake = 0.35;
					knocked = {
						x: 50,
						y: CY + R + 8,
						vx: rand(-40, 40),
						vy: -10,
						turn: 0,
					};
					fx.note('BONK!', 50, CY + R + 14, '#ff5da2', 10);
					sfx.bad();
					buzz(60);
					if (!lives) finish('Out of lives!');
					return;
				}
				candles.push({ a, mine: true });
				stuck++;
				fx.burst(50, CY + R + 6, ['#ffd22e', '#fff'], 8, 28);
				sfx.key();
				buzz(10);
			};
			// a candle lies along +x from the origin: wax, stripes, wick and (once stuck) a flame
			const candle = (x, y, angle, wax, lit, t) => {
				g.save();
				g.translate(x, y);
				g.rotate(angle);
				slab(g, 0, -1.8, 13, 3.6, 1.2, wax, 0.7);
				for (let s = 3; s < 12; s += 3.5)
					stroke(g, '#ffffffaa', 0.9, [
						[s, -1.4],
						[s + 1.4, 1.4],
					]);
				stroke(g, INK, 0.6, [
					[13, 0],
					[15, 0],
				]);
				if (lit) {
					const flick = 1 + Math.sin(t * 23 + x) * 0.18;
					oval(g, 17.2, 0, 2.8 * flick, 1.8, '#ff8a4c');
					oval(g, 16.6, 0, 1.6 * flick, 1, '#ffe66d');
				}
				g.restore();
			};
			frames(ctx, (t, dt) => {
				if (
					thrown !== null &&
					performance.now() - thrown >= CANDLE_FLIGHT * 1000
				)
					land();
				const turn = cakeTurn(cfg.spin, (performance.now() - start) / 1000);
				shake = Math.max(0, shake - dt);
				g.save();
				backdrop(g, H, '#2c2378', '#5b3aa8');
				timeBar(g, 1 - (t * 1000) / CAKE_MS);
				g.translate(Math.sin(t * 70) * shake * 5, 0);
				disc(g, CX, CY, R + 5, '#e9e4ff', 1);
				disc(g, CX, CY, R, '#ffb3c9', 1.4);
				for (let i = 0; i < 14; i++) {
					const a = turn + (i * TAU) / 14;
					disc(
						g,
						CX + Math.cos(a) * (R - 2.6),
						CY + Math.sin(a) * (R - 2.6),
						2.6,
						'#fff3f7',
					);
				}
				sprinkles.forEach((s) => {
					const a = turn + s.a,
						x = CX + Math.cos(a) * s.d,
						y = CY + Math.sin(a) * s.d;
					stroke(g, s.color, 1.1, [
						[x, y],
						[x + Math.cos(a + 1) * 2, y + Math.sin(a + 1) * 2],
					]);
				});
				disc(g, CX, CY, 6, '#ff3d6e', 1.2);
				disc(g, CX - 2, CY - 2, 1.6, '#ffffffaa');
				candles.forEach((c) => {
					const a = c.a + turn;
					candle(
						CX + Math.cos(a) * (R - 4),
						CY + Math.sin(a) * (R - 4),
						a,
						c.mine ? color : '#9d8cff',
						true,
						t,
					);
				});
				g.restore();
				if (thrown !== null) {
					const s = Math.min(
						1,
						(performance.now() - thrown) / (CANDLE_FLIGHT * 1000),
					);
					candle(
						50,
						H - 16 - s * (H - 16 - (CY + R - 4)),
						Math.PI / 2,
						color,
						false,
						t,
					);
				} else if (!end.over) candle(50, H - 16, Math.PI / 2, color, false, t);
				if (knocked) {
					knocked.vy += 160 * dt;
					knocked.x += knocked.vx * dt;
					knocked.y += knocked.vy * dt;
					knocked.turn += 14 * dt;
					candle(knocked.x, knocked.y, knocked.turn, color, false, t);
					if (knocked.y > H + 20) knocked = null;
				}
				for (let i = 0; i < CAKE_LIVES; i++)
					words(g, '♥', 9 + i * 8, 10, 9, i < lives ? '#ff5da2' : '#ffffff30');
				words(g, `${stuck}`, 88, 11, 13, '#ffd22e');
				fx.draw(g, dt);
			});
			ctx.after(CAKE_MS, () => finish('Make a wish!'));
		},
	});

	/* ── Lily Leap: hold to charge, let go to hop ─────────── */
	const LEAP_MS = 30000;
	const CHARGE_S = 0.9; // seconds to a full charge
	const AIR_S = 0.45;
	const LEAP_LIVES = 3;

	registerGame({
		id: 'leap',
		name: 'Lily Leap',
		icon: '🐸',
		group: 'arcade',
		lowerIsBetter: false,
		blurb: 'Charge your frog and hop from pad to pad. Don’t splash.',
		config: () => ({
			pads: Array.from({ length: 60 }, (_, i) => ({
				gap: rand(25, 50), // never so close that two pads overlap
				half: Math.max(5, rand(8, 10) - i * 0.15), // pads get smaller as you go
			})),
		}),
		intro: () =>
			`<b>Hold</b> to charge, <b>let go</b> to hop<br><small>Dead centre scores double. ${LEAP_LIVES} splashes and you are out. ${LEAP_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { cfg } = ctx;
			const { cv, g, H, color } = scene(ctx, 0.9);
			const fx = effects(),
				end = ending(ctx);
			let x = 0;
			const pads = [{ x: 0, half: 10 }];
			for (const { gap, half } of cfg.pads) pads.push({ x: (x += gap), half });
			const WATER = H - 22;
			let on = 0,
				frog = 0,
				since = null,
				air = null,
				sunk = 0,
				lives = LEAP_LIVES,
				score = 0,
				cam = -24,
				touched = false;
			const finish = () =>
				end.now(touched ? score : null, touched ? `${score} pts` : 'No hops');
			const power = () =>
				since === null
					? 0
					: Math.min(1, (performance.now() - since) / (CHARGE_S * 1000));
			cv.onpointerdown = (e) => {
				if (end.over || air || sunk > 0 || since !== null) return;
				cv.setPointerCapture?.(e.pointerId);
				since = performance.now();
			};
			cv.onpointerup = cv.onpointercancel = () => {
				if (since === null || end.over) return;
				air = { at: performance.now(), from: frog, far: 8 + power() * 52 };
				since = null;
				touched = true;
				sfx.gate();
			};
			const land = () => {
				const spot = air.from + air.far,
					hit = pads.findIndex((p) => Math.abs(p.x - spot) <= p.half + 1.5);
				air = null;
				frog = spot;
				if (hit < 0) {
					lives--;
					sunk = 0.7;
					fx.burst(spot - cam, WATER, ['#9fe8ff', '#fff', '#5ab8ff'], 26, 45);
					fx.note('SPLASH!', spot - cam, WATER - 12, '#9fe8ff', 9);
					sfx.bad();
					buzz(50);
					if (!lives) finish();
					return;
				}
				sfx.key();
				buzz(10);
				if (hit <= on) return;
				const pad = pads[hit],
					perfect = Math.abs(pad.x - spot) <= pad.half * 0.35,
					points = hit - on + (perfect ? 1 : 0);
				score += points;
				on = hit;
				if (perfect) {
					frog = pad.x;
					fx.burst(pad.x - cam, WATER - 4, CANDY, 18, 40);
					sfx.correct();
				}
				fx.note(
					perfect ? `PERFECT +${points}` : `+${points}`,
					frog - cam,
					WATER - 20,
					'#ffd22e',
					8,
				);
			};
			const drawFrog = (fx0, y, squash, t) => {
				const sx = 1 + squash * 0.3,
					sy = 1 - squash * 0.32;
				g.save();
				g.translate(fx0, y);
				g.scale(sx, sy);
				for (const side of [-1, 1])
					oval(
						g,
						side * 6,
						-1.5,
						4,
						2.2,
						'#3fae5a',
						0.9,
						side * (air ? 0.9 : 0.2),
					);
				oval(g, 0, -6, 7, 6, '#59cf6d', 1.1);
				oval(g, 0, -4, 4.4, 3.4, '#d8ffc9');
				slab(g, -6, -8.4, 12, 2.6, 1.3, color, 0.8);
				const blink = Math.sin(t * 1.7) > 0.985;
				for (const side of [-1, 1]) {
					disc(g, side * 3.6, -11.6, 3, '#59cf6d', 1);
					disc(g, side * 3.6, -11.8, 2, '#fff');
					if (!blink) disc(g, side * 3.6 + 0.4, -11.8, 1.1, INK);
				}
				stroke(g, INK, 0.7, [
					[-2.6, -6.2],
					[0, -5.2],
					[2.6, -6.2],
				]);
				g.restore();
			};
			frames(ctx, (t, dt) => {
				if (air && performance.now() - air.at >= AIR_S * 1000) land();
				if (sunk > 0 && (sunk -= dt) <= 0) frog = pads[on].x;
				let y = WATER - 2,
					now = frog;
				if (air) {
					const s = (performance.now() - air.at) / (AIR_S * 1000);
					now = air.from + air.far * s;
					y -= Math.sin(Math.PI * s) * (12 + air.far * 0.32);
				}
				cam += (now - 24 - cam) * Math.min(1, dt * 9);
				backdrop(g, H, '#2a2f86', '#7a63c8');
				timeBar(g, 1 - (t * 1000) / LEAP_MS);
				disc(g, 82, 18, 7, '#fff2b0');
				for (let i = 0; i < 9; i++) {
					const rx = ((((i * 27 - cam * 0.35) % 135) + 135) % 135) - 15;
					stroke(g, '#1f6b57', 1.4, [
						[rx, WATER],
						[rx + Math.sin(t + i) * 1.5, WATER - 14 - (i % 3) * 5],
					]);
					oval(
						g,
						rx + Math.sin(t + i) * 1.5,
						WATER - 14 - (i % 3) * 5,
						1.4,
						4,
						'#8a5a3c',
					);
				}
				g.fillStyle = '#2f6fd0';
				g.fillRect(0, WATER, 100, H - WATER);
				for (let row = 0; row < 3; row++)
					for (let i = -1; i < 6; i++) {
						const wx =
							i * 22 + ((t * (4 + row * 3) - cam * (0.4 + row * 0.3)) % 22);
						stroke(g, '#ffffff38', 0.8, [
							[wx, WATER + 5 + row * 6],
							[wx + 5, WATER + 4 + row * 6],
							[wx + 10, WATER + 5 + row * 6],
						]);
					}
				for (const pad of pads) {
					const px = pad.x - cam;
					if (px < -15 || px > 115) continue;
					const bob = Math.sin(t * 2 + pad.x) * 0.6;
					oval(g, px, WATER + 1 + bob, pad.half + 1.5, 3.6, '#2f9e62', 1);
					oval(g, px, WATER + bob, pad.half * 0.35, 1.1, '#ffd22e88');
					poly(
						g,
						[
							[px, WATER + 1 + bob],
							[px + pad.half * 0.7, WATER - 1.8 + bob],
							[px + pad.half * 0.95, WATER + 0.4 + bob],
						],
						'#2f6fd0',
					);
				}
				if (sunk <= 0 && lives)
					drawFrog(now - cam, y, air ? -0.35 : power(), t);
				if (since !== null) {
					const p = power();
					slab(g, now - cam - 11, y - 25, 22, 3.6, 1.8, '#0007', 0);
					slab(g, now - cam - 11, y - 25, 22 * p, 3.6, 1.8, '#ffd22e', 0.6);
				}
				for (let i = 0; i < LEAP_LIVES; i++)
					words(g, '♥', 9 + i * 8, 10, 9, i < lives ? '#ff5da2' : '#ffffff30');
				words(g, `${score}`, 50, 12, 12, '#ffd22e');
				if (!touched) words(g, 'HOLD, THEN LET GO', 50, 30, 6);
				fx.draw(g, dt);
			});
			ctx.after(LEAP_MS, finish);
		},
	});

	/* ── Soft Landing: feather the thruster onto the pad ──── */
	const LANDING_MS = 45000;
	const GROUND = 98;
	const PHYSICS_STEP = 1 / 120;

	registerGame({
		id: 'lander',
		name: 'Soft Landing',
		icon: '🚀',
		group: 'arcade',
		lowerIsBetter: false,
		blurb: 'Fire your thruster and set the rocket down gently on the pad.',
		config: () => ({
			runs: [11, 9.5, 8].map((half) => ({
				x: rand(15, 85),
				vx: rand(-9, 9),
				pad: { x: rand(18, 82), half },
			})),
		}),
		intro: () =>
			`<b>Hold</b> to fire. The rocket leans <b>towards your finger</b><br><small>Land slowly, on the pad. Three landings; fuel is limited.</small>`,
		play(ctx) {
			const { cfg } = ctx;
			const { cv, g, H, color, at } = scene(ctx, 1.1);
			const fx = effects(),
				end = ending(ctx);
			const stars = Array.from({ length: 40 }, () => [
				Math.random() * 100,
				Math.random() * 85,
				Math.random() * TAU,
			]);
			let k = 0,
				ship,
				hover,
				result = null,
				aim = null,
				owed = 0,
				total = 0,
				landed = 0,
				touched = false;
			const launch = () => {
				const run = cfg.runs[k];
				ship = { x: run.x, y: 16, vx: run.vx, vy: 0, fuel: LANDER.fuel };
				hover = 0.8;
				result = null;
			};
			launch();
			const finish = () =>
				end.now(
					touched ? total : null,
					touched
						? `${total} pts <small>${landed}/${cfg.runs.length} on the pad</small>`
						: 'No thrust',
				);
			const touchdown = () => {
				const points = landingPoints(ship, cfg.runs[k].pad);
				ship.y = GROUND;
				total += points;
				result = { points, wait: 1.3 };
				if (!points) {
					fx.burst(ship.x, GROUND - 4, ['#ff8a4c', '#ffd22e', '#fff'], 44, 70);
					fx.note('CRASH!', ship.x, 74, '#ff5da2', 11);
					sfx.boom();
					buzz(90);
					return;
				}
				if (points >= 40) landed++;
				fx.burst(ship.x, GROUND, ['#cfc8ff', '#fff'], 16, 28);
				fx.note(
					points >= 40 ? `+${points}` : `Missed the pad +${points}`,
					Math.max(24, Math.min(76, ship.x)),
					72,
					'#ffd22e',
					points >= 40 ? 12 : 7,
				);
				sfx.correct();
				buzz(15);
			};
			cv.onpointerdown = (e) => {
				if (end.over) return;
				cv.setPointerCapture?.(e.pointerId);
				aim = at(e)[0];
				touched = true;
			};
			cv.onpointermove = (e) => aim !== null && (aim = at(e)[0]);
			cv.onpointerup = cv.onpointercancel = () => (aim = null);
			const rocket = (x, y, burning, t) => {
				if (burning) {
					const long = 7 + Math.random() * 5;
					poly(
						g,
						[
							[x - 2.4, y - 2],
							[x, y + long],
							[x + 2.4, y - 2],
						],
						'#ff8a4c',
					);
					poly(
						g,
						[
							[x - 1.2, y - 2],
							[x, y + long * 0.55],
							[x + 1.2, y - 2],
						],
						'#ffe66d',
					);
				}
				for (const side of [-1, 1])
					poly(
						g,
						[
							[x + side * 3, y - 7],
							[x + side * 7.5, y],
							[x + side * 2.5, y - 2.5],
						],
						'#ff5da2',
						1,
					);
				g.beginPath();
				g.moveTo(x - 4, y - 2);
				g.bezierCurveTo(x - 6, y - 10, x - 2, y - 15, x, y - 17);
				g.bezierCurveTo(x + 2, y - 15, x + 6, y - 10, x + 4, y - 2);
				g.closePath();
				paintPath(g, color, 1.1);
				disc(g, x, y - 9, 2.6, '#bdf0ff', 0.9);
				disc(g, x - 0.8, y - 9.8, 0.8, '#fff');
			};
			frames(ctx, (t, dt) => {
				let burning = false;
				if (result) {
					if ((result.wait -= dt) <= 0 && !end.over) {
						if (k + 1 < cfg.runs.length) {
							k++;
							launch();
						} else finish();
					}
				} else if (hover > 0) hover -= dt;
				else if (!end.over) {
					burning = aim !== null && ship.fuel > 0;
					for (owed += dt; owed >= PHYSICS_STEP; owed -= PHYSICS_STEP) {
						landerStep(ship, aim, PHYSICS_STEP);
						if (ship.y >= GROUND) {
							owed = 0;
							touchdown();
							break;
						}
					}
				}
				const { pad } = cfg.runs[k];
				backdrop(g, H, '#15103f', '#43307f');
				stars.forEach(([x, y, phase]) => {
					g.globalAlpha = 0.45 + Math.sin(t * 2 + phase) * 0.35;
					disc(g, x, y, 0.5, '#fff');
				});
				g.globalAlpha = 1;
				disc(g, 14, 38, 8, '#8f7ad8');
				stroke(g, '#c8b8ff', 1.2, [
					[3, 41],
					[25, 35],
				]);
				poly(
					g,
					[
						[0, GROUND],
						[100, GROUND],
						[100, H],
						[0, H],
					],
					'#7d74ad',
				);
				[
					[12, 104, 4],
					[47, 106, 3],
					[81, 103, 5],
				].forEach(([x, y, r]) => oval(g, x, y, r, r * 0.4, '#655c96'));
				slab(
					g,
					pad.x - pad.half,
					GROUND - 0.5,
					pad.half * 2,
					3,
					1,
					'#5ee6c8',
					0.9,
				);
				for (const side of [-1, 1])
					disc(
						g,
						pad.x + side * pad.half,
						GROUND,
						1.3,
						Math.floor(t * 4) % 2 ? '#ffd22e' : '#ff5da2',
					);
				if (!result || result.points) rocket(ship.x, ship.y, burning, t);
				if (result?.points >= 40) {
					stroke(g, '#fff', 0.8, [
						[ship.x + 9, GROUND],
						[ship.x + 9, GROUND - 13],
					]);
					poly(
						g,
						[
							[ship.x + 9, GROUND - 13],
							[ship.x + 17, GROUND - 11],
							[ship.x + 9, GROUND - 8],
						],
						color,
						0.6,
					);
				}
				if (aim !== null && !result) disc(g, aim, GROUND + 7, 2, '#ffffff77');
				slab(g, 3, 6, 26, 3, 1.5, '#ffffff30');
				slab(g, 3, 6, 26 * (ship.fuel / LANDER.fuel), 3, 1.5, '#5ee6c8');
				words(g, 'FUEL', 9, 13, 4.2);
				if (!result) {
					const fast =
						ship.vy > LANDER.safeVy || Math.abs(ship.vx) > LANDER.safeVx;
					words(
						g,
						fast ? 'TOO FAST' : 'SAFE',
						50,
						9,
						6,
						fast ? '#ff5da2' : '#5ee6c8',
					);
				}
				words(g, `${total}`, 90, 9, 9, '#ffd22e');
				words(g, `${k + 1}/${cfg.runs.length}`, 90, 17, 4.6);
				fx.draw(g, dt);
			});
			ctx.after(LANDING_MS, finish);
		},
	});

	/* ── Gone Fishing: lead the fish, dodge the junk ──────── */
	const FISHING_MS = 25000;
	const SURFACE = 20;
	// what swims past: points, half width, half height and body colour
	const CATCH = {
		minnow: [10, 5, 2.8, '#ffd27a'],
		perch: [20, 6.5, 4, '#ff7ab0'],
		gold: [50, 6, 3.6, '#ffd200'],
		boot: [-10, 4.5, 4.5, '#8a5a3c'],
		jelly: [-20, 4.5, 5, '#c58cff'],
	};
	// depth and speed of each one; the best catch is at the bottom, past all the others
	const LANES = [
		['minnow', 31, 17],
		['minnow', 40, 22],
		['perch', 50, 13],
		['jelly', 59, 8],
		['perch', 69, 17],
		['boot', 79, 6],
		['gold', 91, 30],
	];

	registerGame({
		id: 'fishing',
		name: 'Gone Fishing',
		icon: '🎣',
		group: 'arcade',
		lowerIsBetter: false,
		blurb: 'Drop your hook where the fish will be. Skip the boot.',
		config: () => ({
			swim: LANES.map(() => ({
				x0: rand(0, 140),
				way: Math.random() < 0.5 ? -1 : 1,
			})),
		}),
		intro: () =>
			`<b>Tap</b> the water to drop your line there<br><small>You catch the first thing the hook touches. Gold is deep and fast. ${FISHING_MS / 1000} seconds.</small>`,
		play(ctx) {
			const { cfg } = ctx;
			const { cv, g, H, color, at } = scene(ctx, 1.05);
			const fx = effects(),
				end = ending(ctx);
			const lanes = LANES.map(([kind, y, speed], i) => ({
				kind,
				y,
				x0: cfg.swim[i].x0,
				v: speed * cfg.swim[i].way,
				gone: false,
			}));
			const bubbles = Array.from({ length: 12 }, () => [
				Math.random() * 100,
				Math.random(),
			]);
			let boat = 50,
				to = 50,
				hook = null,
				score = 0,
				caught = 0,
				clock = 0,
				touched = false;
			const where = (lane) => swimX(lane.x0, lane.v, clock);
			const land = () => {
				const lane = hook.lane;
				hook = null;
				if (!lane) return;
				const points = CATCH[lane.kind][0];
				score = Math.max(0, score + points);
				if (points > 0) caught++;
				fx.note(
					points > 0 ? `+${points}` : `${points}`,
					boat,
					12,
					points > 0 ? '#ffd22e' : '#ff5da2',
					11,
				);
				fx.burst(
					boat,
					SURFACE,
					points > 0 ? ['#ffd22e', '#9fe8ff', '#fff'] : ['#ff5da2'],
					18,
					35,
				);
				points > 0 ? sfx.correct() : sfx.bad();
				buzz(points > 0 ? 15 : 50);
			};
			const finish = () => {
				if (end.over) return;
				if (hook?.lane) land();
				end.now(
					touched ? score : null,
					touched ? `${score} pts <small>${caught} caught</small>` : 'No casts',
				);
			};
			cv.onpointerdown = (e) => {
				if (end.over || hook) return;
				to = Math.max(8, Math.min(92, at(e)[0]));
				hook = { x: to, y: SURFACE, down: true, lane: null };
				touched = true;
				sfx.putt();
			};
			const creature = (kind, x, y, way, t) => {
				const [, rx, ry, body] = CATCH[kind];
				if (kind === 'boot') {
					slab(g, x - 2.5, y - 4.5, 4.5, 8, 1.2, body, 0.9);
					slab(g, x - 2.5, y + 0.5, 7.5, 4, 1.8, body, 0.9);
					stroke(g, '#ffd27a', 0.6, [
						[x - 2.5, y - 2],
						[x + 2, y - 2],
					]);
					return;
				}
				if (kind === 'jelly') {
					for (let i = -3; i <= 3; i += 2)
						stroke(g, body, 0.9, [
							[x + i, y],
							[x + i + Math.sin(t * 6 + i) * 1.2, y + 3.5],
							[x + i, y + 6],
						]);
					g.beginPath();
					g.arc(x, y, rx, Math.PI, 0);
					g.closePath();
					paintPath(g, body, 0.9);
					eyes(g, x, y - 1.8, 1.6, 1);
					return;
				}
				const wag = Math.sin(t * 11 + y) * 1.4;
				poly(
					g,
					[
						[x - way * rx * 0.7, y],
						[x - way * (rx + 3.6), y - ry + wag],
						[x - way * (rx + 3.6), y + ry + wag],
					],
					body,
					0.8,
				);
				oval(g, x, y, rx, ry, body, 0.9);
				oval(g, x, y + ry * 0.4, rx * 0.6, ry * 0.35, '#ffffff66');
				disc(g, x + way * rx * 0.55, y - ry * 0.2, 1.3, '#fff', 0.4);
				disc(g, x + way * rx * 0.62, y - ry * 0.2, 0.7, INK);
				if (kind === 'gold')
					words(
						g,
						'✦',
						x + Math.sin(t * 5) * 6,
						y - 5,
						4 + Math.sin(t * 9),
						'#fff6b0',
					);
			};
			frames(ctx, (t, dt) => {
				clock = t;
				boat += (to - boat) * Math.min(1, dt * 16);
				if (hook?.down) {
					hook.y += 75 * dt;
					const lane = lanes.find((l) => {
						const [, rx, ry] = CATCH[l.kind];
						return (
							!l.gone &&
							Math.abs(where(l) - hook.x) < rx &&
							Math.abs(l.y - hook.y) < ry + 1
						);
					});
					if (lane) {
						lane.gone = true;
						hook.lane = lane;
						sfx.stack();
					}
					if (lane || hook.y >= H - 6) hook.down = false;
				} else if (hook) {
					hook.y -= 95 * dt;
					if (hook.y <= SURFACE) land();
				}
				backdrop(g, H, '#63c7f0', '#141b66');
				g.fillStyle = '#ffd9a0';
				g.fillRect(0, 0, 100, SURFACE);
				disc(g, 14, 11, 5.5, '#ffd22e');
				oval(g, ((t * 4 + 40) % 130) - 15, 10, 9, 3.2, '#ffffffcc');
				const water = g.createLinearGradient(0, SURFACE, 0, H);
				water.addColorStop(0, '#2f9bd8');
				water.addColorStop(1, '#14245f');
				g.fillStyle = water;
				g.fillRect(0, SURFACE, 100, H - SURFACE);
				bubbles.forEach(([x, phase]) => {
					const rise = (phase + t * 0.09) % 1;
					g.globalAlpha = 0.35;
					disc(
						g,
						x + Math.sin(t + phase * 9),
						H - rise * (H - SURFACE),
						0.9,
						'#fff',
					);
				});
				g.globalAlpha = 1;
				for (let i = 0; i < 7; i++) {
					const x = 6 + i * 15;
					stroke(g, '#2f9e62', 2.2, [
						[x, H],
						[x + Math.sin(t * 1.6 + i) * 2.5, H - 6],
						[x + Math.sin(t * 1.6 + i + 1) * 3.5, H - 11 - (i % 2) * 4],
					]);
				}
				for (const lane of lanes) {
					const x = where(lane);
					if (lane.gone && hook?.lane !== lane && (x < -12 || x > 112))
						lane.gone = false; // swims back in from the side
					if (!lane.gone) creature(lane.kind, x, lane.y, Math.sign(lane.v), t);
				}
				stroke(
					g,
					'#ffffffaa',
					1,
					Array.from({ length: 21 }, (_, i) => [
						i * 5,
						SURFACE + Math.sin(i * 1.3 + t * 3) * 0.8,
					]),
				);
				const bob = Math.sin(t * 2.4) * 0.6,
					tip = [boat + 8, 8 + bob];
				poly(
					g,
					[
						[boat - 11, 16 + bob],
						[boat + 11, 16 + bob],
						[boat + 7, 22 + bob],
						[boat - 7, 22 + bob],
					],
					'#ff5da2',
					1,
				);
				disc(g, boat - 2, 12 + bob, 3.6, color, 0.9);
				eyes(g, boat - 1.6, 11.6 + bob, 1.4, 0.9, 0.2);
				slab(g, boat - 6.5, 7.4 + bob, 9, 2, 1, '#ffd22e', 0.7);
				stroke(g, '#8a5a3c', 1.1, [[boat + 1, 15 + bob], tip]);
				const hookAt = hook ? [hook.x, hook.y] : [tip[0], 17 + bob];
				stroke(g, '#ffffffcc', 0.4, [tip, hookAt]);
				g.beginPath();
				g.arc(hookAt[0] - 1.4, hookAt[1], 1.4, 0, Math.PI);
				g.lineWidth = 0.8;
				g.strokeStyle = '#fff';
				g.stroke();
				if (hook?.lane)
					creature(
						hook.lane.kind,
						hook.x,
						hook.y + 4,
						Math.sign(hook.lane.v),
						t,
					);
				timeBar(g, 1 - (t * 1000) / FISHING_MS);
				words(g, `${score}`, 90, 9, 10, '#fff');
				if (!touched) words(g, 'TAP THE WATER', 50, 45, 6.5);
				fx.draw(g, dt);
			});
			ctx.after(FISHING_MS, finish);
		},
	});
})();
