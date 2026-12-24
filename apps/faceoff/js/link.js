'use strict';

/* A room outlives any one connection: phones lock, apps get switched, networks change. This file holds what both kinds of
   room (net.js, group.js) share to get through that: this phone's own code, the saved room, the host's place on the broker,
   dialling, sleep and wake, keeping the screen on, and the bar that says what is going on. Only Leave ends a room. */

const ROOM_KEY = 'faceoff:room';
const ROOM_TTL = 3 * 60 * 60 * 1000; // a room untouched for this long is not worth going back to
const SILENT_MS = 9000; // nothing heard for this long from a phone that did not say it was leaving the screen
const AWAY_MS = 20000; // the same for a host that did say so: its guest then starts dialling again
const WAKE_MS = 4000; // after sleeping, a connection gets this long to prove it still works
const RETRY_MS = 2500;
const DIAL_MS = 9000;

const newToken = () => Math.random().toString(36).slice(2, 12);
const isCode = (code) => /^[A-Z0-9]{4}$/.test(code);

/* ── this phone's own code ───────────────────────────── */
/* Kept between visits, so friends only have to be told once. The token lets this phone, and no other, take the code back
   from the broker straight after a reload. */
function newRoomCode() {
	store.myRoom = {
		code: Array.from({ length: 4 }, () => choice([...ROOM_ALPHA])).join(''),
		token: newToken(),
	};
	save();
	return store.myRoom;
}
const myRoom = () =>
	isCode(store.myRoom?.code) ? store.myRoom : newRoomCode();

/* ── the room this phone is in ───────────────────────── */
/* sessionStorage brings a reloaded tab straight back; localStorage lets a reopened app offer to. */
function saveRoom(room) {
	const text = JSON.stringify({ ...room, t: Date.now() });
	for (const box of ['sessionStorage', 'localStorage'])
		try {
			window[box].setItem(ROOM_KEY, text);
		} catch {
			/* private mode: the room still survives anything short of a reload */
		}
}

function loadRoom(box) {
	try {
		const room = JSON.parse(window[box].getItem(ROOM_KEY));
		return room && Date.now() - room.t < ROOM_TTL && isCode(room.code)
			? room
			: null;
	} catch {
		return null;
	}
}

function forgetRoom(everywhere = true) {
	const code = loadRoom('sessionStorage')?.code;
	try {
		sessionStorage.removeItem(ROOM_KEY);
		if (everywhere && (!code || loadRoom('localStorage')?.code === code))
			localStorage.removeItem(ROOM_KEY);
	} catch {
		/* nothing was saved */
	}
}

const resumeRoom = (room) =>
	room.kind === 'group' ? grResume(room) : netResume(room);

/* ── reaching each other ─────────────────────────────── */
/* The host's entry on the broker is what lets anyone find the room. Phones lose it whenever they sleep, so it is rebuilt
   under the same code for as long as the room is held. resume: the code is already ours, so never give up on it. */
function holdRoom({ id, token, resume, connect, open, fail }) {
	let peer,
		opened = false,
		held = true,
		tries = 0,
		again = 0,
		tried = 0;
	const release = () => {
		held = false;
		clearInterval(timer);
		clearTimeout(again);
		peer?.destroy();
	};
	const start = () => {
		if (!held) return;
		peer = new Peer(id, { token });
		peer.on('open', () => {
			if (!held || opened) return;
			opened = true;
			open();
		});
		peer.on('connection', connect);
		peer.on('error', (e) => {
			if (!held || opened) return; // an open room is repaired by check()
			peer.destroy();
			if (resume || (e.type !== 'unavailable-id' && ++tries < 3))
				again = setTimeout(start, RETRY_MS);
			else {
				release();
				fail(e.type);
			}
		});
	};
	const check = () => {
		if (!held || !opened || Date.now() - tried < RETRY_MS) return;
		if (!peer.destroyed && !peer.disconnected) return;
		tried = Date.now();
		if (peer.destroyed) start();
		else peer.reconnect();
	};
	const timer = setInterval(check, 1000);
	start();
	return {
		release,
		refresh() {
			// after sleeping, a socket can look open and be dead
			if (held && opened && !peer.destroyed && !peer.disconnected)
				peer.disconnect();
			tried = 0;
			check();
		},
	};
}

/* One attempt to reach a host, on a fresh Peer: one that has slept can look alive and not be. Call keep() when the host
   answers, otherwise the attempt is abandoned after DIAL_MS. */
function dialRoom(id, open, fail) {
	const peer = new Peer();
	let over = false;
	const settle = () => {
		if (over) return false;
		over = true;
		clearTimeout(timer);
		return true;
	};
	const abandon = (reason) => {
		if (!settle()) return;
		peer.destroy();
		fail(reason);
	};
	const timer = setTimeout(abandon, DIAL_MS, 'timeout');
	peer.on('error', (e) => abandon(e.type));
	peer.on('open', () => {
		if (over) return;
		// PeerJS's default format, not 'json': it sends a large message in pieces, and the JSON one drops anything over 16 KB
		const conn = peer.connect(id, { reliable: true });
		conn.on('open', () => open(conn));
		conn.on('close', () => abandon('closed'));
		conn.on('error', () => abandon('error'));
	});
	return {
		peer,
		keep: settle,
		cancel: () => {
			if (settle()) peer.destroy();
		},
	};
}

/* ── sleep and wake ──────────────────────────────────── */
const sleepers = [],
	wakers = [];
const onSleep = (fn) => sleepers.push(fn);
const onWake = (fn) => wakers.push(fn);
const fallAsleep = () => sleepers.forEach((fn) => fn());
const wakeUp = () => wakers.forEach((fn) => fn());
document.addEventListener('visibilitychange', () =>
	document.hidden ? fallAsleep() : wakeUp(),
);
addEventListener('pagehide', fallAsleep); // a reload or a closed tab: the room is kept, never left
addEventListener('pageshow', (e) => e.persisted && wakeUp());
addEventListener('online', wakeUp);

/* Calls fn every second. `slept` is true when the phone was frozen since the last call. */
function heartbeat(fn) {
	let last = Date.now(),
		beats = 0;
	const timer = setInterval(() => {
		const now = Date.now(),
			slept = now - last > 5000;
		last = now;
		fn(slept, ++beats);
	}, 1000);
	return () => clearInterval(timer);
}

/* A phone that does not lock does not drop, so the screen stays on while in a room. */
let wantAwake = false,
	screenLock = null;
async function keepAwake(on = wantAwake) {
	wantAwake = on;
	if (!on) {
		screenLock?.release().catch(() => {});
		screenLock = null;
		return;
	}
	if (screenLock || document.hidden || !navigator.wakeLock) return;
	try {
		const lock = await navigator.wakeLock.request('screen');
		if (!wantAwake || screenLock) return lock.release();
		screenLock = lock;
		lock.addEventListener('release', () => {
			if (screenLock === lock) screenLock = null;
		});
	} catch {
		/* low battery or unsupported: the screen may still lock, and the room still comes back */
	}
}
onWake(() => keepAwake());

/* ── what the player is told ─────────────────────────── */
/* One bar at the top: what the connection is doing, and the way out. No text removes it. */
function linkBar(text, actions = []) {
	let bar = $('#linkbar');
	if (!text) return bar?.remove();
	if (!bar) {
		bar = document.createElement('div');
		bar.id = 'linkbar';
		bar.setAttribute('role', 'status');
		document.body.append(bar);
	}
	const key = [text, ...actions.map(([label]) => label)].join('|');
	if (bar.dataset.key === key) return bar;
	bar.dataset.key = key;
	const line = document.createElement('span');
	line.textContent = text;
	bar.replaceChildren(
		line,
		...actions.map(([label, run]) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = label;
			button.onclick = run;
			return button;
		}),
	);
	return bar;
}

/* A room left over from a tab or app that has since closed: offered, never taken up unasked. */
function offerRejoin(room) {
	const bar = linkBar(`You were in room ${room.code}.`, [
		[
			'Rejoin',
			() => {
				linkBar('');
				resumeRoom(room);
			},
		],
		[
			'Not now',
			() => {
				forgetRoom();
				linkBar('');
			},
		],
	]);
	const key = bar.dataset.key;
	setTimeout(() => {
		if (bar.dataset.key === key) bar.remove();
	}, 20000);
}

async function shareInvite(url, code, button) {
	try {
		await navigator.share({
			title: 'Faceoff',
			text: `Join my Faceoff room: ${code}`,
			url,
		});
	} catch {
		navigator.clipboard?.writeText(url);
		button.textContent = 'Link copied ✓';
	}
}
