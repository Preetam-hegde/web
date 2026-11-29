'use strict';

// "Lost packet": a packet rides a cable and flips between its two sides to get past error blocks.
(function setupLostPacket() {
	const board = document.getElementById('nf-board');
	const canvas = document.getElementById('nf-canvas');
	const message = document.getElementById('nf-message');
	const hint = document.getElementById('nf-hint');
	const scoreOutput = document.getElementById('nf-score');
	const bestOutput = document.getElementById('nf-best');
	const status = document.getElementById('nf-status');
	const context = canvas && canvas.getContext('2d');
	if (!board || !context) return;

	const SIZE = 20;
	const OFFSET = 7; // gap between the cable and the packet or a block
	const FLIP_SPEED = 14; // sides per second, so a flip takes about 0.14s
	const theme = getComputedStyle(document.documentElement);
	const colour = (name) => theme.getPropertyValue(name).trim();
	const colours = { field: colour('--color-accent'), paper: colour('--color-ink'), ink: colour('--color-paper'), live: colour('--color-live'), error: colour('--color-fault') };
	const codeFont = colour('--font-outlier');

	let width = 0;
	let height = 0;
	let state = 'ready';
	let packet;
	let blocks;
	let pickups;
	let trail;
	let speed;
	let travelled;
	let bonus;
	let nextGap;
	let lastFrame = 0;
	let frame = 0;
	let crashedAt = 0;
	let best = 0;
	try { best = Number(localStorage.getItem('nf-best')) || 0; } catch (error) { /* storage blocked */ }

	const playerX = () => Math.max(40, width * 0.14);
	// side is -1 above the cable and 1 below it; position glides between the two
	const packetTop = () => height / 2 + packet.position * (OFFSET + SIZE / 2) - SIZE / 2;
	const score = () => Math.floor(travelled / 40) + bonus;
	const random = (low, high) => low + Math.random() * (high - low);

	function reset() {
		packet = { side: -1, position: -1 };
		blocks = [];
		pickups = [];
		trail = [];
		speed = Math.max(210, Math.min(330, width * 0.34));
		travelled = 0;
		bonus = 0;
		nextGap = 0;
		showScore();
	}

	function showScore() {
		scoreOutput.textContent = score();
		bestOutput.textContent = best;
	}

	function spawn() {
		const blockWidth = random(22, 44);
		const side = Math.random() < 0.5 ? -1 : 1;
		const code = ['500', '403', '502', '429'][Math.floor(Math.random() * 4)];
		blocks.push({ x: width, width: blockWidth, height: random(30, Math.min(60, height / 2 - 24)), side, code });
		// The distance to the next block always leaves time to react and flip.
		nextGap = blockWidth + speed * random(0.42, 0.95);
		if (Math.random() < 0.35) pickups.push({ x: width + blockWidth + (nextGap - blockWidth) / 2, side: Math.random() < 0.5 ? -1 : 1 });
	}

	function update(delta) {
		speed = Math.min(640, speed + delta * 7);
		const step = speed * delta;
		travelled += step;
		const move = FLIP_SPEED * delta;
		packet.position += Math.max(-move, Math.min(move, packet.side - packet.position));
		trail.forEach((point) => { point.x -= step; });
		trail.push({ x: playerX(), y: packetTop() + SIZE / 2 });
		trail = trail.filter((point) => point.x > playerX() - 90);

		nextGap -= step;
		if (nextGap <= 0) spawn();
		blocks.forEach((block) => { block.x -= step; });
		pickups.forEach((pickup) => { pickup.x -= step; });
		blocks = blocks.filter((block) => block.x + block.width > 0);

		const left = playerX() + 3;
		const right = playerX() + SIZE - 3;
		const top = packetTop() + 3;
		const bottom = packetTop() + SIZE - 3;
		pickups = pickups.filter((pickup) => {
			const y = height / 2 + pickup.side * (OFFSET + SIZE / 2);
			const taken = pickup.x > left - 9 && pickup.x < right + 9 && y > top - 9 && y < bottom + 9;
			if (taken) bonus += 20;
			return !taken && pickup.x > -12;
		});
		const hit = blocks.some((block) => {
			const blockTop = block.side < 0 ? height / 2 - OFFSET - block.height : height / 2 + OFFSET;
			return right > block.x && left < block.x + block.width && bottom > blockTop && top < blockTop + block.height;
		});
		showScore();
		if (hit) crash();
	}

	function draw() {
		context.clearRect(0, 0, width, height);
		const middle = height / 2;
		context.fillStyle = colours.paper;
		context.globalAlpha = 0.45;
		context.fillRect(0, middle - 1, width, 2);
		// ticks scroll along the cable so speed is visible
		for (let x = -(travelled % 64); x < width; x += 64) context.fillRect(x, middle - 4, 2, 8);
		context.globalAlpha = 1;

		context.textAlign = 'center';
		context.textBaseline = 'middle';
		blocks.forEach((block) => {
			const y = block.side < 0 ? middle - OFFSET - block.height : middle + OFFSET;
			context.fillStyle = colours.error;
			context.fillRect(block.x, y, block.width, block.height);
			context.save();
			context.translate(block.x + block.width / 2, y + block.height / 2);
			context.rotate(-Math.PI / 2);
			context.fillStyle = colours.ink;
			context.font = `500 12px ${codeFont}`;
			context.fillText(block.code, 0, 0);
			context.restore();
		});
		context.fillStyle = colours.live;
		pickups.forEach((pickup) => {
			context.beginPath();
			context.arc(pickup.x, middle + pickup.side * (OFFSET + SIZE / 2), 6, 0, Math.PI * 2);
			context.fill();
		});

		context.strokeStyle = colours.field;
		context.lineWidth = 3;
		context.globalAlpha = 0.5;
		context.beginPath();
		trail.forEach((point, index) => context[index ? 'lineTo' : 'moveTo'](point.x, point.y));
		context.stroke();
		context.globalAlpha = 1;
		context.fillStyle = colours.field;
		context.fillRect(playerX(), packetTop(), SIZE, SIZE);
		context.fillStyle = colours.ink;
		context.fillRect(playerX() + 12, packetTop() + 5, 4, 4);
	}

	function loop(time) {
		if (state !== 'running') return;
		const delta = Math.min(0.033, (time - lastFrame) / 1000 || 0);
		lastFrame = time;
		update(delta);
		draw();
		if (state === 'running') frame = window.requestAnimationFrame(loop);
	}

	function show(title, detail) {
		message.textContent = title;
		hint.textContent = detail;
		board.classList.toggle('is-running', state === 'running');
		status.textContent = state === 'running' ? '' : `${title} ${detail}`;
	}

	function run() {
		state = 'running';
		show('', '');
		lastFrame = performance.now();
		frame = window.requestAnimationFrame(loop);
	}

	function crash() {
		state = 'over';
		crashedAt = performance.now();
		const record = score() > best;
		if (record) {
			best = score();
			try { localStorage.setItem('nf-best', String(best)); } catch (error) { /* storage blocked */ }
		}
		showScore();
		show(record ? `New best: ${score()}.` : `Packet dropped at ${score()}.`, 'Tap or press Space to retry.');
	}

	function pause() {
		if (state !== 'running') return;
		state = 'paused';
		window.cancelAnimationFrame(frame);
		show('Paused.', 'Tap or press Space to carry on.');
	}

	// side is optional: arrow keys choose one, tap and Space flip.
	function act(side) {
		if (state === 'running') {
			packet.side = side || -packet.side;
			return;
		}
		if (state === 'over' && performance.now() - crashedAt < 450) return;
		if (state !== 'paused') reset();
		run();
	}

	function resize() {
		const ratio = window.devicePixelRatio || 1;
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		canvas.width = Math.round(width * ratio);
		canvas.height = Math.round(height * ratio);
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		if (!packet) reset();
		draw();
	}

	board.addEventListener('pointerdown', (event) => {
		if (event.button !== 0) return;
		event.preventDefault();
		board.focus({ preventScroll: true });
		act();
	});
	// Keyboard and assistive-technology activation arrives as a click with no pointer.
	board.addEventListener('click', (event) => { if (event.detail === 0) act(); });
	document.addEventListener('keydown', (event) => {
		const side = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (event.key !== ' ' && !side) return;
		// Leave the keys alone for links, and for page scrolling when no game is running.
		const onBoard = document.activeElement === board;
		const onPage = document.activeElement === document.body && (state === 'running' || (event.key === ' ' && window.scrollY < 40));
		if (!onBoard && !onPage) return;
		event.preventDefault();
		if (!event.repeat) act(side);
	});
	// A focused button also clicks on Space keyup in some browsers; the keydown already handled it.
	board.addEventListener('keyup', (event) => { if (event.key === ' ') event.preventDefault(); });
	board.addEventListener('blur', pause);
	document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
	new IntersectionObserver((entries) => { if (!entries[0].isIntersecting) pause(); }).observe(board);
	new ResizeObserver(resize).observe(canvas);

	board.hidden = false;
	resize();
}());
