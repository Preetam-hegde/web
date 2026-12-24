'use strict';

/* 3 to 10 players, each on their own phone, live. The host picks the game; every phone plays it at once on its own clock and
   sends back one score. The host ranks the round, sends the table to everyone and keeps the room scoreboard.
   Same PeerJS trick as net.js (a public broker only introduces the phones), one connection per guest, host in the middle.
   A seat outlives its connection: a player whose phone locks or switches apps keeps their name and points, and is let back
   in by the token their phone saved (link.js). Only Leave gives a seat up.
   Plain games (one score each, no turns or secrets) are played by everyone at once. The player side reuses core.js: a
   local match object `m` and makeCtx(0), so every game runs exactly as it does on one phone.
   Two-player games are played by the room split into two teams: pair.js. */

const GR_STRAGGLE_MS = 20000; // with Timing on, this long for the others once the first player has locked in
const GR_GRACE_MS = 45000; // a round waits this long for a player who has dropped before going on without them
const grRoomId = (code) => `faceoff-grp-${code}`;
const gl = {
	state: 'idle',
	code: '',
	msg: '',
	note: '',
	invite: '',
}; // what the menu shows while a room is set up
let grp = null; // the live room: { role, code, me, names, gone, off, board, opened; host: players, r; guest: conn, peer, down }
let grHosting = null, // host: { code, token, hold }
	grSeeking = null, // guest: the dial in progress, or the wait before the next one
	grBeat = null; // stops the once-a-second check
const glSet = (state, extra = {}) => {
	Object.assign(gl, { state, msg: '' }, extra);
	renderHub();
};
const grSecs = GR_STRAGGLE_MS / 1000;

/* ── joining and leaving ─────────────────────────────── */
function grStopSeeking() {
	clearTimeout(grSeeking?.timer);
	grSeeking?.attempt?.cancel();
	grSeeking = null;
}

/* Gives up a room that is still being set up. keep: the saved room stays, because we are about to take it up again. */
function grCancel(keep = false) {
	grStopSeeking();
	grHosting?.hold.release();
	grHosting = null;
	gl.code = '';
	if (keep) return;
	forgetRoom();
	linkBar('');
	keepAwake(false);
}

const grNewHost = (code, players, extra = {}) => ({
	role: 'host',
	code,
	me: 0,
	players,
	names: [],
	gone: [],
	off: [],
	board: { rows: [] },
	r: null,
	opened: false,
	...extra,
});
const grNewGuest = (code, token) => ({
	role: 'guest',
	code,
	token,
	me: -1,
	names: [],
	gone: [],
	off: [],
	board: { rows: [] },
	opened: false,
	conn: null,
	down: true,
});

/* Once a second while in a room: who has gone quiet, and a ping so the others can tell the same about this phone. */
function grStartBeat() {
	grBeat?.();
	grBeat = heartbeat((slept, beats) => {
		if (!grp) return;
		const now = performance.now();
		if (grp.role === 'host')
			grp.players.forEach((p) => {
				if (slept) p.seen = now - SILENT_MS + WAKE_MS;
				else if (
					p.conn &&
					!p.away &&
					!document.hidden &&
					now - p.seen > SILENT_MS
				)
					grOff(p.conn);
			});
		else if (!grp.down) {
			if (slept) grp.seen = now - SILENT_MS + WAKE_MS;
			else if (
				!document.hidden &&
				now - grp.seen > (grp.hostAway ? AWAY_MS : SILENT_MS)
			)
				grDown();
			else if (beats % 2 === 0) grTell({ t: 'ping', c: performance.now() });
		}
		if (beats % 5 === 0) grRemember();
	});
}

/* What it takes to get this room back after a reload. */
function grRemember() {
	if (grp?.role === 'guest')
		saveRoom({
			kind: 'group',
			role: 'guest',
			code: grp.code,
			token: grp.token,
		});
	else if (grp && grHosting)
		saveRoom({
			kind: 'group',
			role: 'host',
			code: grp.code,
			token: grHosting.token,
			opened: grp.opened,
			board: grp.board,
			players: grp.players.map(({ name, token, gone }) => ({
				name,
				token,
				gone,
			})),
		});
}

/* Opens this phone's room, or takes a saved one back up after a reload. */
async function grHost(saved) {
	grCancel(!!saved);
	const spot = saved || myRoom();
	const mine = (grHosting = {
		code: spot.code,
		token: spot.token,
		hold: { release() {}, refresh() {} },
	});
	if (!saved) glSet('starting');
	try {
		await loadPeer();
	} catch {
		if (grHosting !== mine) return;
		if (saved)
			return void setTimeout(
				() => grHosting === mine && grHost(saved),
				RETRY_MS,
			);
		grHosting = null;
		return glSet('error', { msg: NO_SERVICE });
	}
	if (grHosting !== mine) return; // cancelled while loading
	const open = () => {
		mine.hold = holdRoom({
			id: grRoomId(mine.code),
			token: mine.token,
			resume: !!saved,
			connect: (conn) => {
				conn.on('data', (msg) => grHostMsg(conn, msg));
				conn.on('close', () => grOff(conn));
				conn.on('error', () => grOff(conn));
			},
			open: () => {
				if (!grp) {
					grp = grNewHost(mine.code, [
						{ name: myName() || 'Host', conn: null, gone: false },
					]);
					grStartBeat();
					grRoster();
					glSet('live', { code: mine.code });
				}
				keepAwake(true);
				grRemember();
			},
			fail: (type) => {
				if (type === 'unavailable-id') {
					Object.assign(mine, newRoomCode()); // that code is taken: roll another
					return open();
				}
				grCancel();
				glSet('error', {
					msg: 'Couldn’t open a room. Check your internet and try again.',
				});
			},
		});
	};
	open();
}

async function grJoin(raw) {
	const code = String(raw)
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '');
	const before = loadRoom('sessionStorage') || loadRoom('localStorage');
	grCancel();
	if (code.length !== 4)
		return glSet('error', { msg: 'The room code has 4 letters or digits.' });
	glSet('joining', { code });
	// the same phone coming back to the same room keeps its seat
	const token =
		before?.kind === 'group' && before.role === 'guest' && before.code === code
			? before.token
			: newToken();
	const mine = (grSeeking = {});
	try {
		await loadPeer();
	} catch {
		if (grSeeking !== mine) return;
		grSeeking = null;
		return glSet('error', { msg: NO_SERVICE });
	}
	if (grSeeking !== mine) return;
	let tries = 0;
	// "No such room" can be the host a moment away from reconnecting, so ask a few times before giving up.
	const dial = () => {
		const attempt = dialRoom(
			grRoomId(code),
			(conn) => grGreet(conn, attempt, code, token),
			(reason) => {
				if (++tries < 4)
					return void (grSeeking = { timer: setTimeout(dial, RETRY_MS) });
				grSeeking = null;
				glSet('error', {
					msg:
						reason === 'peer-unavailable'
							? 'No room with that code. Check it, and that the host still has Faceoff open.'
							: 'Couldn’t reach that room. Check the code and your connection.',
				});
			},
		);
		grSeeking = { attempt };
	};
	dial();
}

/* Guest: a connection is open. The host's roster makes it the room's connection. */
function grGreet(conn, attempt, code, token) {
	conn.on('data', (msg) => {
		if (grp?.conn === conn) return grReceive(msg);
		if (msg?.t === 'full') {
			attempt.cancel();
			grSeeking = null;
			const why = 'That room is full or already playing.';
			return grp ? grEnd(why) : glSet('error', { msg: why });
		}
		if (msg?.t !== 'roster' || !attempt.keep()) return;
		grSeeking = null;
		if (!grp) {
			grp = grNewGuest(code, token);
			grStartBeat();
		}
		Object.assign(grp, {
			conn,
			peer: attempt.peer,
			down: false,
			hostAway: false,
			seen: performance.now(),
			rtt: Infinity, // the host's clock is learned again on every connection
			offset: undefined,
			lat: 0,
		});
		store.lastGroup = code;
		save();
		grBar();
		grReceive(msg);
		grRemember();
		keepAwake(true);
	});
	conn.on('close', () => grp?.conn === conn && grDown());
	conn.on('error', () => grp?.conn === conn && grDown());
	conn.send({ t: 'hello', name: myName(), token });
}

const grTell = (msg) => grp?.conn?.open && grp.conn.send(msg);

/* Guest: the connection went; the room has not. */
function grDown() {
	if (grp?.role !== 'guest' || grp.down) return;
	const { conn, peer } = grp;
	Object.assign(grp, { down: true, conn: null, peer: null });
	conn?.close?.();
	peer?.destroy();
	grBar();
	grSeek();
}

/* Guest: dial the host until it answers. */
function grSeek() {
	if (grSeeking || grp?.role !== 'guest' || !grp.down) return;
	const room = grp;
	const attempt = dialRoom(
		grRoomId(room.code),
		(conn) => grGreet(conn, attempt, room.code, room.token),
		() => {
			grSeeking = {
				timer: setTimeout(() => {
					grSeeking = null;
					grSeek();
				}, RETRY_MS),
			};
		},
	);
	grSeeking = { attempt };
}

/* The page was reloaded, or the app reopened, while a room was up. */
function grResume(room) {
	if (room.role === 'guest') {
		grp = grNewGuest(room.code, room.token);
		const mine = grp;
		grStartBeat();
		go('room', { mode: 'group' });
		grBar();
		const reach = () =>
			grp === mine &&
			loadPeer().then(grSeek, () => setTimeout(reach, RETRY_MS));
		return reach();
	}
	grp = grNewHost(
		room.code,
		room.players.map((p, i) => ({ ...p, conn: null, off: i > 0 && !p.gone })),
		{ board: room.board, opened: room.opened },
	);
	grp.players.forEach((p, i) => p.off && grExpect(i));
	grStartBeat();
	grRoster();
	go(room.opened ? 'session' : 'room', { mode: 'group' });
	grHost(room);
}

/* Ends the room for this phone. */
function grEnd(why, everywhere = true) {
	const was = grp,
		hold = grHosting?.hold;
	pairStop();
	pairViewStop();
	grp = null;
	grHosting = null;
	grBeat?.();
	grBeat = null;
	grStopSeeking();
	clearTimeout(was?.strag);
	was?.players?.forEach((p) => clearTimeout(p.timer));
	setTimeout(() => {
		hold?.release();
		was?.conn?.close?.();
		was?.peer?.destroy();
	}, 400); // long enough for a goodbye to get out
	gl.code = '';
	forgetRoom(everywhere);
	linkBar('');
	keepAwake(false);
	if (document.body.dataset.screen === 'match') toHub();
	if (why) lobby.note = why;
	glSet('idle', { note: why });
}

function grLeave() {
	if (grp?.role === 'guest') grTell({ t: 'leave' });
	if (grp?.role === 'host') grSend({ t: 'g-bye' });
	grEnd('');
}

/* Called when the host quits a match from the pill: everyone goes back to the menu. A guest's Quit leaves the room. */
function grQuit() {
	if (grp.role === 'guest') return grLeave();
	clearTimeout(grp.strag);
	grp.strag = 0;
	grp.r = null;
	pairStop();
	grAll({ t: 'g-hub' });
	grBar();
}

/* ── host: players, messages, rounds ─────────────────── */
const grActive = () => grp.players.filter((p) => !p.gone);
const grSend = (msg) =>
	grp.players.forEach(
		(p) => p.conn && !p.gone && p.conn.open && p.conn.send(msg),
	);
const grAll = (msg) => {
	grSend(msg);
	grPlayer(msg);
}; // everyone, the host's own phone included

function grRoster() {
	const names = grp.players.map((p) => p.name),
		gone = grp.players.map((p) => p.gone),
		off = grp.players.map((p) => !p.gone && !!p.off);
	grp.players.forEach(
		(p, i) =>
			p.conn &&
			!p.gone &&
			p.conn.open &&
			p.conn.send({
				t: 'roster',
				names,
				gone,
				off,
				you: i,
				opened: grp.opened,
			}),
	);
	Object.assign(grp, { names, gone, off });
	renderHub();
}

function grHostMsg(conn, msg) {
	if (grp?.role !== 'host') return;
	const i = grp.players.findIndex((p) => p.conn === conn);
	const player = grp.players[i];
	if (player) {
		player.seen = performance.now();
		if (player.away && !['ping', 'away'].includes(msg.t)) {
			player.away = player.skip = false;
			grBar();
		}
	}
	switch (msg.t) {
		case 'hello': {
			if (player) break;
			const token = String(msg.token || '');
			const seat = token ? grp.players.findIndex((p) => p.token === token) : -1;
			if (seat > 0) return grReturn(seat, conn);
			if (grp.r || grActive().length >= MAX_P) {
				conn.send({ t: 'full' });
				setTimeout(() => conn.close(), 300);
				break;
			}
			let name =
				String(msg.name || '').slice(0, 14) ||
				`Player ${grp.players.length + 1}`;
			for (let k = 2; grp.players.some((p) => !p.gone && p.name === name); k++)
				name = `${String(msg.name || 'Player').slice(0, 11)} ${k}`;
			grp.players.push({
				name,
				token,
				conn,
				gone: false,
				seen: performance.now(),
			});
			grRoster();
			conn.send({ t: 'board', b: grp.board });
			pairJoin(grp.players.length - 1); // a match is on: the newcomer watches it
			grRemember();
			break;
		}
		case 'ping':
			conn.send({ t: 'pong', c: msg.c, h: performance.now() });
			break;
		case 'p-ev':
			if (i > 0) pairEvent(i, msg);
			break;
		case 'away':
			if (player) {
				player.away = true;
				grBar();
			}
			break;
		case 'ready':
			if (
				i >= 0 &&
				grp.r?.phase === 'ready' &&
				(msg.tok ?? grp.r.tok) === grp.r.tok
			) {
				grp.r.ready[i] = true;
				grCheck();
			}
			break;
		case 'res':
			if (i >= 0 && grp.r?.phase === 'play' && msg.tok === grp.r.tok)
				grResult(
					i,
					msg.score === 'inf'
						? Infinity
						: msg.score === '-inf'
							? -Infinity
							: Number(msg.score),
					String(msg.label),
				);
			break;
		case 'leave':
			grGone(conn);
			break;
	}
}

/* A known token: the same player on a new connection. They get their seat back and whatever the room is doing now. */
function grReturn(i, conn) {
	const player = grp.players[i],
		old = player.conn;
	clearTimeout(player.timer);
	Object.assign(player, {
		conn,
		gone: false,
		off: false,
		away: false,
		skip: false,
		seen: performance.now(),
	});
	if (old && old !== conn) {
		if (old.open) old.send({ t: 'replaced' });
		setTimeout(() => old.close?.(), 500);
	}
	grRoster();
	cupGroupRoster();
	conn.send({ t: 'board', b: grp.board });
	const state = cup && JSON.parse(JSON.stringify(cup));
	if (state) conn.send({ t: 'g-cup', state });
	const r = grp.r;
	if (pairOn()) pairJoin(i);
	else if (!r) conn.send({ t: 'g-hub' });
	else {
		// the round is still open, so a place filled in while they were away is theirs to play after all
		if (r.phase === 'play' && r.res[i]?.label === 'away') r.res[i] = null;
		conn.send({ ...r.intro, names: grp.names, pts: r.pts, you: i });
		if (r.phase === 'play')
			conn.send({ t: r.res[i] ? 'g-locked' : 'g-count', tok: r.tok });
		if (r.phase === 'ready' || r.phase === 'play') grLocks();
		if (r.phase === 'reveal' && r.shown) conn.send(r.shown);
		if (r.phase === 'cup' && state) conn.send({ t: 'g-cup', state });
	}
	grBar();
	grRemember();
}

/* Their connection went: a locked phone, another app, a dead spot. The seat stays theirs. */
function grOff(conn) {
	const i =
		grp?.role === 'host' ? grp.players.findIndex((p) => p.conn === conn) : -1;
	if (i < 1 || grp.players[i].gone) return;
	Object.assign(grp.players[i], { conn: null, off: true, away: false });
	conn.close?.();
	grExpect(i);
	grRoster();
	grBar();
}

function grExpect(i) {
	const player = grp.players[i];
	clearTimeout(player.timer);
	player.timer = setTimeout(grSkip, GR_GRACE_MS, i);
}

/* Stop waiting for someone who is not there. They keep the seat and play the next round. */
function grSkip(i) {
	const player = grp?.players?.[i];
	if (!player || !(player.off || player.away)) return;
	player.skip = true;
	if (grp.r) grCheck();
	grBar();
}

/* They left on purpose. */
function grGone(conn) {
	const p = grp?.players.find((x) => x.conn === conn);
	if (!p || p.gone) return;
	clearTimeout(p.timer);
	Object.assign(p, { gone: true, conn: null });
	grRoster();
	cupGroupRoster();
	if (pairLeft(grp.players.indexOf(p))) {
		grQuit();
		eggToast(`${p.name} left, so the match ended.`);
	}
	if (grp.r) grCheck();
	grBar();
	grRemember();
}

function grStart(game, cupId = null) {
	if (!grp || grp.role !== 'host' || grp.r || pairOn()) return;
	if (!cupId) cancelCup();
	grp.r = {
		game,
		cupId,
		rounds: cupId ? 1 : store.groupRounds,
		round: 0,
		pts: grp.players.map((_, i) =>
			cupId ? cup.points[cup.seats.indexOf(i)] || 0 : 0,
		),
		log: [],
		tok: 0,
	};
	grNext();
}

function grNext() {
	const r = grp.r;
	r.cfg = r.game.config(r.round);
	r.tok = ++epoch;
	r.phase = 'ready';
	r.ready = grp.players.map(() => false);
	r.res = grp.players.map(() => null);
	r.shown = null;
	r.intro = {
		t: 'g-intro',
		gid: r.game.id,
		cupId: r.cupId,
		cfg: r.cfg,
		round: r.round,
		rounds: r.rounds,
		tok: r.tok,
		pts: r.pts,
		names: grp.names,
		you: 0,
	};
	grAll(r.intro);
	grLocks();
}

/* Who is ready (before the round) or locked in (after it): sent to everyone, drawn as a row of chips. */
function grLocks() {
	const r = grp.r,
		flags =
			r.phase === 'ready'
				? grp.players.map((p, i) => r.ready[i] || p.gone || !!p.skip)
				: r.res.map((x, i) => !!x || grp.players[i].gone);
	grAll({ t: 'g-lock', tok: r.tok, flags, kind: r.phase });
	grBar();
}

function grCheck() {
	const r = grp.r;
	if (!r) return;
	const out = (p) => p.gone || p.skip;
	if (r.phase === 'ready') {
		grLocks();
		if (grp.players.every((p, i) => r.ready[i] || out(p))) {
			r.phase = 'play';
			grAll({ t: 'g-count', tok: r.tok });
		}
	} else if (r.phase === 'play') {
		grp.players.forEach((p, i) => {
			if (out(p) && !r.res[i])
				r.res[i] = {
					score: r.game.lowerIsBetter ? Infinity : -Infinity,
					label: p.gone ? 'left' : 'away',
				};
		});
		grLocks();
		if (r.res.every(Boolean)) grReveal();
	}
}

/* Host: says who the round is stuck on, with the way past them. Guest: says what its own connection is doing. */
function grBar() {
	if (!grp) return;
	if (grp.role === 'guest')
		return linkBar(
			grp.down
				? `Reconnecting to room ${grp.code}…`
				: grp.hostAway
					? 'The host is in another app. Holding on.'
					: '',
			[['Leave room', grLeave]],
		);
	if (pairOn()) return grPairBar();
	if (grp.wait) grSend({ t: 'g-wait', text: (grp.wait = '') });
	const r = grp.r;
	const waiting = grp.players
		.map((p, i) => i)
		.filter((i) => {
			const p = grp.players[i];
			if (!r || p.gone || p.skip || !(p.off || p.away)) return false;
			return r.phase === 'ready'
				? !r.ready[i]
				: r.phase === 'play' && !r.res[i];
		});
	linkBar(
		waiting.length
			? `Waiting for ${waiting.map((i) => grp.players[i].name).join(', ')}. Their seat is saved.`
			: '',
		[['Go on without them', () => waiting.forEach(grSkip)]],
	);
}

/* Two teams are playing: everyone is told when a whole team is missing. */
function grPairBar() {
	const missing = m?.final ? [] : pairMissing();
	const text = missing.length
		? `Waiting for ${missing.map((i) => grp.players[i].name).join(', ')}. Their seat is saved.`
		: '';
	grp.wait = text;
	grSend({ t: 'g-wait', text });
	linkBar(text, [['End match', grQuit]]);
}

function grResult(i, score, label) {
	const r = grp.r;
	if (r.res[i]) return;
	r.res[i] = { score, label };
	if (store.timed && !grp.strag)
		grp.strag = setTimeout(() => {
			grp.players.forEach((p) => p.off && (p.skip = true)); // a phone that is gone cannot time itself out
			grAll({ t: 'g-timeout', tok: r.tok });
			grCheck();
		}, GR_STRAGGLE_MS); // the stragglers' phones fail their own turn
	grCheck();
}

function grReveal() {
	clearTimeout(grp.strag);
	grp.strag = 0;
	const r = grp.r,
		sc = r.res.map((x) => x.score);
	r.phase = 'reveal';
	if (r.cupId) return completeCupGroup(r);
	const rank = sc.map(
		(s) => 1 + sc.filter((o) => (r.game.lowerIsBetter ? o < s : o > s)).length,
	);
	const winners = rank
		.map((k, i) => (k === 1 && Number.isFinite(sc[i]) ? i : -1))
		.filter((i) => i >= 0);
	winners.forEach((i) => r.pts[i]++);
	r.log.push({ w: winners, l: r.res.map((x) => x.label) });
	const last = r.round >= r.rounds - 1;
	const msg = {
		t: 'g-reveal',
		tok: r.tok,
		round: r.round,
		rounds: r.rounds,
		rank,
		labels: r.res.map((x) => x.label),
		pts: [...r.pts],
		winners,
		names: grp.names,
		gone: grp.gone,
		last,
		gid: r.game.id,
	};
	if (last) {
		const place = r.pts.map((p) => 1 + r.pts.filter((o) => o > p).length);
		msg.place = place;
		msg.log = r.log;
		grp.board.rows.push({
			g: r.game.id,
			n: r.game.name,
			names: [...grp.names],
			pts: [...r.pts],
			place,
		});
		grp.lastGame = r.game;
	}
	r.shown = msg;
	grAll(msg);
	if (last) grAll({ t: 'board', b: grp.board });
}

/* ── guest: messages from the host ───────────────────── */
function grReceive(msg) {
	grp.seen = performance.now();
	if (grp.hostAway && !['pong', 'g-away'].includes(msg.t)) {
		grp.hostAway = false;
		grBar();
	}
	switch (msg.t) {
		case 'pong': {
			// NTP in miniature: the quickest round trip gives the best estimate of the host's clock
			const rtt = performance.now() - msg.c;
			if (rtt < grp.rtt)
				Object.assign(grp, {
					rtt,
					lat: rtt / 2,
					offset: msg.h - (msg.c + rtt / 2),
				});
			return;
		}
		case 'g-back':
			return;
		case 'g-away':
			grp.hostAway = true;
			return grBar();
		case 'replaced':
			return grEnd('This room is now open in another tab.', false);
		default:
			grGuestMsg(msg);
	}
}

function grGuestMsg(msg) {
	switch (msg.t) {
		case 'roster': {
			const first = grp.me < 0;
			Object.assign(grp, {
				me: msg.you,
				names: msg.names,
				gone: msg.gone,
				off: msg.off || [],
			});
			if (first) glSet('live', { code: grp.code });
			if (msg.opened && !grp.opened) {
				grp.opened = true;
				go('session', { mode: 'group' });
			}
			renderHub();
			break;
		}
		case 'g-bye':
			grEnd('The host closed the room.');
			break;
		case 'g-wait':
			linkBar(String(msg.text), [['Leave room', grLeave]]);
			break;
		case 'p-open':
		case 'p-ui':
		case 'p-watch':
		case 'p-rules':
		case 'p-record':
		case 'sound':
		case 'egg':
			pairReceive(msg);
			break;
		default:
			grPlayer(msg);
	}
}

/* ── every phone: what the player sees ───────────────── */
const grMe = () => grp.me;
const grNames = (msg) => msg.names || grp.names;
const grOrdinal = (n) =>
	`${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
const locksHtml = (flags, names, kind) =>
	`<div class="locks" id="locks" data-kind="${kind}">${names.map((n, i) => (grp.gone[i] ? '' : `<span class="${flags[i] ? 'on' : ''}">${flags[i] ? '✓' : '…'} ${esc(n)}</span>`)).join('')}</div>`;

function grHead(msg, pts) {
	const el = pane(0),
		me = grMe();
	$('.pname', el).textContent = grp.names[me] || nameOf(0);
	$('.av', el).textContent = (grp.names[me] || '?')[0].toUpperCase();
	$('.ppts', el).textContent = pts;
	$('.prnd', el).textContent =
		`${msg.cupId && cup?.id === msg.cupId ? `Cup game ${cup.index + 1}/5` : `Round ${msg.round + 1}/${msg.rounds}`} · ${grp.names.filter((_, i) => !grp.gone[i]).length} players`;
}

function grEnterMatch(game) {
	Object.assign(document.body.dataset, {
		screen: 'match',
		mode: 'online',
		seat: 0,
	});
	$('#match').dataset.cat = game.group;
	$('#share').hidden = true;
	window.scrollTo(0, 0);
}

function grPlayer(msg) {
	if (!grp) return;
	switch (msg.t) {
		case 'g-cup':
			receiveCup(msg.state, true);
			break;
		case 'g-open':
			break;
		case 'g-intro': {
			// sent again to a phone that dropped and came back: keep its screen, and repeat a Ready that may be lost
			if (m?.group && m.tok === msg.tok) {
				if (grp.readied === msg.tok) grTell({ t: 'ready', tok: msg.tok });
				break;
			}
			if (m) bump();
			pairViewStop();
			if (!msg.cupId) cancelCup();
			const game = GAMES.find((g) => g.id === msg.gid);
			if (!game) break;
			m = {
				game,
				cupId: msg.cupId,
				rounds: msg.rounds,
				round: msg.round,
				pts: [msg.pts[grMe()] || 0, 0],
				token: ++epoch,
				cfg: msg.cfg,
				res: [null, null],
				ready: [true, true],
				final: null,
				pass: false,
				group: true,
				solo: false,
				tok: msg.tok,
			};
			m.onDone = (score, label) => grDone(score, label);
			grEnterMatch(game);
			grHead(msg, m.pts[0]);
			const s = paint(
				0,
				`${introHtml()}<button class="btn" type="button">Ready</button><div class="locks" id="locks"></div>`,
				'scroll',
				'ready',
			);
			const b = $('button', s);
			b.onclick = () => {
				sfx.unlock();
				grFullscreen();
				b.disabled = true;
				b.textContent = 'Waiting for the others…';
				if (grp.role === 'host') {
					grp.r.ready[0] = true;
					grCheck();
				} else {
					grp.readied = msg.tok;
					grTell({ t: 'ready', tok: msg.tok });
				}
			};
			break;
		}
		case 'g-lock': {
			if (!m?.group || msg.tok !== m.tok) break;
			const box = $('#locks', stageOf(0));
			if (box) box.outerHTML = locksHtml(msg.flags, grp.names, msg.kind);
			break;
		}
		case 'g-count': {
			if (!m?.group || msg.tok !== m.tok) break;
			if (grp.sent?.tok === msg.tok)
				grTell(grp.sent); // finished while cut off
			else if (!m.counted) {
				m.counted = true;
				countdown(() => {
					paint(0, '');
					m.game.play(makeCtx(0));
				}, [0]);
			}
			break;
		}
		case 'g-locked':
			if (m?.group && msg.tok === m.tok && !m.res[0]) {
				m.counted = true;
				grPaintLocked();
			}
			break;
		case 'g-timeout':
			if (m?.group && msg.tok === m.tok && !m.res[0])
				makeCtx(0).fail('Timed out');
			break;
		case 'g-reveal':
			grShow(msg);
			break;
		case 'board':
			grp.board = msg.b;
			if (document.body.dataset.screen === 'hub') renderHub();
			break;
		case 'g-hub':
			if (m) bump();
			m = null;
			pairViewStop();
			if (document.body.dataset.screen === 'match') toHub();
			else renderHub();
			break;
	}
}

function grPaintLocked() {
	paint(
		0,
		`<div class="res tie">Locked in ✓</div><div class="hint">${store.timed ? `Others have ${grSecs}s once the first one finishes.` : 'No time limit: waiting for everyone.'}</div><div class="locks" id="locks"></div>`,
		'scroll',
		'locked',
	);
}

/* This player finished their turn: lock it in and tell the host. */
function grDone(score, label) {
	grPaintLocked();
	if (grp.role === 'host') return grResult(0, score, label);
	grp.sent = {
		t: 'res',
		tok: m.tok,
		score: score === Infinity ? 'inf' : score === -Infinity ? '-inf' : score,
		label,
	}; // kept, in case the connection is down as we send it
	grTell(grp.sent);
}

function grShow(msg) {
	if (!m?.group || msg.tok !== m.tok || grp.shown === msg.tok) return;
	grp.shown = msg.tok;
	const me = grMe(),
		names = msg.names,
		host = grp.role === 'host';
	m.pts[0] = msg.pts[me];
	grHead(msg, msg.pts[me]);
	bump();
	const order = names
		.map((_, i) => i)
		.filter((i) => !msg.gone[i] || msg.labels[i] !== 'left')
		.sort((a, b) => msg.rank[a] - msg.rank[b] || msg.pts[b] - msg.pts[a]);
	const table = (rows) => `<div class="rows grt">${rows.join('')}</div>`;
	const row = (i, right, left) =>
		`<div class="row${i === me ? ' me' : ''}"><span>${left}</span><b>${right}</b></div>`;
	const plural = (id, w) => (id === me ? 'You' : esc(names[w]));
	if (!msg.last) {
		const won = msg.winners.includes(me);
		sfx[won ? 'win' : 'lock']?.();
		const head = msg.winners.length
			? won
				? ['win', 'You win the round']
				: ['lose', `${esc(names[msg.winners[0]])} takes it`]
			: ['tie', 'Nobody scored'];
		const next = host
			? '<button class="btn" type="button">Next round</button>'
			: '<div class="hint">Waiting for the host…</div>';
		const s = paint(
			0,
			`<div class="res ${head[0]}">${head[1]}</div>${table(order.map((i) => row(i, esc(plainText(msg.labels[i])), `${msg.rank[i]}. ${esc(names[i])}${msg.winners.includes(i) ? ' ★' : ''}`)))}<div class="hint">Round points: ${order.map((i) => `${esc(names[i])} ${msg.pts[i]}`).join(' · ')}</div>${next}`,
			'scroll',
			'result',
		);
		if (host)
			$('button', s).onclick = () => {
				grp.r.round++;
				grNext();
			};
		return;
	}
	const place = msg.place,
		mine = place[me],
		top = place.filter((p) => p === 1).length;
	const state = mine === 1 ? (top > 1 ? 'draw' : 'win') : 'lose';
	const sub =
		state === 'win'
			? 'You win the match'
			: state === 'draw'
				? `Shared first with ${top - 1} more`
				: `You finished ${grOrdinal(mine)} of ${place.filter((_, i) => !msg.gone[i] || msg.pts[i]).length}`;
	if (state === 'win') {
		sfx.win();
		confetti(['#35d6c8', '#ffd24d', '#fff']);
		eggWinner(names[me]);
	}
	const standings = [...names.keys()]
		.sort((a, b) => place[a] - place[b])
		.map((i) => row(i, `${msg.pts[i]} pts`, `${place[i]}. ${esc(names[i])}`));
	const rounds = msg.log
		.map(
			(rd, k) =>
				`<div class="irow"><span>R${k + 1}</span><span>${rd.w.length ? esc(rd.w.map((i) => names[i]).join(', ')) : '—'}</span><i class="rd" style="background:var(--win)"></i><span>${rd.l.map((l, i) => `${esc(names[i][0])} ${esc(plainText(l))}`).join(' · ')}</span></div>`,
		)
		.join('');
	const champs = place.map((p, i) => (p === 1 ? names[i] : '')).filter(Boolean);
	const rk = `${grp.code}:${msg.tok}`; // a result shown again after a reload is not recorded again
	if (!store.history.some((x) => x.rk === rk)) {
		logHistory({
			g: msg.gid,
			n: [...names],
			p: [...msg.pts],
			c: -4,
			s: `${champs.join(' & ')} won · ${names.length} phones`,
			rk,
		});
		store.plays[msg.gid] = (store.plays[msg.gid] || 0) + 1;
		save();
	}
	const btns = host
		? '<div class="btns"><button class="btn" type="button" data-act="again">Rematch</button><button class="btn ghost" type="button" data-act="hub">Hub</button></div>'
		: '<div class="hint">Waiting for the host…</div>';
	const s = paint(
		0,
		`<div class="res ${state === 'draw' ? 'tie' : state}">${sub}</div>${table(standings)}<details class="result-details"><summary>Match breakdown</summary><div class="insight"><div class="irows">${rounds}</div></div></details>${btns}`,
		'scroll',
		'result',
	);
	if (host)
		$$('button', s).forEach(
			(b) =>
				(b.onclick = () =>
					b.dataset.act === 'again'
						? ((grp.r = null), grStart(grp.lastGame))
						: grQuit()),
		);
}

/* A phone that pressed Ready asks for the whole screen once; the match then uses every pixel (not every browser allows it). */
function grFullscreen() {
	if (!document.fullscreenElement)
		document.documentElement
			.requestFullscreen?.({ navigationUI: 'hide' })
			.catch(() => {
				/* iOS Safari: no fullscreen, the page is already edge to edge */
			});
}

/* ── the menu side: room screen and scoreboard ───────── */
function grBoardHtml() {
	const rows = grp.board.rows,
		me = grp.me,
		names = grp.names;
	// a solo first place, or being on the team that won
	const won = (r, i) =>
		r.teams
			? !!r.teams[r.champ]?.includes(i)
			: r.place[i] === 1 && r.place.filter((p) => p === 1).length === 1;
	const wins = names.map((_, i) => rows.filter((r) => won(r, i)).length);
	const tot = [...names.keys()]
		.filter((i) => !grp.gone[i])
		.sort((a, b) => wins[b] - wins[a]);
	const players = `<div class="rb-who">${tot.map((i) => `<span${i === me ? ' class="me"' : ''}>${esc(names[i])} <b>${wins[i]}</b></span>`).join('')}</div>`;
	if (!rows.length)
		return `${players}<div class="rb-empty">No games played in this room yet</div>`;
	const teamLine = (r) => {
		const [a, b] = r.sides.map(esc),
			mine = r.teams.findIndex((team) => team.includes(me)),
			together = r.champ === -2,
			res = together
				? '<b>TEAM</b>'
				: r.champ === -1
					? '<b>DRAW</b>'
					: mine < 0
						? ''
						: r.champ === mine
							? '<b class="win">WIN</b>'
							: '<b class="lose">LOSS</b>';
		const who = together
			? `${a} + ${b}`
			: `${a} ${r.score[0]}–${r.score[1]} ${b}`;
		return `<div class="rb-row"><span>${gameIcon(r.g)}${esc(r.n)}</span><span>${who}</span>${res}</div>`;
	};
	const line = (r) => {
		if (r.teams) return teamLine(r);
		const p = r.place[me],
			tied = r.place.filter((x) => x === 1).length > 1;
		const res =
			p == null
				? ''
				: p === 1
					? tied
						? '<b>DRAW</b>'
						: '<b class="win">WIN</b>'
					: `<b class="lose">${grOrdinal(p)}</b>`;
		return `<div class="rb-row"><span>${gameIcon(r.g)}${esc(r.n)}</span><span>${r.pts[me] ?? ''} pts</span>${res}</div>`;
	};
	return `<div class="rb-tot"><span>Wins in this room</span><small>${rows.length} played</small></div>${players}<div class="rb-rows">${[...rows].reverse().map(line).join('')}</div>`;
}

function renderGroupRoom() {
	const room = $('#room'),
		L = gl;
	const key = `group|${L.state}|${L.code}|${L.msg}|${L.invite}|${grp ? [grp.code, grp.names, grp.opened, grp.off] : ''}`;
	if (room.dataset.key === key) return;
	room.dataset.key = key;
	const name = `<label class="who" style="--c: var(--p0)"><i></i><input id="myName" maxlength="14" placeholder="Your name" autocomplete="off" value="${esc(store.names[0])}" aria-label="Your name"></label>`;
	const err = L.state === 'error' ? `<p class="oops">${esc(L.msg)}</p>` : '';
	const wait = (txt) =>
		`<h2 class="stepttl">${txt}</h2><button class="btn ghost" type="button" data-a="gcancel">Cancel</button>`;
	const list = () =>
		`<div class="plist seats">${grp.names.map((n, i) => (grp.gone[i] ? '' : `<span class="gpill${i === grp.me ? ' me' : ''}">${esc(n)}${i === 0 ? ' · host' : grp.off?.[i] ? ' · reconnecting' : ''}</span>`)).join('')}</div>`;
	if (grp?.role === 'host') {
		const n = grp.names.filter((_, i) => !grp.gone[i]).length;
		room.innerHTML = `<h2 class="stepttl">Your room</h2><p class="stepsub">Friends scan this, or open Faceoff, pick <b>3 + players → Own phones</b> and type the code.</p><div class="qr" id="qr"></div><div class="tcode">${grp.code}</div><button class="btn ghost" type="button" data-a="gshare">Share invite link</button><p class="stepsub">Switch apps to send it: the room stays open, and your code is the same next time.</p>${n === 1 ? '<button class="btn ghost" type="button" data-a="gnew">Get a new code</button>' : ''}<h3 class="stepttl">${n} in the room</h3>${list()}<button class="btn" type="button" data-a="gstart"${n < 3 ? ' disabled' : ''}>${n < 3 ? 'Need 3 or more players' : 'Start'}</button><button class="btn ghost" type="button" data-a="gcancel">Close room</button>`;
		loadQr()
			.then(() => {
				if (grp?.role === 'host' && $('#qr'))
					$('#qr').innerHTML = qrSvg(
						`${inviteUrl('').replace('?join=', '?room=')}${grp.code}`,
					);
			})
			.catch(() => {
				/* the code still works */
			});
	} else if (grp) {
		room.innerHTML = `<h2 class="stepttl">Joined ${grp.code}</h2><p class="stepsub">Waiting for the host to start. The host picks the games.</p>${list()}<button class="btn ghost" type="button" data-a="gcancel">Leave</button>`;
	} else if (L.state === 'starting') room.innerHTML = wait('Opening a room…');
	else if (L.state === 'joining') room.innerHTML = wait(`Joining ${L.code}…`);
	else if (L.invite)
		room.innerHTML = `<h2 class="stepttl">Join room ${esc(L.invite)}</h2><p class="stepsub">What should everyone call you?</p>${err}${name}<button class="btn" type="button" data-a="gaccept">Join</button><button class="btn ghost" type="button" data-a="gdecline">Not now</button>`;
	else
		room.innerHTML = `<h2 class="stepttl">Own phones, 3 +</h2><p class="stepsub">One of you makes a room, the rest join it with the code. Most games have everyone playing at once. Two-player games split the room into two teams, and any teammate’s tap counts.</p>${err}${name}<button class="btn" type="button" data-a="gcreate">Create a room</button><div class="or">or join a friend</div><input class="tinput" id="joinCode" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Room code" value="${esc(store.lastGroup || '')}"><button class="btn ghost" type="button" data-a="gjoin">Join</button></div>`;
}

$('#room').addEventListener('click', (e) => {
	const act = e.target.closest('[data-a]')?.dataset.a;
	if (!act || act[0] !== 'g') return;
	const named = () => {
		if ((store.names[0] || '').trim()) return true;
		const box = $('#myName');
		box.focus();
		box.placeholder = 'Type your name first';
		sfx.bad();
		return false;
	};
	if (act === 'gcreate' && named()) grHost();
	if (act === 'gnew') {
		newRoomCode();
		grLeave();
		grHost();
	}
	if (act === 'gjoin' && named()) grJoin($('#joinCode').value);
	if (act === 'gaccept' && named()) {
		const c = gl.invite;
		gl.invite = '';
		grJoin(c);
	}
	if (act === 'gdecline') {
		gl.invite = '';
		glSet('idle');
	}
	if (act === 'gcancel') {
		grp ? grLeave() : grCancel();
		glSet('idle');
		go('party', { mode: 'party' });
	}
	if (act === 'gstart') {
		grp.opened = true;
		grRoster();
		grRemember();
		go('session', { mode: 'group' });
	}
	if (act === 'gshare')
		shareInvite(
			`${inviteUrl('').replace('?join=', '?room=')}${grp.code}`,
			grp.code,
			e.target,
		);
});

onSleep(() => {
	if (!grp) return;
	if (grp.role === 'host') grSend({ t: 'g-away' });
	else grTell({ t: 'away' });
	grRemember();
});
onWake(() => {
	grHosting?.hold.refresh();
	if (!grp) return;
	const back = performance.now() - SILENT_MS + WAKE_MS;
	if (grp.role === 'host') {
		grp.players.forEach((p) => (p.seen = back));
		return grSend({ t: 'g-back' });
	}
	grp.seen = back;
	if (!grp.down) return grTell({ t: 'back' });
	grStopSeeking();
	grSeek();
});
