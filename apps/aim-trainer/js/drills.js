"use strict";

/*
 * The routine drills and the extras.
 * Each create(env) returns { update(dt), shoot(), live(), finish() }.
 * finish() returns { value, details }; value is null when the drill was never attempted.
 */

const LEVELS = {
	easy: {
		name: "Easy",
		head: 1.3,
		react: 1.4,
		walkSpeed: 1.6,
		botSpeed: 2.4,
		spread: 22,
	},
	normal: {
		name: "Normal",
		head: 1,
		react: 1,
		walkSpeed: 2.4,
		botSpeed: 3.6,
		spread: 30,
	},
	hard: {
		name: "Hard",
		head: 0.8,
		react: 0.75,
		walkSpeed: 3.2,
		botSpeed: 5,
		spread: 38,
	},
};

// Close to Valorant rifle movement, not an exact copy.
const STRAFE = {
	max: 5.4,
	accel: 40,
	friction: 28,
	counter: 75,
	accurate: 0.3,
};

const randomBetween = (low, high) => low + Math.random() * (high - low);
const pickSign = () => (Math.random() < 0.5 ? -1 : 1);
const toPercent = (part, whole) =>
	whole ? Math.round((part / whole) * 100) : 0;
const getPerMinute = (count, seconds) => (seconds ? (count / seconds) * 60 : 0);
const getMean = (list) =>
	list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0;

const getMedian = (list) => {
	if (!list.length) return null;
	const sorted = [...list].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? sorted[middle]
		: (sorted[middle - 1] + sorted[middle]) / 2;
};

const placeAt = (yawDegrees, distance) => {
	const yaw = (yawDegrees * Math.PI) / 180;
	return { x: Math.sin(yaw) * distance, z: -Math.cos(yaw) * distance };
};

const FIRE_INTERVAL = 1 / 9.75; // sustained fire, at the Vandal's rate

const makeTally = () => ({
	shots: 0,
	hits: 0,
	headshots: 0,
	kills: 0,
	misses: [],
});

// One bullet with Vandal-like damage. Returns true when it killed the bot.
const fireShot = (env, tally) => {
	tally.shots += 1;
	const shot = env.shoot();
	if (!shot.bot) {
		if (shot.miss) tally.misses.push(shot.miss);
		return false;
	}

	tally.hits += 1;
	const isHead = shot.part === "head";
	const damage = isHead ? 160 : 40;
	shot.bot.hp -= damage;
	if (isHead) tally.headshots += 1;
	const killed = shot.bot.hp <= 0;
	if (killed) tally.kills += 1;
	env.hit(shot, { damage, isHead, killed });
	return killed;
};

// Which way your misses tend to go, e.g. "misses lean low left".
const getMissLean = (misses) => {
	if (misses.length < 3) return [];
	const yaw = getMean(misses.map((miss) => miss.yaw));
	const pitch = getMean(misses.map((miss) => miss.pitch));
	const words = [
		pitch > 0.4 ? "low" : pitch < -0.4 ? "high" : "",
		yaw > 0.4 ? "left" : yaw < -0.4 ? "right" : "",
	].filter(Boolean);
	return words.length ? [`misses lean ${words.join(" ")}`] : [];
};

// A/D movement with counter-strafing. `speed` runs from 0 (still) to 1 (full run).
const makeStrafe = (env, limit) => {
	const { range, input } = env;
	let velocity = 0;
	const getSpeed = () => Math.abs(velocity) / STRAFE.max;

	return {
		getSpeed,
		isAccurate: () => getSpeed() <= STRAFE.accurate,
		update(dt) {
			const wish = Number(input.right) - Number(input.left);
			if (!wish) {
				velocity -=
					Math.sign(velocity) *
					Math.min(Math.abs(velocity), STRAFE.friction * dt);
			} else {
				const rate =
					velocity && Math.sign(velocity) !== wish
						? STRAFE.counter
						: STRAFE.accel;
				velocity = Math.max(
					-STRAFE.max,
					Math.min(STRAFE.max, velocity + wish * rate * dt),
				);
			}
			const position = range.camera.position;
			position.x += velocity * dt;
			if (Math.abs(position.x) > limit) {
				position.x = Math.sign(position.x) * limit;
				velocity = 0;
			}
			env.showSpeed(getSpeed(), getSpeed() <= STRAFE.accurate);
		},
	};
};

// A bullet fired on the move flies wide and cannot hit.
const fireWild = (env, reason) => {
	env.shoot({ spread: 3.5, ignoreBots: true, quiet: true });
	env.sound.playBlocked();
	env.say(reason, "bad");
};

const placementDrill = {
	id: "placement",
	name: "Head level",
	summary: "Click as they walk in",
	hint: "Keep the crosshair at head height and mostly still. Click as a head walks into it.",
	seconds: 60,
	unit: "% first-shot heads",
	create(env) {
		const { range, level } = env;
		const tally = makeTally();
		const heights = [];
		let walkers = 0;
		let clean = 0;
		let velocity = 0;
		let fired = false;
		let pause = 0;
		let bot = null;

		const spawn = () => {
			const side = pickSign();
			velocity = -side * level.walkSpeed;
			fired = false;
			bot = range.addBot({
				x: side * randomBetween(3.5, 5.5),
				z: -randomBetween(10, 16),
				headScale: level.head,
			});
		};
		const next = () => {
			walkers += 1;
			bot = null;
			pause = randomBetween(0.3, 0.8);
		};
		spawn();

		return {
			update(dt) {
				if (!bot) {
					pause -= dt;
					if (pause <= 0) spawn();
					return;
				}
				bot.group.position.x += velocity * dt;
				const x = bot.group.position.x;
				if (Math.abs(x) > 6 && Math.sign(x) === Math.sign(velocity)) {
					range.removeBot(bot);
					env.breakStreak();
					env.say("Walked past", "bad");
					next();
				}
			},
			shoot() {
				const head = range.getNearestHead();
				if (head && head.error < 25) heights.push(Math.abs(head.pitch));
				const isFirst = !fired;
				fired = true;
				if (!fireShot(env, tally)) return;
				// One shot only kills through the head.
				if (isFirst) clean += 1;
				next();
			},
			live: () => `${clean} of ${walkers} first shot`,
			finish: () => ({
				value: tally.shots && walkers ? (clean / walkers) * 100 : null,
				details: [
					`${clean} of ${walkers} dropped with the first shot`,
					`crosshair ${getMean(heights).toFixed(1)}° off head height`,
					...getMissLean(tally.misses),
				],
			}),
		};
	},
};

const flickDrill = {
	id: "flicks",
	name: "Flicks",
	summary: "Snap to heads",
	hint: "Accuracy first, speed second. One headshot kills; body shots take four.",
	seconds: 120,
	unit: "kills/min",
	create(env) {
		const { range, level } = env;
		const tally = makeTally();
		const killTimes = [];
		let elapsed = 0;
		let bornAt = 0;
		let yaw = 0;
		let bot = null;

		const spawn = () => {
			let next = yaw;
			while (Math.abs(next - yaw) < 10)
				next = randomBetween(-level.spread, level.spread);
			yaw = next;
			bot = range.addBot({
				...placeAt(yaw, randomBetween(9, 15)),
				headScale: level.head,
			});
			env.track(bot);
			bornAt = elapsed;
		};
		spawn();

		return {
			update(dt) {
				elapsed += dt;
			},
			shoot() {
				if (!fireShot(env, tally)) return;
				killTimes.push((elapsed - bornAt) * 1000);
				spawn();
			},
			live: () => `${tally.kills} kills`,
			finish() {
				const median = getMedian(killTimes);
				return {
					value: tally.shots ? getPerMinute(tally.kills, elapsed) : null,
					details: [
						`${toPercent(tally.hits, tally.shots)}% accuracy`,
						`${toPercent(tally.headshots, tally.hits)}% of hits on the head`,
						median === null ? "no kills" : `${Math.round(median)} ms to kill`,
						...getMissLean(tally.misses),
					],
				};
			},
		};
	},
};

const microDrill = {
	id: "micro",
	name: "Micro-adjust",
	summary: "Small corrections",
	hint: "The next head appears close by. Move small, then click. Don’t flick.",
	seconds: 60,
	unit: "kills/min",
	create(env) {
		const { range, level } = env;
		const tally = makeTally();
		let elapsed = 0;
		let yaw = 0;
		let bot = null;

		const spawn = () => {
			const step = randomBetween(2, 6) * pickSign();
			yaw = Math.abs(yaw + step) > 12 ? yaw - step : yaw + step;
			bot = range.addBot({
				...placeAt(yaw, 14),
				headScale: level.head,
				headOnly: true,
				headY: EYE_HEIGHT + randomBetween(-0.3, 0.3),
			});
			env.track(bot);
		};
		spawn();

		return {
			update(dt) {
				elapsed += dt;
			},
			shoot() {
				if (fireShot(env, tally)) spawn();
			},
			live: () => `${tally.kills} kills`,
			finish: () => ({
				value: tally.shots ? getPerMinute(tally.kills, elapsed) : null,
				details: [
					`${toPercent(tally.hits, tally.shots)}% accuracy`,
					...getMissLean(tally.misses),
				],
			}),
		};
	},
};

const strafeDrill = {
	id: "strafe",
	name: "Counter-strafe",
	summary: "Stop, then shoot",
	hint: "Strafe with A and D. Tap the opposite key to stop dead, then click.",
	seconds: 150,
	strafes: true,
	unit: "kills/min",
	create(env) {
		const { range } = env;
		const strafe = makeStrafe(env, 4);
		const tally = makeTally();
		let elapsed = 0;
		let hasStrafed = false;
		let movingShots = 0;
		let yaw = 0;
		let bot = null;

		const spawn = () => {
			let next = yaw;
			while (Math.abs(next - yaw) < 8) next = randomBetween(-18, 18);
			yaw = next;
			bot = range.addBot({
				...placeAt(yaw, randomBetween(12, 15)),
				headScale: env.level.head,
			});
		};
		spawn();

		return {
			update(dt) {
				elapsed += dt;
				strafe.update(dt);
				if (strafe.getSpeed() > 0.6) hasStrafed = true;
			},
			shoot() {
				if (!hasStrafed) {
					fireWild(env, "Strafe first");
					return;
				}
				if (!strafe.isAccurate()) {
					movingShots += 1;
					env.breakStreak();
					fireWild(env, "Still moving");
					return;
				}
				if (!fireShot(env, tally)) return;
				spawn();
				hasStrafed = false;
			},
			live: () => `${tally.kills} kills`,
			finish() {
				const total = tally.shots + movingShots;
				return {
					value: total ? getPerMinute(tally.kills, elapsed) : null,
					details: [
						`${toPercent(tally.shots, total)}% of shots fired while stopped`,
						`${toPercent(tally.hits, tally.shots)}% accuracy on those`,
						...getMissLean(tally.misses),
					],
				};
			},
		};
	},
};

/*
 * You are the one peeking. A bot waits behind a corner; once you can see it, it
 * can see you, and shoots after the level's reaction time unless you duck back.
 */
const clearDrill = {
	id: "clear",
	name: "Peek and clear",
	summary: "Strafe out, stop, shoot first",
	hint: "Strafe with A or D to peek past the wall. Stop and take the head before the bot shoots you.",
	seconds: 120,
	strafes: true,
	unit: "kills/min",
	create(env) {
		const { range, level } = env;
		const WALL_DEPTH = 4;
		const strafe = makeStrafe(env, 5);
		const tally = makeTally();
		const heights = [];
		const times = [];
		let elapsed = 0;
		let cleared = 0;
		let traded = 0;
		let movingShots = 0;
		let side = 1; // which way you step out
		let reveal = 0; // how far you have to move before the bot is visible
		let exposed = 0;
		let sightedAt = null;
		let pause = 0;
		let bot = null;

		// Builds the next corner around wherever you are standing.
		const build = () => {
			range.clear();
			const x = range.camera.position.x;
			side = x > 1 ? -1 : x < -1 ? 1 : pickSign();
			reveal = x + side * randomBetween(1.1, 2);
			const depth = randomBetween(10, 17);
			const botX = reveal + randomBetween(-2.5, 2.5);
			const edge = reveal + (botX - reveal) * (WALL_DEPTH / depth);
			range.addCover(edge - side * 7, -WALL_DEPTH, 14, 3.2);
			bot = range.addBot({ x: botX, z: -depth, headScale: level.head });
			exposed = 0;
			sightedAt = null;
		};
		const finishAngle = (delay) => {
			bot = null;
			pause = delay;
		};
		build();

		return {
			update(dt) {
				elapsed += dt;
				strafe.update(dt);
				if (!bot) {
					pause -= dt;
					if (pause <= 0) build();
					return;
				}
				if (side * (range.camera.position.x - reveal) <= 0) {
					exposed = 0; // ducked back behind the wall
					return;
				}
				if (sightedAt === null) {
					sightedAt = elapsed;
					range.camera.updateMatrixWorld();
					bot.group.updateMatrixWorld(true);
					heights.push(Math.abs(range.getHeadOffset(bot).pitch));
				}
				exposed += dt;
				if (exposed <= level.react) return;
				traded += 1;
				env.hurt();
				env.say("They shot you first", "bad");
				range.removeBot(bot);
				finishAngle(0.7);
			},
			shoot() {
				if (!bot) return;
				if (!strafe.isAccurate()) {
					movingShots += 1;
					env.breakStreak();
					fireWild(env, "Still moving");
					return;
				}
				if (!fireShot(env, tally)) return;
				cleared += 1;
				if (sightedAt !== null) times.push((elapsed - sightedAt) * 1000);
				finishAngle(0.5);
			},
			live: () => `${cleared} cleared, ${traded} lost`,
			finish() {
				const median = getMedian(times);
				return {
					value:
						tally.shots + movingShots || traded
							? getPerMinute(cleared, elapsed)
							: null,
					details: [
						`${cleared} of ${cleared + traded} angles cleared`,
						median === null
							? "no kills"
							: `${Math.round(median)} ms from sight to kill`,
						`crosshair ${getMean(heights).toFixed(1)}° off head height on sight`,
						`${movingShots} shots while moving`,
					],
				};
			},
		};
	},
};

const trackingDrill = {
	id: "tracking",
	name: "Tracking",
	summary: "Stay on a strafing bot",
	hint: "Hold left click and keep the crosshair on the bot’s head while it strafes.",
	seconds: 60,
	unit: "% on target",
	create(env) {
		const { range, level, input } = env;
		const bot = range.addBot({ x: 0, z: -11, headScale: level.head });
		let velocity = pickSign() * level.botSpeed;
		// How far the crosshair trails the bot in the direction it is moving.
		const noteLag = () => {
			const { yaw } = range.getHeadOffset(bot);
			if (Math.abs(yaw) < 6) env.recordLag(yaw * Math.sign(velocity));
		};
		let turnIn = randomBetween(0.35, 1.1);
		let tickIn = 0;
		let fireIn = 0;
		let lock = 0;
		let total = 0;
		let onBot = 0;
		let onHead = 0;
		let engaged = false;

		return {
			update(dt) {
				const x = bot.group.position.x;
				turnIn -= dt;
				if (Math.abs(x) > 6) velocity = -Math.sign(x) * level.botSpeed;
				else if (turnIn <= 0) velocity = -velocity;
				if (turnIn <= 0) turnIn = randomBetween(0.35, 1.1);
				bot.group.position.x += velocity * dt;

				total += dt;
				if (!input.firing) {
					lock = 0;
					fireIn = 0;
					return;
				}
				engaged = true;

				// Score is time on target. The bullets are what you see and hear.
				const aim = range.castShot();
				noteLag();
				if (aim.bot) {
					onBot += dt;
					if (aim.part === "head") onHead += dt;
					lock += dt;
					tickIn -= dt;
					if (tickIn <= 0) {
						env.sound.playTrackTick(lock);
						tickIn = 0.11;
					}
				} else {
					lock = 0;
				}

				fireIn -= dt;
				if (fireIn > 0) return;
				fireIn += FIRE_INTERVAL;
				const shot = env.shoot({ auto: true });
				if (!shot.bot) return;
				env.hit(shot, { isHead: shot.part === "head", auto: true });
			},
			shoot() {},
			live: () => `${toPercent(onBot, total)}% on target`,
			finish: () => ({
				value: engaged ? (onBot / total) * 100 : null,
				details: [`${toPercent(onHead, total)}% of the time on the head`],
			}),
		};
	},
};

const gridDrill = {
	id: "grid",
	name: "Gridshot",
	summary: "Three heads, go fast",
	hint: "Three heads are always up. Clear them quickly, one clean click each.",
	seconds: 60,
	unit: "kills/min",
	create(env) {
		const { range, level } = env;
		const tally = makeTally();
		let elapsed = 0;

		const spawn = () => {
			let yaw = 0;
			let height = EYE_HEIGHT;
			// Try a few spots and keep the first that isn't on top of another head.
			for (let attempt = 0; attempt < 12; attempt++) {
				yaw = randomBetween(-18, 18);
				height = EYE_HEIGHT + randomBetween(-0.4, 1.2);
				const spot = placeAt(yaw, 13);
				const isClear = range.bots.every(
					(other) =>
						Math.abs(other.group.position.x - spot.x) > 1.2 ||
						Math.abs(other.parts[0].position.y - height) > 0.7,
				);
				if (isClear) break;
			}
			range.addBot({
				...placeAt(yaw, 13),
				headScale: level.head,
				headOnly: true,
				headY: height,
			});
		};
		for (let i = 0; i < 3; i++) spawn();

		return {
			update(dt) {
				elapsed += dt;
			},
			shoot() {
				if (fireShot(env, tally)) spawn();
			},
			live: () => `${tally.kills} kills`,
			finish: () => ({
				value: tally.shots ? getPerMinute(tally.kills, elapsed) : null,
				details: [`${toPercent(tally.hits, tally.shots)}% accuracy`],
			}),
		};
	},
};

// The warm-up, in order. Everything else is an extra.
const ROUTINE_IDS = ["placement", "flicks", "micro", "strafe", "clear"];
const DRILLS = [
	placementDrill,
	flickDrill,
	microDrill,
	strafeDrill,
	clearDrill,
	trackingDrill,
	gridDrill,
];
const getDrill = (id) => DRILLS.find((drill) => drill.id === id);
