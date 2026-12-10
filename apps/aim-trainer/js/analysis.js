"use strict";

/* Studies how you aim: flick overshoot, shot spread and timing, and what they say about your sens. */

const PRO_SOURCE = "https://prosettings.net/guides/valorant-options/";
const FLICKS_NEEDED = 25;
const MIN_FLICK_DEGREES = 1.5;
const SHOT_KINDS = { miss: 0, body: 1, head: 2 };

const toDegrees = (radians) => (radians * 180) / Math.PI;
const round2 = (value) => Math.round(value * 100) / 100;
const average = (list) =>
	list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0;
const middle = (list) => {
	if (!list.length) return 0;
	const sorted = [...list].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
};
const share = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const getEdpi = ({ sens, dpi, trim = 1 }) => Math.round(sens * trim * dpi);

/*
 * Splits one flick into reaction, movement and confirmation, and measures where
 * the first fast movement stopped. A positive error means it went past the head.
 */
const analyseFlick = ({ start, yaw, pitch, path }, shotTime) => {
	const dx = yaw - start.yaw;
	const dy = pitch - start.pitch;
	const distance = Math.hypot(dx, dy);
	if (distance < MIN_FLICK_DEGREES) return null;

	// Progress toward the head in 10 ms steps.
	const STEP = 10;
	const series = [];
	let at = 0;
	for (let time = 0; time <= shotTime; time += STEP) {
		while (at + 1 < path.length && path[at + 1][0] <= time) at += 1;
		const [, viewYaw, viewPitch] = path[at];
		series.push(
			((viewYaw - start.yaw) * dx + (viewPitch - start.pitch) * dy) / distance,
		);
	}
	// The mouse may have moved after the last full step.
	const [, lastYaw, lastPitch] = path.at(-1);
	series.push(
		((lastYaw - start.yaw) * dx + (lastPitch - start.pitch) * dy) / distance,
	);

	const onset = series.findIndex((p) => p > Math.max(0.5, distance * 0.1));
	if (onset < 0) return null;
	let end = series.length - 1;
	let peak = 0;
	for (let i = onset; i < series.length; i++) {
		const speed = series[i] - series[Math.max(0, i - 3)];
		peak = Math.max(peak, speed);
		if (i > onset + 2 && speed < peak * 0.2) {
			end = i;
			break;
		}
	}
	return {
		distance,
		error: series[end] - distance,
		reaction: onset * STEP,
		move: (end - onset) * STEP,
		confirm: Math.max(0, shotTime - end * STEP),
		isLeft: dx > 0, // camera yaw grows to the left
	};
};

class AimRecorder {
	constructor(range) {
		this.range = range;
		this.reset();
	}

	reset() {
		this.target = null;
		this.shots = [];
		this.flicks = [];
		this.lags = [];
	}

	getView() {
		const { x, y } = this.range.camera.rotation;
		return { yaw: toDegrees(y), pitch: toDegrees(x) };
	}

	// A new target is up: follow the mouse from here to the first shot.
	track(bot) {
		bot.group.updateMatrixWorld(true);
		const head = bot.parts[0].getWorldPosition(new THREE.Vector3());
		const { camera } = this.range;
		const offset = head.sub(camera.position);
		const start = this.getView();
		this.target = {
			start,
			yaw: toDegrees(Math.atan2(-offset.x, -offset.z)),
			pitch: toDegrees(Math.atan2(offset.y, Math.hypot(offset.x, offset.z))),
			radius: toDegrees(
				Math.atan2(0.15 * bot.parts[0].scale.x, offset.length()),
			),
			bornAt: performance.now(),
			path: [[0, start.yaw, start.pitch]],
		};
	}

	move() {
		const { target } = this;
		if (!target || target.path.length > 2000) return;
		const { yaw, pitch } = this.getView();
		target.path.push([performance.now() - target.bornAt, yaw, pitch]);
	}

	// Pausing would spoil the timing, so forget the flick in progress.
	drop() {
		this.target = null;
	}

	closeFlick() {
		const { target } = this;
		this.target = null;
		if (!target) return;
		const flick = analyseFlick(target, performance.now() - target.bornAt);
		if (!flick || this.flicks.length >= 150) return;
		this.flicks.push([
			round2(flick.distance),
			round2(flick.error),
			round2(target.radius),
			Math.round(flick.reaction),
			Math.round(flick.move),
			Math.round(flick.confirm),
			flick.isLeft ? 1 : 0,
		]);
	}

	// `head` is where the head sat relative to the crosshair, so the shot is the reverse.
	addShot(head, part) {
		if (this.shots.length >= 150) return;
		this.shots.push([
			round2(-head.yaw / head.radius),
			round2(-head.pitch / head.radius),
			SHOT_KINDS[part || "miss"],
		]);
	}

	addLag(degrees) {
		this.lags.push(degrees);
	}

	export() {
		return {
			shots: this.shots,
			flicks: this.flicks,
			lag: this.lags.length ? round2(average(this.lags)) : null,
		};
	}
}

const summariseFlicks = (flicks) => {
	let over = 0;
	let under = 0;
	flicks.forEach(([distance, error, radius]) => {
		const slack = Math.max(radius, distance * 0.06);
		if (error > slack) over += 1;
		else if (error < -slack) under += 1;
	});
	const total = (flick) => flick[3] + flick[4] + flick[5];
	return {
		count: flicks.length,
		over: share(over, flicks.length),
		under: share(under, flicks.length),
		on: share(flicks.length - over - under, flicks.length),
		reaction: middle(flicks.map((f) => f[3])),
		move: middle(flicks.map((f) => f[4])),
		confirm: middle(flicks.map((f) => f[5])),
		left: middle(flicks.filter((f) => f[6]).map(total)),
		right: middle(flicks.filter((f) => !f[6]).map(total)),
		total: middle(flicks.map(total)),
	};
};

/*
 * A rule of thumb from your own flicks. Falling a little short is normal, so the
 * bar for calling a sens low is higher than for calling it high.
 */
const judgeSens = (summary, store) => {
	if (summary.count < FLICKS_NEEDED) {
		return {
			title: "Not enough flicks to judge your sens yet.",
			text: `${summary.count} of ${FLICKS_NEEDED} recorded at this sensitivity. Run Flicks once or twice.`,
			suggestion: null,
		};
	}
	const lean = summary.over - summary.under;
	const numbers = `You overshoot ${summary.over}% of flicks and fall short on ${summary.under}%.`;
	if (lean > 20) {
		const suggestion = Math.round(store.sens * 0.92 * 1000) / 1000;
		return {
			title: "Your sens looks a bit high.",
			text: `${numbers} Try ${suggestion} for a few days.`,
			suggestion,
		};
	}
	if (lean < -40) {
		const suggestion = Math.round(store.sens * 1.08 * 1000) / 1000;
		return {
			title: "Your sens may be a bit low.",
			text: `${numbers} Try ${suggestion} for a few days.`,
			suggestion,
		};
	}
	return {
		title: "Keep your current sens.",
		text: `${numbers} That balance is normal.`,
		suggestion: null,
	};
};

// Sessions with movement data, grouped by effective sensitivity.
const getAimSessions = (store) =>
	store.sessions.filter((session) => session.aim && session.setup);

const getShotNote = (shots) => {
	const near = shots.filter(([x, y]) => Math.hypot(x, y) < 8);
	if (near.length < 10) return "";
	const x = average(near.map((shot) => shot[0]));
	const y = average(near.map((shot) => shot[1]));
	const words = [
		y < -0.35 ? "low" : y > 0.35 ? "high" : "",
		x < -0.35 ? "left" : x > 0.35 ? "right" : "",
	].filter(Boolean);
	return words.length
		? `Your shots centre ${words.join(" and ")} of the head.`
		: "Your shots centre on the head.";
};

// The ring is the head. Anything outside it missed the head.
const drawShots = (shots) => {
	const clip = (value) => Math.max(-5.8, Math.min(5.8, value));
	const dots = shots
		.map(
			([x, y, kind]) =>
				`<circle class="shot-${kind}" cx="${clip(x)}" cy="${clip(-y)}" r="0.2"/>`,
		)
		.join("");
	return `<svg class="scatter" viewBox="-6 -6 12 12" role="img" aria-label="Where ${shots.length} shots landed around the head">
		<rect class="torso" x="-1.8" y="1.15" width="3.6" height="4.85"/>
		<path class="axis" d="M-6 0H6M0 -6V6"/>
		<circle class="skull" r="1"/>
		${dots}
	</svg>
	<p class="key"><span><i class="shot-2"></i>head</span><span><i class="shot-1"></i>body</span><span><i class="shot-0"></i>miss</span></p>`;
};

const drawSplit = (summary) => `
	<div class="split" role="img" aria-label="${summary.under}% short, ${summary.on}% on target, ${summary.over}% overshot">
		<i class="short" style="flex-grow: ${summary.under}"></i>
		<i class="on" style="flex-grow: ${summary.on}"></i>
		<i class="over" style="flex-grow: ${summary.over}"></i>
	</div>
	<p class="key">
		<span><i class="short"></i>short ${summary.under}%</span>
		<span><i class="on"></i>on the head ${summary.on}%</span>
		<span><i class="over"></i>overshot ${summary.over}%</span>
	</p>`;

const getTimingNote = ({ reaction, move, confirm }) => {
	if (confirm > 180) {
		return "Most to gain: you arrive, then wait before clicking.";
	}
	if (reaction > 280) {
		return "Most to gain: starting to move sooner after a target appears.";
	}
	if (move > 320) return "Most to gain: a faster first movement.";
	return "No single stage stands out.";
};

const buildBySens = (sessions) => {
	const groups = new Map();
	sessions.forEach((session) => {
		const edpi = getEdpi(session.setup);
		const group = groups.get(edpi) || { sens: session.setup.sens, flicks: [] };
		group.flicks.push(...session.aim.flicks);
		groups.set(edpi, group);
	});
	const rows = [...groups]
		.filter(([, group]) => group.flicks.length)
		.sort(([a], [b]) => a - b)
		.map(([edpi, group]) => {
			const s = summariseFlicks(group.flicks);
			return `<tr><td>${group.sens}</td><td>${edpi}</td><td>${s.count}</td><td>${s.over}%</td><td>${s.under}%</td><td>${s.total} ms</td></tr>`;
		});
	if (rows.length < 2) return "";
	return `<section class="finding wide">
		<h2>Your sensitivities compared</h2>
		<div class="table-wrap"><table>
			<thead><tr><th>Sens</th><th>eDPI</th><th>Flicks</th><th>Overshot</th><th>Short</th><th>Time to shot</th></tr></thead>
			<tbody>${rows.join("")}</tbody>
		</table></div>
	</section>`;
};

// The whole analysis page, as HTML.
const buildReport = (store) => {
	const sessions = getAimSessions(store);
	const edpi = getEdpi(store);
	// Only data from the sensitivity you use now counts toward the verdict.
	const current = sessions
		.filter((session) => getEdpi(session.setup) === edpi)
		.slice(-10);
	const shots = current.flatMap((session) => session.aim.shots).slice(-300);
	const summary = summariseFlicks(
		current.flatMap((session) => session.aim.flicks),
	);
	const verdict = judgeSens(summary, store);
	const lags = current
		.map((session) => session.aim.lag)
		.filter((lag) => lag !== null);

	const apply = verdict.suggestion
		? `<button type="button" data-apply-sens="${verdict.suggestion}">Use ${verdict.suggestion}</button>`
		: "";
	let html = `<section class="verdict">
		<h2>${verdict.title}</h2>
		<p class="lead">${verdict.text}</p>
		<div class="actions">
			<button class="primary" type="button" data-drill="flicks">Run Flicks</button>
			${apply}
		</div>
		<p class="muted">You play at ${edpi} eDPI, ${(getCmPer360(store) / store.trim).toFixed(1)} cm per turn. The pro median is 240 eDPI and the average 267 (<a href="${PRO_SOURCE}" rel="noopener" target="_blank">ProSettings.net</a>). The verdict is a rule of thumb from your own flicks, so change sens in small steps.</p>
	</section>`;

	html += '<div class="findings">';
	if (shots.length) {
		html += `<section class="finding"><h2>Where your shots land</h2>${drawShots(shots)}<p>${getShotNote(shots)}</p></section>`;
	}
	if (summary.count) {
		const gap = summary.left - summary.right;
		let sides = "Both sides are about even.";
		if (summary.left && summary.right && Math.abs(gap) > 40) {
			sides = `You are ${Math.abs(gap)} ms slower to targets on your ${gap > 0 ? "left" : "right"}.`;
		}
		html += `<section class="finding">
			<h2>How your flicks end</h2>
			${drawSplit(summary)}
			<h2>Where the time goes</h2>
			<dl class="timing">
				<div><dt>to react</dt><dd>${summary.reaction}<small> ms</small></dd></div>
				<div><dt>to move</dt><dd>${summary.move}<small> ms</small></dd></div>
				<div><dt>to click</dt><dd>${summary.confirm}<small> ms</small></dd></div>
			</dl>
			<p>${getTimingNote(summary)}</p>
			<p>${sides}</p>
		</section>`;
	}
	if (lags.length) {
		const lag = average(lags);
		let note = "You stay level with the strafing bot.";
		if (lag > 0.25) note = `You trail the strafing bot by ${lag.toFixed(1)}°.`;
		if (lag < -0.25) {
			note = `You run ahead of the strafing bot by ${Math.abs(lag).toFixed(1)}°.`;
		}
		html += `<section class="finding"><h2>Tracking</h2><p>${note}</p></section>`;
	}
	html += `${buildBySens(sessions)}</div>`;
	return html;
};
