'use strict';

/* ── share card (a 1080x1920 story image) ────────────── */
const wrapText = (g, text, maxW) => {
	const lines = [];
	let line = '';
	text.split(' ').forEach((word) => {
		const next = line ? `${line} ${word}` : word;
		if (line && g.measureText(next).width > maxW) {
			lines.push(line);
			line = word;
		} else line = next;
	});
	return line ? [...lines, line] : lines;
};

async function renderCard() {
	// Keep the finished result even if a player quits while fonts are loading.
	const {
		game,
		rounds,
		final: { champ, dare, coop },
	} = m;
	const pts = [...m.pts],
		names = [nameOf(0), nameOf(1)];
	await document.fonts?.ready;
	const W = 1080,
		H = 1920;
	const cv = document.createElement('canvas');
	cv.width = W;
	cv.height = H;
	const g = cv.getContext('2d');
	const sans =
			getComputedStyle(document.documentElement).getPropertyValue('--sans') ||
			'system-ui',
		mono = "'JetBrains Mono', ui-monospace, monospace";
	const P = ['#ff8a3d', '#2ee6c5'];

	g.fillStyle = '#2b2bbd';
	g.fillRect(0, 0, W, H);

	g.textBaseline = 'alphabetic';
	g.font = `700 130px ${sans}`;
	const wFace = g.measureText('face').width,
		wOff = g.measureText('off').width;
	g.textAlign = 'left';
	g.fillStyle = '#ffffff';
	g.fillText('face', (W - wFace - wOff) / 2, 220);
	g.fillText('off', (W - wFace - wOff) / 2 + wFace, 220);

	g.textAlign = 'center';
	g.fillStyle = '#c9ccff';
	g.font = `500 52px ${sans}`;
	g.fillText(`${game.icon} ${game.name}`, W / 2, 350);
	g.font = `400 40px ${sans}`;
	g.fillText(`${rounds} rounds`, W / 2, 415);

	g.font = '200px serif';
	g.fillStyle = '#fff';
	g.fillText(coop ? '💞' : champ < 0 ? '🤝' : '🏆', W / 2, 720);
	const heading = coop ? coop.title : champ < 0 ? 'Draw' : names[champ];
	let size = 120;
	g.font = `700 ${size}px ${sans}`;
	while (g.measureText(heading).width > W - 140 && size > 50)
		g.font = `700 ${(size -= 6)}px ${sans}`;
	g.fillStyle = champ < 0 ? '#ffffff' : P[champ];
	g.fillText(heading, W / 2, 890);
	g.fillStyle = '#c9ccff';
	g.font = `500 56px ${sans}`;
	g.fillText(
		coop ? coop.sub : champ < 0 ? 'Nobody blinked' : 'wins the match',
		W / 2,
		970,
	);

	if (coop) {
		let ns = 72;
		const pair = `${names[0]} & ${names[1]}`;
		g.font = `700 ${ns}px ${sans}`;
		while (g.measureText(pair).width > W - 160 && ns > 30)
			g.font = `700 ${(ns -= 4)}px ${sans}`;
		g.fillStyle = '#ffffff';
		g.fillText(pair, W / 2, 1280);
	} else {
		[0, 1].forEach((p) => {
			const x = p ? 790 : 290;
			g.fillStyle = P[p];
			g.font = `700 260px ${mono}`;
			g.fillText(String(pts[p]), x, 1290);
			let ns = 52;
			g.font = `500 ${ns}px ${sans}`;
			while (g.measureText(names[p]).width > 440 && ns > 28)
				g.font = `500 ${(ns -= 3)}px ${sans}`;
			g.fillStyle = '#ffffff';
			g.fillText(names[p], x, 1370);
		});
		g.fillStyle = '#7171eb';
		g.font = `700 160px ${mono}`;
		g.fillText('–', W / 2, 1270);
	}

	if (dare) {
		g.font = `500 46px ${sans}`;
		const lines = wrapText(g, dare, 820).slice(0, 4);
		const boxH = 150 + lines.length * 62;
		const top = 1470;
		g.setLineDash([16, 12]);
		g.lineWidth = 4;
		g.strokeStyle = '#ff9bb0';
		g.beginPath();
		g.roundRect(100, top, W - 200, boxH, 36);
		g.stroke();
		g.setLineDash([]);
		g.fillStyle = '#ff9bb0';
		g.font = `700 38px ${sans}`;
		g.fillText('LOSER’S DARE', W / 2, top + 72);
		g.fillStyle = '#ffffff';
		g.font = `500 46px ${sans}`;
		lines.forEach((l, i) => g.fillText(l, W / 2, top + 142 + i * 62));
	}

	g.fillStyle = '#c9ccff';
	g.font = `500 38px ${sans}`;
	g.fillText('preetamhegde.in/apps/faceoff', W / 2, 1850);
	return new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
}

async function shareResult() {
	if (!m?.final) return;
	const blob = await m.final.card;
	if (!blob) return;
	const file = new File([blob], 'faceoff-result.png', { type: 'image/png' });
	if (navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file], title: 'Faceoff' });
		} catch {
			/* cancelled */
		}
		return;
	}
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = 'faceoff-result.png';
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

$('#share').onclick = shareResult;

// Only a seed and an informal target travel in the link. Rebuild all controls locally.
const dailyIds = ['stack', 'sumdash', 'golf', 'reverse'];
const todayNumber = () => Math.floor(Date.now() / 86400000);
function dailyRound(day, index, lines = []) {
	const game = GAMES.find(
		(g) => g.id === dailyIds[(day + index) % dailyIds.length],
	);
	startMatch(game, 1, true, null, {
		day,
		index,
		lines,
		seed: (Math.imul(day, 2654435761) + index) >>> 0,
	});
}
function targetLabel(id, score) {
	if (id === 'stack')
		return (
			Math.floor(score / 1000) +
			' layers · ' +
			Math.round((score % 1000) / 4.4) +
			'% width'
		);
	if (id === 'golf')
		return score < 1000
			? score + ' shots'
			: Math.floor((score - 1000) / 10) + ' away · ' + (score % 10) + ' shots';
	return score + '/10';
}
function challengeIntro(c) {
	return (
		'<div class="hint">' +
		(c.day !== undefined
			? 'Daily Faceoff · ' + (c.index + 1) + '/3'
			: 'Beat ' + esc(c.name) + ' · ' + targetLabel(m.game.id, c.target)) +
		'</div>'
	);
}
function openChallenge() {
	const params = new URLSearchParams(location.hash.slice(1));
	if (params.has('daily')) return dailyRound(todayNumber(), 0);
	const game = GAMES.find((g) => g.challenge && g.id === params.get('beat'));
	const seed = Number(params.get('seed')),
		target = Number(params.get('score'));
	if (
		!game ||
		!params.get('seed') ||
		!params.get('score') ||
		seed !== seed >>> 0 ||
		!Number.isInteger(target) ||
		target < 0
	)
		return;
	const valid =
		game.id === 'stack'
			? target <= 12440 && target % 1000 <= 440
			: game.id === 'golf'
				? (target >= 1 && target <= 5) ||
					(target >= 1000 && target <= 13005 && target % 10 <= 5)
				: target <= 10;
	if (valid)
		startMatch(game, 1, true, null, {
			seed,
			target,
			name: (params.get('name') || 'Player').slice(0, 14),
		});
}
async function sendChallenge(button, text, params) {
	const url =
		location.origin + location.pathname + '#' + new URLSearchParams(params);
	try {
		if (navigator.share)
			return await navigator.share({ title: 'Faceoff', text, url });
		await navigator.clipboard.writeText(text + '\n' + url);
		button.textContent = 'Copied!';
	} catch (error) {
		if (error.name !== 'AbortError')
			window.prompt('Copy your Faceoff challenge', url);
	}
}
function challengeActions(game, score) {
	const c = m.challenge;
	if (c?.day !== undefined) {
		c.lines.push(game.name + ' · ' + targetLabel(game.id, score));
		if (c.index < 2)
			return (
				'<button class="btn" data-act="nextDaily">Next game · ' +
				(c.index + 2) +
				'/3</button>'
			);
		store.daily = { day: c.day, lines: c.lines };
		save();
		return (
			'<div class="hint">Daily Faceoff · 3/3<br>' +
			c.lines.map(esc).join('<br>') +
			'</div><button class="btn" data-act="shareDaily">Share daily results</button>'
		);
	}
	if (!game.challenge || !Number.isFinite(score)) return '';
	const verdict = c
		? '<div class="hint">' +
			(score === c.target
				? 'Draw'
				: (game.lowerIsBetter ? score < c.target : score > c.target)
					? 'You won'
					: 'You lost') +
			' · ' +
			esc(c.name) +
			' scored ' +
			targetLabel(game.id, c.target) +
			'</div>'
		: '';
	return (
		verdict +
		'<button class="btn" data-act="beat">Challenge a friend · Beat my score</button>'
	);
}
