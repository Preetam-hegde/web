'use strict';

/* Two-player games in a 3+ room: the room splits into two teams and everyone plays on their own phone. Any teammate's
   tap is their side's move. Someone who sits out, or joins mid-match, watches.

   The host runs the match exactly as for two phones (net.js): team 0 is #pane0 and team 1 is #pane1. A player who is not
   the host is sent their side's half as HTML and sends their taps back; watchers get the score, and the board of an open
   game (turnBased: nothing on it is secret). While the match runs, `net` is a stand-in link, so core.js and results.js
   treat it like any match between two phones. The host's own team is always team 0. */

const PAIR_EVENTS = ['pointerdown', 'pointerup', 'click', 'input', 'keydown'];
const SIDE_NAMES = { 0: 'A', 1: 'B', '-1': 'sits out' };
let pairWatcher = null,
	pairTimer = 0,
	pairAt = 0;

const pairOn = () => !!net?.pair;
/* Seats in the room that can play now. */
const pairPresent = () =>
	grp.players
		.map((p, i) => i)
		.filter((i) => !grp.players[i].gone && !grp.players[i].off);
const teamName = (team) => {
	const [a, b] = team.map((i) => grp.players[i].name);
	return team.length < 2
		? a
		: team.length === 2
			? `${a} & ${b}`
			: `${a} +${team.length - 1}`;
};
const seatOf = (i) => net.teams.findIndex((team) => team.includes(i));

/* ── host: choosing the teams ────────────────────────── */
function pairPick(game) {
	if (!grp || grp.role !== 'host' || grp.r || pairOn()) return;
	const dialog = $('#rules');
	const present = pairPresent();
	const sides = splitSides(present, grp.sides);
	const draw = () => {
		const chips = present
			.map(
				(i) =>
					`<button type="button" class="gpill" data-i="${i}" data-side="${sides[i]}">${esc(grp.players[i].name)}<b>${SIDE_NAMES[sides[i]]}</b></button>`,
			)
			.join('');
		const ready = [0, 1].every((side) =>
			present.some((i) => sides[i] === side),
		);
		dialog.innerHTML = `<div class="hero">${mascot(game.id)}</div><h3>${game.name}</h3><p>${game.blurb}</p><p class="how">Two teams, everyone on their own phone. Any teammate’s tap counts. Tap a name to move it.</p><div class="pairpick">${chips}</div><button class="btn" type="button" data-go${ready ? '' : ' disabled'}>Start</button><button class="btn ghost" type="button" data-no>Cancel</button>`;
		$$('[data-i]', dialog).forEach((chip) => {
			chip.onclick = () => {
				const i = +chip.dataset.i;
				sides[i] = sides[i] === 0 ? 1 : sides[i] === 1 ? -1 : 0;
				draw();
				$(`[data-i="${i}"]`, dialog).focus();
			};
		});
		$('[data-go]', dialog).onclick = () => {
			dialog.close();
			grp.sides = sides; // the same teams are offered for the next game
			pairStart(game, sides);
		};
		$('[data-no]', dialog).onclick = () => dialog.close();
	};
	draw();
	dialog.showModal();
}

/* ── host: the match ─────────────────────────────────── */
function pairStart(game, sides) {
	if (!grp || grp.role !== 'host' || grp.r || (net && !net.pair)) return;
	const teams = [0, 1].map((side) =>
		pairPresent().filter((i) => sides[i] === side),
	);
	if (!teams.every((team) => team.length)) return;
	if (teams[1].includes(0)) teams.reverse();
	$('#rules').close();
	net = pairLink(teams);
	if (!pairWatcher) pairObserve();
	startMatch(game, store.groupRounds);
	pairFlush();
}

/* What core.js and results.js see as the other phone. */
function pairLink(teams) {
	const link = {
		role: 'host',
		pair: true,
		tok: newToken(),
		teams,
		names: teams.map(teamName),
		seat: teams[0].includes(0) ? 0 : 'watch',
		me: 0,
		board: { rows: [] },
		rows: [], // the room scoreboard row behind each of board.rows
		sent: new Map(), // the last screen each phone was given
		how: '',
		remote: false,
		local: false,
		away: false,
		/* a whole team is missing: core.js holds the time limit until someone is back */
		get down() {
			return pairMissing().length > 0;
		},
		send: (msg) => pairSend(link, msg),
	};
	return link;
}

/* Seats of any team nobody can reach at the moment. */
function pairMissing() {
	if (!pairOn()) return [];
	return net.teams
		.filter((team) =>
			team.every((i) => grp?.players[i]?.off || grp?.players[i]?.away),
		)
		.flat();
}

const pairConn = (i) => {
	const player = grp?.players[i];
	return i && player && !player.gone && player.conn?.open ? player.conn : null;
};
const pairTell = (msg, only = () => true) =>
	grp?.players.forEach((_, i) => only(i) && pairConn(i)?.send(msg));

function pairSend(link, msg) {
	if (net !== link) return;
	switch (msg.t) {
		case 'match': // a match begins (also a rematch): every phone clears its screen
			link.how = '';
			grp.players.forEach((_, i) => pairOpen(i));
			break;
		case 'rules':
			link.how = msg.how;
			pairTell({ t: 'p-rules', how: msg.how });
			break;
		case 'sound':
			pairTell(msg, (i) => seatOf(i) >= 0);
			break;
		case 'egg':
			pairTell(msg);
			break;
		case 'board':
			pairRecord(link);
			break;
	}
}

function pairOpen(i) {
	const conn = pairConn(i);
	if (!conn || !pairOn() || !m) return;
	net.sent.delete(i);
	conn.send({ t: 'p-open', gid: m.game.id, seat: seatOf(i) });
}

/* A phone that joined or came back during a match. */
function pairJoin(i) {
	if (!pairOn()) return;
	pairOpen(i);
	if (net.how) pairConn(i)?.send({ t: 'p-rules', how: net.how });
	pairFlush();
}

/* Someone left the room. True when that leaves a team with nobody, so the match cannot go on. */
function pairLeft(i) {
	const team = pairOn() && net.teams.find((t) => t.includes(i));
	if (!team) return false;
	team.splice(team.indexOf(i), 1);
	if (!team.length) return true;
	net.names = net.teams.map(teamName);
	if (m) both(head);
	return false;
}

/* The match is over, or ran again to sudden death: update the room scoreboard. */
function pairRecord(link) {
	const row = link.board.rows[m.boardRow];
	if (!row) return;
	const pts = [],
		place = [];
	link.teams.forEach((team, side) =>
		team.forEach((i) => {
			pts[i] = row.p[side];
			if (row.c !== -2) place[i] = row.c === -1 || row.c === side ? 1 : 2;
		}),
	);
	const entry = {
		g: row.g,
		n: row.n,
		names: grp.players.map((p) => p.name),
		pts,
		place,
		teams: link.teams.map((team) => [...team]),
		sides: [...link.names],
		score: [...row.p],
		champ: row.c,
	};
	if (link.rows[m.boardRow] === undefined)
		link.rows[m.boardRow] = grp.board.rows.push(entry) - 1;
	else grp.board.rows[link.rows[m.boardRow]] = entry;
	grSend({ t: 'board', b: grp.board });
	// those who played keep it in their own history, as two phones do
	pairTell(
		{
			t: 'p-record',
			entry: {
				g: row.g,
				n: [...link.names],
				p: row.p,
				c: row.c,
				s: row.s,
				rk: `${grp.code}:${link.tok}:${m.boardRow}`,
			},
		},
		(i) => seatOf(i) >= 0,
	);
	grRemember();
}

/* A tap, key or typed value from a player, played on their team's half. */
function pairEvent(i, msg) {
	const seat = pairOn() ? seatOf(i) : -1;
	if (seat < 0 || !PAIR_EVENTS.includes(msg.type) || !Array.isArray(msg.path))
		return;
	replay(msg, pane(seat));
}

/* ── host: what the other phones see ─────────────────── */
function pairObserve() {
	pairWatcher = new MutationObserver(pairSoon);
	[0, 1].forEach((p) =>
		pairWatcher.observe(pane(p), {
			subtree: true,
			childList: true,
			attributes: true,
			characterData: true,
		}),
	);
}
const pairSoon = () => {
	pairTimer ||= setTimeout(
		pairFlush,
		Math.max(0, MIRROR_MS - (performance.now() - pairAt)),
	);
};

/* What someone who is sitting out is told. */
function pairView() {
	const stage = stageOf(0),
		phase = stage.dataset.phase,
		names = net.names,
		coop = !!m.game.coop,
		last = m.rlog?.at(-1);
	const line = m.final
		? coop
			? m.final.coop.title
			: m.final.champ < 0
				? 'Match drawn'
				: `${names[m.final.champ]} wins the match`
		: phase !== 'ready'
			? 'Playing now…'
			: !last
				? 'Getting ready…'
				: last.w < 0
					? 'Round drawn'
					: `${names[last.w]} takes the round`;
	return {
		gid: m.game.id,
		names,
		pts: m.pts,
		round: Math.min(m.round + 1, m.rounds),
		rounds: m.rounds,
		board: m.game.turnBased && phase === 'playing' ? stage.innerHTML : '',
		line,
		done: !!m.final,
	};
}

function pairFlush() {
	clearTimeout(pairTimer);
	pairTimer = 0;
	if (!pairOn() || !m) return;
	pairAt = performance.now();
	[0, 1].forEach((p) => stampInputs(pane(p)));
	const view = pairView();
	grp.players.forEach((_, i) => {
		const conn = pairConn(i);
		if (!conn) return;
		const seat = seatOf(i);
		const msg =
			seat < 0
				? { t: 'p-watch', view }
				: {
						t: 'p-ui',
						p: seat,
						html: pane(seat).innerHTML,
						turn: pane(seat).dataset.turn || '',
					};
		const text = JSON.stringify(msg);
		if (net.sent.get(i) === text) return;
		net.sent.set(i, text);
		conn.send(msg);
	});
	if (net.seat === 'watch') renderWatch(view);
}

function pairStop() {
	pairWatcher?.disconnect();
	pairWatcher = null;
	clearTimeout(pairTimer);
	pairTimer = 0;
	if (pairOn()) net = null;
}

/* ── every phone that is sitting out ─────────────────── */
function renderWatch(view) {
	const root = $('#watch'),
		host = grp.role === 'host',
		key = JSON.stringify(view);
	if (root.dataset.key === key) return;
	root.dataset.key = key;
	const game = GAMES.find((g) => g.id === view.gid);
	if (!game) return;
	$('.pname', root).textContent = view.names.join(' vs ');
	$('.prnd', root).textContent = `Round ${view.round}/${view.rounds}`;
	$('.ppts', root).textContent = game.coop
		? view.pts[0]
		: `${view.pts[0]}–${view.pts[1]}`;
	const controls = !view.done
		? ''
		: host
			? '<div class="btns"><button class="btn" type="button" data-act="again">Rematch</button><button class="btn ghost" type="button" data-act="hub">Hub</button></div>'
			: '<div class="hint">The players or the host choose what’s next.</div>';
	const stage = $('.stage', root);
	stage.innerHTML = `<div class="watch-tag">👀 Watching</div>${
		view.board
			? `<div class="watch-board">${view.board}</div>`
			: `<div class="hero">${mascot(game.id)}</div><div class="gtitle">${game.name}</div><div class="res tie">${esc(view.line)}</div>`
	}${controls}`;
	if (!host) return;
	$$('[data-act]', stage).forEach(
		(button) => (button.onclick = () => FINAL[button.dataset.act](button)),
	);
}

/* ── guest: messages from the host ───────────────────── */
function pairOpened(msg) {
	const game = GAMES.find((g) => g.id === msg.gid);
	if (!game) return;
	if (m) bump();
	m = null;
	cancelCup();
	grp.view = { gid: msg.gid, seat: msg.seat, how: '', celebrated: false };
	$('#rules').close();
	$('#watch').dataset.key = '';
	$('#watch .stage').innerHTML = '';
	$$('#watch .phead > *').forEach((el) => (el.textContent = ''));
	both((p) => {
		paint(p, ''); // also drops any handlers left from a game this phone ran itself
		delete pane(p).dataset.turn;
	});
	Object.assign(document.body.dataset, {
		screen: 'match',
		mode: 'online',
		seat: msg.seat < 0 ? 'watch' : msg.seat,
	});
	$('#match').dataset.cat = game.group;
	$('#share').hidden = true;
	window.scrollTo(0, 0);
}

function pairReceive(msg) {
	const view = grp.view;
	switch (msg.t) {
		case 'p-open':
			return pairOpened(msg);
		case 'p-rules':
			if (view) view.how = String(msg.how);
			break;
		case 'p-watch':
			if (view?.seat < 0) renderWatch(msg.view);
			break;
		case 'p-ui': {
			if (!view || view.seat !== msg.p) break;
			const half = pane(msg.p);
			half.dataset.turn = msg.turn || '';
			const template = document.createElement('template');
			template.innerHTML = msg.html;
			morph(half, template.content);
			if (!view.celebrated && msg.html.includes('You win the match')) {
				view.celebrated = true;
				confetti(['#35d6c8', '#ffd24d', '#fff']);
			}
			const box = $('input', half);
			if (box && !document.activeElement?.matches('input'))
				box.focus({ preventScroll: true });
			break;
		}
		case 'p-record': {
			const entry = msg.entry;
			const known = store.history.find((x) => x.rk === entry.rk);
			if (known) Object.assign(known, entry);
			else {
				logHistory(entry);
				store.plays[entry.g] = (store.plays[entry.g] || 0) + 1;
			}
			save();
			break;
		}
		case 'sound':
			if (Object.hasOwn(sfx, msg.name)) sfx[msg.name]();
			break;
		case 'egg':
			eggFromHost(msg);
			break;
	}
}

function pairViewStop() {
	if (grp) grp.view = null;
	$('#watch').dataset.key = '';
}

/* Taps on the half this phone was given go to the host, addressed by position, as between two phones. */
PAIR_EVENTS.forEach((type) =>
	[0, 1].forEach((p) =>
		pane(p).addEventListener(
			type,
			(e) => {
				if (grp?.role !== 'guest' || grp.view?.seat !== p) return;
				if (type === 'pointerdown' && (!audio || audio.state === 'suspended'))
					sfx.unlock();
				const path = pathOf(e.target, pane(p));
				if (!path) return;
				grTell({
					t: 'p-ev',
					type,
					path,
					paint: $('.stage', pane(p)).dataset.paint,
					value: e.target.value,
					key: e.key,
					// the host's clock, minus the delay the beat took to get here
					ts: grp.offset === undefined ? 0 : tsOf(e) + grp.offset - grp.lat,
				});
			},
			true,
		),
	),
);
