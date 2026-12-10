"use strict";

/*
 * The five warm-up drills, in routine order.
 * Each create(env) returns { update(dt), shoot(), live(), finish() }.
 * finish() returns { value, details }; value is null when the drill was never attempted.
 */

const LEVELS = {
	easy: { name: "Easy", head: 1.3, peekWindow: 1.1, botSpeed: 2.4, spread: 22 },
	normal: {
		name: "Normal",
		head: 1,
		peekWindow: 0.8,
		botSpeed: 3.6,
		spread: 30,
	},
	hard: { name: "Hard", head: 0.8, peekWindow: 0.6, botSpeed: 5, spread: 38 },
};

// Close to Valorant rifle movement, not an exact copy.
const STRAFE = {
	max: 5.4,
	accel: 40,
	friction: 28,
	counter: 75,
	accurate: 0.3,
	limit: 4,
};

const randomBetween = (low, high) => low + Math.random() * (high - low);
const pickSign = () => (Math.random() < 0.5 ? -1 : 1);
const toPercent = (part, whole) =>
	whole ? Math.round((part / whole) * 100) : 0;
const getPerMinute = (count, seconds) => (seconds ? (count / seconds) * 60 : 0);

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

const makeTally = () => ({ shots: 0, hits: 0, headshots: 0, kills: 0 });

// One bullet with Vandal-like damage. Returns true when it killed the bot.
const fireShot = (env, tally) => {
	tally.shots += 1;
	const hit = env.range.castShot();
	if (!hit) return false;

	tally.hits += 1;
	const isHead = hit.part === "head";
	hit.bot.hp -= isHead ? 160 : 40;
	if (isHead) {
		tally.headshots += 1;
		env.sound.playHeadshot();
	} else {
		env.sound.playBodyHit();
	}
	env.showHit(isHead);
	if (hit.bot.hp > 0) return false;

	tally.kills += 1;
	return true;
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
		let turnIn = randomBetween(0.35, 1.1);
		let tickIn = 0;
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
				if (!input.firing) return;
				engaged = true;
				const hit = range.castShot();
				if (!hit) return;
				onBot += dt;
				if (hit.part === "head") onHead += dt;
				tickIn -= dt;
				if (tickIn <= 0) {
					env.sound.playTrackTick();
					tickIn = 0.11;
				}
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

const flickDrill = {
	id: "flicks",
	name: "Flicks",
	summary: "Snap to heads",
	hint: "One headshot kills. Body shots take four, so aim high.",
	seconds: 75,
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
			bornAt = elapsed;
		};
		spawn();

		return {
			update(dt) {
				elapsed += dt;
			},
			shoot() {
				env.sound.playShot();
				if (!fireShot(env, tally)) return;
				killTimes.push((elapsed - bornAt) * 1000);
				range.removeBot(bot);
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
	seconds: 45,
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
		};
		spawn();

		return {
			update(dt) {
				elapsed += dt;
			},
			shoot() {
				env.sound.playShot();
				if (!fireShot(env, tally)) return;
				range.removeBot(bot);
				spawn();
			},
			live: () => `${tally.kills} kills`,
			finish: () => ({
				value: tally.shots ? getPerMinute(tally.kills, elapsed) : null,
				details: [`${toPercent(tally.hits, tally.shots)}% accuracy`],
			}),
		};
	},
};

const peekDrill = {
	id: "peek",
	name: "Hold the angle",
	summary: "React to a peek",
	hint: "Rest the crosshair on the wall’s edge at head height. Shoot when a bot peeks, not before.",
	seconds: 60,
	unit: "ms reaction",
	lowerIsBetter: true,
	create(env) {
		const { range, level } = env;
		const DEPTH = 13;
		const BOT_DEPTH = 13.9;
		const SLIDE = 0.12;
		const PEEKS_PER_SIDE = 5;
		const tally = makeTally();
		const reactions = [];
		const placements = [];
		let side = pickSign();
		let peeks = 0;
		let lost = 0;
		let early = 0;
		let phase = "hidden";
		let timer = 0;
		let reaction = 0;
		let hiddenX = 0;
		let shownX = 0;
		let bot = null;

		const buildAngle = () => {
			range.clear();
			const edge = randomBetween(-1.6, 1.6);
			range.addCover(edge - side * 3, -DEPTH, 6, 2.5);
			// Where the sightline past the edge crosses the bot's depth.
			const sightX = (edge * BOT_DEPTH) / DEPTH;
			hiddenX = sightX - side * 0.6;
			shownX = sightX + side * 0.65;
			bot = null;
		};

		const wait = () => {
			if (bot) range.removeBot(bot);
			bot = null;
			phase = "hidden";
			timer = randomBetween(0.9, 2.6);
		};

		const endPeek = () => {
			peeks += 1;
			if (peeks % PEEKS_PER_SIDE === 0) {
				side = -side;
				buildAngle();
				env.say(`Now hold the ${side > 0 ? "right" : "left"} edge`);
			}
			wait();
		};

		buildAngle();
		wait();

		return {
			update(dt) {
				timer -= dt;
				if (phase === "hidden") {
					if (timer > 0) return;
					bot = range.addBot({
						x: hiddenX,
						z: -BOT_DEPTH,
						headScale: level.head,
					});
					placements.push(range.getAimError(shownX, EYE_HEIGHT, -BOT_DEPTH));
					phase = "out";
					timer = SLIDE;
					reaction = 0;
					return;
				}

				reaction += dt;
				const progress = 1 - Math.max(0, timer) / SLIDE;
				if (phase === "out")
					bot.group.position.x = hiddenX + (shownX - hiddenX) * progress;
				if (phase === "back")
					bot.group.position.x = shownX + (hiddenX - shownX) * progress;
				if (timer > 0) return;

				if (phase === "out") {
					phase = "peek";
					timer = level.peekWindow;
				} else if (phase === "peek") {
					phase = "back";
					timer = SLIDE;
				} else {
					lost += 1;
					env.say("Too slow", "bad");
					endPeek();
				}
			},
			shoot() {
				env.sound.playShot();
				if (phase === "hidden") {
					early += 1;
					env.say("Too early", "bad");
					return;
				}
				if (!fireShot(env, tally)) return;
				reactions.push(reaction * 1000);
				env.say(`${Math.round(reaction * 1000)} ms`);
				endPeek();
			},
			live: () => `${reactions.length} of ${peeks} peeks won`,
			finish() {
				const median = getMedian(reactions);
				const placement = placements.length
					? placements.reduce((sum, value) => sum + value, 0) /
						placements.length
					: 0;
				return {
					value: median,
					details: [
						`${reactions.length} of ${peeks} peeks won`,
						`crosshair ${placement.toFixed(1)}° from the head on average`,
						`${early} early ${early === 1 ? "shot" : "shots"}`,
					],
				};
			},
		};
	},
};

const strafeDrill = {
	id: "strafe",
	name: "Counter-strafe",
	summary: "Stop, then shoot",
	hint: "Strafe with A and D. Tap the opposite key to stop dead, then click.",
	seconds: 60,
	unit: "kills/min",
	create(env) {
		const { range, input } = env;
		const tally = makeTally();
		let elapsed = 0;
		let velocity = 0;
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

		const accelerate = (dt) => {
			const wish = Number(input.right) - Number(input.left);
			if (!wish) {
				velocity -=
					Math.sign(velocity) *
					Math.min(Math.abs(velocity), STRAFE.friction * dt);
				return;
			}
			const rate =
				velocity && Math.sign(velocity) !== wish
					? STRAFE.counter
					: STRAFE.accel;
			velocity = Math.max(
				-STRAFE.max,
				Math.min(STRAFE.max, velocity + wish * rate * dt),
			);
		};

		return {
			update(dt) {
				elapsed += dt;
				accelerate(dt);
				const position = range.camera.position;
				position.x += velocity * dt;
				if (Math.abs(position.x) > STRAFE.limit) {
					position.x = Math.sign(position.x) * STRAFE.limit;
					velocity = 0;
				}
				const speed = Math.abs(velocity) / STRAFE.max;
				if (speed > 0.6) hasStrafed = true;
				env.showSpeed(speed, speed <= STRAFE.accurate);
			},
			shoot() {
				env.sound.playShot();
				if (!hasStrafed) {
					env.say("Strafe first", "bad");
					return;
				}
				if (Math.abs(velocity) / STRAFE.max > STRAFE.accurate) {
					movingShots += 1;
					env.say("Still moving", "bad");
					return;
				}
				if (!fireShot(env, tally)) return;
				range.removeBot(bot);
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
					],
				};
			},
		};
	},
};

const DRILLS = [trackingDrill, flickDrill, microDrill, peekDrill, strafeDrill];
const getDrill = (id) => DRILLS.find((drill) => drill.id === id);
