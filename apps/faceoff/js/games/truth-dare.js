'use strict';

(() => {
	'use strict';

	/* Truth or Dare: the player picks a mood (Spicy and Extreme are 18+ and need both to agree), then Truth, Dare or a surprise spin. {w} becomes the partner's name. */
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
		spicy: {
			name: 'Spicy',
			icon: '🌶️',
			heat: 1,
			truth: [
				'What’s the most embarrassing thing you did to get my attention that actually worked?',
				'Which of my texts made you put your phone down and grin like an idiot?',
				'Be honest. When did you first zoom in on a photo of me?',
				'What’s my most attractive completely useless skill?',
				'If our chemistry had a warning label, what would it say?',
				'What do I do in public that makes it very hard for you to act normal?',
				'What’s a green flag of mine that you find weirdly hot?',
				'Which outfit of mine deserves its own fan account?',
				'What was the first thing you told your best friend about me? Give me the exact wording.',
				'If we matched tonight with no history, what opening line would get a reply?',
				'Where on your body do you most love to be kissed?',
				'What is something I wear that you want to take off me?',
				'What is the hottest memory you have of us?',
				'What turns you on faster than you would like to admit?',
				'Have you ever had a steamy dream about me? Tell it.',
				'What time of day are you most in the mood?',
				'What move of mine works on you every single time?',
				'Where is the boldest place you want to kiss me?',
				'What song would you put on to set the mood?',
				'What do you want more of when we are alone?',
				'What did you want to do the last time we had to behave in public?',
				'Which part of me do your eyes keep going back to?',
			],
			dare: [
				"Kiss {w}'s neck slowly for 20 seconds.",
				'Take off one item of clothing of your choice.',
				'Give {w} a back massage under their top for one minute.',
				"Whisper in {w}'s ear what you want to do later.",
				'Kiss {w} like it is the end of a film.',
				"Sit on {w}'s lap until your next turn.",
				'Give {w} your most seductive walk across the room.',
				'Let {w} kiss any spot above your waist.',
				"Bite {w}'s lower lip, very gently.",
				'Dance up close with {w} for one whole song.',
				"Trace a word on {w}'s back and have them guess it.",
				"Undo one button or zip of {w}'s, using your teeth if you can.",
			],
		},
		extreme: {
			name: 'Extreme',
			icon: '😈',
			heat: 2,
			truth: [
				'If I kissed you once and then waited, where would you want the next kiss?',
				'Which part of getting undressed together do you wish we’d slow down for?',
				'What would you love me to whisper when we’re close enough that only you can hear?',
				'What’s a spot I’ve kissed by accident that you’d like me to find on purpose?',
				'What’s the first sign you’re losing your train of thought when I touch you?',
				'If the lights went out mid-kiss, what would you want to feel next?',
				'When we’re in bed together, what makes you feel especially wanted?',
				'Which sound of mine would you recognise with your eyes closed?',
				'What’s a touch you love so much you’d let the whole song play before moving?',
				'If you could guide my hands for the first minute, where would you start?',
				'What’s something you find incredibly sensual that has nothing to do with taking clothes off?',
				'Which is more distracting — my lips at your ear or my fingers tracing your back?',
				'When do you most want me to take the lead, and when would you rather surprise me?',
				'What detail from a night together still comes back to you when you hear a certain song?',
				'What’s the most intimate thing I could say to you after we’ve made love?',
				'Finish this sentence out loud. “I almost asked you to stay the night when…”',
				'What’s the boldest thing you’ve wanted to whisper to me across a crowded room?',
				'Which five seconds of our last kiss would you put on repeat?',
				'What do you wish I’d do more often when you say “come closer”?',
				'If I gave you one minute to make me blush using only your voice, what’s your first line?',
				'What’s something you’d love to hear me ask for directly?',
				'Which version of me gets you in trouble fastest — dressed up, sleepy, or fresh out of the shower?',
				'What’s one fantasy that’s hotter in your imagination than it would be in real life?',
				'What’s the difference between a kiss that says “goodnight” and one that says “stay”?',
				'What’s a tiny change in my voice that tells you exactly what I’m thinking?',
				'What fantasy have you been too shy to tell me?',
				'What do you want me to do to you tonight?',
				'Do you prefer to take charge or give it up, and why?',
				'What is the wildest place you want to be intimate with me?',
				'What have I done in bed that you want again?',
				'What is one thing you are curious to try, even once?',
				'What word or phrase from me would undo you instantly?',
				'If tonight had no rules but ours, how would it start?',
				'What role play would you say yes to without thinking?',
				'What is your absolute weak spot that I have not found?',
				'What do you think about when you want me and I am away?',
				'What is a limit of yours that I should always respect?',
				'What is the filthiest thought you have had about me this week?',
				'Which night with me do you replay when you are alone?',
				'Where on your body do you want my mouth right now?',
				'What have you wanted to ask for in bed but never dared?',
				'How do you like it best: slow and deep, or fast and rough?',
				'What is the riskiest place you would actually go through with it?',
				'What sound or move of mine pushes you over the edge?',
				'Which fantasy would you act out tonight if I said yes?',
				'Do you like being watched while you undress?',
				'What do you want me to say to you in the heat of the moment?',
				'Which toy or prop are you most curious to use on each other?',
				'What is the longest you could be teased before begging?',
				'Would you rather be spanked or do the spanking, and how hard?',
				'What did I once do that you have been craving ever since?',
			],
			dare: [
				'Remove two items of clothing while {w} watches.',
				'Give {w} a lap dance for one song.',
				'Blindfold {w} and tease them for two minutes.',
				'Kiss {w} from the neck down to the stomach.',
				'Let {w} tie your wrists loosely with a scarf for the next two turns.',
				'Act out the first minute of your favourite fantasy with {w}.',
				'Use an ice cube on {w} wherever they allow.',
				'Show {w} exactly how you like to be touched.',
				'Do whatever {w} asks for one minute, within your limits.',
				'Command {w} for one minute. They may refuse anything.',
				'Undress {w} down to one layer without rushing.',
				'Pause the game for five minutes alone together, rules optional.',
				'Strip completely while {w} sits and watches.',
				'Undress {w} completely, one piece at a time.',
				'Kiss {w} everywhere except the spot they want most, for two minutes.',
				'Give {w} a naked or nearly naked full body massage for three minutes.',
				'Pin {w} down gently and kiss them until they ask for more.',
				'Let {w} choose any place on your body to kiss for one full minute.',
				'Touch yourself where you want {w} to touch you next.',
				"Moan {w}'s name the way you do when it is really good.",
				'Give {w} a playful spank, if they say yes, then kiss it better.',
				"Grind slowly on {w}'s lap for one song.",
				'Blindfold yourself and let {w} do as they like for two minutes.',
				'Take {w} into the shower or bedroom for three minutes.',
				'Tease {w} right to the edge, then stop and take your next turn.',
				'Tell {w} in explicit detail what happens when this game ends.',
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
			const shown = (k) => !MODES[k].heat || adultOn();
			$('#match').dataset.cat = 'couple';
			let approved = 0;
			const locked = (k) => (MODES[k].heat || 0) > approved;
			if (!shown(mode) || locked(mode)) mode = 'flirty';
			const choose = (k) => {
				mode = k;
				if (MODES[k].heat) {
					approved = MODES[k].heat;
					m.privateMatch ||= store.darkPrivate !== false;
				} else {
					approved = 0;
					store.todMode = k;
					save();
				}
				$('#match').dataset.cat = MODES[k].heat ? 'dark' : 'couple';
				pick();
			};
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
					.filter(([k]) => shown(k))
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
							const k = a.slice(5);
							sfx.tick();
							if (!locked(k)) return choose(k);
							heat.ask(cs, (h) => {
								focus(who);
								approved = h;
								if (h >= MODES[k].heat) choose(k);
								else choose(h ? 'spicy' : 'flirty');
							});
						} else if (a === 'spin') spin(0);
						else show(a, draw(a, mode, nameOf(1 - who)));
					},
				);
			}

			function spin(n) {
				if (n >= 12 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
				sfx.tick();
				screen(
					`<div class="lbl">${MODES[mode].icon} ${MODES[mode].name}</div><div class="res ${kind === 'dare' ? 'lose' : 'win'}">${kind.toUpperCase()}</div><div class="quote">${esc(text)}</div>`,
					`<div class="btns"><button class="btn" type="button" data-a="done">Done ✓</button><button class="btn ghost" type="button" data-a="skip">Skip</button></div>${swapped ? '' : '<button class="chipbtn" type="button" data-a="swap">Different one (once)</button>'}`,
					(a) => {
						if (a === 'skip') return heat.skip(cs);
						if (a === 'swap') {
							swapped = true;
							return show(kind, draw(kind, mode, nameOf(1 - who)));
						}
						const ok = a === 'done' ? 1 : 0;
						cs.forEach((x) => x.done(ok, ok ? 'Did it' : 'Skipped'));
					},
				);
				if (MODES[mode].heat && !m.pass)
					heat.offerPass(cs[1 - who], () => heat.skip(cs));
			}
			focus(who);
			pick();
		},
	});
})();
