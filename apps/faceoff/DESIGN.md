# Faceoff design

Applies to `apps/faceoff` only; the portfolio has its own look.

## World

A character catalogue in saturated colour. Every game is a character; the lobby is the line-up.

## Colour (`css/skin.css`)

- Ground `--bg` #2b2bbd, wells `--deep` #1b1a80, text white, muted #cfd1ff.
- Primary action `--sun` #ffd22e with `--on-sun` #14104a text.
- Players: `--p0` #ff8a3d, `--p1` #2ee6c5. Each owns a solid name bar and a tinted half.
- Cast tones (`css/lobby.css`): #ff8a3d, #b6f23a, #2ee6c5, #ffd22e, #ff7ab8, #7ed3ff, #cfa8ff, always with dark text.

## Type

M PLUS Rounded 1c (500 / 700 / 800). JetBrains Mono for timers and counts only.

## Shape and components

Pill buttons and segmented switches, 20–24px tiles, no side stripes. One sun-yellow primary action per view.

## Character (`js/mascot.js`)

White body, dark face, game icon as a badge. Body, face and tone derive from the game id; a new game needs no artwork.

## Motion

A character hops and blinks on hover, focus or press. Off under reduced motion.

## What makes a round worth replaying

Apply these standards to every current and future game, including party games. They describe the target experience. Verify each game in play before marking it complete.

A player should finish a round knowing what happened, what they did well and what they want to try next. In a social game, the reward can be a funny reveal or a moment of agreement. Give that moment room to land.

### From the lobby to the rematch

| Moment | What the player needs | Design rule |
| --- | --- | --- |
| Choose | “What will I do?” | Pair the character with a verb-led description. Show required players, sound or shared-device constraints before starting. |
| Ready | “How do I win?” | Show one playable example, the goal and the tie rule. Keep the scoring rule visible where a player needs it. |
| Act | “Did that count?” | Respond on the next rendered frame with a pressed state and a change on the board. Distinguish pending, accepted and rejected online moves. |
| Improve | “Am I getting better?” | Show the useful measure for this game, such as remaining width, distance from target or longest correct sequence. Keep it in one place. |
| Finish | “What decided it?” | Briefly preserve the decisive board state or show a compact recap. Show the result, both scores where relevant and one specific insight. |
| Replay | “Can I do better?” | Put Rematch or Play again within thumb reach. Keep Hub visible. Offer a challenge link only where the same round can be reproduced. |

### Make the feedback match the achievement

- **Every action** gets a visible response. A button compresses, a tile changes owner, or a marker lands. Keep feedback local to the action so players can keep watching the game.
- **A skillful action** earns a stronger cue. Show “Perfect placement · 98% kept” beside the tower or highlight the exact beat that landed on time. Compute praise from the actual rules.
- **A milestone** earns a short character reaction, a distinct sound when enabled and a useful number. A personal best might read “184 ms · 12 ms faster than your best.” Compare against the previous record before overwriting it.
- **A match win or Cup finish** can use a brief celebration once. Keep scores readable and replay immediately available. A draw deserves an equally clear explanation and a fair next step.
- **A miss** should teach. Prefer “42 ms early” to “Failed.” Show the correct move after the attempt ends, provided it cannot reveal an answer to someone still playing.
- **A social reveal** belongs to the players. Let the group advance it. Keep secret choices hidden until everyone locks in. Never reward pressure to answer, penalize a skip or include private answers in shared results.

Use short transitions as starting points. Aim for 80–120 ms for a press, 150–250 ms for a successful move and up to 800 ms for a match celebration. Effects must never delay input, change a deadline or hide the next target. Avoid repeated vibration, flashing backgrounds and confetti on routine taps.

## Game-specific direction

Use the closest row for each game. Give each game one recognizable moment that players can describe after a single round.

| Game or family | During play | Reward or explanation |
| --- | --- | --- |
| Blind Auction | Keep coins, lot number and lots won together. Hide sealed bids. | Reveal bids together, show both balances and mark tied lots as unsold. Highlight the cheapest winning bid. |
| Territory | Keep all 16 cells fixed. Pair player colours with distinct ownership symbols. | Mark the deciding square and show the final territory count. Never celebrate a contested tap before the host confirms it. |
| Fake Out | Clearly separate caller and responder roles. Show remaining decoys to the caller. Make the real GO readable without colour or audio. | Explain false starts, late taps and successful reactions. Show the signal that decided the round. |
| Mirror Me | Separate Watch and Your turn. Show progress without revealing the remaining moves. Match swipes to each player's orientation. | On a miss, show the expected arrow beside the attempted arrow. Celebrate completing a longer sequence. |
| Gravity Switch | Show gravity direction on the player, contrasting barriers and enough of the upcoming course to plan a flip. | Pulse each cleared gate. Mark the collision point and report gates cleared, with distance or time for ties. |
| Stack and Pocket Golf | Keep the overlap edge or shot direction visible. Preserve the aiming area above controls. | Show width retained or distance gained. Give a perfect drop and a hole in one distinct reactions. |
| Reflex, timing and rhythm | Keep the target stationary unless tracking motion is the skill. Give an unmistakable start signal. | Show early or late error, accuracy, or the best clean streak. Explain false starts separately. |
| Perception, memory and matching | Keep references and guesses at the same scale. Hide the reference completely during recall. | After lock-in, overlay the guess and target or replay the missed step. Label the difference in meaningful units. |
| Arithmetic, words and rapid choices | Keep answer positions stable while accepting input. Show remaining prompts and accurate counts. | Show one missed answer and the correct solution. Distinguish a timeout from a wrong answer. |
| Boards, strategy and chance | Identify whose turn it is, the last move and legal actions. Explain what is at risk before a gamble. | Highlight the winning line, captured pieces or decisive roll. Separate chance from player skill. |
| Couples, party and hidden roles | Make handoffs private. Keep player names readable at a distance and provide an easy skip for personal prompts. | Reveal votes, shared picks or the hidden role at the agreed point. Let players linger or move on. |
| Daily Faceoff and Cup | Show game number, cumulative progress and what the next round can change. | Explain changes in rank or personal bests. Share a compact recap with no hidden information. |

## Screen and control standards

- Give the board the largest uninterrupted area. Place player identity and score above it, the primary control below it and transient feedback near the affected object. Avoid nested panels and decorative empty space that shrinks the game.
- Use the existing palette, type, mascot and button styles. Reserve yellow for the main action. Equal choices should have equal visual weight. Distinguish selected, locked, disabled and waiting states with text or symbols.
- Aim for 44 × 44 CSS pixel touch targets. On dense boards, use the full cell as the hit area and keep adjacent actions distinct. Provide tap or keyboard alternatives to precision gestures where practical.
- Keep numbers from shifting the layout. Test long names, large scores and translated-length labels. Never clip the last row of a board or require scrolling during timed play.
- In split mode, give both players equivalent space, feedback and controls. Rotate gestures with the pane. In pass mode, clear secrets before handoff. On separate phones, keep timing local where supported and show who is still playing.
- Respect mute, reduced motion and vibration preferences. Preserve equivalent feedback through static highlights, labels and icons. For sound-dependent games, explain the requirement before Ready.
- Keep play smooth offline. Use local assets and existing shared effects. Stop sounds, timers, animation frames and listeners on quit, replay and round changes.

## Implementation and review

Use shared files first. Keep game rules and distinctive visuals in the appropriate game pack. Add a shared helper when multiple games need the same behaviour.

| Responsibility | Existing files |
| --- | --- |
| Round state, cleanup and controls | `js/core.js`, `js/runtime.js`, `js/game-ui.js` |
| Results, records and sharing | `js/results.js`, `js/share.js`, `js/cup.js` |
| Character, sound and effects | `js/mascot.js`, `js/audio.js`, `js/fx.js` |
| Layout and visual consistency | `css/play.css`, `css/boards.css`, `css/arcade.css`, `css/responsive.css`, `css/skin.css` |
| Game-specific interactions | Existing packs under `js/games/` and party modules |

### Review checklist for each game

- [ ] A first-time player can explain the goal and begin without coaching.
- [ ] Every input gives clear feedback, including invalid moves and taps after lock-in.
- [ ] The player can identify one satisfying moment specific to the game.
- [ ] A close win, loss, tie and timeout are understandable wherever those outcomes apply.
- [ ] The result gives a concrete reason to replay, and replay starts cleanly.
- [ ] Controls and results fit at 320 × 568, 390 × 844 and 844 × 390. Inspect both halves of a split screen.
- [ ] Supported solo, split, pass, room and party modes preserve fairness and privacy.
- [ ] Muted and reduced-motion play remain understandable. Quit and replay leave no stale effects.
- [ ] Capture ready, active and result screenshots. Record the device, mode, observed issue and retest outcome.

Run `npm run check` and `npm run format:check` from this folder after implementation changes. Automated checks cover mechanics and regressions. For the experience review, watch someone play without prompting. Ask what decided the round and what they would try differently. Record their answer alongside the screenshots.
