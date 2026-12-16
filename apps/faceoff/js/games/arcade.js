(() => {
	'use strict';

	const R = ArcadeRules;
	function randomFor(seed) {
		if (seed === undefined) return Math.random;
		return () => {
			seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
			return seed / 4294967296;
		};
	}

	Object.assign(GAME_ICONS, {
		sumdash: '<path d="M3 7h10M8 2v10M12 15h9M12 20h9"/>',
		reverse: '<path d="M4 7h16l-5-5M20 17H4l5 5"/>',
		stack: '<path d="M4 18h16v4H4zM6 11h14v4H6zM3 4h14v4H3z"/>',
		golf: '<path d="M16 17V3l6 3-6 3M3 20h18"/><circle cx="7" cy="16" r="2"/>',
	});

	/* Fit the actual board row, including the short half of a small split-screen phone. */
	function boardUi(ctx, width, height, draw) {
		const board = $('.arcade-board', ctx.stage),
			canvas = $('canvas', board),
			g = canvas.getContext('2d');
		const resize = () => {
			const scale = Math.max(
					0.01,
					Math.min(board.clientWidth / width, board.clientHeight / height),
				),
				w = Math.max(1, Math.floor(width * scale)),
				h = Math.max(1, Math.floor(height * scale)),
				dpr = Math.min(devicePixelRatio || 1, 2);
			canvas.style.width = `${w}px`;
			canvas.style.height = `${h}px`;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			g.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
			draw(g);
		};
		const observer = new ResizeObserver(resize);
		observer.observe(board);
		ctx.onCleanup(() => observer.disconnect());
		resize();
		return { canvas, draw: () => draw(g) };
	}
	const header = (status) =>
		`<div class="arcade-head"><output class="arcade-status" aria-live="polite">${status}</output><span class="arcade-time" aria-label="Time remaining"></span></div>`;
	const board = (label) =>
		`<div class="arcade-board"><canvas aria-label="${label}" role="img"></canvas></div>`;

	registerGame({
		id: 'stack',
		name: 'Stack',
		icon: '▰',
		group: 'timing',
		lowerIsBetter: false,
		blurb: 'Drop moving blocks. Keep the overlap, build the tallest tower.',
		challenge: true,
		config: (_, seed) => {
			const rng = randomFor(seed);
			return { speed: 0.34 + rng() * 0.08, phase: rng() * 2 };
		},
		intro: () =>
			`Tap the board or <b>Drop block</b> to build a tower<br><small>Only the overlap stays. 12 layers or 24 seconds. Most layers wins; wider breaks ties.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx,
				color = ink(stage),
				t0 = performance.now(),
				tower = [{ x: 0.28, width: 0.44 }];
			stage.classList.add('arcade-game', 'stack-game');
			stage.innerHTML =
				header('0 / 12 layers') +
				board('Stack tower and moving block. Use Drop block to place it.') +
				'<div class="arcade-note">Only the overlap stays</div><button class="btn stack-drop" type="button">Drop block</button>';
			const status = $('.arcade-status', stage),
				time = $('.arcade-time', stage);
			let ui;
			const draw = (g) => {
				g.fillStyle = '#17165f';
				g.fillRect(0, 0, 600, 420);
				g.strokeStyle = '#4a4ad0';
				g.lineWidth = 1;
				for (let i = 0; i < 13; i++) {
					g.beginPath();
					g.moveTo(20, 386 - i * 25);
					g.lineTo(580, 386 - i * 25);
					g.stroke();
				}
				tower.forEach((block, i) => {
					g.fillStyle = i ? color : '#b9ffe9';
					g.fillRect(block.x * 600, 364 - i * 25, block.width * 600, 22);
					g.fillStyle = '#ffffff29';
					g.fillRect(block.x * 600, 364 - i * 25, block.width * 600, 3);
				});
				const top = tower[tower.length - 1],
					x = R.stackPosition(
						performance.now() - t0,
						top.width,
						cfg,
						tower.length - 1,
					),
					y = 364 - tower.length * 25;
				g.fillStyle = '#dfdffd';
				g.fillRect(x * 600, y, top.width * 600, 22);
				g.strokeStyle = '#ece7dc66';
				g.setLineDash([4, 6]);
				g.strokeRect(x * 600, y + 25, top.width * 600, 22);
				g.setLineDash([]);
			};
			ui = boardUi(ctx, 600, 420, draw);
			const finish = (reason) => {
				const layers = tower.length - 1,
					width = tower[layers].width;
				ctx.done(
					R.stackScore(layers, width),
					`${layers} layers · ${Math.round((width / 0.44) * 100)}% width<small>${reason}</small>`,
				);
			};
			const drop = () => {
				const top = tower[tower.length - 1],
					x = R.stackPosition(
						performance.now() - t0,
						top.width,
						cfg,
						tower.length - 1,
					),
					overlap = R.stackOverlap(top, { x, width: top.width });
				if (!overlap) {
					sfx.bad();
					return finish('Missed the tower');
				}
				$('.arcade-note', stage).textContent =
					overlap.width / top.width > 0.97
						? `Perfect placement · ${Math.round((100 * overlap.width) / top.width)}% kept`
						: 'Lost ' +
							Math.round(100 * (1 - overlap.width / top.width)) +
							'% · ' +
							(11 - (tower.length - 1)) +
							' to go';
				tower.push(overlap);
				status.textContent = `${tower.length - 1} / 12 layers · ${Math.round((overlap.width / 0.44) * 100)}% width`;
				sfx.stack();
				buzz(8);
				if (tower.length - 1 >= R.STACK_LAYERS) return finish('Tower complete');
				ui.draw();
			};
			ctx.on($('.stack-drop', stage), 'click', drop);
			ctx.on(stage, 'pointerdown', (e) => {
				if (e.button !== 0 || e.target.closest('button')) return;
				e.preventDefault();
				drop();
			});
			ctx.loop(() => {
				time.textContent = `${Math.max(0, Math.ceil((R.STACK_MS - performance.now() + t0) / 1000))}s`;
				ui.draw();
			});
			ctx.after(R.STACK_MS, () => finish('Time up'));
		},
	});

	const COURSES = [
		{
			start: { x: 140, y: 300 },
			hole: { x: 860, y: 300 },
			obstacles: [{ x: 450, y: 80, w: 100, h: 320 }],
		},
		{
			start: { x: 140, y: 180 },
			hole: { x: 860, y: 420 },
			obstacles: [{ x: 430, y: 230, w: 140, h: 290 }],
		},
		{
			start: { x: 140, y: 420 },
			hole: { x: 860, y: 180 },
			obstacles: [{ x: 430, y: 80, w: 140, h: 290 }],
		},
	];
	registerGame({
		id: 'golf',
		name: 'Pocket Golf',
		icon: '⚑',
		group: 'perception',
		lowerIsBetter: true,
		blurb: 'Pull back and putt around the bumpers. Five shots, one pocket.',
		challenge: true,
		config: (_, seed) => ({
			width: 1000,
			height: 600,
			...JSON.parse(
				JSON.stringify(COURSES[Math.floor(randomFor(seed)() * COURSES.length)]),
			),
		}),
		intro: () =>
			`Drag <b>back from the ball</b> and release to putt<br><small>Or set Aim and Power, then Shoot. 5 shots · 35 seconds. Hole in fewer shots, otherwise closest wins.</small>`,
		play(ctx) {
			const { stage, cfg } = ctx,
				color = ink(stage),
				t0 = performance.now();
			let ball = { ...cfg.start, vx: 0, vy: 0, holed: false, shotTime: 0 },
				strokes = 0,
				drag = null,
				last = t0,
				debt = 0;
			stage.classList.add('arcade-game', 'golf-game');
			stage.innerHTML =
				header('0 / 5 shots') +
				board(
					'Golf course. Pull back from the white ball, or use Aim, Power and Shoot.',
				) +
				'<div class="golf-controls"><label>Aim <output class="golf-angle-value">0°</output><input class="golf-aim" aria-label="Aim in degrees, zero points right" type="range" min="-180" max="180" value="0"></label><label>Power <output class="golf-power-value">60%</output><input class="golf-power" aria-label="Shot power" type="range" min="1" max="100" value="60"></label></div><button class="btn golf-shoot" type="button">Shoot</button>';
			const status = $('.arcade-status', stage),
				time = $('.arcade-time', stage),
				aim = $('.golf-aim', stage),
				power = $('.golf-power', stage),
				shoot = $('.golf-shoot', stage);
			const moving = () => !!(ball.vx || ball.vy);
			const controls = () => {
				$('.golf-angle-value', stage).textContent = `${aim.value}°`;
				$('.golf-power-value', stage).textContent = `${power.value}%`;
				shoot.textContent = moving()
					? 'Rolling…'
					: drag
						? 'Release to putt'
						: strokes === 4
							? 'Final shot'
							: 'Shoot';
				shoot.disabled = aim.disabled = power.disabled = moving() || !!drag;
				status.textContent = `${strokes} / 5 shots · ${Math.round(Math.hypot(ball.x - cfg.hole.x, ball.y - cfg.hole.y))} away`;
			};
			const ui = boardUi(ctx, cfg.width, cfg.height, (g) => {
				const ballRadius = Math.max(
					R.BALL_RADIUS,
					(4 * cfg.width) / g.canvas.clientWidth,
				);
				g.fillStyle = '#12855f';
				g.fillRect(0, 0, cfg.width, cfg.height);
				g.strokeStyle = '#ffffff14';
				g.lineWidth = 2;
				for (let y = 40; y < cfg.height; y += 40) {
					g.beginPath();
					g.moveTo(0, y);
					g.lineTo(cfg.width, y);
					g.stroke();
				}
				g.strokeStyle = '#ffffff80';
				g.lineWidth = 12;
				g.strokeRect(6, 6, cfg.width - 12, cfg.height - 12);
				cfg.obstacles.forEach((o) => {
					g.fillStyle = '#0a4f39';
					g.fillRect(o.x + 5, o.y + 7, o.w, o.h);
					g.fillStyle = '#e0a800';
					g.fillRect(o.x, o.y, o.w, o.h);
					g.fillStyle = '#ffd22e';
					g.fillRect(o.x, o.y, o.w, 6);
				});
				g.fillStyle = '#0a4f39';
				g.beginPath();
				g.arc(cfg.hole.x, cfg.hole.y, 23, 0, Math.PI * 2);
				g.fill();
				g.strokeStyle = '#ffffff';
				g.lineWidth = 3;
				g.beginPath();
				g.moveTo(cfg.hole.x, cfg.hole.y - 3);
				g.lineTo(cfg.hole.x, cfg.hole.y - 76);
				g.stroke();
				g.fillStyle = color;
				g.beginPath();
				g.moveTo(cfg.hole.x + 2, cfg.hole.y - 76);
				g.lineTo(cfg.hole.x + 46, cfg.hole.y - 62);
				g.lineTo(cfg.hole.x + 2, cfg.hole.y - 48);
				g.fill();
				if (!moving()) {
					const angle = (+aim.value * Math.PI) / 180,
						length = 35 + +power.value * 1.6;
					g.strokeStyle = '#ece7dcc4';
					g.lineWidth = 3;
					g.setLineDash([8, 7]);
					g.beginPath();
					g.moveTo(ball.x, ball.y);
					g.lineTo(
						ball.x + Math.cos(angle) * length,
						ball.y + Math.sin(angle) * length,
					);
					g.stroke();
					g.setLineDash([]);
				}
				g.fillStyle = '#0a4f3966';
				g.beginPath();
				g.arc(ball.x + 5, ball.y + 7, ballRadius + 2, 0, Math.PI * 2);
				g.fill();
				g.fillStyle = '#eaeafe';
				g.beginPath();
				g.arc(ball.x, ball.y, ballRadius, 0, Math.PI * 2);
				g.fill();
			});
			const finish = () =>
				ctx.done(
					R.golfScore(ball, cfg, strokes),
					ball.holed
						? `Holed in ${strokes} ${strokes === 1 ? 'shot' : 'shots'}`
						: `${Math.round(Math.hypot(ball.x - cfg.hole.x, ball.y - cfg.hole.y))} away<small>${strokes} / 5 shots</small>`,
				);
			const putt = () => {
				if (strokes >= R.GOLF_STROKES) return;
				const shot = R.golfShot(ball, +aim.value, +power.value);
				if (!shot) return;
				ball = shot;
				strokes++;
				last = performance.now();
				debt = 0;
				sfx.putt();
				controls();
			};
			ctx.on(shoot, 'click', putt);
			[aim, power].forEach((input) =>
				ctx.on(input, 'input', () => {
					controls();
					ui.draw();
				}),
			);
			const point = (e) => {
				const [x, y] = unitIn(ui.canvas, e, flippedStage(stage));
				return { x: x * cfg.width, y: y * cfg.height };
			};
			const cancel = () => {
				if (!drag) return;
				const id = drag.id;
				drag = null;
				if (ui.canvas.hasPointerCapture(id))
					ui.canvas.releasePointerCapture(id);
				controls();
			};
			ctx.onCleanup(cancel);
			ctx.on(ui.canvas, 'pointerdown', (e) => {
				if (e.button !== 0 || drag || moving()) return;
				const p = point(e),
					reach = Math.max(
						35,
						(22 * cfg.width) / ui.canvas.getBoundingClientRect().width,
					);
				if (Math.hypot(p.x - ball.x, p.y - ball.y) > reach) return;
				e.preventDefault();
				drag = { id: e.pointerId, x: p.x, y: p.y, ready: false };
				ui.canvas.setPointerCapture(e.pointerId);
				controls();
			});
			ctx.on(ui.canvas, 'pointermove', (e) => {
				if (!drag || e.pointerId !== drag.id) return;
				const p = point(e),
					dx = drag.x - p.x,
					dy = drag.y - p.y,
					length = Math.hypot(dx, dy);
				drag.ready = length > 12;
				if (drag.ready) {
					aim.value = String(Math.round((Math.atan2(dy, dx) * 180) / Math.PI));
					power.value = String(
						Math.max(1, Math.min(100, Math.round(length / 2.5))),
					);
				}
				controls();
				ui.draw();
			});
			ctx.on(ui.canvas, 'pointerup', (e) => {
				if (!drag || e.pointerId !== drag.id) return;
				const p = point(e),
					ready =
						drag.ready &&
						p.x >= 0 &&
						p.x <= cfg.width &&
						p.y >= 0 &&
						p.y <= cfg.height;
				cancel();
				if (ready) putt();
			});
			['pointercancel', 'lostpointercapture'].forEach((event) =>
				ctx.on(ui.canvas, event, cancel),
			);
			controls();
			ctx.loop((now) => {
				debt += Math.max(0, Math.min(100, now - last)) / 1000;
				last = now;
				const wasMoving = moving();
				while (debt >= 1 / 120) {
					ball = R.golfStep(ball, cfg, 1 / 120);
					debt -= 1 / 120;
				}
				time.textContent = `${Math.max(0, Math.ceil((R.GOLF_MS - now + t0) / 1000))}s`;
				if (
					ball.holed ||
					(wasMoving && !moving() && strokes >= R.GOLF_STROKES)
				) {
					finish();
					return false;
				}
				if (wasMoving && !moving()) controls();
				ui.draw();
			});
			ctx.after(R.GOLF_MS, finish);
		},
	});

	// Both games use the same four controls, clock and scoring.
	for (const arithmetic of [true, false]) {
		const arrows = ['↑', '→', '↓', '←'];
		const rule = arithmetic
			? 'Tap the answer'
			: 'Follow green arrows. Reverse pink ones';
		registerGame({
			id: arithmetic ? 'sumdash' : 'reverse',
			name: arithmetic ? 'Sum Dash' : 'Flip Signal',
			group: arithmetic ? 'brain' : 'reflex',
			icon: arithmetic ? '+' : '↔',
			challenge: true,
			lowerIsBetter: false,
			blurb: rule + '. Ten prompts in 15 seconds.',
			intro: () =>
				rule +
				'<br><small>10 prompts · 15 seconds · +1 per hit, mistakes skip the prompt.</small>',
			config: (_, seed) => {
				const rng = randomFor(seed),
					pick = (n) => Math.floor(rng() * n);
				return {
					cards: Array.from({ length: 10 }, (_, i) => {
						if (!arithmetic) {
							const dir = pick(4),
								flip = pick(2);
							return {
								question: (flip ? 'Opposite ' : 'Follow ') + arrows[dir],
								flip,
								options: arrows,
								answer: (dir + 2 * flip) % 4,
							};
						}
						const a = 5 + pick(6 + i * 3),
							b = 1 + pick(5 + i),
							minus = pick(2),
							answer = pick(4);
						return {
							question: a + (minus ? ' − ' : ' + ') + b,
							answer,
							options: arrows.map((_, j) => a + (minus ? -b : b) + j - answer),
						};
					}),
				};
			},
			play(ctx) {
				const { stage, cfg } = ctx;
				stage.classList.add('signal-game');
				stage.innerHTML =
					header('') +
					'<strong class="signal-question"></strong><div class="signal-pad">' +
					arrows
						.map(() => '<button type="button" class="btn"></button>')
						.join('') +
					'</div>';
				const buttons = $$('.signal-pad button', stage),
					question = $('.signal-question', stage),
					end = performance.now() + 15000;
				let index = 0,
					hits = 0;
				function render(feedback) {
					const card = cfg.cards[index];
					$('.arcade-status', stage).textContent =
						feedback + ' · ' + hits + '/10';
					question.textContent = card.question;
					question.style.color = card.flip ? '#ff93bd' : '#92ffdf';
					buttons.forEach(
						(button, i) => (button.textContent = card.options[i]),
					);
				}
				const finish = () => ctx.done(hits, hits + ' / 10 correct');
				buttons.forEach((button, i) =>
					ctx.on(button, 'click', () => {
						if (performance.now() >= end) return finish();
						const hit = cfg.cards[index++].answer === i;
						if (hit) {
							hits++;
							sfx.correct();
						} else sfx.bad();
						if (index === 10) return finish();
						render(hit ? 'Correct' : 'Miss');
					}),
				);
				render('Go');
				ctx.loop(() => {
					$('.arcade-time', stage).textContent =
						Math.max(0, Math.ceil((end - performance.now()) / 1000)) + 's';
				});
				ctx.after(15000, finish);
			},
		});
	}

	registerGame({
		id: 'mirror',
		name: 'Mirror Me',
		icon: '🪞',
		group: 'match',
		lowerIsBetter: false,
		blurb: 'Memorise the arrows, then swipe the sequence from memory.',
		config: () => ({
			moves: Array.from({ length: 6 }, () => Math.floor(Math.random() * 4)),
		}),
		intro: () =>
			'Watch, then swipe or tap the arrows in order.<br><small>Repeat sequences of 2 to 6 moves. One mistake ends the run. 7 seconds per attempt.</small>',
		play(ctx) {
			const { stage, cfg } = ctx,
				arrows = ['↑', '→', '↓', '←'];
			stage.classList.add('signal-game');
			stage.style.touchAction = 'none';
			ctx.onCleanup(() => stage.style.removeProperty('touch-action'));
			stage.innerHTML =
				header('') +
				'<strong class="signal-question"></strong><div class="signal-pad">' +
				arrows
					.map((a) => '<button class="btn" type="button">' + a + '</button>')
					.join('') +
				'</div>';
			const prompt = $('.signal-question', stage),
				status = $('.arcade-status', stage),
				buttons = $$('button', stage);
			let size = 2,
				index = 0,
				total = 0,
				active = false,
				start = null;
			const finish = (reason) =>
				ctx.done(total, total + ' / 20 moves<small>' + reason + '</small>');
			function preview() {
				active = false;
				start = null;
				index = 0;
				buttons.forEach((b) => (b.disabled = true));
				status.textContent = 'Watch · ' + size + ' moves';
				prompt.textContent = cfg.moves
					.slice(0, size)
					.map((i) => arrows[i])
					.join(' ');
				ctx.after(700 + size * 300, () => {
					active = true;
					buttons.forEach((b) => (b.disabled = false));
					status.textContent = 'Your turn · swipe or tap';
					prompt.textContent = '· '.repeat(size);
					const level = size;
					ctx.after(7000, () => {
						if (size === level) finish('Time up');
					});
				});
			}
			function move(i) {
				if (!active) return;
				if (i !== cfg.moves[index])
					return finish(
						`Expected ${arrows[cfg.moves[index]]} · entered ${arrows[i]}`,
					);
				index++;
				total++;
				sfx.step();
				prompt.textContent = '✓ '.repeat(index) + '· '.repeat(size - index);
				if (index === size) {
					if (size === 6) return finish('Perfect!');
					size++;
					preview();
				}
			}
			let suppress = 0;
			buttons.forEach((b, i) =>
				ctx.on(b, 'click', (e) => {
					if (!e.detail || performance.now() > suppress) move(i);
				}),
			);
			ctx.on(stage, 'pointerdown', (e) => {
				if (active) {
					start = e;
					e.target.setPointerCapture?.(e.pointerId);
				}
			});
			ctx.on(stage, 'pointerup', (e) => {
				if (!start || start.pointerId !== e.pointerId) return;
				const direction = flippedStage(stage) ? -1 : 1,
					x = (e.clientX - start.clientX) * direction,
					y = (e.clientY - start.clientY) * direction;
				start = null;
				if (Math.max(Math.abs(x), Math.abs(y)) < 20) return;
				suppress = performance.now() + 150;
				move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
			});
			preview();
		},
	});

	registerGame({
		id: 'gravity',
		name: 'Gravity Switch',
		icon: '🪐',
		group: 'reflex',
		lowerIsBetter: false,
		blurb: 'Flip between floor and ceiling to clear twelve gates.',
		config: () => ({
			top: Array.from({ length: 12 }, () => Math.random() < 0.5),
		}),
		intro: () =>
			'Tap to reverse gravity. Avoid the coral barriers.<br><small>Start on the floor. Clear 12 gates. Distance breaks ties.</small>',
		play(ctx) {
			const { stage, cfg } = ctx;
			stage.classList.add('arcade-game');
			stage.innerHTML =
				header('0 / 12 gates') +
				board('Gravity course with ceiling and floor barriers') +
				'<div class="arcade-note">Avoid coral · tap to flip</div><button class="btn">Flip gravity</button>';
			let y = 222,
				v = 0,
				sign = 1,
				elapsed = 0,
				passed = 0;
			const t0 = performance.now(),
				gate = (i) => 480 + i * 240 - elapsed * 0.24;
			const ui = boardUi(ctx, 600, 240, (g) => {
				g.fillStyle = '#17165f';
				g.fillRect(0, 0, 600, 240);
				g.fillStyle = '#706ffd';
				for (let i = 0; i < 12; i++)
					g.fillRect((i * 54 + 648 - elapsed * 0.06) % 648, 118, 10, 3);
				g.fillStyle = '#ff7975';
				cfg.top.forEach((top, i) =>
					g.fillRect(gate(i), top ? 0 : 108, 32, 132),
				);
				g.fillStyle = '#96ffda';
				g.beginPath();
				g.arc(90, y, 14, 0, Math.PI * 2);
				g.fill();
				g.fillStyle = '#17165f';
				g.beginPath();
				g.moveTo(83, y - sign * 4);
				g.lineTo(97, y - sign * 4);
				g.lineTo(90, y + sign * 6);
				g.fill();
			});
			const finish = (reason) =>
				ctx.done(
					Math.floor(elapsed),
					`${passed} / 12 gates · ${secs(elapsed)}s<small>${reason}</small>`,
				);
			function update() {
				const now = performance.now() - t0;
				while (elapsed + 5 <= now) {
					elapsed += 5;
					v += sign * 0.1;
					y += v;
					if (y <= 18 || y >= 222) {
						y = Math.max(18, Math.min(222, y));
						v = 0;
					}
					const x = gate(passed);
					if (x < 104 && x + 32 > 76 && (cfg.top[passed] ? y < 146 : y > 94)) {
						finish(
							`Hit the ${cfg.top[passed] ? 'ceiling' : 'floor'} barrier at gate ${passed + 1}`,
						);
						return false;
					}
					if (x + 32 <= 76) {
						passed++;
						if (passed === 12) {
							finish('Course clear');
							return false;
						}
						$('.arcade-status', stage).textContent = passed + ' / 12 gates';
						sfx.gate();
					}
				}
				ui.draw();
				return true;
			}
			function flip() {
				if (update()) {
					sign *= -1;
					v = 0;
					buzz(8);
				}
			}
			ctx.on(ui.canvas, 'pointerdown', flip);
			ctx.on($('button', stage), 'click', flip);
			ctx.loop(update);
			ctx.after(14000, update);
		},
	});
})();
