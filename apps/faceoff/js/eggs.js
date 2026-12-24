'use strict';

/* Hidden extras. None of them changes a score, and nothing they draw can be tapped or get in the way of a tap. */

const SECRET_NAMES = {
	santa: ['🎅', '🎁', '🦌'],
	unicorn: ['🦄', '🌈'],
	ninja: ['🥷', '💨'],
	goat: ['🐐', '👑'],
	chef: ['🍕', '🍩', '🌮'],
	batman: ['🦇', '🌙'],
	rocket: ['🚀', '✨'],
	panda: ['🐼', '🎋'],
};
const TICKLES = [
	'Hey, that tickles!',
	'Press Ready, not me.',
	'Boop!',
	'I’m rooting for you. Both of you.',
	'Careful, I bite.',
];

function eggToast(text) {
	$('.egg-toast')?.remove();
	const note = document.createElement('div');
	note.className = 'egg-toast';
	note.setAttribute('role', 'status');
	note.textContent = text;
	(document.querySelector('dialog[open]') || document.body).append(note);
	setTimeout(() => note.remove(), 2600);
}

function eggRain(glyphs, count = 22) {
	if (calmFx.matches) return;
	for (let i = 0; i < count; i++) {
		const bit = document.createElement('i');
		bit.className = 'egg-bit';
		bit.setAttribute('aria-hidden', 'true');
		bit.textContent = choice(glyphs);
		bit.style.cssText = `left:${rand(0, 94)}vw;font-size:${rand(16, 30)}px`;
		document.body.append(bit);
		bit.animate(
			[
				{ transform: 'translateY(-48px) rotate(0)' },
				{
					transform: `translate(${rand(-40, 40)}px,${innerHeight + 48}px) rotate(${rand(-200, 200)}deg)`,
				},
			],
			{ duration: rand(1600, 3000), delay: rand(0, 600), fill: 'both' },
		).onfinish = () => bit.remove();
	}
}

/* ── things that happen in a match ───────────────────── */
const EGGS = {
	twins: () => {
		eggToast('👯 Twins! Exactly the same score.');
		eggRain(['👯', '✨']);
	},
	jackpot: () => {
		eggToast('🎰 Triple seven. Jackpot!');
		eggRain(['🎰', '🍒', '💰']);
	},
	elite: () => {
		eggToast('😎 1337. Elite.');
		eggRain(['😎', '💾']);
	},
	lost: () => eggToast('🫥 404: reflex not found.'),
	perfect: () => {
		eggToast('🎯 Dead on. Screenshot that!');
		eggRain(['🎯', '⭐']);
	},
};

/* Results are worked out on the host, so in a two-phone room it tells the other phone to join in. */
function egg(kind) {
	EGGS[kind]();
	if (net?.role === 'host') net.send({ t: 'egg', kind });
}

/* A winner with a secret name brings their own weather. */
function eggWinner(name) {
	const key = String(name).trim().toLowerCase();
	if (!Object.hasOwn(SECRET_NAMES, key)) return;
	eggRain(SECRET_NAMES[key], 30);
	if (net?.role === 'host') net.send({ t: 'egg', kind: 'winner', name: key });
}

function eggFromHost(msg) {
	if (msg.kind === 'winner') return eggWinner(msg.name);
	if (Object.hasOwn(EGGS, msg.kind)) EGGS[msg.kind]();
}

/* Called with the results of a finished round: lucky numbers, dead-on timing and dead heats. */
function eggScores(results, game) {
	const labels = results.map((r) => plainText(r.label));
	const has = (number) =>
		labels.some((l) => new RegExp(`(^|[^\\d.])${number}([^\\d.]|$)`).test(l));
	if (game.lowerIsBetter && results.some((r) => r.score === 0))
		return labels.some((l) => /\d ?m?s\b/.test(l)) && egg('perfect');
	// only long readings count as twins: two players both on "3" is nothing special
	if (
		results.length === 2 &&
		!game.coop &&
		Number.isFinite(results[0].score) &&
		labels[0] === labels[1] &&
		/\d{3}|\d\.\d/.test(labels[0])
	)
		return egg('twins');
	if (has(777)) egg('jackpot');
	else if (has(1337)) egg('elite');
	else if (has(404)) egg('lost');
}

/* ── things to find by poking around ─────────────────── */
/* The character on a Ready screen is ticklish. Five quick ones make it dizzy. */
let tickles = 0,
	tickledAt = 0;
document.addEventListener(
	'pointerdown',
	(e) => {
		// only a real finger: a guest's taps replayed on the host's hidden copy must not set it off here
		if (!e.isTrusted) return;
		const hero = e.target.closest?.('.stage[data-phase="ready"] .hero');
		if (!hero) return;
		const now = Date.now();
		tickles = now - tickledAt < 900 ? tickles + 1 : 1;
		tickledAt = now;
		const dizzy = tickles >= 5;
		if (!calmFx.matches)
			$('.mascot', hero)?.animate(
				dizzy
					? [{ transform: 'rotate(0)' }, { transform: 'rotate(1080deg)' }]
					: [
							{ transform: 'scale(1)' },
							{ transform: 'scale(1.18,.84)' },
							{ transform: 'scale(.92,1.1)' },
							{ transform: 'scale(1)' },
						],
				{ duration: dizzy ? 900 : 350 },
			);
		eggToast(
			dizzy ? '😵‍💫 Okay, now everything is spinning.' : TICKLES[tickles - 1],
		);
		beep(dizzy ? 300 : 500 + tickles * 90, 110, { endFreq: dizzy ? 900 : 640 });
		if (dizzy) tickles = 0;
	},
	true,
);

/* Two phones: three quick taps on the names poke the friend's phone. */
let pokes = 0,
	pokeTapAt = 0,
	pokedAt = 0;
document.addEventListener(
	'pointerdown',
	(e) => {
		if (
			!e.isTrusted ||
			!net ||
			net.pair ||
			!e.target.closest?.('#onbar span, .phead')
		)
			return;
		const now = Date.now();
		pokes = now - pokeTapAt < 600 ? pokes + 1 : 1;
		pokeTapAt = now;
		if (pokes < 3 || now - pokedAt < 3000) return;
		pokes = 0;
		pokedAt = now;
		net.send({ t: 'poke' });
		eggToast(`👉 You poked ${nameOf(1 - net.me)}.`);
	},
	true,
);

function eggPoked(name) {
	eggToast(`👉 ${name} poked you!`);
	eggRain(['👉', '👈'], 10);
	navigator.vibrate?.([60, 50, 60]);
}

/* Seven taps on the wordmark: disco. Around new year, one tap makes it snow. */
const winter = () => {
	const now = new Date(),
		day = (now.getMonth() + 1) * 100 + now.getDate();
	return day >= 1218 || day <= 102;
};
const snow = () => eggRain(['❄️', '❄️', '✨'], 26);

let brandTaps = 0,
	brandAt = 0,
	discoTimer = 0;
$('#brand')?.addEventListener('click', () => {
	const now = Date.now();
	brandTaps = now - brandAt < 700 ? brandTaps + 1 : 1;
	brandAt = now;
	if (brandTaps === 1 && winter()) snow();
	if (brandTaps < 7) return;
	brandTaps = 0;
	clearTimeout(discoTimer);
	if (!document.body.classList.toggle('disco'))
		return eggToast('Lights back on.');
	sfx.win();
	eggToast('🪩 Disco mode!');
	eggRain(['🪩', '🎵', '✨']);
	discoTimer = setTimeout(() => document.body.classList.remove('disco'), 15000);
});

if (winter()) document.body.classList.add('winter');

/* Typing a secret name is noticed once. */
document.addEventListener('change', (e) => {
	if (!e.target.matches?.('#n0, #n1, #myName')) return;
	const key = e.target.value.trim().toLowerCase();
	if (Object.hasOwn(SECRET_NAMES, key))
		eggToast(`${SECRET_NAMES[key][0]} Secret name. Now go and win.`);
});
