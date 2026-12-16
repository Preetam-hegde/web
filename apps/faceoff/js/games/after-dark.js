'use strict';

(() => {
	'use strict';

	/* After Dark: 18+ couple games. Every match starts with heat.ask(), so both players choose Spicy or Extreme.
	   Index 0 of each deck is Spicy, index 1 is Extreme. {w} becomes the partner's name. */

	const decks = new Map(); // no repeats until a deck runs out
	function draw(key, list) {
		let left = decks.get(key);
		if (!left?.length) decks.set(key, (left = shuffle(list)));
		return left.pop();
	}

	/* Shared registration: config() forgets the level when a new match starts, play() asks for it once. */
	function darkGame(o) {
		let level = 0;
		registerGame({
			group: 'dark',
			lowerIsBetter: false,
			duel: true,
			quickNext: true,
			...o,
			config(i) {
				if (!i) level = 0;
				return { who: i % 2, round: i };
			},
			play(c0, c1) {
				const cs = [c0, c1];
				const go = () => o.round(cs, level, c0.cfg);
				const nextRung =
					o.id === 'heat-ladder' &&
					c0.cfg.round > 0 &&
					c0.cfg.round % 2 === 0 &&
					!c0.cfg.confirmed;
				if (level && !nextRung) return go();
				heat.ask(
					cs,
					(h) => {
						if (!h) return quit();
						level = h;
						c0.cfg.confirmed = true;
						go();
					},
					nextRung
						? 'Move to rung ' + (1 + c0.cfg.round / 2) + ' of 4?'
						: 'How hot?',
				);
			},
		});
	}

	/* Same screen on both halves; only the player whose turn it is gets the buttons. */
	function actor(cs, who, html, controls, handler) {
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
						if (b?.dataset.a === 'skip') return heat.skip(cs);
						if (b) handler(b.dataset.a);
					}
				: null;
			if (!mine && !m.pass && controls.includes('data-a="skip"'))
				heat.offerPass(c, () => heat.skip(cs));
		});
	}
	const finish = (cs, ok, label) => cs.forEach((c) => c.done(ok, label));
	const doneSkip = (extra = '') =>
		`<div class="btns"><button class="btn" type="button" data-a="done">Done ✓</button><button class="btn ghost" type="button" data-a="skip">Skip</button></div>${extra}`;
	const together = {
		coop: true,
		verdict: (score) => (score ? ['win', 'Done ✓'] : ['tie', 'Skipped']),
		summary: (t, n) => ({ title: `${t} of ${n} done`, sub: 'played together' }),
	};

	/* One secret pick each. then(picks) runs when both have answered. */
	function secret(cs, title, html, options, then, gate) {
		const picks = [null, null];
		turns(
			(p, next) => {
				const st = cs[p].stage;
				st.classList.add('scroll', 'tod');
				st.onclick = null;
				st.innerHTML = `<div class="gname">${title(p)}</div>${html(p)}<div class="choices darkpick">${options.map((t, i) => `<button class="choice" type="button" data-i="${i}">${esc(t)}</button>`).join('')}</div>`;
				heat.offerPass(cs[p], () => heat.skip(cs));
				$$('.choice', st).forEach((b) => {
					b.onclick = () => {
						if (picks[p] !== null) return;
						picks[p] = +b.dataset.i;
						sfx.lock();
						st.innerHTML = `<div class="res tie">Locked in ✓</div><div class="hint">Waiting for ${esc(nameOf(1 - p))}…</div>`;
						if (!m.pass) heat.offerPass(cs[p], () => heat.skip(cs));
						next();
					};
				});
			},
			() => then(picks),
			gate,
		);
	}

	/* ── Never Have I Ever ───────────────────────────────── */
	const NEVER = [
		[
			'posted a thirst trap for an audience of exactly one',
			'replayed a voice note because of the way they said my name',
			'typed “come over” and sent a meme instead',
			'checked who watched my story before checking my messages',
			'put one person on Close Friends and called it a strategy',
			'taken the long way home to stretch out a date',
			'pretended to know a song because my crush was singing it',
			'sent a screenshot to the exact person in the screenshot',
			'had a whole situationship with someone I barely spoke to',
			'said “just one episode” with zero interest in the plot',
			'written a love note and hidden it for someone to find',
			'planned a whole date around a song',
			'rehearsed a first kiss in my head',
			'sent a flirty photo I was nervous about',
			'made the first move on a kiss',
			'kissed someone in the rain',
			'had a dream about my partner that I kept to myself',
			'dressed up just to drive someone wild',
			'been caught kissing',
			'sent a flirty message to the wrong person',
			'faked being cold to get closer',
			'skinny-dipped, or badly wanted to',
			'given a massage that did not stay a massage',
			'flirted my way out of trouble',
			'kissed on a first date',
			'left a love bite and denied it',
			'stayed in bed all day with someone',
			'practised a seductive look in the mirror',
			'checked my partner out while they were not looking',
		],
		[
			'muted a call because one text from my partner wrecked my composure',
			'had to redo my lipstick before we even left home',
			'written a very bold message in Notes and chickened out',
			'put on a playlist with a very specific third song in mind',
			'lost my train of thought because I was watching someone’s lips',
			'sent “I’m being good” while actively planning otherwise',
			'asked my partner to say something again purely for the accent',
			'picked a fight with a shirt because it had too many buttons',
			'turned a goodnight kiss into a missed last train',
			'had a perfectly innocent phrase ruined forever by one night',
			'sent a message so bold I turned my phone face down',
			'had a fantasy about my partner during a boring meeting',
			'been intimate somewhere other than a bedroom',
			'worn something under my clothes as a secret surprise',
			'wanted to try a blindfold',
			'been interrupted at the worst possible moment',
			'had to stay very quiet so nobody would hear',
			'tried role play, or planned one in detail',
			'wanted my partner to take complete charge',
			'wanted to be completely in charge',
			'showered with someone and used all the hot water',
			'used food in a way the label did not suggest',
			'left a party early because we could not wait',
			'replayed one particular night in my head all day',
			'bought something for the bedroom and hid it',
			'had a fantasy I have never said out loud',
			'sent a nude, or very nearly pressed send',
			'been completely naked somewhere I should not have been',
			'had sex somewhere we could easily have been caught',
			'had a wild dream about my partner and woken up frustrated',
			'begged for more',
			'used a toy, or badly wanted to',
			'enjoyed a playful spanking more than I expected',
			'gone out with no underwear on',
			'started something in a car',
			'made so much noise that someone may have heard',
			'gone for another round before catching my breath',
			'teased someone under the table',
			'wanted to be tied up',
			'woken my partner up in the best possible way',
		],
	];

	darkGame({
		id: 'never-dark',
		name: 'Never Ever 18+',
		icon: '🙊',
		blurb: 'Confess in secret. See what you have both done.',
		coop: true,
		intro: () =>
			'Answer <b>I have</b> or <b>Never</b> in secret<br><small>Same answer and the pair scores a point.</small>',
		verdict: (score) =>
			score ? ['win', 'Same answer ✓'] : ['tie', 'Different answers'],
		summary: (t, n) => ({
			title: `${t} in common`,
			sub: `you shared ${t} of ${n} answers`,
		}),
		round(cs, level) {
			const item = draw(`never${level}`, NEVER[level - 1]);
			const options = ['I have', 'Never'];
			secret(
				cs,
				(p) => esc(nameOf(p)),
				() => `<div class="quote">Never have I ever ${esc(item)}</div>`,
				options,
				(picks) => {
					const same = picks[0] === picks[1] ? 1 : 0;
					cs.forEach((c) => c.done(same, options[picks[c.p]]));
				},
			);
		},
	});

	/* ── Would You Rather ────────────────────────────────── */
	const RATHER = [
		[
			['A flirty voice note', 'A risky text with zero context'],
			['Get caught staring', 'Catch me staring'],
			['Soft launch us', 'Let the group chat investigate'],
			['A kiss in the lift', 'A kiss at the front door'],
			['Steal my hoodie', 'Steal my side of the bed'],
			['Win a staring contest', 'Lose it on purpose for a kiss'],
			['A date planned by me', 'A date decided by coin flips'],
			['Flirt like strangers', 'Recreate our first awkward hello'],
			['My hand on your waist', 'My jacket on your shoulders'],
			['Know my first impression', 'Read my first unsent text'],
			['Recreate our first date', 'Plan a surprise getaway'],
			['Dance together in the kitchen', 'Share dessert under the stars'],
			['A long slow kiss', 'Lots of quick teasing ones'],
			['A neck kiss', 'A whisper in your ear'],
			['Give a massage', 'Get a massage'],
			['Candles and slow music', 'Sudden and spontaneous'],
			['Silk and lace', 'Just your partner’s shirt'],
			['A flirty text all day', 'One bold look across the room'],
			['Morning cuddles', 'Late night kisses'],
			['Shower together', 'Bath together'],
			['Be teased', 'Do the teasing'],
			['Kiss in the rain', 'Kiss in a lift'],
			['A slow dance in underwear', 'A pillow fight in underwear'],
			['Strawberries and cream', 'Melted chocolate'],
		],
		[
			['A kiss on the inside of your wrist', 'A kiss just below your ear'],
			['Slowly undo my buttons', 'Let me undo yours'],
			['A whispered invitation in bed', 'A handwritten one on your pillow'],
			['Bare skin against cool sheets', 'Warm hands on your back'],
			['Tell me where to kiss you', 'Show me with a kiss of your own'],
			['Whisper what you want', 'Let me guess in three tries'],
			['A slow dance in the kitchen', 'A long kiss against the fridge'],
			['Keep the lights low', 'Keep eye contact'],
			['A night in my favourite outfit', 'A night in just my shirt'],
			['Pick the first kiss spot', 'Pick where the last one lands'],
			['Trade a fantasy each', 'Build one together'],
			['Hear what I dreamed last night', 'Tell me what you imagined today'],
			['Take the lead until the song ends', 'Switch halfway through'],
			['One rule for tonight', 'One secret request each'],
			['A mirror and candlelight', 'A blindfold and our playlist'],
			['Be blindfolded', 'Hold the blindfold'],
			['Take charge all night', 'Be told exactly what to do'],
			['Slow for an hour', 'Urgent for ten minutes'],
			['Lights on', 'Lights off'],
			['Say your fantasy out loud', 'Act it out without words'],
			['Hands gently tied with a scarf', 'No hands allowed at all'],
			['Role play strangers at a bar', 'Role play a private massage'],
			['Kitchen counter', 'Sofa'],
			['An ice cube trail', 'Warm oil'],
			['Undress your partner', 'Watch your partner undress'],
			['A weekend without leaving the bedroom', 'A night in a fancy hotel'],
			['Be as quiet as possible', 'Hold nothing back'],
			['Tie your partner up', 'Be the one tied up'],
			['Spank', 'Be spanked'],
			['Sex in the shower', 'Sex on the floor'],
			['Wake up to teasing', 'Fall asleep exhausted'],
			['Dirty talk all the way', 'Only breathing and moans'],
			['Use a toy on your partner', 'Have it used on you'],
			['A risky quickie', 'Three slow hours at home'],
			['Completely naked all weekend', 'Tiny outfits all weekend'],
			['Be teased until you beg', 'Make your partner beg'],
			['Rough and wild', 'Slow and intense'],
			['Mirror in front of the bed', 'Total darkness'],
			['Round two straight away', 'Save it all for the morning'],
		],
	];

	darkGame({
		id: 'rather-dark',
		name: 'Would You Rather 18+',
		icon: '🍒',
		blurb: 'Pick your pleasure, then guess what your partner picked.',
		intro: () =>
			'Pick what <b>you</b> would rather, then guess <b>their</b> pick<br><small>One point for every correct guess.</small>',
		round(cs, level) {
			const options = draw(`rather${level}`, RATHER[level - 1]);
			secret(
				cs,
				() => 'Your pick',
				(p) =>
					`<div class="lbl"><b>${esc(nameOf(p))}</b>, you would rather…</div>`,
				options,
				(picked) =>
					secret(
						cs,
						() => 'Now guess',
						(p) =>
							`<div class="lbl">What would <b>${esc(nameOf(1 - p))}</b> rather?</div>`,
						options,
						(guessed) =>
							cs.forEach((c) => {
								const other = 1 - c.p;
								const ok = guessed[c.p] === picked[other];
								c.done(
									ok ? 1 : 0,
									`${ok ? '✓' : '✗'} ${esc(nameOf(other))} picked <b>${esc(options[picked[other]])}</b>`,
								);
							}),
						true,
					),
			);
		},
	});

	/* ── Yes, No, Maybe ──────────────────────────────────── */
	const IDEAS = [
		[
			'A fake first date where we both use ridiculous aliases',
			'Taking turns posing for an imaginary romance novel cover',
			'Each choosing a song that says what we’re too shy to say',
			'A slow dance for the entire length of one very dramatic song',
			'Ordering dessert and flirting like we just met',
			'Taking turns giving compliments that would make us blush in public',
			'Recreating our first kiss with the confidence we have now',
			'A date where we can only flirt in terrible pickup lines',
			'A two-person awards show for our most chaotic romantic moments',
			'Picking a secret signal that means “I want a kiss”',
			'A full body massage with oil',
			'Making out like teenagers on the sofa',
			'A shower for two',
			'A dress-up date night at home',
			'Feeding each other dessert, no hands',
			'A slow strip tease to one song',
			'Sleeping with nothing on tonight',
			'Flirty messages all day tomorrow',
			'A game of strip cards',
			'Kissing with an ice cube',
			'Body painting with something edible',
			'A candlelit bath together',
		],
		[
			'Trading one bold request each, then choosing a shared favourite',
			'A private dress code chosen by each other',
			'A slow kiss every time the chorus comes back',
			'A whispered confession with the lights off',
			'Taking turns directing a romantic scene, one line at a time',
			'Making a private menu of kisses, touches and hard limits',
			'Trying out a nickname we would never use in daylight',
			'A no-phones hotel date with a made-up backstory',
			'One song of anticipation before the first kiss',
			'A private encore of the best minute of our last date',
			'A blindfold and slow teasing',
			'Soft restraints with a scarf',
			'A role play with characters and names',
			'One of you in charge for the whole evening',
			'Warm oil, ice and a feather',
			'Somewhere in the home you have never tried',
			'Trading your most secret fantasies',
			'A hotel night as two strangers who just met',
			'A private lap dance',
			'Trying a new toy together',
			'A teasing game where nobody may rush',
			'Watching something steamy together',
			'A whole evening completely naked at home',
			'A playful spanking with a word that stops it',
			'Teasing to the edge again and again before the finish',
			'A quickie somewhere risky but private',
			'Using a toy on each other',
			'A mirror positioned so you can both watch',
			'One partner tied loosely and completely spoiled',
			'A night where only one of you is allowed to finish first',
			'Dirty talk with nothing held back',
			'Trying three new positions in one night',
			'Shower sex with the lights low',
			'A full day of teasing with no release until bedtime',
		],
	];
	const ANSWERS = ['Yes', 'Maybe', 'No'];

	darkGame({
		id: 'yes-maybe',
		name: 'Yes, No, Maybe',
		icon: '🤝',
		blurb: 'Answer in secret. Only shared interest is revealed.',
		coop: true,
		intro: () =>
			'An idea appears. Answer <b>Yes</b>, <b>Maybe</b> or <b>No</b> in secret<br><small>Only two yeses count. Maybe means talk first. A no is never pinned on anyone.</small>',
		verdict: (score) =>
			score ? ['win', 'You’re both open ✓'] : ['tie', 'Not this one'],
		summary: (t, n) => ({
			title: `${t} to try`,
			sub: `you were both open to ${t} of ${n} ideas`,
		}),
		round(cs, level) {
			const idea = draw(`idea${level}`, IDEAS[level - 1]);
			secret(
				cs,
				(p) => esc(nameOf(p)),
				() => `<div class="quote">${esc(idea)}</div>`,
				ANSWERS,
				(picks) => {
					const open = picks.every((i) => i === 0);
					const label = open
						? 'Two yeses'
						: picks.includes(2)
							? 'Moving on'
							: 'Talk about it';
					finish(cs, open ? 1 : 0, label);
				},
			);
		},
	});

	/* ── Love Dice ───────────────────────────────────────── */
	const DICE = [
		{
			do: ['Kiss', 'Massage', 'Nibble gently', 'Stroke', 'Breathe on', 'Trace'],
			where: [
				'the neck',
				'an ear',
				'the lower back',
				'the lips',
				'a thigh',
				'the shoulders',
			],
		},
		{
			do: [
				'Kiss slowly',
				'Lick',
				'Tease',
				'Suck gently',
				'Bite softly',
				'Ice and then kiss',
				'Oil and massage',
				'Stroke with your tongue',
			],
			where: [
				'the inner thigh',
				'the chest',
				'the stomach',
				'the hips',
				'the neck',
				'the backside',
				'anywhere below the waist',
				'a spot {w} chooses',
			],
		},
	];
	const TIMES = [
		'10 seconds',
		'20 seconds',
		'30 seconds',
		'45 seconds',
		'1 minute',
		'2 minutes',
	];

	darkGame({
		id: 'love-dice',
		name: 'Love Dice',
		icon: '🎲',
		blurb: 'Roll what to do, where, and for how long.',
		...together,
		intro: (c) =>
			`<b>${esc(nameOf(c.who))}</b> rolls and gives<br><small>Three dice: what, where and how long. One re-roll per turn.</small>`,
		round(cs, level, { who }) {
			const deck = DICE[level - 1];
			let rerolled = false;
			const ask = () =>
				actor(
					cs,
					who,
					`<div class="lbl">${heat.label(level)} · <b>${esc(nameOf(who))}</b> rolls</div>`,
					'<button class="btn" type="button" data-a="roll">Roll the dice</button>',
					roll,
				);
			function roll() {
				const where = draw('place' + level, deck.where).replace(
					'{w}',
					nameOf(1 - who),
				);
				sfx.tick();
				actor(
					cs,
					who,
					`<div class="res win">${esc(draw('action' + level, deck.do))}</div><div class="quote">${esc(where)} · ${draw('duration', TIMES)}</div>`,
					doneSkip(
						rerolled
							? ''
							: '<button class="chipbtn" type="button" data-a="again">Re-roll (once)</button>',
					),
					(a) => {
						if (a === 'again') {
							rerolled = true;
							return roll();
						}
						finish(
							cs,
							a === 'done' ? 1 : 0,
							a === 'done' ? 'Did it' : 'Skipped',
						);
					},
				);
			}
			focus(who);
			ask();
		},
	});

	/* ── Heat Ladder ─────────────────────────────────────── */
	const LADDER = [
		[
			[
				"Look into {w}'s eyes for 30 seconds without speaking.",
				'Tell {w} the first thing that attracted you.',
				"Kiss {w}'s hand like you mean it.",
				'Sit as close to {w} as you can until your next turn.',
				"Run your fingers slowly through {w}'s hair.",
			],
			[
				'Give {w} a slow kiss that lasts ten seconds.',
				"Whisper what you love about {w}'s body.",
				"Massage {w}'s neck and shoulders for a minute.",
				'Kiss a trail from {w}’s wrist to their elbow.',
				'Pull {w} in by the waist and slow dance.',
			],
			[
				"Kiss {w}'s neck until they sigh.",
				'Take off one item of {w}’s clothing, slowly.',
				'Sit on {w}’s lap and kiss them.',
				'Give {w} a back massage under their top.',
				'Show {w} exactly how you like to be kissed.',
			],
			[
				'Make out with {w} for two full minutes.',
				'Do a slow strip tease down to a layer you choose.',
				'Let {w} pick any spot for you to kiss.',
				'Describe what you want to happen after this game.',
				'Carry on from here however you both like.',
			],
		],
		[
			[
				'Tell {w} what you were thinking the last time you wanted them badly.',
				'Remove one item of your own clothing while holding eye contact.',
				'Bite your lip, lean in close, and stop just before the kiss.',
				'Trace your fingertips along any bare skin {w} offers.',
				'Whisper a plan for later in {w}’s ear.',
				'Tell {w} exactly which part of them you want first tonight.',
				'Kiss {w} deeply while your hands wander.',
				'Lose your top, or the equivalent, before your next turn.',
			],
			[
				'Blindfold {w} and kiss them in three surprise places.',
				"Kiss slowly down {w}'s neck to their chest.",
				'Straddle {w} and kiss them without using your hands.',
				'Swap one item of clothing for nothing at all.',
				'Let {w} guide your hands wherever they want for one minute.',
				'Press {w} against a wall and kiss them hard.',
				'Strip {w} to the waist using as little hand as possible.',
				"Slide your hand slowly up {w}'s thigh and stop just short.",
			],
			[
				'Give {w} a lap dance for one whole song.',
				'Run an ice cube over {w}, then warm the trail with your lips.',
				'Undress {w} down to their underwear, as slowly as you can.',
				'Tease {w} for two minutes. They may not touch you back.',
				'Act out the opening of your favourite fantasy.',
				'Both of you lose everything but one item.',
				"Kiss a path from {w}'s chest to their hips.",
				'Climb on top of {w} and move slowly for one minute.',
			],
			[
				'Obey {w} for the next five minutes, within what you both enjoy.',
				'Take complete charge of {w} for the next five minutes.',
				'Show {w} the thing that drives you wildest.',
				'Ask {w} for exactly what you want, in plain words.',
				'Put the phone down. You know what to do.',
				'Both get completely naked and keep going.',
				'Ask {w} what would feel good right now. Check in before continuing.',
				'Let {w} name the position, then take it from there.',
			],
		],
	];

	darkGame({
		id: 'heat-ladder',
		name: 'Heat Ladder',
		icon: '🌡️',
		blurb: 'Dares that climb from a long look to lights out.',
		...together,
		rounds: 8,
		intro: (c) =>
			`<b>${esc(nameOf(c.who))}</b> takes this step<br><small>Eight dares, four rungs, each hotter than the last. Skip anything.</small>`,
		round(cs, level, { who, round }) {
			const rung = Math.min(3, Math.floor(round / 2));
			const text = draw(`ladder${level}-${rung}`, LADDER[level - 1][rung]);
			focus(who);
			actor(
				cs,
				who,
				`<div class="lbl">${heat.label(level)} · rung <b>${rung + 1}</b> of 4</div><div class="quote">${esc(text.replaceAll('{w}', nameOf(1 - who)))}</div>`,
				doneSkip(),
				(a) =>
					finish(cs, a === 'done' ? 1 : 0, a === 'done' ? 'Did it' : 'Skipped'),
			);
		},
	});

	/* ── Strip Showdown ──────────────────────────────────── */
	const FORFEITS = [
		[
			'Take off one accessory or your socks.',
			'Give {w} a kiss wherever they point, above the shoulders.',
			'Take off one layer of your choice.',
			'Give {w} a one-minute foot massage.',
			'Strike a pose {w} chooses and hold it.',
			'Let {w} leave one kiss mark where it will not show.',
		],
		[
			'Take off one item of clothing. {w} chooses which.',
			'Take off one item of clothing using only one hand.',
			'Let {w} kiss you anywhere you are both happy with, for 30 seconds.',
			'Strip down one layer to music.',
			'Keep your hands behind your back while {w} teases you for a minute.',
			'Grant {w} one intimate wish right now.',
			'Take off two items of clothing, slowly.',
			'Take off whatever {w} points at.',
			'Lose your underwear but keep the rest on.',
			'Kneel and give {w} one minute of whatever they ask, within your limits.',
			'Lie back while {w} teases you for a full minute.',
			'Give {w} a naked lap dance for half a song.',
			'Take a playful spank from {w}, only if you say yes.',
			'Be blindfolded until the next roll.',
		],
	];

	darkGame({
		id: 'strip-dice',
		name: 'Strip Showdown',
		icon: '👙',
		blurb: 'Roll for the round, then pick a prompt or pass.',
		intro: () =>
			'Each of you rolls a die. <b>Lower roll chooses a prompt</b><br><small>The winner scores a point. Ties roll again.</small>',
		round(cs, level) {
			let a = 0,
				b = 0;
			while (a === b) {
				a = rint(1, 6);
				b = rint(1, 6);
			}
			const rolls = [a, b];
			function reveal() {
				const loser = rolls[0] < rolls[1] ? 0 : 1;
				const text = draw(`forfeit${level}`, FORFEITS[level - 1]).replaceAll(
					'{w}',
					nameOf(1 - loser),
				);
				sfx.tick();
				focus(loser);
				actor(
					cs,
					loser,
					`<div class="lbl">${esc(nameOf(0))} <b>${rolls[0]}</b> · ${esc(nameOf(1))} <b>${rolls[1]}</b></div><div class="res lose">${esc(nameOf(loser))} chooses</div><div class="quote">${esc(text)}</div>`,
					'<div class="btns"><button class="btn" type="button" data-a="done">Done ✓</button><button class="btn ghost" type="button" data-a="change">Different prompt</button><button class="btn ghost" type="button" data-a="skip">Skip</button></div>',
					(action) =>
						action === 'change'
							? reveal()
							: cs.forEach((c) =>
									c.done(c.p === loser ? 0 : 1, `Rolled ${rolls[c.p]}`),
								),
				);
			}
			turns(
				(p, next) => {
					const st = cs[p].stage;
					st.classList.add('scroll', 'tod');
					st.onclick = null;
					st.innerHTML = `<div class="lbl">${heat.label(level)} · <b>${esc(nameOf(p))}</b></div><button class="btn" type="button">Roll</button>`;
					const button = $('button', st);
					button.onclick = () => {
						button.disabled = true;
						sfx.lock();
						st.innerHTML = `<div class="res tie">You rolled ${rolls[p]}</div><div class="hint">Waiting for ${esc(nameOf(1 - p))}…</div>`;
						next();
					};
				},
				reveal,
				true,
			);
		},
	});

	// Themes change the conversation, while the shared gate controls intensity.
	const dates = {
		romantic: [
			'A candlelit dinner',
			'A slow dance',
			'A handwritten invitation',
			'A sunrise picnic',
			'A surprise bouquet',
			'A rooftop dessert',
			'A favourite love song',
			'A night under the stars',
		],
		playful: [
			'A karaoke duet',
			'A pillow fort',
			'A silly photo booth',
			'A kitchen dance battle',
			'A dessert taste test',
			'A surprise costume',
			'A blanket picnic',
			'A treasure hunt',
		],
		adventure: [
			'A midnight drive',
			'A mystery destination',
			'A dance lesson',
			'A sunrise hike',
			'A weekend train trip',
			'A new cuisine',
			'A night market',
			'A last-minute getaway',
		],
		deep: [
			'A phone-free evening',
			'A letter to our future selves',
			'A walk through old memories',
			'A shared bucket list',
			'An honest check-in',
			'A childhood photo swap',
			'A gratitude ritual',
			'A quiet morning together',
		],
	};
	function moodKey() {
		return Object.hasOwn(dates, store.darkMood) ? store.darkMood : 'romantic';
	}
	function dateDeck() {
		return dates[moodKey()];
	}
	function dateOptions(count) {
		return shuffle(dateDeck()).slice(0, count);
	}

	darkGame({
		id: 'wishlist',
		name: 'Secret Wishlist',
		icon: '💌',
		...together,
		blurb: 'Choose a date in secret. Reveal only a shared favourite.',
		intro: () => 'Pick one plan each. Only a match is revealed.',
		verdict: (score) =>
			score ? ['win', 'A shared favourite'] : ['tie', 'Different picks'],
		summary: (t) => ({
			title: t + ' shared picks',
			sub: 'Keep the ideas you both liked',
		}),
		round(cs, level) {
			const plans = dateOptions(3);
			secret(
				cs,
				() =>
					level === 2 ? 'A surprise night together' : 'Plan our next date',
				() => '',
				plans,
				([a, b]) => {
					finish(
						cs,
						Number(a === b),
						a === b ? esc(plans[a]) : 'Different picks',
					);
				},
			);
		},
	});

	darkGame({
		id: 'know-you',
		name: 'How Well Do You Know Me?',
		icon: '💭',
		...together,
		verdict: (hit) =>
			hit ? ['win', 'You guessed it'] : ['tie', 'Different picks'],
		summary: (t, n) => ({
			title: t + ' of ' + n + ' predictions',
			sub: 'Guessed together',
		}),
		blurb: 'One player picks a favourite. The other predicts it.',
		intro: ({ who }) =>
			esc(nameOf(who)) +
			' chooses. Share a point for each correct prediction. Switch roles next round.',
		round(cs, level, { who }) {
			const options = dateOptions(3);
			secret(
				cs,
				(p) => (p === who ? 'Your pick' : 'Predict their pick'),
				() =>
					'<div class="lbl">' +
					(level === 2
						? 'Which would make a memorable anniversary?'
						: 'Which sounds best tonight?') +
					'</div>',
				options,
				(picks) => {
					const hit = picks[0] === picks[1];
					cs.forEach((c) =>
						c.done(
							Number(hit),
							esc(options[picks[c.p]]) +
								(c.p === who
									? ' · favourite'
									: hit
										? ' · correct'
										: ' · guess'),
						),
					);
				},
			);
		},
	});

	darkGame({
		id: 'two-truths',
		name: 'Two Truths and a Lie',
		icon: '🎭',
		blurb: 'Tell three stories out loud. Can your partner spot the lie?',
		intro: ({ who }) =>
			esc(nameOf(who)) +
			' tells three numbered stories, one invented. Guess right to score, otherwise the storyteller scores.',
		round(cs, level, { who }) {
			const topic = draw('stories' + level + moodKey(), [
				{
					romantic: 'a love letter',
					playful: 'a joke that went wrong',
					adventure: 'a trip with no plan',
					deep: 'a turning point',
				}[moodKey()],
				{
					romantic: 'a first date',
					playful: 'a harmless prank',
					adventure: 'an unexpected detour',
					deep: 'a fear you overcame',
				}[moodKey()],
				...(level === 2
					? [
							'a secret crush',
							'a romantic surprise',
							'an unforgettable date',
							'a wish you kept quiet',
						]
					: [
							'a first impression',
							'a funny mix-up',
							'a childhood adventure',
							'a dream holiday',
						]),
			]);
			secret(
				cs,
				(p) => (p === who ? 'Which was your lie?' : 'Spot the lie'),
				() =>
					`<div class="quote">${esc(nameOf(who))}, tell three stories about ${topic}.</div>`,
				['Story 1', 'Story 2', 'Story 3'],
				(picks) => {
					const winner = picks[0] === picks[1] ? 1 - who : who;
					cs.forEach((c) =>
						c.done(
							Number(c.p === winner),
							'Story ' + (picks[who] + 1) + ' was invented',
						),
					);
				},
			);
		},
	});

	darkGame({
		id: 'memory-lane',
		name: 'Memory Lane',
		icon: '📷',
		...together,
		blurb: 'Trade memories and discover the details you each remember.',
		intro: ({ who }) =>
			esc(nameOf(who)) +
			' starts the story. Add one detail each, then tap Done.',
		round(cs, level, { who }) {
			const memory = draw('memories' + level + moodKey(), [
				{
					romantic: 'What tiny gesture made your heart race?',
					playful: 'Which inside joke still works every time?',
					adventure: 'What wrong turn led to a great day?',
					deep: 'When did you feel truly understood?',
				}[moodKey()],
				{
					romantic: 'When did an ordinary day feel like a date?',
					playful: 'When did you last laugh at yourselves together?',
					adventure: 'What did you try together for the first time?',
					deep: 'Which conversation brought you closer?',
				}[moodKey()],
				...(level === 2
					? [
							'When did you first feel a spark?',
							'What made you feel most wanted?',
							'Which date would you repeat in private?',
							'When did you feel safe sharing something personal?',
						]
					: [
							'Which song takes you back to us?',
							'What almost went wrong on a date?',
							'Which little kindness stayed with you?',
							'What made us laugh until it hurt?',
						]),
			]);
			focus(who);
			actor(
				cs,
				who,
				`<div class="gname">${esc(nameOf(who))} starts</div><div class="quote">${memory}</div>`,
				doneSkip(),
				() => finish(cs, 1, 'Memory shared'),
			);
		},
	});

	darkGame({
		id: 'blind-ranking',
		name: 'Blind Ranking',
		icon: '🏅',
		...together,
		blurb: 'Rank three date ideas one at a time. Each spot locks.',
		intro: () =>
			'Rank each idea from 1 (favourite) to 3 before seeing the next. Match your top choice to score.',
		verdict: (score) =>
			score ? ['win', 'Same first choice'] : ['tie', 'Different favourites'],
		summary: (t) => ({
			title: t + ' top picks in common',
			sub: 'Date rankings',
		}),
		round(cs, level) {
			const options = dateOptions(3),
				ranks = [[], []];
			function place(i) {
				const picks = [null, null];
				turns(
					(p, next) => {
						const st = cs[p].stage;
						st.classList.add('scroll', 'tod');
						st.onclick = null;
						st.innerHTML = `<div class="gname">${level === 2 ? 'Dream date' : 'Next date'} · ${i + 1}/3</div><div class="quote">${options[i]}</div><div class="choices darkpick">${[0, 1, 2].map((n) => `<button type="button" class="choice" data-rank="${n}" ${ranks[p].includes(n) ? 'disabled' : ''}>#${n + 1}</button>`).join('')}</div>`;
						heat.offerPass(cs[p], () => heat.skip(cs));
						$$('[data-rank]', st).forEach(
							(b) =>
								(b.onclick = () => {
									if (picks[p] !== null || b.disabled) return;
									picks[p] = Number(b.dataset.rank);
									ranks[p].push(picks[p]);
									st.innerHTML = '<div class="lbl">Rank locked ✓</div>';
									if (!m.pass) heat.offerPass(cs[p], () => heat.skip(cs));
									next();
								}),
						);
					},
					() => {
						if (i < 2) return place(i + 1);
						const first = ranks.map((r) => r.indexOf(0));
						const match = first[0] === first[1];
						finish(
							cs,
							Number(match),
							match ? esc(options[first[0]]) : 'Different favourites',
						);
					},
					i > 0,
				);
			}
			place(0);
		},
	});
})();
