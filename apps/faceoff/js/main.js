'use strict';

/* Hub: names, options, series tally and the game list. */

/* Same-device sessions can start from home; rooms always ask before connecting. */
const CATS = gameCatalog.categories;
const PARTY_GROUPS = [
	{
		id: 'party',
		name: 'Party cards',
		sub: 'One shared screen, passed round the group.',
		pick: (g) => !SPYDEF[g.id],
	},
	{
		id: 'spy',
		name: 'Spy & secrets',
		sub: 'Hidden roles and words. Also playable on everyone’s own phone.',
		pick: (g) => !!SPYDEF[g.id],
	},
];
Object.assign(GAME_ICONS, {
	phone:
		'<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
	online:
		'<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
});
GAME_ICONS.party = GAME_ICONS.three = GAME_ICONS.likely;
GAME_ICONS.group = GAME_ICONS.online;
Object.assign(GAME_ICONS, {
	solo: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
	two: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><circle cx="17" cy="9" r="3"/><path d="M17 14a6 6 0 0 1 5 7"/>',
});
let mode = store.lobbyMode === 'solo' ? 'solo' : 'phone';
let step = 'home'; // home, session, room or party
const solo = () => mode === 'solo';
const gamesIn = (id) =>
	GAMES.filter(
		(g) =>
			g.group === id &&
			(id !== 'dark' || adultOn()) &&
			(!solo() || canSolo(g)) &&
			(mode !== 'group' || groupOk(g)),
	);
const isGuest = () => net?.role === 'guest' || grp?.role === 'guest';
const isRoom = () => mode === 'online' || mode === 'group';
const bestOf = (g) => store.best[g.id]?.l;
let catId = 'all';
function go(next, opts = {}) {
	step = next;
	if (opts.mode) mode = opts.mode;
	if (next === 'home' && !opts.mode)
		mode = store.lobbyMode === 'solo' ? 'solo' : 'phone';
	if (opts.mode === 'solo' || opts.mode === 'phone') {
		store.lobbyMode = opts.mode;
		save();
	}
	if (opts.cat) catId = opts.cat;
	renderHub();
	window.scrollTo(0, 0);
}

function renderHub() {
	if (document.body.dataset.screen !== 'match')
		document.body.dataset.mode = store.mode;
	document.body.dataset.flip = store.flip ? '1' : '0';
	document.body.dataset.big = store.big ? '1' : '0';
	if (net && step === 'room') step = 'session'; // the other phone just joined
	if (mode === 'online' && !net && step === 'session') {
		mode = 'phone'; // the link dropped
		step = 'home';
	}
	if (mode === 'group' && !grp && step === 'session') {
		mode = 'party';
		step = 'party';
	}
	$('#hub').dataset.step = step;
	$$('[data-for]').forEach((el) => {
		el.hidden = !el.dataset.for.split(' ').includes(step);
	});
	$('#hubBack').hidden = step === 'home' || step === 'party';
	[0, 1].forEach((p) => {
		$(`#n${p}`).value = store.names[p];
	});

	renderSettings();

	if (step === 'home' || step === 'party') renderModes();
	if (step === 'room') mode === 'group' ? renderGroupRoom() : renderRoom();
	if (step === 'session') renderSetup();
	if (step === 'home' || step === 'session') {
		renderSession();
		renderLibrary();
	}
	if (step === 'party') renderParty();
}

/* Who is playing, then on how many phones. Both switch in place, above the catalogue. */
function renderModes() {
	const who = step === 'party' ? 'three' : solo() ? 'solo' : 'two';
	const choose = (id, label, on) =>
		`<button type="button" data-mode="${id}" aria-pressed="${on}">${gameIcon(id)}<span>${label}</span></button>`;
	const device =
		who === 'two'
			? `<button type="button" data-mode="phone" aria-pressed="true">One phone</button><button type="button" data-room-setup="online" aria-pressed="false">Two phones</button>`
			: who === 'three'
				? `<button type="button" data-mode="party" aria-pressed="true">One phone</button><button type="button" data-mode="group" aria-pressed="false">Own phones</button>`
				: '';
	$('#modes').innerHTML =
		(lobby.note ? `<p class="oops">${esc(lobby.note)}</p>` : '') +
		`<div class="player-choice" role="group" aria-label="Players">${choose('solo', 'Solo', who === 'solo')}${choose('two', '2 players', who === 'two')}${choose('three', '3 or more', who === 'three')}</div>` +
		(device
			? `<div class="device-choice" role="group" aria-label="Phones">${device}</div>`
			: '');
}

function quickGames() {
	// Tempo and rhythm show their beats visually; pitch matching still needs sound.
	return GAMES.filter(
		(g) =>
			!g.duel &&
			!g.coop &&
			!g.words &&
			!['couple', 'dark'].includes(g.group) &&
			(!solo() || canSolo(g)) &&
			(mode !== 'group' || groupOk(g)) &&
			(store.sound || (!g.requiresSound && g.id !== 'pitch')),
	);
}

function startQuickMatch() {
	if (isGuest()) return;
	const games = quickGames();
	if (!games.length) return;
	const fresh = games.filter((g) => g.id !== store.lastQuick);
	const game = choice(fresh.length ? fresh : games);
	store.lastQuick = game.id;
	save();
	launchGame(game);
}

function renderSession() {
	const guest = isGuest(),
		presets = typeof CUP_PRESETS === 'undefined' ? [] : CUP_PRESETS,
		names = solo() ? esc(nameOf(0)) : `${esc(nameOf(0))} vs ${esc(nameOf(1))}`;
	$('#session').innerHTML =
		(step === 'home'
			? `<button class="names-chip" type="button" data-session-setup><span>${names}</span><b>Edit profile</b></button>`
			: '') +
		`<div class="session-actions"><button class="session-quick" type="button" data-quick${guest || !quickGames().length ? ' disabled' : ''}><span class="session-action-title">Quick Match</span><small>A surprise game, rules first</small></button><section class="session-cup" aria-label="Faceoff Cup"><h2>Faceoff Cup <small>5 games, ${solo() ? 'your bests' : 'one winner'}</small></h2><div class="cup-presets">${presets.map((preset) => `<button type="button" data-cup="${preset.id}" title="${esc(preset.blurb)}"${guest ? ' disabled' : ''}>${esc(preset.name.replace(/ Cup$/, ''))}</button>`).join('')}</div></section></div>` +
		(solo()
			? '<button class="names-chip" type="button" data-daily><span>Daily Faceoff</span><b>' +
				(store.daily?.day === todayNumber()
					? '✓ 3/3 · Replay'
					: '3 games · Play today') +
				'</b></button>'
			: '') +
		(guest
			? '<p class="session-note">Your host starts the games and Cups. Tap a game to read its rules.</p>'
			: '');
	if (step === 'home' && store.photos?.some(Boolean)) {
		const label = $('[data-session-setup] span');
		label.replaceChildren();
		for (const p of solo() ? [0] : [0, 1]) {
			if (p) label.append(' vs ');
			if (store.photos[p]) label.append(profileImage(p));
			label.append(nameOf(p));
		}
	}
}

function launchGame(g) {
	if (!g) return;
	if (isGuest()) return showGameRules(g);
	if (mode === 'group') return grStart(g);
	startMatch(g, undefined, solo());
}

/* Two phones: every match played in this room, and the running win count. Seat 0 is the host. */
function roomBoard() {
	const rows = net.board.rows,
		w = [0, 1].map((p) => rows.filter((r) => r.c === p).length);
	if (!rows.length)
		return '<div class="rb-empty">No games played in this room yet</div>';
	const me = net.me,
		you = 1 - me;
	const line = (r) => {
		const res =
			r.c === me
				? '<b class="win">WIN</b>'
				: r.c === you
					? '<b class="lose">LOSS</b>'
					: r.c === -2
						? '<b>TEAM</b>'
						: '<b>DRAW</b>';
		return `<div class="rb-row"><span>${gameIcon(r.g)}${esc(r.n)}</span><span>${r.p[me]} – ${r.p[you]}</span>${res}</div>`;
	};
	return `<div class="rb-tot"><span style="color:var(--p${me})">You <b>${w[me]}</b></span><small>wins · ${rows.length} played</small><span style="color:var(--p${you})"><b>${w[you]}</b> ${esc(nameOf(you))}</span></div><div class="rb-rows">${[...rows].reverse().map(line).join('')}</div>`;
}

/* Names and tally for one phone; who you are playing for two phones. */
function renderProfilePhotos() {
	const list = $('#profilePhotos');
	list.replaceChildren();
	for (const p of solo() ? [0] : [0, 1]) {
		const row = document.createElement('div');
		row.className = 'photo-row';
		const preview = document.createElement('span');
		preview.className = 'profile-preview';
		if (store.photos?.[p]) preview.append(profileImage(p));
		else preview.textContent = initialOf(p);
		const file = document.createElement('input');
		file.type = 'file';
		file.accept = 'image/jpeg,image/png,image/webp';
		file.hidden = true;
		const choose = document.createElement('button');
		choose.type = 'button';
		choose.className = 'chipbtn';
		choose.textContent = (store.photos?.[p] ? 'Change' : 'Add') + ' photo';
		choose.setAttribute(
			'aria-label',
			choose.textContent + ' for player ' + (p + 1),
		);
		choose.onclick = () => file.click();
		file.onchange = async () => {
			const photo = file.files[0];
			if (!photo) return;
			choose.disabled = true;
			try {
				const bitmap = await createImageBitmap(photo);
				const size = Math.min(bitmap.width, bitmap.height);
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 128;
				canvas
					.getContext('2d')
					.drawImage(
						bitmap,
						(bitmap.width - size) / 2,
						(bitmap.height - size) / 2,
						size,
						size,
						0,
						0,
						128,
						128,
					);
				bitmap.close();
				if (row.isConnected) savePhoto(p, canvas.toDataURL('image/jpeg', 0.84));
			} catch {
				$('#profileStatus').textContent =
					'Choose another JPEG, PNG or WebP image.';
			} finally {
				choose.disabled = false;
				file.value = '';
			}
		};
		row.append(preview, choose, file);
		if (store.photos?.[p]) {
			const remove = document.createElement('button');
			remove.type = 'button';
			remove.className = 'chipbtn';
			remove.textContent = 'Remove';
			remove.onclick = () => savePhoto(p, '');
			row.append(remove);
		}
		list.append(row);
	}
	$('#profileStatus').textContent =
		'Names and photos save on this device. Photos stay on this phone.';
}
function savePhoto(p, src) {
	const photos = [...(store.photos || ['', ''])];
	photos[p] = src;
	try {
		localStorage.setItem(STORE_KEY, JSON.stringify({ ...store, photos }));
		store.photos = photos;
		renderProfilePhotos();
	} catch {
		$('#profileStatus').textContent =
			'Photo could not be saved. Check browser storage.';
	}
}
function renderSetup() {
	const online = isRoom();
	$('#names').hidden = online;
	$('#profileTitle').hidden = online;
	$('#profileTitle').textContent = solo() ? 'Your profile' : 'Player profiles';
	$('#profilePhotos').hidden = online;
	$('#profileStatus').hidden = online;
	if (!online) renderProfilePhotos();
	$('#n1').closest('label').hidden = solo();
	$('#n0').placeholder = solo() ? 'Your name' : 'Player 1';
	$('#onbar').hidden = !online;
	if (online) {
		const who =
			mode === 'group'
				? (grp?.names || [])
						.filter((_, i) => !grp.gone[i])
						.map(esc)
						.join(' · ')
				: `<span style="color:var(--p0)">${esc(nameOf(0))}</span> vs <span style="color:var(--p1)">${esc(nameOf(1))}</span>`;
		$('#onbar').innerHTML =
			`<i class="live"></i><span>${who}</span><button type="button">leave</button>${isGuest() ? '<small class="guestnote">Only the host picks games. Tap a game to read its rules.</small>' : ''}`;
	}
	$('#roomboard').innerHTML =
		mode === 'group' && grp ? grBoardHtml() : online && net ? roomBoard() : '';
	const [a, b] = store.series;
	const series = $('#series');
	series.hidden = online || solo() || !(a + b);
	series.innerHTML = `<span style="color:var(--p0)"><b>${esc(nameOf(0))} ${a}</b></span> – <span style="color:var(--p1)"><b>${b} ${esc(nameOf(1))}</b></span><button type="button">reset</button>`;
	$('button', series).onclick = () => {
		store.series = [0, 0];
		save();
		renderHub();
	};
	const chip = $('#settingsChip');
	chip.hidden = online && isGuest(); // the host sets the rounds and timing
	chip.textContent = solo()
		? `${store.rounds} rounds · Settings ⚙`
		: mode === 'group'
			? `${store.groupRounds} rounds · ${store.timed ? 'Timed' : 'No timer'} · Settings ⚙`
			: online
				? `${store.rounds} rounds · Settings ⚙`
				: `${store.mode === 'pass' ? 'Pass & play' : 'Split screen'} · ${store.rounds} rounds · Settings ⚙`;
}

/* One character per game. Filters narrow the catalogue without leaving the screen. */
const toon = (g, attr, status) =>
	`<button class="toon" type="button" ${attr}="${g.id}" data-tone="${mascotTone(g.id)}"><span class="toon-art">${mascot(g.id)}</span><span class="toon-plate"><b>${esc(g.name)}</b><small>${g.blurb}</small>${status ? `<span class="best">${status}</span>` : ''}</span></button>`;

function status(g) {
	if ((g.requiresSound || g.id === 'pitch') && !store.sound)
		return 'Sound required';
	if (mode === 'phone' && g.splitOnly && store.mode === 'pass')
		return 'Split screen';
	if (mode === 'group' || mode === 'online') return '';
	if (solo()) return bestOf(g) ? `Best ${bestOf(g)}` : '';
	return store.plays[g.id] ? `Played ${store.plays[g.id]}×` : '';
}

function renderLibrary() {
	const available = CATS.flatMap((c) => gamesIn(c.id)),
		recent = [...new Set([...store.history].reverse().map((entry) => entry.g))]
			.map((id) => available.find((g) => g.id === id))
			.filter(Boolean)
			.slice(0, 9),
		filters = [
			{ id: 'all', name: 'All', list: available },
			...(recent.length
				? [{ id: 'recent', name: 'Recent', list: recent }]
				: []),
			...CATS.map((c) => ({
				id: c.id,
				name: c.name,
				list: gamesIn(c.id),
			})).filter((f) => f.list.length),
		],
		active = filters.find((f) => f.id === catId) || filters[0];
	$('#filters').innerHTML = filters
		.map(
			(f) =>
				`<button type="button" data-go="${f.id}" aria-pressed="${f === active}">${esc(f.name)}<small>${f.list.length}</small></button>`,
		)
		.join('');
	$('#games').innerHTML = active.list
		.map((g) => toon(g, 'data-game', status(g)))
		.join('');
}

function renderParty() {
	$('#partyList').innerHTML = PARTY_GROUPS.map(
		(group) =>
			`<h2 class="stepttl">${group.name}</h2><p class="stepsub">${group.sub}</p><div class="toons">${PARTY.filter(
				group.pick,
			)
				.map((g) =>
					toon(
						g,
						'data-party',
						store.plays[g.id] ? `Played ${store.plays[g.id]}×` : '',
					),
				)
				.join('')}</div>`,
	).join('');
}

/* Two phones: make a room or join one. Everything after that is in net.js. */
function renderRoom() {
	const key = `${lobby.state}|${lobby.code}|${lobby.msg}|${lobby.invite || ''}`;
	const room = $('#room');
	if (room.dataset.key === key) return;
	room.dataset.key = key;
	const L = lobby;
	const name = `<label class="who" style="--c: var(--p0)"><i></i><input id="myName" maxlength="14" placeholder="Your name" autocomplete="off" value="${esc(store.names[0])}" aria-label="Your name"${L.invite ? ' autofocus' : ''}></label>`;
	const wait = (txt) =>
		`<h2 class="stepttl">${txt}</h2><button class="btn ghost" type="button" data-a="cancel">Cancel</button>`;
	room.innerHTML =
		L.state === 'hosting'
			? `<h2 class="stepttl">Your room</h2><p class="stepsub">Your friend scans this with their camera, or opens Faceoff, picks <b>Two phones</b> and types the code.</p><div class="qr" id="qr"></div><div class="tcode">${L.code}</div><button class="btn" type="button" data-a="share">Send invite link</button><p class="stepsub">Waiting for your friend…</p><button class="btn ghost" type="button" data-a="cancel">Cancel</button>`
			: L.state === 'starting'
				? wait('Opening a room…')
				: L.state === 'joining'
					? wait(`Joining ${L.code}…`)
					: L.invite
						? `<h2 class="stepttl">Join room ${esc(L.invite)}</h2><p class="stepsub">Your friend invited you. What should they call you?</p>${L.state === 'error' ? `<p class="oops">${esc(L.msg)}</p>` : ''}${name}<button class="btn" type="button" data-a="accept">Join</button><button class="btn ghost" type="button" data-a="decline">Not now</button>`
						: `<h2 class="stepttl">Two phones</h2><p class="stepsub">One of you makes a room, the other joins it with the code. You each play on your own phone.</p>${L.state === 'error' ? `<p class="oops">${esc(L.msg)}</p>` : ''}${name}<button class="btn" type="button" data-a="create">Make a room</button><div class="or">or join a friend</div><input class="tinput" id="joinCode" maxlength="4" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Room code"><button class="btn ghost" type="button" data-a="join">Join</button>`;
	if (L.state === 'hosting')
		loadQr()
			.then(() => {
				if (lobby.state === 'hosting' && $('#qr'))
					$('#qr').innerHTML = qrSvg(inviteUrl(L.code));
			})
			.catch(() => {
				/* no QR: the code and link still work */
			});
}

/* The link a friend opens to join: this page's own address, so it works wherever Faceoff is hosted. */
const inviteUrl = (code) =>
	`${location.origin}${location.pathname.replace(/index\.html$/, '')}?join=${code}`;
const loadQr = () =>
	window.qrcode
		? Promise.resolve()
		: new Promise((ok, fail) => {
				const s = document.createElement('script');
				s.src = 'js/vendor/qrcode.js?v=17';
				s.onload = ok;
				s.onerror = fail;
				document.head.append(s);
			});
/* A QR code as inline SVG: one square per dark module, on a white card with a quiet border. */
function qrSvg(text) {
	const q = qrcode(0, 'M');
	q.addData(text);
	q.make();
	const n = q.getModuleCount(),
		pad = 3;
	let d = '';
	for (let r = 0; r < n; r++)
		for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
	return `<svg viewBox="${-pad} ${-pad} ${n + pad * 2} ${n + pad * 2}" shape-rendering="crispEdges" role="img" aria-label="QR code to join this room"><path d="${d}" fill="#050409"/></svg>`;
}

$('#room').oninput = (e) => {
	if (e.target.id === 'myName') {
		store.names[0] = e.target.value;
		save();
	}
	if (e.target.id === 'joinCode') e.target.value = e.target.value.toUpperCase();
};
$('#room').onclick = async (e) => {
	const act = e.target.closest('[data-a]')?.dataset.a;
	const named = () => {
		if ((store.names[0] || '').trim()) return true;
		const box = $('#myName');
		box.focus();
		box.placeholder = 'Type your name first';
		sfx.bad();
		return false;
	};
	if (act === 'create' && named()) netHost();
	if (act === 'join' && named()) netJoin($('#joinCode').value);
	if (act === 'accept' && named()) {
		const c = lobby.invite;
		lobby.invite = '';
		netJoin(c);
	}
	if (act === 'decline') {
		lobby.invite = '';
		lobbySet('idle');
	}
	if (act === 'cancel') {
		netCancel();
		lobbySet('idle');
	}
	if (act === 'share') {
		const url = inviteUrl(lobby.code);
		try {
			await navigator.share({
				title: 'Faceoff',
				text: `Join my Faceoff room: ${lobby.code}`,
				url,
			});
		} catch {
			navigator.clipboard?.writeText(url);
			e.target.textContent = 'Link copied ✓';
		}
	}
};
lobby.onchange = renderHub;

$('#modes').onclick = (e) => {
	const pick = e.target.closest('[data-mode], [data-room-setup]');
	const id = pick?.dataset.mode || pick?.dataset.roomSetup;
	if (!id) return;
	lobby.note = '';
	if (id === 'solo') go('home', { mode: 'solo' });
	if (id === 'two' || id === 'phone') go('home', { mode: 'phone' });
	if (id === 'online') go(net ? 'session' : 'room', { mode: 'online' });
	if (id === 'three' || id === 'party') go('party', { mode: 'party' });
	if (id === 'group') go(grp ? 'session' : 'room', { mode: 'group' });
};
$('#session').onclick = (e) => {
	if (solo() && e.target.closest('[data-daily]'))
		return dailyRound(todayNumber(), 0);
	if (e.target.closest('[data-quick]')) return startQuickMatch();
	if (e.target.closest('[data-session-setup]')) return go('session');
	const preset = e.target.closest('[data-cup]')?.dataset.cup;
	if (preset && !isGuest()) return startCup(preset, solo());
};
$('#filters').onclick = (e) => {
	const id = e.target.closest('[data-go]')?.dataset.go;
	if (!id) return;
	catId = id;
	const at = $('#filters').scrollLeft;
	renderLibrary();
	$('#filters').scrollLeft = at;
	$(`#filters [data-go="${id}"]`).focus({ preventScroll: true });
};
$('#onbar').onclick = (e) => {
	if (!e.target.closest('button')) return;
	if (mode === 'group') {
		grLeave();
		go('party', { mode: 'party' });
	} else {
		netLeave();
		go('home', { mode: 'phone' });
	}
};
$('#hubBack').onclick = () => {
	const toParty = () => go('party', { mode: 'party' });
	const toPair = () => go('home', { mode: 'phone' });
	if (step === 'room') {
		if (mode === 'group') {
			grp ? grLeave() : grCancel();
			glSet('idle');
			return toParty();
		}
		netCancel();
		lobbySet('idle');
		return toPair();
	}
	if (step === 'session' && (grp || net) && !confirm('Leave this room?'))
		return;
	if (step === 'session' && grp) {
		grLeave();
		return toParty();
	}
	if (step === 'session' && net) {
		netLeave();
		return toPair();
	}
	go('home');
};

$('#games').onclick = (e) => {
	const id = e.target.closest('[data-game]')?.dataset.game;
	if (!id) return;
	launchGame(GAMES.find((x) => x.id === id));
};
$('#partyList').onclick = (e) => {
	const id = e.target.closest('[data-party]')?.dataset.party;
	if (id) startParty(id);
};

[0, 1].forEach((p) => {
	$(`#n${p}`).oninput = (e) => {
		store.names[p] = e.target.value;
		const preview = $$('.profile-preview')[p];
		if (preview && !store.photos?.[p]) preview.textContent = initialOf(p);
		save();
	};
});

/* Quit needs two taps so a stray thumb can't end the match. */
let quitTimer = 0;
$('#quit').onclick = (e) => {
	const btn = e.currentTarget;
	if (btn.classList.contains('sure')) {
		clearTimeout(quitTimer);
		btn.classList.remove('sure');
		btn.textContent = 'Quit';
		return quit();
	}
	btn.classList.add('sure');
	btn.textContent = 'Sure?';
	quitTimer = setTimeout(() => {
		btn.classList.remove('sure');
		btn.textContent = 'Quit';
	}, 2000);
};

/* Offline and repeat visits: the service worker keeps the app and word lists cached. */
if ('serviceWorker' in navigator) {
	const registerOffline = () =>
		navigator.serviceWorker.register('sw.js').catch(() => {
			/* private mode: load from the network */
		});
	if (document.readyState === 'complete') registerOffline();
	else addEventListener('load', registerOffline, { once: true });
}

document.addEventListener('contextmenu', (e) => e.preventDefault()); // long-press must not open menus mid-game

/* Rules sheet: what a game is and how it is scored. Guests in a room see this instead of starting the game. */
$('#matchRules').onclick = () => {
	const game = net?.role === 'guest' ? net.rulesGame : m?.game;
	if (game) showGameRules(game, true);
};
function showGameRules(g, inMatch = false) {
	let how = g.blurb;
	try {
		if (!inMatch) how = g.intro(g.config(0));
		else if (net?.role === 'guest') how = esc(net.how || g.blurb);
		else if (m?.game === g && m.cfg) how = g.intro(m.cfg);
	} catch {
		/* a game whose intro needs a live config: the blurb will do */
	}
	const dlg = $('#rules');
	dlg.innerHTML = `<div class="hero">${mascot(g.id)}</div><h3>${g.name}</h3><p>${g.blurb}</p><p class="how">${how}</p><p class="how">${g.coop ? 'You score together.' : g.duel ? 'Equal scores draw the round.' : g.lowerIsBetter ? 'Lowest score wins. Equal scores draw the round.' : 'Highest score wins. Equal scores draw the round.'}</p>${inMatch ? '<p>Timers continue while rules are open.</p>' : ''}<button class="btn" type="button">${inMatch ? 'Back to game' : 'Got it'}</button>`;
	$('button', dlg).onclick = () => dlg.close();
	dlg.showModal();
}

/* Rooms: the first tap in a match asks for the whole screen (a browser only allows it from a tap). */
let fsTried = false;
document.addEventListener(
	'pointerdown',
	() => {
		if (document.body.dataset.screen !== 'match') {
			fsTried = false;
			return;
		}
		if (
			fsTried ||
			document.body.dataset.mode !== 'online' ||
			document.fullscreenElement
		)
			return;
		fsTried = true;
		document.documentElement
			.requestFullscreen?.({ navigationUI: 'hide' })
			.catch(() => {
				/* iOS Safari has none: the page is already edge to edge */
			});
	},
	true,
);

$('#buildLabel').textContent = FACEOFF_RELEASE;
renderHub();

// A friend's invite link opens straight into joining their room.
const invite = new URLSearchParams(location.search).get('join');
const groupInvite = new URLSearchParams(location.search).get('room');
if (groupInvite) {
	gl.invite = groupInvite.toUpperCase().slice(0, 4);
	go('room', { mode: 'group' });
}
if (invite) {
	lobby.invite = invite.toUpperCase().slice(0, 4);
	go('room', { mode: 'online' });
} // ask for a name before joining

if (!groupInvite && !invite && location.hash) openChallenge();
