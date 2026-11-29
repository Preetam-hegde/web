'use strict';

// ANSI layer for the home page: shifting glyph fields behind the sections and headings that
// decode from noise. It is always on.
(function setupAnsi() {
	const GLYPHS = ['·', ':', '+', '=', '*', '<', '>', '/', '{', '}', '#', '░', '▒', '▓', '█'];
	const NOISE = '!<>-_\\/[]{}=+*^?#01';
	const fields = [...document.querySelectorAll('[data-ansi]')].map((host) => {
		const canvas = document.createElement('canvas');
		canvas.className = 'ansi-field';
		canvas.setAttribute('aria-hidden', 'true');
		host.prepend(canvas);
		return { host, canvas, context: canvas.getContext('2d'), light: host.dataset.ansi === 'light', visible: false, width: 0, height: 0 };
	});
	const CELL_X = 15;
	const CELL_Y = 19;

	function sizeField(field) {
		const width = field.host.clientWidth;
		// Very tall sections get a canvas one screen high that follows the scroll.
		const height = Math.min(field.host.clientHeight, window.innerHeight + 240);
		if (width === field.width && height === field.height) return;
		field.width = width;
		field.height = height;
		field.canvas.width = width;
		field.canvas.height = height;
		field.canvas.style.height = `${height}px`;
		drawField(field, performance.now() / 1000);
	}

	function drawField(field, time) {
		const { context, width, height, light } = field;
		if (!width || !height) return;
		context.clearRect(0, 0, width, height);
		context.font = '14px ui-monospace, SFMono-Regular, Menlo, monospace';
		context.textBaseline = 'top';
		const top = field.host.getBoundingClientRect().top;
		const offset = Math.max(0, Math.min(-top - 120, field.host.clientHeight - height));
		field.canvas.style.transform = `translateY(${offset}px)`;
		const first = Math.floor(offset / CELL_Y);
		const last = Math.ceil((offset + height) / CELL_Y);
		const beat = Math.floor(time * 3);
		for (let row = first; row < last; row += 1) {
			for (let column = 0; column * CELL_X < width; column += 1) {
				const wave = Math.sin(column * .17 + time * .9) + Math.sin(row * .23 - time * .7) + Math.sin((column + row) * .11 + time * .5) + Math.sin(Math.hypot(column - 40, row - 18) * .19 - time * 1.3);
				const seed = Math.abs(Math.sin(column * 12.9898 + row * 78.233 + beat) * 43758.5453) % 1;
				const spark = seed > .991;
				if (wave < .35 && !spark) continue;
				const level = Math.min(1, (wave - .35) / 2.8);
				// Hue drifts between lime and cyan; rare sparks flip to magenta for contrast.
				const hue = spark ? 318 : 145 + 85 * Math.sin(column * .045 + row * .03 + time * .35);
				const lightness = light ? 32 : 48 + level * 30;
				const alpha = spark ? .95 : (light ? .18 + level * .35 : .22 + level * .7);
				context.fillStyle = `hsla(${hue}, 90%, ${spark && !light ? 72 : lightness}%, ${alpha})`;
				context.fillText(spark ? NOISE[Math.floor(seed * 9973) % NOISE.length] : GLYPHS[Math.max(0, Math.floor(level * (GLYPHS.length - 1)))], column * CELL_X, row * CELL_Y - offset);
			}
		}
	}

	// Headings decode from noise each time they come into view. The accessible name never changes.
	const headings = [...document.querySelectorAll('[data-scramble]')].map((element) => ({ element, text: element.textContent, timer: 0 }));

	function scramble(heading) {
		window.clearInterval(heading.timer);
		let step = 0;
		heading.timer = window.setInterval(() => {
			step += .5;
			heading.element.textContent = [...heading.text].map((letter, index) => (index < step || letter === ' ' ? letter : NOISE[Math.floor(Math.random() * NOISE.length)])).join('');
			if (step >= heading.text.length) {
				window.clearInterval(heading.timer);
				heading.element.textContent = heading.text;
			}
		}, 45);
	}

	let drawn = 0;

	function tick(now) {
		window.requestAnimationFrame(tick);
		// The glyph fields run at about 12 frames a second, like a terminal would.
		if (now - drawn < 83) return;
		drawn = now;
		fields.forEach((field) => { if (field.visible) drawField(field, now / 1000); });
	}

	const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
		const field = fields.find((item) => item.host === entry.target);
		field.visible = entry.isIntersecting;
		if (field.visible) drawField(field, performance.now() / 1000);
	}));
	const resized = new ResizeObserver((entries) => entries.forEach((entry) => sizeField(fields.find((item) => item.host === entry.target))));
	fields.forEach((field) => { seen.observe(field.host); resized.observe(field.host); });
	const decode = new IntersectionObserver((entries) => entries.forEach((entry) => {
		if (entry.isIntersecting) scramble(headings.find((item) => item.element === entry.target));
	}), { threshold: .6 });
	headings.forEach((heading) => {
		const label = heading.element.closest('h1, h2, h3');
		if (label && !label.hasAttribute('aria-label')) label.setAttribute('aria-label', label.textContent.replace(/\s+/g, ' ').trim());
		decode.observe(heading.element);
	});
	window.addEventListener('resize', () => fields.forEach(sizeField));
	window.requestAnimationFrame(tick);
}());
