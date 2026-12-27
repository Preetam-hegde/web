'use strict';

/* Shared game rules. No browser state: also loaded directly by tests/rules.test.mjs. */

/* 0 or 1 = the winner; -1 = a tie. Failed attempts use ±Infinity. */
function judge(a, b, lowerIsBetter) {
	if (a === b) return -1;
	return (lowerIsBetter ? a < b : a > b) ? 0 : 1;
}

/* 3+ rooms, two-player games: everyone is on a side. sides[seat] is 0, 1 or -1 (sits out) as last chosen; a seat in
   present that has none yet joins the smaller team. */
function splitSides(present, chosen = []) {
	const sides = [...chosen];
	const size = (side) => present.filter((seat) => sides[seat] === side).length;
	for (const seat of present)
		if (sides[seat] === undefined) sides[seat] = size(1) < size(0) ? 1 : 0;
	return sides;
}

const TTT_LINES = [
	[0, 1, 2],
	[3, 4, 5],
	[6, 7, 8],
	[0, 3, 6],
	[1, 4, 7],
	[2, 5, 8],
	[0, 4, 8],
	[2, 4, 6],
];
/* Board cells hold null or the index of the player who played there. Returns the winner and the line, or null. */
function tttWinner(board) {
	for (const line of TTT_LINES) {
		const [x, y, z] = line;
		if (board[x] !== null && board[x] === board[y] && board[y] === board[z])
			return { p: board[x], line };
	}
	return null;
}

const C4_COLS = 7,
	C4_ROWS = 6;
/* Board is a flat array, row 0 at the top; cells hold null or the index of the player who dropped there.
   Returns the winner and the four cells, or null. */
function c4Winner(board) {
	const at = (r, c) =>
		r >= 0 && r < C4_ROWS && c >= 0 && c < C4_COLS
			? board[r * C4_COLS + c]
			: undefined;
	for (let r = 0; r < C4_ROWS; r++) {
		for (let c = 0; c < C4_COLS; c++) {
			const v = at(r, c);
			if (v === null || v === undefined) continue;
			for (const [dr, dc] of [
				[0, 1],
				[1, 0],
				[1, 1],
				[1, -1],
			]) {
				const cells = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
				if (cells.every(([rr, cc]) => at(rr, cc) === v))
					return { p: v, cells: cells.map(([rr, cc]) => rr * C4_COLS + cc) };
			}
		}
	}
	return null;
}

const polyArea = (p) =>
	Math.abs(
		p.reduce((s, q, i) => {
			const r = p[(i + 1) % p.length];
			return s + q[0] * r[1] - r[0] * q[1];
		}, 0),
	) / 2;

/* Keep the part of the polygon left of a→b (Sutherland–Hodgman, one half-plane).
   Concave shapes leave overlapping edges along the cut, but those cancel in the area sum, so areas stay exact. */
function clipHalf(poly, a, b) {
	const side = (p) =>
		(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
	const out = [];
	poly.forEach((p, i) => {
		const q = poly[(i + 1) % poly.length];
		const sp = side(p),
			sq = side(q);
		if (sp >= 0) out.push(p);
		if (sp >= 0 !== sq >= 0) {
			const t = sp / (sp - sq);
			out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
		}
	});
	return out;
}

/* err: 0 = perfect halves, 100 = the line missed the shape. share: [smaller %, larger %]. */
function cutSplit(poly, a, b) {
	const l = polyArea(clipHalf(poly, a, b));
	const r = polyArea(clipHalf(poly, b, a));
	const t = l + r;
	return {
		err: (Math.abs(l - r) / t) * 100,
		share: [(Math.min(l, r) / t) * 100, (Math.max(l, r) / t) * 100],
	};
}

const angleErr = (a, b) => {
	const d = Math.abs(a - b) % 360;
	return Math.min(d, 360 - d);
}; // 359° and 1° are 2° apart

/* Mean ms between each tap and where beat k+1 after t4 should fall; a tap that never came counts as TEMPO_MISS_MS. */
const TEMPO_TAPS = 8;
const TEMPO_MISS_MS = 400;
const tempoErr = (taps, t4, gap) =>
	Array.from({ length: TEMPO_TAPS }, (_, k) =>
		k < taps.length ? Math.abs(taps[k] - (t4 + (k + 1) * gap)) : TEMPO_MISS_MS,
	).reduce((a, b) => a + b) / TEMPO_TAPS;

const hslToRgb = (h, s, l) => {
	s /= 100;
	l /= 100;
	const k = (n) => (n + h / 30) % 12,
		a = s * Math.min(l, 1 - l);
	return [0, 8, 4].map((n) =>
		Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))),
	);
};
const rgbDist = (a, b) =>
	(Math.hypot(...a.map((v, i) => v - b[i])) / 441.67) * 100; // 0 identical, 100 black against white

/* Mean ms between how far apart each pair of taps was and how far apart the pair of notes was; a tap that never came counts as TEMPO_MISS_MS. */
const rhythmErr = (taps, gaps, beat) =>
	gaps.reduce(
		(sum, g, k) =>
			sum +
			(taps[k + 1] === undefined
				? TEMPO_MISS_MS
				: Math.abs(taps[k + 1] - taps[k] - g * beat)),
		0,
	) / gaps.length;

/* Reversi on a small board. Cells hold null or the player's index. */
const REVERSI_SIZE = 6;
const DIRS8 = [
	[-1, -1],
	[-1, 0],
	[-1, 1],
	[0, -1],
	[0, 1],
	[1, -1],
	[1, 0],
	[1, 1],
];
function reversiStart() {
	const board = Array(REVERSI_SIZE * REVERSI_SIZE).fill(null);
	const a = REVERSI_SIZE / 2 - 1,
		at = (r, c) => r * REVERSI_SIZE + c;
	board[at(a, a)] = board[at(a + 1, a + 1)] = 1;
	board[at(a, a + 1)] = board[at(a + 1, a)] = 0;
	return board;
}
/* The discs player p would flip by playing cell i; empty means the move is illegal. */
function reversiFlips(board, i, p) {
	if (board[i] !== null) return [];
	const n = REVERSI_SIZE,
		flips = [];
	for (const [dr, dc] of DIRS8) {
		const run = [];
		let r = Math.floor(i / n) + dr,
			c = (i % n) + dc;
		while (r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === 1 - p) {
			run.push(r * n + c);
			r += dr;
			c += dc;
		}
		if (
			run.length &&
			r >= 0 &&
			r < n &&
			c >= 0 &&
			c < n &&
			board[r * n + c] === p
		)
			flips.push(...run);
	}
	return flips;
}
const reversiMoves = (board, p) =>
	board.map((_, i) => i).filter((i) => reversiFlips(board, i, p).length);

/* The line of five or more through the stone just placed at i, or null. */
function fiveLine(board, i, size) {
	const p = board[i];
	if (p === null) return null;
	for (const [dr, dc] of DIRS8.slice(4)) {
		const line = [i];
		for (const way of [1, -1]) {
			let r = Math.floor(i / size) + dr * way,
				c = (i % size) + dc * way;
			while (
				r >= 0 &&
				r < size &&
				c >= 0 &&
				c < size &&
				board[r * size + c] === p
			) {
				line.push(r * size + c);
				r += dr * way;
				c += dc * way;
			}
		}
		if (line.length >= 5) return line;
	}
	return null;
}

/* Where a ball between mirror walls at 0 and 1 really is, given where it would be with no walls. */
const foldWall = (y) => {
	const t = ((y % 2) + 2) % 2;
	return t <= 1 ? t : 2 - t;
};

/* Mean distance from each flashed spot to its tap, pairing them the kindest way; a tap that never came costs SPOT_MISS.
   Points are 0..1 on a square and the result is a % of its side. */
const SPOT_MISS = 0.5;
function spotErr(spots, taps) {
	const cost = ([x, y], k) =>
		k < taps.length ? Math.hypot(x - taps[k][0], y - taps[k][1]) : SPOT_MISS;
	const best = (i, used) => {
		if (i === spots.length) return 0;
		let low = Infinity;
		for (let k = 0; k < spots.length; k++)
			if (!(used & (1 << k)))
				low = Math.min(low, cost(spots[i], k) + best(i + 1, used | (1 << k)));
		return low;
	};
	return (best(0, 0) / spots.length) * 100;
}

/* How much of a vessel's area lies below the surface line y = h (y runs downwards), and the line that fills it to share p. */
const fillShare = (poly, h) =>
	polyArea(clipHalf(poly, [0, h], [1, h])) / polyArea(poly);
function fillLine(poly, p) {
	let full = 0,
		empty = 1;
	for (let i = 0; i < 30; i++) {
		const mid = (full + empty) / 2;
		if (fillShare(poly, mid) > p) full = mid;
		else empty = mid;
	}
	return (full + empty) / 2;
}

/* Block shapes are lists of [x, y] cells. shapeKey is the same for two lists that are one shape slid about. */
function shapeKey(cells) {
	const x0 = Math.min(...cells.map((c) => c[0])),
		y0 = Math.min(...cells.map((c) => c[1]));
	return cells
		.map(([x, y]) => `${x - x0},${y - y0}`)
		.sort()
		.join(' ');
}
function shapeTurn(cells, quarters) {
	for (let i = 0; i < quarters; i++) cells = cells.map(([x, y]) => [-y, x]);
	return cells;
}
const shapeFlip = (cells) => cells.map(([x, y]) => [-x, y]);
const turnKeys = (cells) =>
	[0, 1, 2, 3].map((n) => shapeKey(shapeTurn(cells, n)));
const nextTo = ([x, y]) => [
	[x + 1, y],
	[x - 1, y],
	[x, y + 1],
	[x, y - 1],
];

/* Adds random neighbouring blocks until the shape is `size` big, never using the `banned` cell. */
function growShape(cells, size, random, banned = '') {
	const taken = new Set(cells.map(String)).add(banned);
	while (cells.length < size) {
		const from = cells[Math.floor(random() * cells.length)],
			to = nextTo(from)[Math.floor(random() * 4)];
		if (taken.has(String(to))) continue;
		taken.add(String(to));
		cells.push(to);
	}
	return cells;
}
function inOnePiece(cells) {
	const left = new Set(cells.slice(1).map(String)),
		stack = [cells[0]];
	while (stack.length)
		for (const n of nextTo(stack.pop()))
			if (left.delete(String(n))) stack.push(n);
	return !left.size;
}

/* A shape whose four turns all differ and whose mirror image is none of them. options holds it turned (never the way up
   it is shown) among three decoys: its mirror image and two copies with one block moved. answer is its index. */
function twinPuzzle(size, random = Math.random) {
	const at = (list) => Math.floor(random() * list.length);
	for (;;) {
		const shape = growShape([[0, 0]], size, random),
			mirror = shapeFlip(shape),
			turns = new Set(turnKeys(shape));
		if (turns.size < 4 || turns.has(shapeKey(mirror))) continue;
		const seen = new Set([...turns, ...turnKeys(mirror)]);
		const decoys = [mirror];
		for (let tries = 0; decoys.length < 3 && tries < 60; tries++) {
			const rest = [...shape];
			const [gone] = rest.splice(at(rest), 1);
			if (!inOnePiece(rest)) continue;
			const moved = growShape(rest, size, random, String(gone)),
				keys = turnKeys(moved);
			if (keys.some((k) => seen.has(k))) continue;
			keys.forEach((k) => seen.add(k));
			decoys.push(moved);
		}
		if (decoys.length < 3) continue;
		const options = [shape, ...decoys].map((s) =>
			shapeTurn(s, 1 + Math.floor(random() * 3)),
		);
		const answer = at(options);
		[options[0], options[answer]] = [options[answer], options[0]];
		return { shape, options, answer };
	}
}

/* Short strokes that all aim at one hidden spot. Each starts low in the square and runs `reach` of the way there;
   the starts are spread out, so no two strokes are close to parallel. */
function vanishPuzzle(count, reach, random = Math.random) {
	const between = (a, b) => a + random() * (b - a);
	const at = [between(0.25, 0.75), between(0.12, 0.4)];
	const lines = Array.from({ length: count }, (_, i) => {
		const x = 0.06 + (0.88 * i) / (count - 1) + between(-0.05, 0.05),
			y = between(0.86, 0.95);
		return [
			[x, y],
			[x + (at[0] - x) * reach, y + (at[1] - y) * reach],
		];
	});
	return { at, lines };
}

/* The point the dots would balance on: their mean. */
const balancePoint = (dots) =>
	[0, 1].map((k) => dots.reduce((sum, d) => sum + d[k], 0) / dots.length);

/* A dot [x, y, vx, vy] moving in a square with mirror walls: where it is after s seconds. */
const tabAt = ([x, y, vx, vy], s) => [
	foldWall(x + vx * s),
	foldWall(y + vy * s),
];
const TAB_GAP = 0.16;
/* n moving dots that start apart and, after `seconds`, finish apart, so each one can be tapped on its own. */
function tabsPuzzle(n, seconds, random = Math.random) {
	const apart = (spots) =>
		spots.every((p, i) =>
			spots
				.slice(i + 1)
				.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= TAB_GAP),
		);
	for (;;) {
		const dots = Array.from({ length: n }, () => {
			const a = random() * 2 * Math.PI,
				v = 0.22 + random() * 0.12;
			return [random(), random(), Math.cos(a) * v, Math.sin(a) * v];
		});
		if ([0, seconds].every((s) => apart(dots.map((d) => tabAt(d, s)))))
			return dots;
	}
}

/* Heights of an n×n pile of cubes as [row][column], row 0 and column 0 at the back. No column is taller than the one
   behind it, so every top shows from the front and the count is never a guess. */
function cubePile(n, tallest, random = Math.random) {
	const pile = [];
	for (let r = 0; r < n; r++) {
		pile.push([]);
		for (let c = 0; c < n; c++) {
			const most = Math.min(
				r ? pile[r - 1][c] : tallest,
				c ? pile[r][c - 1] : tallest,
			);
			pile[r][c] =
				r || c ? Math.max(0, most - Math.floor(random() * 3)) : tallest;
		}
	}
	return pile;
}
const cubeCount = (pile) => pile.flat().reduce((a, b) => a + b, 0);

/* Arcade shelf. The cake's turn in radians after `seconds`: a steady spin with a sway that can stall or reverse it. */
const cakeTurn = ({ speed, sway, beat, phase, way }, seconds) =>
	way *
	(speed * seconds +
		sway * (Math.sin(beat * seconds + phase) - Math.sin(phase)));
/* The smaller angle between two directions, in radians. */
const angleBetween = (a, b) =>
	Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/* A rocket in a 100-unit-wide sky, y downwards. aim is the x of the finger holding the thruster, or null. */
const LANDER = {
	gravity: 14,
	thrust: 30,
	steer: 22,
	fuel: 3.5,
	safeVy: 16,
	safeVx: 9,
};
function landerStep(ship, aim, dt) {
	const burning = aim !== null && ship.fuel > 0;
	ship.vy += (LANDER.gravity - (burning ? LANDER.thrust : 0)) * dt;
	if (burning) {
		const lean = Math.max(
			-LANDER.steer,
			Math.min(LANDER.steer, (aim - ship.x) * 1.4),
		);
		ship.vx += lean * dt;
		ship.fuel = Math.max(0, ship.fuel - dt);
	}
	ship.vx *= 1 - 0.4 * dt;
	ship.x += ship.vx * dt;
	ship.y += ship.vy * dt;
	if (ship.x < 6 || ship.x > 94) {
		ship.x = Math.max(6, Math.min(94, ship.x));
		ship.vx = 0;
	}
	if (ship.y < 18) {
		ship.y = 18;
		ship.vy = Math.max(0, ship.vy);
	}
	return ship;
}
/* A touchdown: 0 for a crash, 10 for a gentle landing off the pad, 40 to 100 on it (slower and nearer the middle). */
function landingPoints(ship, pad) {
	if (ship.vy > LANDER.safeVy || Math.abs(ship.vx) > LANDER.safeVx) return 0;
	const off = Math.abs(ship.x - pad.x);
	if (off > pad.half) return 10;
	return Math.round(
		40 +
			40 * (1 - Math.max(0, ship.vy) / LANDER.safeVy) +
			20 * (1 - off / pad.half),
	);
}

/* Where something swimming at `speed` is: it loops from just off one side (-20) to just off the other (120). */
const swimX = (x0, speed, seconds) =>
	((((x0 + speed * seconds) % 140) + 140) % 140) - 20;

if (typeof module !== 'undefined' && module.exports) {
	module.exports = {
		REVERSI_SIZE,
		reversiStart,
		reversiFlips,
		reversiMoves,
		fiveLine,
		judge,
		splitSides,
		tttWinner,
		c4Winner,
		polyArea,
		clipHalf,
		cutSplit,
		angleErr,
		tempoErr,
		rhythmErr,
		hslToRgb,
		rgbDist,
		TTT_LINES,
		C4_COLS,
		C4_ROWS,
		TEMPO_TAPS,
		TEMPO_MISS_MS,
		foldWall,
		spotErr,
		fillShare,
		fillLine,
		shapeKey,
		shapeTurn,
		shapeFlip,
		twinPuzzle,
		SPOT_MISS,
		vanishPuzzle,
		balancePoint,
		tabAt,
		TAB_GAP,
		tabsPuzzle,
		cubePile,
		cubeCount,
		cakeTurn,
		angleBetween,
		LANDER,
		landerStep,
		landingPoints,
		swimX,
	};
}
