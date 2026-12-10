"use strict";

/* Screen-space feedback over the range: hit markers, damage, misses and kills. */

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

class Feedback {
	constructor() {
		const get = (id) => document.getElementById(id);
		this.el = {
			say: get("say"),
			hit: get("hitmarker"),
			arrow: get("missArrow"),
			damage: get("damage"),
			edge: get("edge"),
			banner: get("banner"),
			bannerLabel: get("bannerLabel"),
			bannerTime: get("bannerTime"),
			pips: [...document.querySelectorAll("#bannerPips li")],
			live: get("hudLive"),
			speed: get("speed"),
		};
	}

	play(el, frames, duration) {
		el.getAnimations().forEach((animation) => animation.cancel());
		el.animate(frames, { duration, fill: "forwards" });
	}

	clear() {
		const { say, hit, arrow, damage, edge, banner } = this.el;
		[say, hit, arrow, edge, banner].forEach((el) =>
			el.getAnimations().forEach((animation) => animation.cancel()),
		);
		say.textContent = "";
		damage.replaceChildren();
	}

	say(text, tone = "") {
		const { say } = this.el;
		say.textContent = text;
		say.className = tone;
		this.play(
			say,
			[{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
			900,
		);
	}

	hit(isHead, killed) {
		const { hit } = this.el;
		hit.className = isHead ? "head" : "";
		const peak = killed ? 1.7 : 1;
		this.play(
			hit,
			[
				{ opacity: 1, scale: peak * 1.25 },
				{ opacity: 1, scale: peak, offset: 0.3 },
				{ opacity: 0, scale: peak },
			],
			killed ? 260 : 140,
		);
	}

	damage(screen, amount, isHead) {
		if (!screen.visible) return;
		const number = document.createElement("b");
		number.textContent = amount;
		number.className = isHead ? "head" : "";
		number.style.left = `${screen.x + 22 + Math.random() * 14}px`;
		number.style.top = `${screen.y - 26}px`;
		this.el.damage.appendChild(number);
		number.animate(
			[
				{ opacity: 1, translate: "0 0", scale: 1.4 },
				{ opacity: 1, translate: "0 -14px", scale: 1, offset: 0.3 },
				{ opacity: 0, translate: "0 -38px", scale: 1 },
			],
			{ duration: 650, fill: "forwards" },
		);
		setTimeout(() => number.remove(), 650);
	}

	// `target` is where the nearest head sat relative to the crosshair, in degrees.
	miss({ yaw, pitch, radius }) {
		const vertical = pitch > radius ? "low" : pitch < -radius ? "high" : "";
		const horizontal = yaw > radius ? "left" : yaw < -radius ? "right" : "";
		const where = [vertical, horizontal].filter(Boolean).join(" ") || "wide";
		this.say(`Missed ${where}, ${Math.hypot(yaw, pitch).toFixed(1)}°`, "miss");

		// The arrow points from the crosshair to where the head was.
		const angle = (Math.atan2(-pitch, yaw) * 180) / Math.PI;
		const at = (distance) => `rotate(${angle}deg) translateX(${distance}px)`;
		this.play(
			this.el.arrow,
			[
				{ opacity: 1, transform: at(24) },
				{ opacity: 1, transform: at(36), offset: 0.5 },
				{ opacity: 0, transform: at(40) },
			],
			450,
		);
	}

	kill({ streak, isHead, ms }) {
		const { banner, bannerLabel, bannerTime, pips, edge, live, say } = this.el;
		// A warning from the shot before would sit over the reward.
		say.getAnimations().forEach((animation) => animation.cancel());
		let label = isHead ? "Headshot" : "Kill";
		if (streak > 1) {
			label = ["Double", "Triple", "Quad"][streak - 2] || `${streak} in a row`;
		}
		banner.className = isHead ? "head" : "";
		bannerLabel.textContent = label;
		bannerTime.textContent = `${Math.round(ms)} ms`;
		pips.forEach((pip, i) => pip.classList.toggle("lit", i < streak));

		const grow = reducedMotion.matches ? 1 : 1.5;
		this.play(
			banner,
			[
				{ opacity: 0, scale: grow },
				{ opacity: 1, scale: 1, offset: 0.14 },
				{ opacity: 1, scale: 1, offset: 0.72 },
				{ opacity: 0, scale: 1 },
			],
			1100,
		);
		if (reducedMotion.matches) return;
		this.play(edge, [{ opacity: isHead ? 0.7 : 0.4 }, { opacity: 0 }], 300);
		this.play(live, [{ scale: 1.35 }, { scale: 1 }], 200);
	}

	// Red edges when a bot shoots you.
	hurt() {
		this.play(this.el.edge, [{ opacity: 1 }, { opacity: 0 }], 600);
	}

	speed(speed, isAccurate) {
		const el = this.el.speed;
		el.classList.toggle("accurate", isAccurate);
		el.firstElementChild.style.transform = `scaleX(${Math.min(1, speed)})`;
	}
}
