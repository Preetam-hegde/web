'use strict';

/* Two phones, no server of our own.

   The phones talk directly (WebRTC) through PeerJS; its free public broker only introduces them with a 4-letter room code.
   PeerJS is loaded the first time someone opens Two phones, so the rest of the app never waits for it.

   One phone hosts. It runs the match engine (core.js) exactly as in split screen, including a hidden copy of the guest's half.
   - Menus and turn-based games: the guest's half is mirrored onto the guest's phone (the host's DOM for it, sent as HTML, at
     most every MIRROR_MS) and every tap, keystroke and field value on it is sent back and replayed on the hidden copy.
   - Plain games (everything with play(ctx) and one score): the guest plays its own turn on its own phone, with its own
     clock, and sends back only the result. Reaction times never include the network.
   Sync Tap is the one game that compares taps across phones, so a tap carries its real time, converted to the host's clock.

   The room and the connection are separate things. A locked phone or another app may kill the connection; the room stays,
   `net` stays, the guest dials again by itself and the host replays where the match had got to (link.js). */

const PEER_SRC = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const PEER_SRI =
	'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
const ROOM_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0 O 1 I
const roomPeer = (code) => `faceoff-ptwo-${code}`;
const MIRROR_MS = 110;

/* What the menu shows while a room is set up: idle, starting, hosting, joining, live or error. */
const lobby = {
	state: 'idle',
	code: '',
	msg: '',
	note: '',
	onchange: () => {},
};
const lobbySet = (state, extra = {}) => {
	Object.assign(lobby, { state, msg: '' }, extra);
	lobby.onchange();
};
let hosting = null; // host: { code, token, hold } for as long as the room is open
let seeking = null; // guest: the dial in progress, or the wait before the next one

function loadPeer() {
	if (window.Peer) return Promise.resolve();
	return new Promise((ok, fail) => {
		const s = document.createElement('script');
		s.src = PEER_SRC;
		s.integrity = PEER_SRI;
		s.crossOrigin = 'anonymous';
		s.onload = ok;
		s.onerror = () => {
			s.remove();
			fail(new Error('peerjs'));
		};
		document.head.append(s);
	});
}

const NO_SERVICE =
	'Couldn’t reach the connection service. Check your internet and try again.';

function stopSeeking() {
	clearTimeout(seeking?.timer);
	seeking?.attempt?.cancel();
	seeking = null;
}

/* Gives up a room that is still being set up. keep: the saved room stays, because we are about to take it up again. */
function netCancel(keep = false) {
	stopSeeking();
	hosting?.hold.release();
	hosting = null;
	lobby.code = '';
	if (keep) return;
	forgetRoom();
	linkBar('');
	keepAwake(false);
}

/* Opens this phone's room, or takes a saved one back up after a reload. */
async function netHost(saved) {
	netCancel(!!saved);
	const spot = saved || myRoom();
	const mine = (hosting = {
		code: spot.code,
		token: spot.token,
		hold: { release() {}, refresh() {} },
	});
	if (!net) lobbySet('starting');
	try {
		await loadPeer();
	} catch {
		if (hosting !== mine) return;
		if (saved)
			return void setTimeout(
				() => hosting === mine && netHost(saved),
				RETRY_MS,
			);
		hosting = null;
		return lobbySet('error', { msg: NO_SERVICE });
	}
	if (hosting !== mine) return; // cancelled while loading
	const open = () => {
		mine.hold = holdRoom({
			id: roomPeer(mine.code),
			token: mine.token,
			resume: !!saved,
			connect: hostConnection,
			open: () => {
				lobby.code = mine.code;
				keepAwake(true);
				if (!net) lobbySet('hosting', { code: mine.code });
				remember();
			},
			fail: (type) => {
				if (type === 'unavailable-id') {
					Object.assign(mine, newRoomCode()); // that code is taken: roll another
					return open();
				}
				netCancel();
				lobbySet('error', {
					msg: 'Couldn’t open a room. Check your internet and try again.',
				});
			},
		});
	};
	open();
}

async function netJoin(raw) {
	const code = String(raw)
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '');
	const before = loadRoom('sessionStorage') || loadRoom('localStorage');
	netCancel();
	if (code.length !== 4)
		return lobbySet('error', { msg: 'The room code has 4 letters or digits.' });
	lobbySet('joining', { code });
	// the same phone coming back to the same room keeps its seat
	const token =
		before?.kind === 'duo' && before.role === 'guest' && before.code === code
			? before.token
			: newToken();
	const mine = (seeking = {});
	try {
		await loadPeer();
	} catch {
		if (seeking !== mine) return;
		seeking = null;
		return lobbySet('error', { msg: NO_SERVICE });
	}
	if (seeking !== mine) return;
	let tries = 0;
	// "No such room" can be the host a moment away from reconnecting, so ask a few times before giving up.
	const dial = () => {
		const attempt = dialRoom(
			roomPeer(code),
			(conn) => greet(conn, attempt, code, token),
			(reason) => {
				if (++tries < 4)
					return void (seeking = { timer: setTimeout(dial, RETRY_MS) });
				seeking = null;
				lobbySet('error', {
					msg:
						reason === 'peer-unavailable'
							? 'No room with that code. Check it, and that your friend still has Faceoff open.'
							: 'Couldn’t reach that room. Check the code and your connection.',
				});
			},
		);
		seeking = { attempt };
	};
	dial();
}

/* The page was reloaded, or the app reopened, while a room was up. */
function netResume(room) {
	if (room.role === 'guest' || room.guest) {
		const link = (net = makeLink(
			room.role,
			room.role === 'guest'
				? { code: room.code, token: room.token, room: room.room }
				: {
						code: room.code,
						room: room.room,
						guest: room.guest,
						board: room.board || { rows: [] },
					},
		));
		link.names = [...(room.names || link.names)];
		go('session', { mode: 'online' });
		showLink(link);
		if (room.role === 'guest') {
			const reach = () =>
				net === link &&
				loadPeer().then(
					() => seek(link),
					() => setTimeout(reach, RETRY_MS),
				);
			return reach();
		}
	} else go('room', { mode: 'online' });
	netHost(room);
}

/* ── the link ────────────────────────────────────────── */
const myName = () => (store.names[0] || '').trim().slice(0, 14);

/* One per room, kept across every connection the room goes through. */
function makeLink(role, extra) {
	const me = role === 'host' ? 0 : 1;
	const link = {
		role,
		me,
		names: ['', ''],
		board: { rows: [] },
		conn: null,
		peer: null,
		down: true,
		away: false,
		local: false,
		remote: false,
		tok: 0,
		sent: null,
		offset: undefined,
		lat: 0,
		rtt: Infinity,
		seen: 0,
		pinger: 0,
		...extra,
		send: (msg) => {
			if (link.conn?.open) link.conn.send(msg);
		},
	};
	link.names[me] = myName();
	link.stop = heartbeat((slept, beats) => {
		if (net !== link) return;
		if (slept) link.seen = performance.now() - SILENT_MS + WAKE_MS;
		else if (!link.down && !document.hidden) {
			const patience = !link.away
				? SILENT_MS
				: role === 'guest'
					? AWAY_MS
					: Infinity;
			if (performance.now() - link.seen > patience) markDown(link);
		}
		if (beats % 5 === 0) remember();
	});
	return link;
}

/* What it takes to get this room back after a reload. */
function remember() {
	if (net?.role === 'guest')
		saveRoom({
			kind: 'duo',
			role: 'guest',
			code: net.code,
			token: net.token,
			room: net.room,
			names: net.names,
		});
	else if (hosting)
		saveRoom({
			kind: 'duo',
			role: 'host',
			code: hosting.code,
			token: hosting.token,
			room: net?.room,
			guest: net?.guest,
			names: net?.names,
			board: net?.board,
		});
}

/* Puts a working connection into the room, replacing whatever was there. */
function attach(link, conn, peer = null) {
	const old = link.conn,
		oldPeer = link.peer;
	Object.assign(link, {
		conn,
		peer,
		down: false,
		away: false,
		seen: performance.now(),
		rtt: Infinity,
		offset: undefined,
		lat: 0,
	});
	if (old && old !== conn) {
		if (old.open) old.send({ t: 'replaced' }); // only a second tab of the same guest is still there to read this
		setTimeout(() => {
			old.close();
			oldPeer?.destroy();
		}, 500);
	}
	clearTimeout(link.pinger);
	if (link.role === 'guest') pingHost(link);
	keepAwake(true);
	showLink(link);
}

// a few quick pings to learn the host's clock, then one every 2 s so both sides can tell the other is alive
function pingHost(link, n = 0) {
	if (net !== link || link.down) return;
	link.send({ t: 'ping', c: performance.now() });
	link.pinger = setTimeout(pingHost, n < 6 ? 300 : 2000, link, n + 1);
}

/* The connection went; the room has not. */
function markDown(link) {
	if (net !== link || link.down) return;
	const { conn, peer } = link;
	Object.assign(link, { down: true, away: false, conn: null, peer: null });
	clearTimeout(link.pinger);
	conn?.close();
	peer?.destroy();
	showLink(link);
	if (link.role === 'guest') seek(link);
}

/* Guest: dial the host until it answers. */
function seek(link) {
	if (seeking || net !== link || !link.down) return;
	const attempt = dialRoom(
		roomPeer(link.code),
		(conn) => greet(conn, attempt, link.code, link.token),
		() => {
			seeking = {
				timer: setTimeout(() => {
					seeking = null;
					seek(link);
				}, RETRY_MS),
			};
		},
	);
	seeking = { attempt };
}

/* Guest: a connection is open. The host's hello makes it the room's connection. */
function greet(conn, attempt, code, token) {
	conn.on('data', (msg) => {
		if (net?.conn === conn) return receive(net, msg);
		if (msg?.t === 'full') {
			attempt.cancel();
			seeking = null;
			return net
				? drop(net, 'Someone else took your seat.')
				: lobbySet('error', { msg: 'That room already has two players.' });
		}
		if (msg?.t !== 'hello' || !attempt.keep()) return;
		seeking = null;
		const link = (net ||= makeLink('guest', { code, token }));
		link.names = [
			String(msg.name || '').slice(0, 14),
			String(msg.you || '').slice(0, 16),
		];
		link.room = msg.room;
		attach(link, conn, attempt.peer);
		store.lastJoin = code;
		save();
		lobbySet('live', { note: '' });
		remember();
	});
	conn.on('close', () => net?.conn === conn && markDown(net));
	conn.on('error', () => net?.conn === conn && markDown(net));
	conn.send({ t: 'hello', name: myName(), token });
}

/* Host: someone connected. Their hello says who they are. */
function hostConnection(conn) {
	conn.on('data', (msg) => {
		if (net?.conn === conn) return receive(net, msg);
		if (msg?.t === 'hello') welcome(conn, msg);
	});
	conn.on('close', () => net?.conn === conn && markDown(net));
	conn.on('error', () => net?.conn === conn && markDown(net));
}

function welcome(conn, msg) {
	if (!hosting || (net && net.role !== 'host')) return;
	const token = String(msg.token || ''),
		name = String(msg.name || '').slice(0, 14);
	// a stranger gets the seat only if it is empty, or its owner left the screen and this is them in another browser
	const sameFriend = net?.away && name === net.names[1];
	if (net && !net.down && !sameFriend && token !== net.guest) {
		conn.send({ t: 'full' }); // one friend per room
		return void setTimeout(() => conn.close(), 500);
	}
	const link = (net ||= makeLink('host', {
		code: hosting.code,
		room: newToken(),
	}));
	if (link.guest && link.guest !== token && link.names[1] !== name)
		Object.assign(link, { board: { rows: [] }, room: newToken() }); // someone new: a fresh scoreboard
	link.guest = token;
	link.names = [
		myName(),
		name && name === myName() ? `${name} 2` : name, // two of the same name would be impossible to tell apart
	];
	attach(link, conn);
	if (!observer) watchMirror();
	link.send({
		t: 'hello',
		name: link.names[0],
		you: link.names[1],
		room: link.room,
	});
	lobbySet('live', { note: '' });
	hostResync(link);
	remember();
}

/* Everything a phone that has just come back needs to be where it should be. Harmless to one that never left. */
function hostResync(link) {
	link.send({ t: 'adult', on: !!store.adult });
	link.send({ t: 'board', b: link.board });
	if (cup) link.send({ t: 'cup', state: JSON.parse(JSON.stringify(cup)) });
	if (!m) return link.send({ t: 'hub' });
	link.send({
		t: 'match',
		cat: m.game.group,
		gid: m.game.id,
		cupId: m.cupId,
		playing: link.remote ? m.token : 0,
	});
	if (m.cfg)
		link.send({
			t: 'rules',
			gid: m.game.id,
			how: plainText(m.game.intro(m.cfg)),
		});
	mirrorNow(true);
	if (link.remote) sendPlay();
}

function showLink(link) {
	if (net !== link) return;
	if (!link.down && !link.away) return linkBar('');
	const them = nameOf(1 - link.me);
	const leave = ['Leave room', netLeave];
	if (link.role === 'guest')
		return linkBar(
			link.down
				? `Reconnecting to room ${link.code}…`
				: `${them} is in another app. Holding on.`,
			[leave],
		);
	linkBar(
		link.down
			? `Waiting for ${them} to come back. Room ${link.code} stays open.`
			: `${them} is in another app. Holding the room.`,
		[
			[
				'Send link',
				(e) => shareInvite(inviteUrl(link.code), link.code, e.target),
			],
			leave,
		],
	);
}

/* Ends the room for this phone. */
function drop(link, why, everywhere = true) {
	if (net !== link) return;
	link.stop?.();
	clearTimeout(link.pinger);
	stopMirror();
	stopSeeking();
	const { conn, peer } = link,
		hold = hosting?.hold;
	Object.assign(link, { conn: null, peer: null });
	net = null;
	hosting = null;
	lobby.code = '';
	setTimeout(() => {
		conn?.close();
		peer?.destroy();
		hold?.release();
	}, 400); // long enough for a goodbye to get out
	forgetRoom(everywhere);
	linkBar('');
	keepAwake(false);
	toHub();
	lobbySet('idle', { note: why });
}

const netLeave = () => {
	if (!net) return;
	net.send({ t: 'bye' });
	drop(net, '');
};

/* Host: the friend left on purpose. The room and its code stay, for them or for someone else. */
function friendLeft(link) {
	const name = nameOf(1);
	link.stop?.();
	clearTimeout(link.pinger);
	stopMirror();
	link.conn?.close();
	net = null;
	linkBar('');
	toHub();
	lobbySet('hosting', {
		code: hosting.code,
		note: `${name} left. The same code still works.`,
	});
	go('room', { mode: 'online' });
	remember();
}

function receive(link, msg) {
	link.seen = performance.now();
	if (link.away && !['ping', 'pong', 'away'].includes(msg.t)) {
		link.away = false;
		showLink(link);
	}
	handle(link, msg);
}

function handle(link, msg) {
	switch (msg.t) {
		case 'ping':
			link.send({ t: 'pong', c: msg.c, h: performance.now() });
			break;
		case 'pong': {
			// NTP in miniature: the quickest round trip gives the best estimate of the host's clock
			const rtt = performance.now() - msg.c;
			if (rtt < link.rtt)
				Object.assign(link, {
					rtt,
					lat: rtt / 2,
					offset: msg.h - (msg.c + rtt / 2),
				});
			break;
		}
		case 'away':
			link.away = true;
			showLink(link);
			break;
		case 'back':
			break;
		case 'bye':
			if (link.role === 'host') friendLeft(link);
			else drop(link, `${nameOf(0)} closed the room.`);
			break;
		case 'replaced':
			drop(link, 'This room is now open in another tab.', false);
			break;
		case 'poke':
			eggPoked(nameOf(1 - link.me));
			break;
		default:
			(link.role === 'host' ? hostHandle : guestHandle)(link, msg);
	}
}

onSleep(() => {
	net?.send({ t: 'away' });
	remember();
});
onWake(() => {
	hosting?.hold.refresh();
	if (!net) return;
	net.seen = performance.now() - SILENT_MS + WAKE_MS;
	net.send({ t: 'back' });
	if (net.role !== 'guest') return;
	if (net.down) {
		stopSeeking();
		seek(net);
	} else net.send({ t: 'ping', c: performance.now() });
});

/* ── host ────────────────────────────────────────────── */
function hostHandle(link, msg) {
	switch (msg.t) {
		case 'ev':
			replay(msg);
			break;
		case 'res': // the guest finished its own turn of a plain game
			if (!m || !link.remote || msg.tok !== m.token) break;
			link.remote = false;
			makeCtx(1).done(
				msg.score === 'inf'
					? Infinity
					: msg.score === '-inf'
						? -Infinity
						: msg.score,
				String(msg.label),
			);
			break;
		case 'quit':
			quit();
			break;
	}
}

/* The hidden copy of the guest's half is watched; whenever it changes, the guest gets a fresh copy (at most every MIRROR_MS). */
let observer = null,
	mirrorTimer = 0,
	mirrorAt = 0;
const seat1 = () => $('#pane1');

const stampInputs = (root) =>
	$$('input', root).forEach((i) => {
		if (i.getAttribute('value') !== i.value) i.setAttribute('value', i.value);
	}); // so typed text travels with the HTML

/* force: also while the guest is playing its own turn, to redraw a phone that has just come back */
function mirrorNow(force = false) {
	clearTimeout(mirrorTimer);
	mirrorTimer = 0;
	if (net?.role !== 'host' || (net.remote && !force)) return;
	stampInputs(seat1());
	observer?.takeRecords();
	mirrorAt = performance.now();
	net.send({
		t: 'ui',
		html: seat1().innerHTML,
		cat: $('#match').dataset.cat,
		turn: seat1().dataset.turn || '',
	});
}
const mirrorSoon = () => {
	mirrorTimer ||= setTimeout(
		mirrorNow,
		Math.max(0, MIRROR_MS - (performance.now() - mirrorAt)),
	);
};
const watchMirror = () => {
	observer = new MutationObserver(mirrorSoon);
	observer.observe(seat1(), {
		subtree: true,
		childList: true,
		attributes: true,
		characterData: true,
	});
};

function stopMirror() {
	observer?.disconnect();
	observer = null;
	clearTimeout(mirrorTimer);
	mirrorTimer = 0;
}

const sendPlay = () =>
	net.send({
		t: 'play',
		gid: m.game.id,
		cfg: m.cfg,
		round: m.round,
		tok: m.token,
		cupId: m.cupId,
	});

/* Called by core.js when the guest's half of a plain game should start: the guest runs it and reports back. */
function netPlay() {
	mirrorNow();
	net.remote = true;
	sendPlay();
}

/* Play a tap, key or typed value from the guest on the hidden copy as if it happened there. */
function replay(msg, root = seat1()) {
	// a tap made on a screen that has since been repainted must not land on this one: it could hit Hub or Rematch
	if (msg.paint != null && msg.paint !== $('.stage', root).dataset.paint)
		return;
	let el = root;
	for (const i of msg.path) el = el?.children[i];
	if (!el) return; // the half changed since that tap was made
	let ev;
	if (msg.type === 'input') {
		el.value = msg.value ?? '';
		ev = new Event('input', { bubbles: true });
	} else if (msg.type === 'keydown')
		ev = new KeyboardEvent('keydown', { key: msg.key, bubbles: true });
	else {
		const o = { bubbles: true, pointerId: 1, isPrimary: true };
		ev =
			msg.type === 'click'
				? new MouseEvent('click', o)
				: new PointerEvent(msg.type, o);
	}
	if (msg.ts) Object.defineProperty(ev, 'timeStamp', { value: msg.ts }); // when the tap really happened, on the host's clock
	el.dispatchEvent(ev);
}

/* ── guest ───────────────────────────────────────────── */
function guestHandle(link, msg) {
	switch (msg.t) {
		case 'adult':
			link.adult = msg.on === true;
			if (document.body.dataset.screen === 'hub') renderHub();
			break;
		case 'cup':
			receiveCup(msg.state);
			break;
		case 'sound':
			if (Object.hasOwn(sfx, msg.name)) sfx[msg.name]();
			break;
		case 'rules':
			if (link.rulesGame?.id === msg.gid && typeof msg.how === 'string')
				link.how = msg.how;
			break;
		case 'match':
			link.how = '';
			if (!msg.cupId) cancelCup();
			link.celebrated = false;
			link.rulesGame = GAMES.find((game) => game.id === msg.gid);
			// a turn of our own that the host is no longer waiting for is over
			if (link.local && msg.playing !== link.tok) {
				link.local = false;
				if (m) bump();
			}
			enterMatch(msg.cat);
			break;
		case 'egg':
			eggFromHost(msg);
			break;
		case 'ui': {
			if (link.local) break; // this phone is drawing its own turn
			if (msg.cat) $('#match').dataset.cat = msg.cat;
			seat1().dataset.turn = msg.turn || '';
			if (document.body.dataset.screen !== 'match') enterMatch(msg.cat);
			const tpl = document.createElement('template');
			tpl.innerHTML = msg.html;
			morph(seat1(), tpl.content);
			if (!link.celebrated && msg.html.includes('You win the match')) {
				link.celebrated = true;
				confetti(['#35d6c8', '#ffd24d', '#fff']);
			}
			const box = $('input', seat1());
			if (box && !document.activeElement?.matches('input'))
				box.focus({ preventScroll: true }); // opens the keyboard where a tap isn't needed first
			break;
		}
		case 'play': {
			const game = GAMES.find((g) => g.id === msg.gid);
			if (!game) break;
			if (link.sent?.tok === msg.tok) return link.send(link.sent); // finished while cut off: hand it over again
			if (link.local && link.tok === msg.tok) break; // still playing it
			link.local = true;
			link.tok = msg.tok;
			m = {
				game,
				cupId: msg.cupId,
				rounds: 0,
				round: msg.round,
				pts: [0, 0],
				token: ++epoch,
				cfg: msg.cfg,
				res: [null, null],
				ready: [true, true],
				final: null,
				pass: false,
			};
			paint(1, '');
			game.play(makeCtx(1));
			break;
		}
		case 'board': {
			link.board = msg.b;
			// keyed by room and row, so a reload or a sudden death updates a match instead of recording it twice
			msg.b.rows.forEach((r, i) => {
				const entry = {
					g: r.g,
					n: [link.names[0] || 'Player 1', link.names[1] || 'Player 2'],
					p: r.p,
					c: r.c,
					s: r.s,
					rk: `${link.room}:${i}`,
				};
				const known = store.history.find((x) => x.rk === entry.rk);
				if (known) Object.assign(known, entry);
				else {
					logHistory(entry);
					store.plays[r.g] = (store.plays[r.g] || 0) + 1;
				}
			});
			save();
			if (document.body.dataset.screen === 'hub') renderHub();
			break;
		}
		case 'timeout':
			if (link.local && m) makeCtx(1).fail('Timed out');
			break;
		case 'hub':
			$('#rules').close();
			link.local = false;
			cancelCup();
			if (document.body.dataset.screen === 'match') toHub();
			break;
	}
}

function enterMatch(cat) {
	Object.assign(document.body.dataset, {
		screen: 'match',
		mode: 'online',
		seat: 1,
	});
	$('#match').dataset.cat = cat;
	$('#share').hidden = true;
	window.scrollTo(0, 0);
}

/* The guest finished its own turn: send the result, and the host's copy of this half takes over again. */
function netReport(score, label) {
	net.local = false;
	net.sent = {
		t: 'res',
		tok: net.tok,
		score: score === Infinity ? 'inf' : score === -Infinity ? '-inf' : score,
		label,
	}; // kept, in case the connection is down as we send it
	net.send(net.sent);
}

/* Make dst's children match src's, reusing nodes of the same shape so a focused <input> keeps its keyboard.
   A different data-key means a different thing (a new countdown number), so the node is replaced and its animation replays. */
function morph(dst, src) {
	const have = [...dst.childNodes],
		want = [...src.childNodes];
	want.forEach((n, i) => {
		const o = have[i];
		if (!o) return void dst.append(n);
		if (
			o.nodeType !== n.nodeType ||
			o.nodeName !== n.nodeName ||
			o.dataset?.key !== n.dataset?.key
		)
			return void dst.replaceChild(n, o);
		if (n.nodeType === 3) {
			if (o.data !== n.data) o.data = n.data;
			return;
		}
		[...o.attributes].forEach((a) => {
			if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
		});
		[...n.attributes].forEach((a) => {
			if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
		});
		if (o.nodeName === 'INPUT') {
			const v = n.getAttribute('value') ?? '';
			if (o.value !== v) o.value = v;
		}
		morph(o, n);
	});
	have.slice(want.length).forEach((o) => o.remove());
}

/* Taps on the mirrored half go to the host, addressed by position in the half (the mirror has the same shape as the original). */
const pathOf = (el, root = seat1()) => {
	const path = [];
	for (; el && el !== root; el = el.parentElement)
		path.unshift([...el.parentElement.children].indexOf(el));
	return el ? path : null;
};
['pointerdown', 'pointerup', 'click', 'input', 'keydown'].forEach((type) =>
	seat1().addEventListener(
		type,
		(e) => {
			if (net?.role !== 'guest' || net.local) return; // while the guest plays a plain game, the game's own handlers are in charge
			if (type === 'pointerdown' && (!audio || audio.state === 'suspended'))
				sfx.unlock();
			const path = pathOf(e.target);
			if (!path) return;
			const r = e.target.getBoundingClientRect();
			net.send({
				t: 'ev',
				type,
				path,
				paint: $('.stage', seat1()).dataset.paint,
				value: e.target.value,
				key: e.key,
				x: r.width ? (e.clientX - r.left) / r.width : 0,
				y: r.height ? (e.clientY - r.top) / r.height : 0,
				ts: net.offset === undefined ? 0 : tsOf(e) + net.offset - net.lat, // minus the delay the beat took to get here
			});
		},
		true,
	),
);
