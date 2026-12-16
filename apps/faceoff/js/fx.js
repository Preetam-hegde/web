'use strict';

/* Restrained end-of-match feedback; gameplay controls own their pressed states. */
const calmFx = matchMedia('(prefers-reduced-motion: reduce)');

function confetti(colors) {
	if (calmFx.matches) return;
	for (let i = 0; i < 14; i++) {
		const bit = document.createElement('i');
		bit.className = 'conf';
		bit.style.cssText = `left:${rand(2, 98)}vw;background:${choice(colors)}`;
		document.body.append(bit);
		bit.animate(
			[
				{ transform: 'translateY(0) rotate(0)', opacity: 1 },
				{
					transform: `translate(${rand(-60, 60)}px,${Math.min(innerHeight * 0.52, 440)}px) rotate(${rand(240, 720)}deg)`,
					opacity: 0,
				},
			],
			{
				duration: rand(520, 720),
				delay: rand(0, 80),
				easing: 'cubic-bezier(0.2,0.6,0.4,1)',
				fill: 'forwards',
			},
		).onfinish = () => bit.remove();
	}
}

/* A short click confirms menu selections; timed game input keeps its own feedback. */
document.addEventListener(
	'pointerdown',
	(e) => {
		if (!['hub', 'settings'].includes(document.body.dataset.screen)) return;
		const button = e.target.closest?.('button');
		if (
			!button ||
			button.disabled ||
			typeof isGuest !== 'function' ||
			isGuest()
		)
			return;
		sfx.key();
		buzz(8);
	},
	true,
);
