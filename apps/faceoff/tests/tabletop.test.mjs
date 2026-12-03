'use strict';

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const rules = createRequire(import.meta.url)('../js/rules.js');

test('reversi opens with four legal moves and flips a trapped disc', () => {
	const board = rules.reversiStart();
	const moves = rules.reversiMoves(board, 0);
	assert.equal(moves.length, 4);
	assert.equal(rules.reversiFlips(board, moves[0], 0).length, 1);
	assert.deepEqual(rules.reversiFlips(board, 0, 0), []);
});

test('five in a row needs five and never wraps around an edge', () => {
	const board = Array(81).fill(null);
	[5, 6, 7, 8].forEach((i) => (board[i] = 0));
	board[9] = 0;
	assert.equal(rules.fiveLine(board, 9, 9), null);
	assert.equal(rules.fiveLine(board, 8, 9), null);
	board[4] = 0;
	assert.equal(rules.fiveLine(board, 4, 9).length, 5);
});

test('truth or dare prompts and loser dares are unique and only use {w}', () => {
	const prompts = [
		'../js/games/truth-dare.js',
		'../js/games/after-dark.js',
		'../js/extras.js',
	].flatMap((path) =>
		readFileSync(new URL(path, import.meta.url), 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => /^(['"]).*[.?]\1,$/.test(line)),
	);
	assert(prompts.length > 150);
	assert.equal(new Set(prompts).size, prompts.length);
	assert(prompts.every((line) => !/\{(?!w\})/.test(line)));
});
