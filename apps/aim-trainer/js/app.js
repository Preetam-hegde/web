"use strict";

/* Screens, settings and the warm-up session flow. */

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const ROUTINES = {
	quick: { name: "Quick", scale: 0.6 },
	standard: { name: "Standard", scale: 1 },
	full: { name: "Full", scale: 1.5 },
};
const CROSSHAIR_COLOURS = [
	"#00ff9d",
	"#00f0ff",
	"#ffffff",
	"#fff200",
	"#ff4dd2",
	"#ff2438",
];
const INTRO_SECONDS = 3;

const formatValue = (drill, value) =>
	drill.unit === "kills/min" ? value.toFixed(1) : String(Math.round(value));
// A value with its unit: "94% on target", "28.3 kills/min".
const formatScore = (drill, value) =>
	`${formatValue(drill, value)}${drill.unit.startsWith("%") ? "" : " "}${drill.unit}`;
const formatMinutes = (seconds) => `${Math.round(seconds / 60)} min`;
const formatDate = (time) =>
	new Date(time).toLocaleString(undefined, {
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit",
	});

// Positive means better than usual, whichever direction is better for the drill.
const getDelta = (drill, value, usual) => {
	if (usual === null || usual === 0) return null;
	const change = (value - usual) / usual;
	return drill.lowerIsBetter ? -change : change;
};

const getVerdict = (rows) => {
	const compared = rows.filter((row) => row.delta !== null);
	if (!compared.length) {
		return {
			title: "Baseline saved.",
			text: "Next time you’ll see how you compare with today.",
			retry: null,
		};
	}
	const cold = compared
		.filter((row) => row.delta < -0.05)
		.sort((a, b) => a.delta - b.delta);
	if (!cold.length) {
		return {
			title: "You’re warm. Go queue.",
			text: "Every drill is at or above your usual.",
			retry: null,
		};
	}
	if (cold.length === 1) {
		return {
			title: "Nearly there.",
			text: `${cold[0].drill.name} is under your usual.`,
			retry: cold[0].drill,
		};
	}
	return {
		title: "Still a bit cold.",
		text: `${cold.length} drills are under your usual. Start with ${cold[0].drill.name}.`,
		retry: cold[0].drill,
	};
};

class WarmupApp {
	constructor() {
		this.store = loadStore();
		this.sound = new SoundEngine();
		this.sound.setVolume(this.store.volume);
		this.session = null;
		this.input = { firing: false, left: false, right: false };
		this.lockedAt = 0;
		this.lastFrame = 0;

		try {
			this.range = new Range($("#stage"));
		} catch (error) {
			console.error("Could not start WebGL", error);
			this.range = null;
		}

		this.env = {
			range: this.range,
			sound: this.sound,
			input: this.input,
			level: LEVELS.normal,
			shoot: (options) => this.shoot(options),
			hit: (shot, result) => this.hit(shot, result),
			breakStreak: () => this.breakStreak(),
			hurt: () => this.hurt(),
			track: (bot) => this.recorder.track(bot),
			recordLag: (degrees) => this.recorder.addLag(degrees),
			say: (text, tone) => this.feedback.say(text, tone),
			showSpeed: (speed, isAccurate) => this.feedback.speed(speed, isAccurate),
		};
		this.feedback = new Feedback();
		this.effects = this.range ? new Effects(this.range) : null;
		this.recorder = new AimRecorder(this.range);

		this.bindNavigation();
		this.bindSettings();
		this.bindPlay();
		this.syncSettings();
		this.show("home");

		this.frame = this.frame.bind(this);
		requestAnimationFrame(this.frame);
	}

	/* ── Screens ───────────────────────────────────────────── */

	show(screen) {
		document.body.dataset.screen = screen;
		if (screen === "home") this.renderHome();
		if (screen === "history") this.renderHistory();
		if (screen === "analysis") this.renderAnalysis();
		window.scrollTo(0, 0);
	}

	getDuration(drill) {
		const length = this.session ? this.session.length : this.store.length;
		return Math.round(drill.seconds * ROUTINES[length].scale);
	}

	renderHome() {
		const routine = ROUTINE_IDS.map(getDrill);
		const total = routine.reduce(
			(sum, drill) => sum + this.getDuration(drill),
			0,
		);
		$("#routineSummary").textContent =
			`Five drills, about ${formatMinutes(total)}, then one Deathmatch in Valorant.`;

		const deathmatch = `
			<li class="in-game" style="flex-grow: 90">
				<div>
					<span class="seg-time">In Valorant</span>
					<strong>Deathmatch</strong>
					<span>Head level and stop to shoot. Practise, don’t chase the score.</span>
				</div>
			</li>`;
		$("#routine").innerHTML =
			routine.map((drill) => this.buildDrillButton(drill)).join("") +
			deathmatch;
		$("#extras").innerHTML = DRILLS.filter(
			(drill) => !ROUTINE_IDS.includes(drill.id),
		)
			.map((drill) => this.buildDrillButton(drill))
			.join("");

		const { streak, daysAgo } = getWarmupStreak(this.store);
		let note = "No warm-ups yet.";
		if (streak > 1) note = `Warmed up ${streak} days in a row.`;
		else if (daysAgo === 0) note = "Warmed up today.";
		else if (daysAgo === 1) note = "Last warm-up was yesterday.";
		else if (daysAgo !== null) note = `Last warm-up was ${daysAgo} days ago.`;
		$("#streak").textContent = note;

		const blocker = this.getBlocker();
		$("#blocker").textContent = blocker;
		$("#blocker").hidden = !blocker;
		$("#startWarmup").disabled = Boolean(blocker);
	}

	buildDrillButton(drill) {
		const usual = getUsualValue(this.store, drill.id, this.store.difficulty);
		const record =
			usual === null ? "Not played yet" : `Usual ${formatScore(drill, usual)}`;
		return `
			<li style="flex-grow: ${drill.seconds}">
				<button type="button" data-drill="${drill.id}">
					<span class="seg-time">${this.getDuration(drill)}s</span>
					<strong>${drill.name}</strong>
					<span>${drill.summary}</span>
					<span class="seg-usual">${record}</span>
				</button>
			</li>`;
	}

	getBlocker() {
		if (!this.range)
			return "The range needs WebGL, which this browser has turned off.";
		if (
			!document.body.requestPointerLock ||
			matchMedia("(pointer: coarse)").matches
		) {
			return "The range needs a mouse and keyboard. Open this page on your PC.";
		}
		return "";
	}

	renderResults(session, rows) {
		$("#finishInGame").hidden = session.kind !== "warmup";
		const stats = $("#resultStats");
		stats.hidden = !session.kills;
		stats.textContent = `${session.kills} kills. Best streak: ${session.bestStreak}.`;

		const { shots, flicks } = this.recorder.export();
		const summary = summariseFlicks(flicks);
		const note = [
			getShotNote(shots),
			summary.count
				? `Flicks: ${summary.over}% overshot, ${summary.under}% short.`
				: "",
		]
			.filter(Boolean)
			.join(" ");
		$("#resultAim").textContent = note;
		$("#resultAim").hidden = !note;
		$("#seeAnalysis").hidden = !note;

		const isWarmup = session.kind === "warmup";
		const verdict = isWarmup
			? getVerdict(rows)
			: {
					title: `${rows[0].drill.name} done.`,
					text: "",
					retry: rows[0].drill,
				};

		$("#verdict").textContent = verdict.title;
		$("#verdictText").textContent = verdict.text;
		$("#resultRows").innerHTML = rows
			.map(({ drill, value, details, delta, isBest }) => {
				let change = '<span class="delta">First run</span>';
				if (delta !== null) {
					const percent = Math.round(Math.abs(delta) * 100);
					const word = delta >= 0 ? "better" : "worse";
					const tone = delta >= -0.05 ? "good" : "cold";
					change = `<span class="delta ${tone}">${percent ? `${percent}% ${word}` : "Same"} than usual</span>`;
					if (!percent)
						change = '<span class="delta good">Same as usual</span>';
				}
				return `
					<li>
						<strong>${drill.name}${isBest ? ' <em class="best">New best</em>' : ""}</strong>
						<span class="figure">${formatValue(drill, value)} <small>${drill.unit}</small></span>
						${change}
						<p>${details.join(", ")}</p>
					</li>`;
			})
			.join("");

		const retry = $("#retryDrill");
		retry.hidden = !verdict.retry;
		if (verdict.retry) {
			retry.dataset.drill = verdict.retry.id;
			retry.textContent = `Run ${verdict.retry.name} again`;
		}

		const isWarm =
			isWarmup && !verdict.retry && rows.some((r) => r.delta !== null);
		if (isWarm || rows.some((row) => row.isBest)) this.sound.playFanfare();
	}

	renderAnalysis() {
		$("#report").innerHTML = buildReport(this.store);
	}

	renderHistory() {
		const level = this.historyLevel || this.store.difficulty;
		$("#historyBody").innerHTML = buildHistory(this.store, level);
	}

	/* ── Settings ──────────────────────────────────────────── */

	bindNavigation() {
		document.addEventListener("click", (event) => {
			const target = event.target.closest(
				"[data-go], [data-drill], [data-start], [data-apply-sens], [data-history-level], #resetHistory",
			);
			if (!target || target.disabled) return;
			if (target.id === "resetHistory") {
				this.deleteHistory();
			} else if (target.dataset.historyLevel) {
				this.historyLevel = target.dataset.historyLevel;
				this.renderHistory();
			} else if (target.dataset.applySens) {
				this.store.sens = Number(target.dataset.applySens);
				this.commit();
			} else if (target.dataset.go) this.show(target.dataset.go);
			else if (target.dataset.drill)
				this.startSession([target.dataset.drill], "drill");
			else this.startSession(ROUTINE_IDS, "warmup");
		});
	}

	deleteHistory() {
		if (!confirm("Delete all warm-up history? This cannot be undone.")) return;
		this.store.sessions = [];
		saveStore(this.store);
		this.renderHistory();
	}

	commit() {
		saveStore(this.store);
		this.syncSettings();
		if (document.body.dataset.screen === "home") this.renderHome();
		if (document.body.dataset.screen === "analysis") this.renderAnalysis();
	}

	bindSettings() {
		// Number fields keep whatever is being typed; only valid values are stored.
		$$("[data-number]").forEach((field) => {
			const key = field.dataset.number;
			field.addEventListener("input", () => {
				const value = parseFloat(field.value);
				if (!isInRange(key, value)) return;
				this.store[key] = value;
				if (key === "volume") this.sound.setVolume(value);
				this.commit();
			});
			field.addEventListener("change", () => {
				field.value = this.store[key];
				if (key === "volume") {
					this.sound.resume();
					this.sound.playHeadshot();
				}
			});
		});

		$$("[data-choice]").forEach((group) => {
			group.addEventListener("click", (event) => {
				const button = event.target.closest("button");
				if (!button) return;
				this.store[group.dataset.choice] = button.value;
				this.commit();
			});
		});

		$("#swatches").innerHTML = CROSSHAIR_COLOURS.map(
			(colour) =>
				`<button type="button" value="${colour}" style="--swatch: ${colour}" aria-label="${colour}"></button>`,
		).join("");
		$("#swatches").addEventListener("click", (event) => {
			const button = event.target.closest("button");
			if (!button) return;
			this.store.crosshair.color = button.value;
			this.commit();
		});

		$$("[data-crosshair]").forEach((field) => {
			field.addEventListener("input", () => {
				const key = field.dataset.crosshair;
				this.store.crosshair[key] =
					field.type === "checkbox" ? field.checked : Number(field.value);
				this.commit();
			});
		});

		$$("[data-toggle]").forEach((field) => {
			field.addEventListener("change", () => {
				this.store[field.dataset.toggle] = field.checked;
				this.commit();
			});
		});
	}

	syncSettings() {
		const { store } = this;
		$$("[data-number]").forEach((field) => {
			if (field !== document.activeElement)
				field.value = store[field.dataset.number];
		});
		$$("[data-choice]").forEach((group) => {
			const chosen = store[group.dataset.choice];
			group.querySelectorAll("button").forEach((button) => {
				button.setAttribute("aria-pressed", String(button.value === chosen));
			});
		});
		$$("#swatches button").forEach((button) => {
			button.setAttribute(
				"aria-pressed",
				String(button.value === store.crosshair.color),
			);
		});
		$$("[data-crosshair]").forEach((field) => {
			const value = store.crosshair[field.dataset.crosshair];
			if (field.type === "checkbox") field.checked = value;
			else field.value = value;
		});
		$$("[data-toggle]").forEach((field) => {
			field.checked = store[field.dataset.toggle];
		});

		const edpi = Math.round(store.sens * store.dpi);
		$$(".js-edpi").forEach((el) => (el.textContent = edpi));
		$$(".js-cm").forEach(
			(el) => (el.textContent = (getCmPer360(store) / store.trim).toFixed(1)),
		);
		$("#trimValue").textContent = `${store.trim.toFixed(2)}×`;

		$$(".crosshair").forEach((el) => this.drawCrosshair(el));
		if (this.range) this.range.setOutline(store.outline);
	}

	// Rebuilds the crosshair from scratch so repeated edits can't pile up pieces.
	drawCrosshair(el) {
		const { color, length, thickness, gap, dot, outline } =
			this.store.crosshair;
		const edge = outline ? "0 0 0 1px rgb(0 0 0 / 0.85)" : "none";
		const piece = (x, y, width, height) => {
			const part = document.createElement("i");
			part.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px;background:${color};box-shadow:${edge}`;
			return part;
		};
		const half = -thickness / 2;
		const parts = [
			piece(-gap - length, half, length, thickness),
			piece(gap, half, length, thickness),
			piece(half, -gap - length, thickness, length),
			piece(half, gap, thickness, length),
		];
		if (dot) parts.push(piece(half, half, thickness, thickness));
		el.replaceChildren(...parts);
	}

	/* ── Session flow ──────────────────────────────────────── */

	startSession(ids, kind) {
		if (this.getBlocker()) return;
		this.sound.resume();
		document.activeElement?.blur();

		this.session = {
			kind,
			ids,
			index: 0,
			results: [],
			difficulty: this.store.difficulty,
			length: this.store.length,
			paused: true,
			started: false,
			streak: 0,
			bestStreak: 0,
			kills: 0,
			lastNote: "",
			played: 0,
		};
		this.env.level = LEVELS[this.session.difficulty];
		this.effects.showTracers = this.store.tracers;
		this.recorder.reset();
		this.range.setOutline(this.store.outline);
		this.range.resize();
		this.show("play");
		this.prepareDrill();
		this.showOverlay("start");
		this.capture();
	}

	// Countdown screen for the drill at the current index.
	prepareDrill() {
		const session = this.session;
		const drill = getDrill(session.ids[session.index]);
		session.phase = "intro";
		// An extra second when there is a result to read.
		session.clock = INTRO_SECONDS + (session.lastNote ? 1 : 0);
		session.streak = 0;
		session.runner = null;
		this.input.firing = false;
		this.recorder.drop();
		this.effects.clear();
		this.feedback.clear();
		this.range.clear();
		this.range.resetView();

		$("#intro").hidden = false;
		$("#introName").textContent = drill.name;
		$("#introHint").textContent = drill.hint;
		$("#introCount").textContent = session.clock;
		$("#introLast").textContent = session.lastNote;
		$("#introLast").hidden = !session.lastNote;
		$("#hudTime").classList.remove("ending");
		$("#hudName").textContent = drill.name;
		$("#hudTime").textContent = this.getDuration(drill);
		$("#hudLive").textContent = "";
		$("#speed").hidden = true;

		$("#progress").innerHTML = session.ids
			.map((id, index) => {
				const item = getDrill(id);
				const state =
					index < session.index ? "done" : index === session.index ? "now" : "";
				return `<li class="${state}" style="flex-grow: ${item.seconds}"><i></i><span>${item.name}</span></li>`;
			})
			.join("");
	}

	startDrill() {
		const session = this.session;
		const drill = getDrill(session.ids[session.index]);
		session.phase = "run";
		session.clock = session.duration = this.getDuration(drill);
		$("#intro").hidden = true;
		$("#speed").hidden = !drill.strafes;
		session.runner = drill.create(this.env);
		this.sound.playGo();
	}

	endDrill() {
		const session = this.session;
		const id = session.ids[session.index];
		const { value, details } = session.runner.finish();
		session.lastNote = "";
		if (value !== null) {
			session.results.push({ drill: id, value, details });
			session.lastNote = this.describeResult(getDrill(id), value);
		}
		session.index += 1;
		if (session.index < session.ids.length) this.prepareDrill();
		else this.finishSession();
	}

	describeResult(drill, value) {
		const usual = getUsualValue(this.store, drill.id, this.session.difficulty);
		const delta = getDelta(drill, value, usual);
		let text = `${drill.name}: ${formatScore(drill, value)}`;
		if (delta !== null) {
			const percent = Math.round(Math.abs(delta) * 100);
			const word = delta >= 0 ? "better" : "worse";
			text += percent ? `, ${percent}% ${word} than usual` : ", same as usual";
		}
		return text;
	}

	finishSession() {
		const session = this.session;
		this.session = null;
		this.effects.clear();
		this.feedback.clear();
		this.range.clear();
		this.releaseCapture();
		$("#overlay").hidden = true;

		if (!session.results.length) {
			this.show("home");
			return;
		}

		// Compare before saving so today's run doesn't count towards "usual".
		const rows = session.results.map((result) => {
			const drill = getDrill(result.drill);
			const usual = getUsualValue(this.store, drill.id, session.difficulty);
			const past = getDrillValues(this.store, drill.id, session.difficulty);
			const isBest =
				past.length > 0 &&
				(drill.lowerIsBetter
					? result.value < Math.min(...past)
					: result.value > Math.max(...past));
			const delta = getDelta(drill, result.value, usual);
			return { ...result, drill, delta, isBest };
		});
		recordSession(this.store, {
			at: Date.now(),
			kind: session.kind,
			length: session.length,
			difficulty: session.difficulty,
			results: session.results,
			seconds: Math.round(session.played),
			kills: session.kills,
			bestStreak: session.bestStreak,
			setup: {
				sens: this.store.sens,
				dpi: this.store.dpi,
				trim: this.store.trim,
			},
			aim: this.recorder.export(),
		});
		this.renderResults(session, rows);
		this.show("results");
	}

	/* ── Mouse capture ─────────────────────────────────────── */

	async capture() {
		if (this.store.fullscreen && !document.fullscreenElement) {
			document.documentElement.requestFullscreen?.().catch(() => {});
		}
		if (document.pointerLockElement === document.body) return;

		try {
			// Raw input skips Windows mouse acceleration, which Valorant also ignores.
			await document.body.requestPointerLock({ unadjustedMovement: true });
			$("#rawNote").hidden = true;
		} catch (error) {
			if (error.name !== "NotSupportedError") {
				this.reportCaptureFailure();
				return;
			}
			$("#rawNote").hidden = false;
			try {
				await document.body.requestPointerLock();
			} catch {
				this.reportCaptureFailure();
			}
		}
	}

	reportCaptureFailure() {
		if (!this.session) return;
		// Chrome refuses for about a second after Esc, so a second click works.
		$("#overlayText").textContent =
			"The browser didn’t release the mouse to the game. Wait a second and click again.";
	}

	releaseCapture() {
		if (document.pointerLockElement) document.exitPointerLock();
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
	}

	showOverlay(mode) {
		const isStart = mode === "start";
		$("#overlay").hidden = false;
		$("#overlayTitle").textContent = isStart ? "Click to start" : "Paused";
		$("#overlayText").textContent = isStart
			? "Press Esc at any time to pause."
			: "Click anywhere to resume.";
		$("#resume").textContent = isStart ? "Start" : "Resume";
		$("#restartDrill").hidden = isStart;
		$("#skipDrill").hidden = isStart;
		$("#endSession").textContent = isStart ? "Back" : "End session";
	}

	handleLockChange() {
		const locked = document.pointerLockElement === document.body;
		const session = this.session;
		if (!session) {
			if (locked) document.exitPointerLock();
			return;
		}
		session.paused = !locked;
		this.input.firing = this.input.left = this.input.right = false;
		if (locked) {
			document.activeElement?.blur();
			session.started = true;
			this.lockedAt = performance.now();
			$("#overlay").hidden = true;
		} else {
			this.recorder.drop();
			this.showOverlay(session.started ? "paused" : "start");
		}
	}

	/* ── Play input ────────────────────────────────────────── */

	bindPlay() {
		document.addEventListener("pointerlockchange", () =>
			this.handleLockChange(),
		);
		document.addEventListener("pointerlockerror", () =>
			this.reportCaptureFailure(),
		);
		window.addEventListener("resize", () => this.range?.resize());
		window.addEventListener("blur", () => {
			this.input.firing = this.input.left = this.input.right = false;
		});

		$("#overlay").addEventListener("click", (event) => {
			const id = event.target.closest("button")?.id;
			if (id === "endSession") {
				this.finishSession();
			} else if (id === "restartDrill") {
				this.prepareDrill();
				this.capture();
			} else if (id === "skipDrill") {
				this.session.index += 1;
				this.session.lastNote = "";
				if (this.session.index >= this.session.ids.length) {
					this.finishSession();
					return;
				}
				this.prepareDrill();
				this.capture();
			} else {
				this.capture();
			}
		});

		document.addEventListener("mousemove", (event) => {
			if (!this.session || this.session.paused) return;
			// The first events after locking can report a large false jump.
			if (performance.now() - this.lockedAt < 60) return;
			this.range.look(
				event.movementX,
				event.movementY,
				getRadiansPerCount(this.store),
			);
			this.recorder.move();
		});

		document.addEventListener("mousedown", (event) => {
			const session = this.session;
			if (!session || session.paused || event.button !== 0) return;
			// Held fire carries over from the countdown, but nothing shoots until the drill runs.
			this.input.firing = true;
			if (session.phase === "run") session.runner.shoot();
		});
		document.addEventListener("mouseup", (event) => {
			if (event.button === 0) this.input.firing = false;
		});
		document.addEventListener("contextmenu", (event) => {
			if (this.session) event.preventDefault();
		});

		const setKey = (event, isDown) => {
			if (event.code === "KeyA") this.input.left = isDown;
			if (event.code === "KeyD") this.input.right = isDown;
		};
		document.addEventListener("keyup", (event) => setKey(event, false));
		document.addEventListener("keydown", (event) => {
			if (this.session) {
				setKey(event, true);
				// A focused overlay button keeps its normal keyboard behaviour.
				if (event.target.closest?.("button")) return;
				if (event.code === "Space") event.preventDefault();
				// R is only a shortcut while paused: players tap it mid-fight to reload.
				if (
					this.session.paused &&
					(event.code === "Space" || event.code === "Enter")
				) {
					event.preventDefault();
					this.capture();
				}
				return;
			}
			if (event.code === "Escape" && document.body.dataset.screen !== "home")
				this.show("home");
		});
	}

	/* ── Weapon ────────────────────────────────────────────── */

	// Fires one bullet and shows where it went. `quiet` skips the miss feedback.
	shoot({ spread = 0, ignoreBots = false, quiet = false, auto = false } = {}) {
		const shot = this.range.castShot({ spread, ignoreBots });
		this.effects.fire(shot.point);
		this.sound.playShot(auto);

		// Aimed single shots feed the analysis. Further off than 25° wasn't aimed at that bot.
		let target = null;
		if (!quiet && !auto) {
			target = shot.bot
				? this.range.getHeadOffset(shot.bot)
				: this.range.getNearestHead();
			if (target && target.error >= 25) target = null;
			if (target) this.recorder.addShot(target, shot.part);
			this.recorder.closeFlick();
		}
		if (shot.bot) return shot;

		if (shot.normal) this.effects.impact(shot.point, shot.normal);
		if (quiet || auto) return shot;
		this.sound.playMiss();
		this.breakStreak();
		if (target) {
			shot.miss = target;
			this.feedback.miss(target);
		}
		return shot;
	}

	hit(shot, { damage, isHead, killed, auto }) {
		this.effects.splash(shot, isHead);
		this.feedback.hit(isHead, killed);
		if (auto) return;

		this.feedback.damage(this.range.project(shot.point), damage, isHead);
		if (isHead) this.sound.playHeadshot();
		else this.sound.playBodyHit();
		if (!killed) return;

		const session = this.session;
		session.kills += 1;
		session.streak += 1;
		session.bestStreak = Math.max(session.bestStreak, session.streak);
		const ms = (this.range.time - shot.bot.born) * 1000;
		this.effects.death(shot.bot, isHead);
		this.sound.playKill(session.streak, isHead);
		this.feedback.kill({ streak: session.streak, isHead, ms });
	}

	// A bot got its shot off first.
	hurt() {
		this.sound.playHurt();
		this.feedback.hurt();
		this.breakStreak();
	}

	breakStreak() {
		if (this.session) this.session.streak = 0;
	}

	/* ── Loop ──────────────────────────────────────────────── */

	step(dt) {
		const session = this.session;
		const before = Math.ceil(session.clock);
		session.clock -= dt;
		this.range.time += dt;
		this.effects.update(dt);

		if (session.phase === "intro") {
			const left = Math.ceil(session.clock);
			if (session.clock <= 0) {
				this.startDrill();
			} else if (left !== before) {
				$("#introCount").textContent = left;
				this.sound.playCount();
			}
			return;
		}

		session.runner.update(dt);
		session.played += dt;
		const left = Math.max(0, Math.ceil(session.clock));
		if (left !== before && left > 0 && left <= 5) {
			this.sound.playWarning();
			$("#hudTime").classList.add("ending");
		}
		$("#hudTime").textContent = left;
		$("#hudLive").textContent = session.runner.live();
		const fill = $("#progress li.now i");
		if (fill)
			fill.style.transform = `scaleX(${1 - Math.max(0, session.clock) / session.duration})`;
		if (session.clock <= 0) this.endDrill();
	}

	frame(time) {
		requestAnimationFrame(this.frame);
		const dt = Math.min((time - (this.lastFrame || time)) / 1000, 0.05);
		this.lastFrame = time;
		if (!this.session) return;
		if (!this.session.paused) this.step(dt);
		if (this.session) this.range.render();
	}
}

window.reflex = new WarmupApp();
