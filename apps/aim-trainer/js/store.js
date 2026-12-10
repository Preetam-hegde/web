"use strict";

/* Settings, history and Valorant sensitivity maths. */

const STORE_KEY = "reflex:v3";
const LEGACY_KEY = "reflex:v2";
const VALORANT_YAW = 0.07; // degrees turned per mouse count at sensitivity 1
const HISTORY_LIMIT = 120;

const SETTING_LIMITS = {
	sens: [0.01, 10],
	dpi: [100, 32000],
	trim: [0.5, 2],
	volume: [0, 1],
};

const getDefaultStore = () => ({
	sens: 0.4,
	dpi: 800,
	trim: 1,
	length: "standard",
	difficulty: "normal",
	outline: "red",
	crosshair: {
		color: "#00ff9d",
		length: 5,
		thickness: 2,
		gap: 3,
		dot: false,
		outline: true,
	},
	volume: 0.3,
	fullscreen: true,
	tracers: true,
	sessions: [],
});

const isInRange = (key, value) => {
	const [low, high] = SETTING_LIMITS[key];
	return Number.isFinite(value) && value >= low && value <= high;
};

const readJson = (key) => {
	try {
		return JSON.parse(localStorage.getItem(key));
	} catch {
		return null;
	}
};

// Carry sensitivity and volume over from the previous version. Its data stays untouched.
const migrateLegacyStore = (store) => {
	const old = readJson(LEGACY_KEY);
	if (!old) return store;
	if (old.profile === "valorant" && isInRange("sens", old.sens))
		store.sens = old.sens;
	if (isInRange("volume", old.volume))
		store.volume = old.soundEnabled === false ? 0 : old.volume;
	return store;
};

const loadStore = () => {
	const defaults = getDefaultStore();
	const saved = readJson(STORE_KEY);
	if (!saved) return migrateLegacyStore(defaults);

	const store = {
		...defaults,
		...saved,
		crosshair: { ...defaults.crosshair, ...saved.crosshair },
	};
	Object.keys(SETTING_LIMITS).forEach((key) => {
		if (!isInRange(key, store[key])) store[key] = defaults[key];
	});
	if (!Array.isArray(store.sessions)) store.sessions = [];
	return store;
};

const saveStore = (store) => {
	try {
		localStorage.setItem(STORE_KEY, JSON.stringify(store));
	} catch {
		/* Private mode or full storage: keep playing without saving. */
	}
};

const getRadiansPerCount = (store) =>
	(VALORANT_YAW * store.sens * store.trim * Math.PI) / 180;

const getCmPer360 = (store) =>
	(360 / (VALORANT_YAW * store.sens * store.dpi)) * 2.54;

const getDrillValues = (store, drillId, difficulty) =>
	store.sessions
		.filter((session) => session.difficulty === difficulty)
		.flatMap((session) => session.results)
		.filter((result) => result.drill === drillId)
		.map((result) => result.value);

// Average of the last five runs, or null before the first one.
const getUsualValue = (store, drillId, difficulty) => {
	const recent = getDrillValues(store, drillId, difficulty).slice(-5);
	if (!recent.length) return null;
	return recent.reduce((sum, value) => sum + value, 0) / recent.length;
};

const recordSession = (store, session) => {
	store.sessions.push(session);
	// Movement data is bulky, so only recent sessions keep it.
	store.sessions.slice(0, -40).forEach((old) => delete old.aim);
	if (store.sessions.length > HISTORY_LIMIT)
		store.sessions = store.sessions.slice(-HISTORY_LIMIT);
	saveStore(store);
};

const getDaysBetween = (from, to) => {
	const start = new Date(from).setHours(0, 0, 0, 0);
	const end = new Date(to).setHours(0, 0, 0, 0);
	return Math.round((end - start) / 86400000);
};

// Consecutive calendar days with a finished warm-up, counting back from the latest one.
const getWarmupStreak = (store, now = Date.now()) => {
	const days = store.sessions
		.filter((session) => session.kind === "warmup")
		.map((session) => session.at);
	if (!days.length) return { streak: 0, daysAgo: null };

	days.sort((a, b) => b - a);
	const daysAgo = getDaysBetween(days[0], now);
	let streak = 1;
	let previous = days[0];
	for (const day of days.slice(1)) {
		const gap = getDaysBetween(day, previous);
		if (gap > 1) break;
		if (gap === 1) streak += 1;
		previous = day;
	}
	return { streak: daysAgo > 1 ? 0 : streak, daysAgo };
};
