'use strict';

/* ── sound ───────────────────────────────────────────── */
let audio = null;

function unlockAudio() {
	if (!store.sound) return;
	try {
		audio ||= new (window.AudioContext || window.webkitAudioContext)();
		if (audio.state !== 'running') audio.resume().catch(() => {});
		return audio;
	} catch {
		/* Play continues on browsers without Web Audio. */
	}
}

const beep = (
	freq,
	ms = 90,
	{ type = 'sine', gain = 0.035, at = 0, endFreq = freq } = {},
) => {
	const context = unlockAudio();
	if (!context) return;

	const t = context.currentTime + at,
		end = t + ms / 1000,
		oscillator = context.createOscillator(),
		envelope = context.createGain();

	oscillator.type = type;
	oscillator.frequency.setValueAtTime(freq, t);
	if (endFreq !== freq)
		oscillator.frequency.exponentialRampToValueAtTime(endFreq, end);
	envelope.gain.setValueAtTime(0.0001, t);
	envelope.gain.exponentialRampToValueAtTime(
		gain,
		t + Math.min(0.008, ms / 4000),
	);
	envelope.gain.exponentialRampToValueAtTime(0.0001, end);
	oscillator.connect(envelope).connect(context.destination);
	oscillator.onended = () => {
		oscillator.disconnect();
		envelope.disconnect();
	};
	oscillator.start(t);
	oscillator.stop(end);
	return oscillator;
};

const sfx = {
	unlock: unlockAudio, // Resume inside the player's tap.
	tick: () => beep(480, 65),
	go: () => {
		beep(587, 100, { gain: 0.045 });
		beep(880, 150, { at: 0.07, gain: 0.045 });
	},
	lock: () => {
		beep(440, 95, { type: 'triangle', gain: 0.035 });
		beep(330, 125, { at: 0.045, gain: 0.03 });
	},
	key: () => beep(720, 45, { gain: 0.022 }),
	bad: () => beep(370, 170, { endFreq: 210, gain: 0.045 }),
	win: () =>
		[523, 659, 784, 1047].forEach((freq, index) =>
			beep(freq, 200, { at: index * 0.09, gain: 0.045 - index * 0.005 }),
		),
	boom: () => beep(220, 220, { endFreq: 110, type: 'triangle', gain: 0.045 }),
	stack: () => beep(310, 85, { endFreq: 245, type: 'triangle' }),
	putt: () => beep(720, 70, { endFreq: 560, type: 'triangle', gain: 0.03 }),
	correct: () => {
		beep(660, 80, { gain: 0.03 });
		beep(830, 100, { at: 0.04, gain: 0.025 });
	},
	step: () => beep(420, 55, { type: 'triangle', gain: 0.032 }),
	gate: () => beep(490, 125, { endFreq: 740, gain: 0.036 }),
};

// Mirrored games and countdowns run on the host; the guest still needs their sound cues.
Object.entries(sfx).forEach(([name, play]) => {
	if (name === 'unlock') return;
	sfx[name] = () => {
		play();
		if (net?.role === 'host' && !net.remote) net.send({ t: 'sound', name });
	};
});
