"use strict";

/* Procedural sound effects, no audio files. */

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
			this.master = this.ctx.createGain();
			this.master.gain.value = this.volume;
			this.master.connect(this.ctx.destination);

			const length = Math.round(this.ctx.sampleRate * 0.09);
			this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
			const data = this.noise.getChannelData(0);
			for (let i = 0; i < length; i++)
				data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
		}
		if (this.ctx.state === "suspended") this.ctx.resume();
	}

	setVolume(value) {
		this.volume = value;
		if (this.master) this.master.gain.value = value;
	}

	playTone(frequency, seconds, level, type = "sine", delay = 0) {
		if (!this.ctx || !this.volume) return;
		const start = this.ctx.currentTime + delay;
		const osc = this.ctx.createOscillator();
		const gain = this.ctx.createGain();
		osc.type = type;
		osc.frequency.value = frequency;
		gain.gain.setValueAtTime(level, start);
		gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
		osc.connect(gain).connect(this.master);
		osc.start(start);
		osc.stop(start + seconds);
	}

	playShot() {
		if (!this.ctx || !this.volume) return;
		const source = this.ctx.createBufferSource();
		const filter = this.ctx.createBiquadFilter();
		const gain = this.ctx.createGain();
		source.buffer = this.noise;
		filter.type = "lowpass";
		filter.frequency.value = 2200;
		gain.gain.value = 0.5;
		source.connect(filter).connect(gain).connect(this.master);
		source.start();
	}

	playBodyHit() {
		this.playTone(420, 0.07, 0.35, "triangle");
	}

	playHeadshot() {
		this.playTone(1760, 0.16, 0.35);
		this.playTone(2640, 0.12, 0.2, "sine", 0.02);
	}

	playTrackTick() {
		this.playTone(880, 0.04, 0.12);
	}

	playCount() {
		this.playTone(520, 0.09, 0.25, "square");
	}

	playGo() {
		this.playTone(1040, 0.2, 0.25, "square");
	}
}
