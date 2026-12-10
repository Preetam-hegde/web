"use strict";

/* Procedural sound effects, no audio files. */

const KILL_NOTES = [523.25, 659.25, 783.99, 1046.5, 1318.5];

class SoundEngine {
	constructor() {
		this.ctx = null;
		this.master = null;
		this.noise = null;
		this.volume = 0.3;
	}

	// Must first run from a click or key press, or the browser keeps audio muted.
	resume() {
		if (!this.ctx) {
			const AudioCtx = window.AudioContext || window.webkitAudioContext;
			if (!AudioCtx) return;
			this.ctx = new AudioCtx();
			// The compressor keeps a shot, a headshot and a kill chime from clipping.
			const limiter = this.ctx.createDynamicsCompressor();
			limiter.connect(this.ctx.destination);
			this.master = this.ctx.createGain();
			this.master.gain.value = this.volume;
			this.master.connect(limiter);

			const length = Math.round(this.ctx.sampleRate * 0.4);
			this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
			const data = this.noise.getChannelData(0);
			for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
		}
		if (this.ctx.state === "suspended") this.ctx.resume();
	}

	setVolume(value) {
		this.volume = value;
		if (this.master) this.master.gain.value = value;
	}

	// Connects a source through a fading gain and plays it.
	fade(source, output, seconds, level, delay) {
		const start = this.ctx.currentTime + delay;
		const gain = this.ctx.createGain();
		gain.gain.setValueAtTime(level, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
		output.connect(gain).connect(this.master);
		source.start(start);
		source.stop(start + seconds);
	}

	tone(frequency, seconds, level, { type = "sine", delay = 0, to } = {}) {
		if (!this.ctx || !this.volume) return;
		const start = this.ctx.currentTime + delay;
		const osc = this.ctx.createOscillator();
		osc.type = type;
		osc.frequency.setValueAtTime(frequency, start);
		if (to) osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
		this.fade(osc, osc, seconds, level, delay);
	}

	hiss(seconds, level, type, frequency, delay = 0) {
		if (!this.ctx || !this.volume) return;
		const source = this.ctx.createBufferSource();
		const filter = this.ctx.createBiquadFilter();
		source.buffer = this.noise;
		filter.type = type;
		filter.frequency.value = frequency;
		source.connect(filter);
		this.fade(source, filter, seconds, level, delay);
	}

	// Crack, thump and a short tail. `isAuto` is the quieter sustained-fire version.
	playShot(isAuto = false) {
		const level = isAuto ? 0.55 : 1;
		const pitch = 0.94 + Math.random() * 0.12;
		this.hiss(0.05, 0.7 * level, "highpass", 1400 * pitch);
		this.hiss(0.2, 0.35 * level, "lowpass", 900 * pitch);
		this.tone(170 * pitch, 0.1, 0.8 * level, { to: 45 });
	}

	playMiss() {
		this.tone(1500 + Math.random() * 500, 0.14, 0.09, {
			delay: 0.05,
			to: 500,
		});
		this.hiss(0.04, 0.18, "bandpass", 2600, 0.04);
	}

	playBlocked() {
		this.tone(140, 0.1, 0.2, { type: "square" });
	}

	playHurt() {
		this.hiss(0.18, 0.5, "lowpass", 400);
		this.tone(180, 0.22, 0.5, { type: "sawtooth", to: 60 });
	}

	playBodyHit() {
		this.hiss(0.07, 0.4, "lowpass", 700);
		this.tone(300, 0.09, 0.45, { type: "triangle", to: 130 });
	}

	playHeadshot() {
		this.tone(2093, 0.2, 0.4);
		this.tone(3322, 0.14, 0.22);
		this.tone(4186, 0.04, 0.12, { type: "square" });
	}

	// The chime climbs with each kill in a row.
	playKill(streak, isHead) {
		const step = Math.min(streak, KILL_NOTES.length) - 1;
		const note = KILL_NOTES[step];
		this.tone(110, 0.18, 0.5, { to: 60 });
		this.tone(note, 0.16, 0.3, { type: "triangle", delay: 0.04 });
		this.tone(note * 1.5, 0.22, 0.25, { type: "triangle", delay: 0.11 });
		if (isHead) this.tone(note * 2, 0.25, 0.12, { delay: 0.17 });
		if (streak >= 5) this.tone(note * 3, 0.3, 0.1, { delay: 0.23 });
	}

	// Pitch rises the longer you stay locked on.
	playTrackTick(lockSeconds = 0) {
		this.tone(720 + Math.min(lockSeconds, 3) * 280, 0.05, 0.16);
	}

	playCount() {
		this.tone(520, 0.09, 0.25, { type: "square" });
	}

	playGo() {
		this.tone(1040, 0.2, 0.25, { type: "square" });
	}

	playWarning() {
		this.tone(760, 0.06, 0.14, { type: "square" });
	}

	playFanfare() {
		[0, 1, 2, 3].forEach((i) => {
			this.tone(KILL_NOTES[i], 0.35, 0.22, {
				type: "triangle",
				delay: 0.1 * i,
			});
		});
	}
}
