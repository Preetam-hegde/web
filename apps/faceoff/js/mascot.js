'use strict';

/* Every game has its own character. Body, eyes, mouth and colour come from the game's id, so a
   game looks the same on every screen and phone. The game's icon rides along as a badge. */
const MASCOT_TONES = 7;
const MASCOT_BODIES = [
	'<circle cx="31" cy="34" r="24"/>',
	'<rect x="8" y="12" width="46" height="45" rx="18"/>',
	'<path d="M9 31 11 8l13 9q7-2 14 0L51 8l2 23q2 5 2 8c0 12-11 19-24 19S7 51 7 39q0-3 2-8Z"/>',
	'<path d="M29 17V10a5 5 0 1 1 4 0v7c13 1 22 8 22 19v8c0 9-8 13-24 13S7 53 7 44v-8c0-11 9-18 22-19Z"/>',
	'<path d="M19 22C13 14 11 3 18 3s9 10 9 16q4-1 8 0c0-6 2-16 9-16s5 11-1 19c7 4 11 10 11 18 0 11-10 18-23 18S8 51 8 40c0-8 4-14 11-18Z"/>',
	'<path d="M31 6c8 10 24 20 24 33 0 11-10 19-24 19S7 50 7 39C7 26 23 16 31 6Z"/>',
	'<path d="M8 34c0-14 10-23 23-23s23 9 23 23v23l-8-5-8 6-7-6-7 6-8-6-8 5Z"/>',
	'<path d="M15 56a12 12 0 0 1-3-23 13 13 0 0 1 11-16 14 14 0 0 1 24 5 12 12 0 0 1 4 22 12 12 0 0 1-9 12Z"/>',
];
const MASCOT_EYES = [
	'<circle cx="23" cy="34" r="3.6"/><circle cx="39" cy="34" r="3.6"/>',
	'<ellipse cx="23" cy="33" rx="3" ry="5"/><ellipse cx="39" cy="33" rx="3" ry="5"/>',
	'<path class="line" d="M18.5 35q4.5-6 9 0M34.5 35q4.5-6 9 0"/>',
	'<circle cx="23" cy="34" r="3.8"/><path class="line" d="M35 34h9"/>',
	'<circle class="line" cx="22" cy="33" r="6.5"/><circle class="line" cx="40" cy="33" r="6.5"/><path class="line" d="M28.5 33h5"/><circle cx="22" cy="33" r="2.4"/><circle cx="40" cy="33" r="2.4"/>',
];
const MASCOT_MOUTHS = [
	'<path class="line" d="M25 43q6 6 12 0"/>',
	'<path d="M24 42h14q-1 9-7 9t-7-9Z"/>',
	'<path class="line" d="M26 45h10"/>',
	'<ellipse cx="31" cy="45" rx="3.5" ry="4"/>',
	'<path class="line" d="M24 43q3.5 4 7 0 3.5 4 7 0"/>',
];

const mascotSeed = (id) =>
	[...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/* Position in the catalogue, so neighbouring characters differ in body and colour. */
function mascotIndex(id) {
	const at = [...GAMES, ...PARTY].findIndex((g) => g.id === id);
	return at < 0 ? mascotSeed(id) : at;
}

const mascotTone = (id) => mascotIndex(id) % MASCOT_TONES;

function mascot(id) {
	const at = mascotIndex(id),
		seed = mascotSeed(id);
	const badge = GAME_ICONS[id]
		? `<svg class="badge-icon" x="40" y="40" width="20" height="20" viewBox="0 0 24 24">${GAME_ICONS[id]}</svg>`
		: `<text class="badge-glyph" x="50" y="55" text-anchor="middle">${esc([...GAMES, ...PARTY].find((g) => g.id === id)?.icon || '?')}</text>`;
	return `<svg class="mascot" viewBox="0 0 64 64" aria-hidden="true"><g class="body">${MASCOT_BODIES[(at * 3) % MASCOT_BODIES.length]}</g><g class="face"><g class="eyes">${MASCOT_EYES[seed % MASCOT_EYES.length]}</g>${MASCOT_MOUTHS[(seed >>> 4) % MASCOT_MOUTHS.length]}</g><circle class="badge" cx="50" cy="50" r="13"/>${badge}</svg>`;
}
