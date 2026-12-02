'use strict';

(() => {
	'use strict';

	/* Truth or Dare: the player picks a mood, then Truth, Dare or a surprise spin. {w} becomes the partner's name. */
	const MODES = {
		fun: {
			name: 'Fun',
			icon: '😂',
			truth: [
				'What would our reality show be called?',
				'Which film character am I most like?',
				'If we could teleport anywhere tonight, where would we go?',
				'What is the most embarrassing song you secretly love?',
				'What is the weirdest thing you have eaten and enjoyed?',
				'What is a small lie you tell all the time?',
				'Which app would you be most embarrassed to show your screen time for?',
				'What is the most childish thing you still do?',
				'What was your worst haircut, and who allowed it?',
				'Have you ever pretended to know a film you never watched?',
				'What is the silliest thing you have ever cried about?',
				'Which of my habits would you copy for a day?',
				'What is the last thing you searched that you would rather not explain?',
				'What nickname did you have that you hoped everyone would forget?',
				'Have you ever waved back at someone who was not waving at you?',
			],
			dare: [
				'Talk in rhymes until your next turn.',
				'Do your best impression of {w} waking up.',
				'Sing the last message you received like an opera.',
				'Dance with no music for 30 seconds.',
				'Let {w} pick a funny face and hold it for 20 seconds.',
				'Commentate on what {w} is doing like a cricket match.',
				'Walk across the room like you are on the moon.',
				"Say a tongue twister of {w}'s choice three times fast.",
				'Invent a new dance move and teach it to {w}.',
				'Act like a cat until {w} calls your name three times.',
				'Do your most dramatic death scene.',
				'Sell {w} the nearest object in 30 seconds.',
			],
		},
		romantic: {
			name: 'Romantic',
			icon: '💞',
			truth: [
				'What is a habit of mine that secretly makes you smile?',
				'What is one thing you have always wanted us to try?',
				'What do you think is my most underrated quality?',
				'What is the silliest thing you have done for love?',
				'What was your first impression of me?',
				'What is a small thing I do that you love?',
				'When did you first know you liked me?',
				'What is your favourite memory of us?',
				'Which song reminds you of us?',
				'What is your idea of a perfect lazy day with me?',
				'What do I do that makes you feel really cared for?',
				'What is your favourite photo of us, and why?',
				'What is the first thing you noticed about me?',
				'Which trip or outing with me was your favourite?',
				'What is the most romantic thing someone could do for you?',
				'What do you hope we are still doing in ten years?',
			],
			dare: [
				"Hold {w}'s hands and tell them why you chose them.",
				'Slow dance with {w} for one song.',
				'Recreate how you first said hello to {w}.',
				'Write {w} a three-line love note and read it aloud.',
				'Hug {w} for a full 30 seconds.',
				'Describe your dream date with {w} in detail.',
				'Give {w} a hand massage for one minute.',
				'Look {w} in the eyes and name three things you adore.',
				'Serenade {w} with any chorus.',
				'Plan a date for this week and put it in both calendars.',
				'Send {w} a sweet message right now.',
				'Feed {w} a bite of something tasty.',
			],
		},
		deep: {
			name: 'Deep',
			icon: '🌙',
			truth: [
				'What is the best compliment you have ever received?',
				'What is something you have never told me?',
				'What is something you are nervous about right now?',
				'Where do you see us in five years?',
				'What is a dream you have not told many people?',
				'What is one thing you would change about our routine?',
				'When did you last feel really proud of yourself?',
				'What is a belief you have changed your mind about?',
				'What do you need more of from me?',
				'What is the hardest lesson you have learned so far?',
				'What would you do if you knew you could not fail?',
				'Which childhood memory shaped you the most?',
				'When do you feel most like yourself?',
			],
			dare: [
				'Tell {w} about a moment they helped you without knowing it.',
				'Share one worry and let {w} just listen.',
				'Name one thing you want to get better at, and ask {w} to help.',
				'Tell {w} what you admired about them this week.',
				'Sit quietly facing {w} for one minute, phones down.',
				'Thank {w} for something you never thanked them for.',
				'Describe the future you want, in five sentences.',
				'Ask {w} how they are really doing, and listen without interrupting.',
				'Apologise for one small thing you have been meaning to.',
				'Share the photo that means the most to you and say why.',
			],
		},
		flirty: {
			name: 'Flirty',
			icon: '😘',
			truth: [
				'What is the most attractive thing about me?',
				'What outfit of mine do you like best?',
				'What is your favourite way to be kissed?',
				'When did you last get butterflies because of me?',
				'What is something I do that is accidentally very attractive?',
				'What was going through your head the first time we got close?',
				'What is your idea of the perfect goodnight?',
				'Which pet name do you secretly like?',
				'What do you notice first when I walk into a room?',
				'What is the smoothest line that would actually work on you?',
			],
			dare: [
				'Give {w} your best pick-up line with a straight face.',
				'Kiss {w} on the cheek in the most dramatic way possible.',
				"Whisper something sweet in {w}'s ear.",
				'Wink at {w} until they smile.',
				'Give {w} a shoulder massage for one minute.',
				'Hold eye contact with {w} and slowly lean in. Then boop their nose.',
				'Compliment {w} in your most charming voice.',
				'Let {w} choose where you kiss them: hand, cheek or forehead.',
				'Strike your most charming pose and ask {w} for a rating.',
				'Text {w} three emojis that say how you feel about them.',
			],
		},
		wild: {
			name: 'Wild',
			icon: '🔥',
			truth: [
				'What was your worst date ever (not with me)?',
				'What is the biggest rule you have broken?',
				'What is the most reckless thing you have ever done?',
				'Who was your most unexpected crush?',
				'What is the worst date you have ever been on?',
				'What secret talent or habit would shock your family?',
				'Have you ever blamed someone else for something you did?',
				'What is the pettiest reason you stopped liking someone?',
				'What would you do with one day where nothing counted?',
				'What is the most you have spent on something silly?',
				'What have you pretended to like just to impress someone?',
			],
			dare: [
				'Let {w} send one harmless emoji to anyone in your chats.',
				'Show {w} the last five photos in your gallery.',
				'Let {w} post-approve your next selfie face. Take it now.',
				'Eat or drink a strange but safe combination {w} chooses.',
				'Do 20 jumping jacks while singing.',
				'Let {w} change your ringtone for the day.',
				'Speak only in questions until your next turn.',
				'Show {w} your screen time report.',
				'Hold a wall sit while {w} asks you two quick questions.',
				'Let {w} read the last thing you typed into search.',
			],
		},
	};
	const seen = new Set(); // no repeats until a mood's deck runs out

	function draw(kind, mode, partner) {
		const mine = kind === 'truth' ? store.custom.truths : store.custom.dares;
		/* the classic loser dares also play in the Fun mood */
		const classic = kind === 'dare' && mode === 'fun' ? DARES : [];
		const pool = [...MODES[mode][kind], ...classic, ...mine];
		let left = pool.filter((t) => !seen.has(t));
		if (!left.length) {
			pool.forEach((t) => seen.delete(t));
			left = pool;
		}
		const text = choice(left);
		seen.add(text);
		return text.replaceAll('{w}', partner);
	}

	registerGame({
		id: 'roulette',
		name: 'Truth or Dare',
		icon: '🎡',
		group: 'couple',
		lowerIsBetter: false,
		duel: true,
		coop: true,
		blurb: 'Pick a mood, then truth or dare. One turn each, nobody loses.',
		config: (i) => ({ who: i % 2 }),
		intro: (c) =>
			`<b>${esc(nameOf(c.who))}</b> takes this turn<br><small>Pick a mood, then Truth, Dare or Surprise me. Your own truths and dares from the menu are in every mood.</small>`,
		verdict: (score) => (score ? ['win', 'Done ✓'] : ['tie', 'Skipped']),
		summary: (t, n) => ({
			title: `${t} of ${n} done`,
			sub: 'truths and dares completed',
		}),
		play(c0, c1) {
			const cs = [c0, c1];
			const { who } = c0.cfg;
			let mode = Object.hasOwn(MODES, store.todMode) ? store.todMode : 'fun';
			let swapped = false;

			/* Same screen on both halves; only the player whose turn it is gets controls. */
			function screen(html, controls, handler) {
				cs.forEach((c) => {
					const mine = c.p === who;
					c.stage.classList.add('scroll', 'tod');
					c.stage.innerHTML =
						html +
						(mine
							? controls
							: `<div class="hint">${esc(nameOf(who))}’s turn…</div>`);
					c.stage.onclick = mine
						? (e) => {
								const b = e.target.closest('button[data-a]');
								if (b) handler(b.dataset.a);
							}
						: null;
				});
			}

			function pick() {
				const chips = Object.entries(MODES)
					.map(
						([k, v]) =>
							`<button type="button" class="todmode" data-a="mode:${k}" aria-pressed="${k === mode}">${v.icon} ${v.name}</button>`,
					)
					.join('');
				screen(
					`<div class="lbl"><b>${esc(nameOf(who))}</b> · pick a mood</div>`,
					`<div class="todmodes" role="group" aria-label="Mood">${chips}</div><div class="btns"><button class="btn" type="button" data-a="truth">Truth</button><button class="btn" type="button" data-a="dare">Dare</button></div><button class="btn ghost" type="button" data-a="spin">Surprise me</button>`,
					(a) => {
						if (a.startsWith('mode:')) {
							mode = a.slice(5);
							store.todMode = mode;
							save();
							sfx.tick();
							pick();
						} else if (a === 'spin') spin(0);
						else show(a, draw(a, mode, nameOf(1 - who)));
					},
				);
			}

			function spin(n) {
				if (n >= 12) {
					const kind = Math.random() < 0.5 ? 'truth' : 'dare';
					return show(kind, draw(kind, mode, nameOf(1 - who)));
				}
				cs.forEach((c) => {
					c.stage.onclick = null;
					c.stage.innerHTML = `<div class="spin">${n % 2 ? 'DARE' : 'TRUTH'}</div>`;
				});
				sfx.tick();
				c0.after(80 + n * 14, () => spin(n + 1));
			}

			function show(kind, text) {
				sfx.win();
				screen(
					`<div class="lbl">${MODES[mode].icon} ${MODES[mode].name}</div><div class="res ${kind === 'dare' ? 'lose' : 'win'}">${kind.toUpperCase()}</div><div class="quote">${esc(text)}</div>`,
					`<div class="btns"><button class="btn" type="button" data-a="done">Done ✓</button><button class="btn ghost" type="button" data-a="skip">Skip</button></div>${swapped ? '' : '<button class="chipbtn" type="button" data-a="swap">Different one (once)</button>'}`,
					(a) => {
						if (a === 'swap') {
							swapped = true;
							return show(kind, draw(kind, mode, nameOf(1 - who)));
						}
						const ok = a === 'done' ? 1 : 0;
						cs.forEach((x) => x.done(ok, ok ? 'Did it' : 'Skipped'));
					},
				);
			}

			focus(who);
			pick();
		},
	});
})();
