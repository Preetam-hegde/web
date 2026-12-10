"use strict";

/* The history page: when you trained, how each drill is moving, and every past session. */

const CALENDAR_WEEKS = 16;

const toDayKey = (time) => new Date(time).toDateString();
const formatDay = (time) =>
	new Date(time).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
	});

const buildTotals = (store) => {
	const { sessions } = store;
	const days = new Set(sessions.map((session) => toDayKey(session.at)));
	const seconds = sessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
	const kills = sessions.reduce((sum, s) => sum + (s.kills || 0), 0);
	const { streak } = getWarmupStreak(store);
	const figures = [
		["sessions", sessions.length],
		["days trained", days.size],
		["day streak", streak],
		["minutes", Math.round(seconds / 60)],
		["kills", kills],
	];
	return `<dl class="totals">${figures
		.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
		.join("")}</dl>`;
};

// One square per day, a column per week starting on Monday.
const buildCalendar = (sessions) => {
	const counts = new Map();
	sessions.forEach(({ at }) => {
		const key = toDayKey(at);
		counts.set(key, (counts.get(key) || 0) + 1);
	});
	const today = new Date();
	today.setHours(12, 0, 0, 0);
	const weekday = (today.getDay() + 6) % 7;
	const day = new Date(today);
	day.setDate(day.getDate() - weekday - (CALENDAR_WEEKS - 1) * 7);

	let cells = "";
	while (day <= today) {
		const count = counts.get(day.toDateString()) || 0;
		const label = `${formatDay(day)}: ${count} ${count === 1 ? "session" : "sessions"}`;
		cells += `<i data-level="${Math.min(count, 3)}" title="${label}"></i>`;
		day.setDate(day.getDate() + 1);
	}
	return `<div class="calendar" role="img" aria-label="Training days over the last ${CALENDAR_WEEKS} weeks">${cells}</div>`;
};

// A line with its high and low values and the first and last dates.
const drawChart = (points, { lowerIsBetter, format }) => {
	const values = points.map((point) => point.value);
	const low = Math.min(...values);
	const high = Math.max(...values);
	const best = lowerIsBetter ? low : high;
	const getX = (i) =>
		points.length === 1 ? 170 : 40 + (i / (points.length - 1)) * 270;
	const getY = (value) =>
		high === low ? 50 : 86 - ((value - low) / (high - low)) * 72;
	const line = points.map((p, i) => `${getX(i)},${getY(p.value)}`).join(" ");
	const dots = points
		.map(
			(p, i) =>
				`<circle class="${p.value === best ? "top" : ""}" cx="${getX(i)}" cy="${getY(p.value)}" r="3"><title>${formatDay(p.at)}: ${format(p.value)}</title></circle>`,
		)
		.join("");
	const labels =
		high === low
			? `<text x="34" y="54" text-anchor="end">${format(high)}</text>`
			: `<text x="34" y="18" text-anchor="end">${format(high)}</text>
				<text x="34" y="90" text-anchor="end">${format(low)}</text>`;
	return `<svg class="chart" viewBox="0 0 320 108" role="img" aria-label="Last ${points.length} results">
		<path d="M40 14H310M40 86H310"/>
		<polyline points="${line}"/>${dots}${labels}
		<text x="40" y="104">${formatDay(points[0].at)}</text>
		<text x="310" y="104" text-anchor="end">${formatDay(points.at(-1).at)}</text>
	</svg>`;
};

// Compares your first few results with your latest few.
const getTrendNote = (values, lowerIsBetter) => {
	if (values.length < 6) return `${values.length} runs so far.`;
	const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
	const first = mean(values.slice(0, 3));
	const last = mean(values.slice(-3));
	if (!first) return "";
	let change = Math.round(((last - first) / first) * 100);
	if (lowerIsBetter) change = -change;
	if (!change) return "Level with where you started.";
	return `${Math.abs(change)}% ${change > 0 ? "better" : "worse"} than your first runs.`;
};

const buildDrillCharts = (sessions) =>
	DRILLS.filter(
		(drill) =>
			ROUTINE_IDS.includes(drill.id) ||
			sessions.some((s) => s.results.some((r) => r.drill === drill.id)),
	)
		.map((drill) => {
			const points = sessions
				.flatMap((session) =>
					session.results
						.filter((result) => result.drill === drill.id)
						.map((result) => ({ at: session.at, value: result.value })),
				)
				.slice(-30);
			if (!points.length) {
				return `<section class="finding"><h3>${drill.name}</h3><p class="muted">Not played on this level.</p></section>`;
			}
			const values = points.map((point) => point.value);
			const best = drill.lowerIsBetter
				? Math.min(...values)
				: Math.max(...values);
			const format = (value) => formatValue(drill, value);
			return `<section class="finding">
			<h3>${drill.name}</h3>
			<p><span class="figure">${format(values.at(-1))} <small>${drill.unit}</small></span> latest, best ${format(best)}</p>
			${drawChart(points, { lowerIsBetter: drill.lowerIsBetter, format })}
			<p class="muted">${getTrendNote(values, drill.lowerIsBetter)}</p>
		</section>`;
		})
		.join("");

// Movement habits per session, from the sessions that still keep that data.
const buildHabitCharts = (sessions) => {
	const habits = [
		{
			name: "Flicks that overshoot",
			unit: "%",
			lowerIsBetter: true,
			read: ({ flicks }) =>
				flicks.length >= 5 ? summariseFlicks(flicks).over : null,
		},
		{
			name: "Shots on the head",
			unit: "%",
			read: ({ shots }) =>
				shots.length >= 10
					? share(
							shots.filter((shot) => shot[2] === SHOT_KINDS.head).length,
							shots.length,
						)
					: null,
		},
		{
			name: "Time to react",
			unit: " ms",
			lowerIsBetter: true,
			read: ({ flicks }) =>
				flicks.length >= 5 ? summariseFlicks(flicks).reaction : null,
		},
	];
	const cards = habits.map((habit) => {
		const points = sessions
			.filter((session) => session.aim)
			.map((session) => ({ at: session.at, value: habit.read(session.aim) }))
			.filter((point) => point.value !== null)
			.slice(-30);
		if (points.length < 2) return "";
		const format = (value) => `${Math.round(value)}${habit.unit}`;
		return `<section class="finding">
			<h3>${habit.name}</h3>
			<p><span class="figure">${format(points.at(-1).value)}</span> latest</p>
			${drawChart(points, { lowerIsBetter: habit.lowerIsBetter, format })}
		</section>`;
	});
	const html = cards.join("");
	return html
		? `<h2 class="section-title">How your habits are changing</h2><div class="findings">${html}</div>`
		: "";
};

const buildSessionEntry = (session) => {
	const kind =
		session.kind === "warmup"
			? `${ROUTINES[session.length].name} warm-up`
			: "Single drill";
	const rows = session.results
		.map((result) => {
			const drill = getDrill(result.drill);
			if (!drill) return "";
			const details = result.details ? result.details.join(", ") : "";
			return `<tr><th scope="row">${drill.name}</th><td>${formatScore(drill, result.value)}</td><td>${details}</td></tr>`;
		})
		.join("");
	const headline = session.results
		.map((result) => {
			const drill = getDrill(result.drill);
			return drill ? `${drill.name} ${formatValue(drill, result.value)}` : "";
		})
		.join(", ");
	const facts = [
		session.setup
			? `Sens ${session.setup.sens} at ${session.setup.dpi} DPI.`
			: "",
		session.kills
			? `${session.kills} kills, best streak ${session.bestStreak}.`
			: "",
	]
		.filter(Boolean)
		.join(" ");
	const spread =
		session.aim && session.aim.shots.length
			? `<div class="spread">${drawShots(session.aim.shots)}<p>${getShotNote(session.aim.shots)}</p></div>`
			: "";
	return `<details>
		<summary><strong>${formatDate(session.at)}</strong> <span>${kind}, ${LEVELS[session.difficulty].name}</span> <span class="muted">${headline}</span></summary>
		<div class="table-wrap"><table><tbody>${rows}</tbody></table></div>
		<p class="muted">${facts}</p>
		${spread}
	</details>`;
};

// Scores from the version before the warm-up rebuild, read-only.
const buildOldRuns = () => {
	const runs = readJson(LEGACY_KEY)?.runs;
	if (!Array.isArray(runs) || !runs.length) return "";
	const rows = runs
		.slice(0, 50)
		.map(
			(run) =>
				`<tr><td>${formatDate(run.timestamp)}</td><td>${String(run.mode).replace(/[^a-z]/gi, "")}</td><td>${Number(run.score) || 0}</td><td>${Number(run.accuracy) || 0}%</td><td>${Number(run.hits) || 0}</td></tr>`,
		)
		.join("");
	return `<details class="old-runs">
		<summary>Runs from the old version (${runs.length})</summary>
		<div class="table-wrap"><table>
			<thead><tr><th>When</th><th>Mode</th><th>Score</th><th>Accuracy</th><th>Hits</th></tr></thead>
			<tbody>${rows}</tbody>
		</table></div>
	</details>`;
};

// The whole history page, as HTML, with drill charts for one difficulty.
const buildHistory = (store, level) => {
	const { sessions } = store;
	if (!sessions.length) {
		return `<p class="lead">Run a warm-up and your progress shows up here.</p>
			<button class="primary" type="button" data-go="home">Go to the warm-up</button>
			${buildOldRuns()}`;
	}
	const onLevel = sessions.filter((session) => session.difficulty === level);
	const levels = Object.entries(LEVELS)
		.map(
			([id, { name }]) =>
				`<button type="button" data-history-level="${id}" aria-pressed="${id === level}">${name}</button>`,
		)
		.join("");
	return `${buildTotals(store)}
		${buildCalendar(sessions)}
		<h2 class="section-title">Progress by drill</h2>
		<div class="seg" role="group" aria-label="Difficulty shown">${levels}</div>
		<div class="findings">${buildDrillCharts(onLevel)}</div>
		${buildHabitCharts(sessions)}
		<h2 class="section-title">Past sessions</h2>
		<div class="log">${[...sessions].reverse().slice(0, 30).map(buildSessionEntry).join("")}</div>
		${buildOldRuns()}
		<button type="button" id="resetHistory">Delete history</button>`;
};
