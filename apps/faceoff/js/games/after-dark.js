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
				if (level) return go();
				heat.ask(cs, (h) => {
					if (!h) return quit();
					level = h;
					go();
				});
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
						if (b) handler(b.dataset.a);
					}
				: null;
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
				$$('.choice', st).forEach((b) => {
					b.onclick = () => {
						if (picks[p] !== null) return;
						picks[p] = +b.dataset.i;
						sfx.lock();
						st.innerHTML = `<div class="res tie">Locked in ✓</div><div class="hint">Waiting for ${esc(nameOf(1 - p))}…</div>`;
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
			'An idea appears. Answer <b>Yes</b>, <b>Maybe</b> or <b>No</b> in secret<br><small>A match shows only when neither of you said no. A no is never pinned on anyone.</small>',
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
					const open = !picks.includes(2);
					const label = !open
						? 'Moving on'
						: picks[0] + picks[1] === 0
							? 'Two yeses'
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
				const where = choice(deck.where).replace('{w}', nameOf(1 - who));
				sfx.win();
				actor(
					cs,
					who,
					`<div class="res win">${esc(choice(deck.do))}</div><div class="quote">${esc(where)} · ${choice(TIMES)}</div>`,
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
				'Do the thing {w} loves most until they beg you to stop or not to.',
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
		blurb: 'Roll high or pay up. The loser takes the forfeit.',
		intro: () =>
			'Each of you rolls a die. <b>Lower roll pays the forfeit</b><br><small>The winner scores a point. Ties roll again.</small>',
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
				sfx.win();
				focus(loser);
				actor(
					cs,
					loser,
					`<div class="lbl">${esc(nameOf(0))} <b>${rolls[0]}</b> · ${esc(nameOf(1))} <b>${rolls[1]}</b></div><div class="res lose">${esc(nameOf(loser))} pays</div><div class="quote">${esc(text)}</div>`,
					'<div class="btns"><button class="btn" type="button" data-a="done">Paid ✓</button><button class="btn ghost" type="button" data-a="skip">Skip</button></div>',
					() =>
						cs.forEach((c) =>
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
})();
