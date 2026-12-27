'use strict';

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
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
} = require('../js/rules.js');

const near = (got, want) =>
	assert.ok(Math.abs(got - want) < 1e-8, `${got} != ${want}`);

test('scores use the game direction and failed attempts tie or lose', () => {
	assert.equal(judge(100, 200, true), 0);
	assert.equal(judge(200, 100, true), 1);
	assert.equal(judge(30, 20, false), 0);
	assert.equal(judge(0, 0, false), -1);
	assert.equal(judge(Infinity, Infinity, true), -1);
	assert.equal(judge(Infinity, 3, true), 1);
	assert.equal(judge(-Infinity, 3, false), 1);
});

test('tic-tac-toe finds every line for either player and leaves draws alone', () => {
	assert.equal(tttWinner(Array(9).fill(null)), null);
	for (const p of [0, 1])
		for (const line of TTT_LINES) {
			const board = Array(9).fill(null);
			line.forEach((i) => {
				board[i] = p;
			});
			assert.deepEqual(tttWinner(board), { p, line });
		}
	assert.equal(tttWinner([0, 1, 0, 1, 0, 1, 1, 0, 1]), null);
});

test('connect four checks all directions without wrapping rows or crossing an opponent', () => {
	assert.equal(c4Winner(Array(C4_ROWS * C4_COLS).fill(null)), null);
	for (const p of [0, 1])
		for (const cells of [
			[35, 36, 37, 38],
			[18, 25, 32, 39],
			[35, 29, 23, 17],
			[14, 22, 30, 38],
		]) {
			const board = Array(C4_ROWS * C4_COLS).fill(null);
			cells.forEach((i) => {
				board[i] = p;
			});
			const win = c4Winner(board);
			assert.equal(win.p, p);
			assert.deepEqual(
				[...win.cells].sort((a, b) => a - b),
				[...cells].sort((a, b) => a - b),
			);
		}
	for (const cells of [
		[5, 6, 7, 8],
		[35, 36, 37],
	]) {
		const board = Array(42).fill(null);
		cells.forEach((i) => {
			board[i] = 0;
		});
		assert.equal(c4Winner(board), null);
	}
	const board = Array(42).fill(null);
	[35, 36, 37].forEach((i) => {
		board[i] = 0;
	});
	board[38] = 1;
	assert.equal(c4Winner(board), null);
});

test('polygon cuts conserve area for convex and concave shapes, in either orientation', () => {
	const square = [
		[0, 0],
		[1, 0],
		[1, 1],
		[0, 1],
	];
	const lShape = [
		[0.2, 0.2],
		[0.5, 0.2],
		[0.5, 0.55],
		[0.8, 0.55],
		[0.8, 0.8],
		[0.2, 0.8],
	];
	near(polyArea(square), 1);
	near(polyArea([...square].reverse()), 1);
	assert.equal(polyArea([]), 0);
	for (const poly of [square, [...square].reverse(), lShape]) {
		const a = [0.4, -1],
			b = [0.4, 2];
		near(
			polyArea(clipHalf(poly, a, b)) + polyArea(clipHalf(poly, b, a)),
			polyArea(poly),
		);
		near(
			cutSplit(poly, a, b).share.reduce((a, b) => a + b),
			100,
		);
	}
	assert.deepEqual(cutSplit(square, [0.5, -1], [0.5, 2]), {
		err: 0,
		share: [50, 50],
	});
	assert.deepEqual(cutSplit(square, [0.25, -1], [0.25, 2]), {
		err: 50,
		share: [25, 75],
	});
	assert.deepEqual(cutSplit(square, [2, -1], [2, 2]), {
		err: 100,
		share: [0, 100],
	});
	near(cutSplit(square, [0, 0], [1, 1]).err, 0);
	near(cutSplit(lShape, [0, 0.55], [1, 0.55]).err, (0.045 / 0.255) * 100);
});

test('angular distance wraps at zero and is symmetric', () => {
	assert.equal(angleErr(359, 1), 2);
	assert.equal(angleErr(90, 270), 180);
	assert.equal(angleErr(-1, 721), 2);
	assert.equal(angleErr(721, -1), 2);
});

test('tempo counts missing beats and rhythm measures gaps independent of start time', () => {
	const taps = Array.from({ length: TEMPO_TAPS }, (_, i) => (i + 1) * 600);
	assert.equal(tempoErr(taps, 0, 600), 0);
	assert.equal(
		tempoErr(
			taps.map((t) => t + 50),
			0,
			600,
		),
		50,
	);
	assert.equal(tempoErr(taps.slice(0, 4), 0, 600), TEMPO_MISS_MS / 2);
	assert.equal(tempoErr([], 0, 600), TEMPO_MISS_MS);
	assert.equal(rhythmErr([0, 500, 1000, 2000], [1, 1, 2], 500), 0);
	assert.equal(rhythmErr([777, 1277, 1777, 2777], [1, 1, 2], 500), 0);
	assert.equal(rhythmErr([0, 540, 1080, 2120], [1, 1, 2], 500), 40);
	assert.equal(rhythmErr([0, 500], [1, 1], 500), TEMPO_MISS_MS / 2);
});

test('HSL conversion and RGB distance keep colour-match scores consistent', () => {
	assert.deepEqual(hslToRgb(0, 100, 50), [255, 0, 0]);
	assert.deepEqual(hslToRgb(120, 100, 50), [0, 255, 0]);
	assert.deepEqual(hslToRgb(240, 100, 50), [0, 0, 255]);
	assert.deepEqual(hslToRgb(200, 0, 50), [128, 128, 128]);
	assert.deepEqual(hslToRgb(30, 100, 0), [0, 0, 0]);
	assert.deepEqual(hslToRgb(30, 100, 100), [255, 255, 255]);
	assert.equal(rgbDist([10, 20, 30], [10, 20, 30]), 0);
	assert.equal(Math.round(rgbDist([0, 0, 0], [255, 255, 255])), 100);
	assert.equal(rgbDist([2, 3, 4], [5, 6, 7]), rgbDist([5, 6, 7], [2, 3, 4]));
});

test('a ball between mirror walls folds back into the box', () => {
	for (const [straight, real] of [
		[0.3, 0.3],
		[1.25, 0.75],
		[2.25, 0.25],
		[3.4, 0.6],
		[-0.25, 0.25],
		[-1.25, 0.75],
	])
		near(foldWall(straight), real);
});

test('flashed spots pair with their nearest taps in any order', () => {
	const spots = [
		[0.2, 0.2],
		[0.8, 0.2],
		[0.5, 0.8],
	];
	near(spotErr(spots, [...spots].reverse()), 0);
	near(spotErr(spots, spots.slice(0, 2)), (SPOT_MISS / 3) * 100);
	near(
		spotErr(spots, [
			[0.5, 0.9],
			[0.2, 0.2],
			[0.8, 0.2],
		]),
		10 / 3,
	);
});

test('the fill line leaves the asked share of a shape below it', () => {
	const cone = [
		[0.1, 0.1],
		[0.9, 0.1],
		[0.5, 0.9],
	];
	for (const p of [0.08, 0.25, 0.5, 0.92])
		assert.ok(Math.abs(fillShare(cone, fillLine(cone, p)) - p) < 1e-6);
	// a quarter of a cone by area reaches half its height
	assert.ok(Math.abs(fillLine(cone, 0.25) - 0.5) < 1e-6);
});

test('a twin puzzle has exactly one turned copy of its shape', () => {
	let state = 7;
	const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
	for (const size of [4, 5, 6]) {
		for (let run = 0; run < 60; run++) {
			const { shape, options, answer } = twinPuzzle(size, random);
			const turns = [0, 1, 2, 3].map((n) => shapeKey(shapeTurn(shape, n)));
			assert.equal(new Set(turns).size, 4);
			assert.ok(!turns.includes(shapeKey(shapeFlip(shape))));
			const keys = options.map(shapeKey);
			assert.equal(new Set(keys).size, 4);
			assert.deepEqual(
				keys.map((key) => turns.includes(key)),
				keys.map((_, i) => i === answer),
			);
			assert.notEqual(keys[answer], turns[0], 'never shown the same way up');
			for (const cells of options) assert.equal(cells.length, size);
		}
	}
});

test('the cake starts square and gaps wrap round the circle', () => {
	const spin = { speed: 1.5, sway: 1.2, beat: 1.4, phase: 2, way: -1 };
	near(cakeTurn(spin, 0), 0);
	near(cakeTurn({ ...spin, way: 1 }, 2), -cakeTurn(spin, 2));
	near(angleBetween(0.1, 2 * Math.PI - 0.1), 0.2);
	near(angleBetween(-Math.PI / 2, (3 * Math.PI) / 2), 0);
});

test('a rocket falls, the thruster slows it and fuel runs out', () => {
	const ship = () => ({ x: 50, y: 30, vx: 0, vy: 10, fuel: 1 });
	assert.ok(landerStep(ship(), null, 0.1).vy > 10);
	const fired = landerStep(ship(), 80, 0.1);
	assert.ok(fired.vy < 10 && fired.vx > 0 && fired.fuel < 1);
	const dry = landerStep({ ...ship(), fuel: 0 }, 80, 0.1);
	assert.ok(dry.vy > 10 && dry.vx === 0);
});

test('touchdowns score by speed and aim, and hard ones crash', () => {
	const pad = { x: 50, half: 10 };
	assert.equal(landingPoints({ x: 50, vx: 0, vy: 0 }, pad), 100);
	assert.equal(landingPoints({ x: 60, vx: 0, vy: LANDER.safeVy }, pad), 40);
	assert.equal(landingPoints({ x: 70, vx: 0, vy: 5 }, pad), 10);
	assert.equal(landingPoints({ x: 50, vx: 0, vy: LANDER.safeVy + 1 }, pad), 0);
	assert.equal(landingPoints({ x: 50, vx: LANDER.safeVx + 1, vy: 0 }, pad), 0);
});

test('swimmers loop from one side to the other', () => {
	near(swimX(30, 10, 0), 10);
	near(swimX(30, 10, 14), 10);
	near(swimX(30, -10, 4), 110);
});

test('a room splits into two level teams and keeps the choices already made', () => {
	assert.deepEqual(splitSides([0, 1, 2, 3, 4]), [0, 1, 0, 1, 0]);
	// seat 1 sits out and seat 0 moved over: the newcomer joins the empty side
	assert.deepEqual(splitSides([0, 1, 2], [1, -1]), [1, -1, 0]);
	// someone who has left no longer counts towards a team
	assert.deepEqual(splitSides([0, 2], [0, 0]), [0, 0, 1]);
});

/* A repeatable stand-in for Math.random, so a failing puzzle can be built again. */
const sequence = (seed) => () =>
	(seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647;

test('vanishing point strokes all aim at the target and are never parallel', () => {
	for (let seed = 1; seed <= 200; seed++) {
		const count = 2 + (seed % 2);
		const { at, lines } = vanishPuzzle(count, 0.3, sequence(seed));
		assert.equal(lines.length, count);
		const headings = lines.map(([[x0, y0], [x1, y1]]) => {
			near((x1 - x0) * (at[1] - y0), (y1 - y0) * (at[0] - x0));
			assert.ok(y1 < y0 && y1 > at[1], 'the stroke stops short of the target');
			return Math.atan2(y1 - y0, x1 - x0);
		});
		for (let i = 1; i < headings.length; i++)
			assert.ok(Math.abs(headings[i] - headings[i - 1]) > 0.25);
	}
});

test('the balance point is the mean of the dots', () => {
	const [x, y] = balancePoint([
		[0, 0],
		[1, 0],
		[0.5, 0.9],
	]);
	near(x, 0.5);
	near(y, 0.3);
});

test('tracked dots stay in the box and finish far enough apart to tap', () => {
	for (let seed = 1; seed <= 40; seed++) {
		const dots = tabsPuzzle(8, 4, sequence(seed));
		assert.equal(dots.length, 8);
		for (const s of [0, 1.3, 4]) {
			const spots = dots.map((d) => tabAt(d, s));
			assert.ok(spots.flat().every((v) => v >= 0 && v <= 1));
			if (s === 1.3) continue;
			for (let i = 0; i < spots.length; i++)
				for (let j = i + 1; j < spots.length; j++)
					assert.ok(
						Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]) >=
							TAB_GAP,
					);
		}
	}
});

test('cube piles never rise towards the front, so every cube can be inferred', () => {
	for (let seed = 1; seed <= 100; seed++) {
		const pile = cubePile(4, 4, sequence(seed));
		assert.equal(pile[0][0], 4);
		for (let r = 0; r < 4; r++)
			for (let c = 0; c < 4; c++) {
				assert.ok(Number.isInteger(pile[r][c]) && pile[r][c] >= 0);
				if (r) assert.ok(pile[r][c] <= pile[r - 1][c]);
				if (c) assert.ok(pile[r][c] <= pile[r][c - 1]);
			}
	}
	assert.equal(
		cubeCount([
			[3, 2],
			[1, 0],
		]),
		6,
	);
});
