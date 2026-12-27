Original prompt: in faceoff check all the games ui logic 2 player logic 2+ player logic single play logic + sound

- Checking every registered game, solo and split/pass modes, party flows, room scoring, and sound.
- Existing checks are in test.html. Browser coverage will exercise actual game controls and lifecycle transitions.

Verified on 2026-11-11:

- 200/200 Chromium browser checks passed: 37 registered games, 25 solo-capable games, split/pass modes, scoring inputs and timeout paths, 23 games in simulated three-player rooms, all 10 party games at 2/3/6/10 players (including minimum-player gates), and all 6 own-phone spy tables with code validation and saved-table rejoining.
- Two-page network checks passed for ready-up, audio activation, mirrored Tic-Tac-Toe turns, local timer scoring, shared results, muted guest cues, and sudden-death history updates. Transport is in memory; the real host/guest message handlers run unchanged.
- All game layouts fit 320×568 and 844×390 viewports. Independent review also checked every plain game's pass-and-play handoff at both sizes.
- The existing test.html logic page passed, including its 152,309-entry dictionary.
- Offline reload passed with all 37 games, 10 party games, and the cached dictionary on faceoff-v27.
- Three Node regressions passed for group deadline restart/cancellation and isolation of other apps' caches. Syntax checks passed for 27 scripts. New test files pass Prettier; the 26 legacy files already failed the formatter in the original checkout. git diff --check passed.
- The bundled web-game client passed its menu smoke check. Gameplay screenshots and the full browser report are in /tmp/faceoff-qa/.

Fixed:

- Ready/result screens now scroll, keeping actions reachable; split-screen verdict text fits a phone.
- Old two-phone deadlines cannot fail a later round. Group Quit resets its deadline handle, and Leave cancels it.
- Sudden death updates one match in history and play counts, including on the second phone.
- Share images use a snapshot of the finished match, so quitting while fonts load cannot crash generation.
- Sound Off also silences Hz Match. The second phone unlocks audio from its own tap and receives shared sound cues.
- The logic-check page loads the fun-word list it uses.
- Asset/cache version is v27; service-worker activation removes only Faceoff's old caches.

Re-run with the repository served at http://127.0.0.1:4173 and Playwright available to Node:

```sh
node apps/faceoff/tests/browser.cjs
node apps/faceoff/tests/network.cjs
node --test apps/faceoff/tests/*.test.mjs
```

No outstanding failures in these checks. Real PeerJS/WebRTC connectivity, Firefox/iOS touch and autoplay, and audible speaker quality still need browser/device testing. Changes are local; no commit, push, or deployment was made.

## Modular architecture and visual quality pass — v29

Follow-up requests: make the UI enjoyable and impressive, make the code modular and easy to extend/test, then replace the generated-looking theme with a more deliberate, refined treatment across every game. The latest direction supersedes the initial preference to retain the aurora. Specifically improve timer/rhythm, Size Match, and Colour Match with displayed RGB values.

- Replaced decorative neon gradients, glow, animated menu background and tap rings with matte surfaces, warm-white Inter/JetBrains Mono typography, fine borders and restrained player colours. Updated the lobby, category/library, ready/result, party and share-card presentation.
- Added timer instruments, explicit hold/release/tap affordances and numbered rhythm feedback. Hidden timer intervals have no animated progress cue. Polished board, keypad, memory, Hangman, reflex and perception controls.
- Colour Match/Recall now use labelled R/G/B sliders, per-channel values, combined live RGB readout and channel tracks that reflect the current mix. Target RGB stays hidden; Recall hides the reference on schedule.
- Size Match separates Observe and Rebuild, gates input during the reference phase and fits the arena to its pane. Pitch Match uses a reference control and tuning rail and stops replaced/abandoned tones.
- Added a validated game registry and one shared script/style manifest for loading and caching. Scoped game packs, pure rules, shared game UI, round-owned resources, results, audio, sharing, settings and history have separate files. New-game contracts and commands are documented in README.md.
- Turn indicators now mirror between phones. Lifecycle cleanup prevents stale timers, listeners, animation frames and pitch voices. Fixed dark party actions/rule numbers and removed the logic page's unused share-button dependency after screenshot/error review.

Final verification on 2026-11-11:

- `FACEOFF_BROWSER_CHANNEL=chrome FACEOFF_OUTPUT=/tmp/faceoff-final-qa npm run check` (from apps/faceoff): 26/26 Node tests, 200/200 gameplay/browser checks, two-page networking checks, RGB/Recall/size/pitch checks, contrast checks across all 10 party games and the developer logic page passed. No browser exceptions.
- Fresh offline v29 reload passed with all 37 games, 10 party games, all eight imported stylesheets and the 152,309-word dictionary. The browser logic page reported ALL PASSED.
- All Faceoff-owned HTML/CSS/JS/CJS/MJS now pass the app's pinned Prettier check; this supersedes the earlier legacy-formatting limitation. `git diff --check` passed. Clean offline `npm ci --ignore-scripts` verified the locked development dependencies.
- Inspected desktop/phone lobby, timer, rhythm, size, colour, pitch, boards, party, result and share-card screenshots. The bundled web-game client passed its final menu smoke check. Game layouts were exercised at 320×568 and 844×390; board-specific review also covered 390×844.
- Browser reports/screenshots: /tmp/faceoff-final-qa and /tmp/faceoff-final-preview. A four-game preview is saved under the task's visualization folder as faceoff-games.png.

Remaining manual checks: public PeerJS/WebRTC connectivity, Firefox/iOS, physical touch/autoplay and audible speaker quality. Two-phone tests use the real handlers with an in-memory transport. No deployment, commit or push was requested or performed.

## Faster lobby, Faceoff Cup, Stack and Pocket Golf — v30

User selected and authorized the proposed next pass: faster lobby + Faceoff Cup + Stack and Pocket Golf.

- Home now exposes Quick Match, Mixed/Reflex/Precision Cup presets, Browse, new games and recent standalone games. It remembers solo/one-phone play and keeps room joining explicit. Quick Match respects player/device eligibility and mute, avoids its last pick and still shows rules before play.
- Added a five-game Cup schedule with no duplicate games, one round per game, cumulative standings and direct Next Game/replay controls. Solo counts personal bests; competitive wins earn 3, shared first earns 1, failed attempts earn 0. Host alone advances room Cups. A completed Cup writes one history entry; old callbacks and duplicate results cannot advance or record it again.
- Added Stack (drop moving blocks, overlap narrows the tower, 12 layers/24 seconds) and Pocket Golf (pull-back drag plus keyboard-accessible Aim/Power/Shoot, obstacle/wall bounces, five shots/35 seconds). Both use shared pure rules and scoped canvas/input resources, and work in solo, split/pass and eligible rooms.
- Modules: cup-rules.js/cup.js for Cup data, state validation and lifecycle; arcade-rules.js/games/arcade.js for pure geometry/physics and game UI. New CSS layers and assets are in the shared manifest. Asset release is v30.
- Review found one material bug: historical departed group slots could make a valid room exceed Cup's ten-player validation. Reproduced it with 3 active/8 departed slots, then fixed it by tracking compact Cup participants with original room seat indices. The browser regression verifies five games, final room-board mapping and a rejoined guest's own points. No other material findings were reported.

Final checks on 2026-11-11:

- `FACEOFF_BROWSER_CHANNEL=chrome FACEOFF_OUTPUT=/tmp/faceoff-cup-final npm run check`: 37/37 Node tests and 210/210 game-matrix checks passed, followed by the two-page normal/Cup transport checks, visual regressions, focused lobby/arcade/Cup flows and fresh offline reload. No browser exceptions.
- Cup checks cover solo/split/pass/group, host authority, ties/failures, replay, single history records, old-session/earlier-leg callbacks, visible Next Game at 390px split, and group churn with preserved room records.
- Arcade checks cover real Drop/canvas/keyboard input, true holed-in-one scoring, deadlines, mute, quit cleanup, rotated drag, outside release/cancellation, and 320×568/844×390 geometry. Lobby checks cover fast launch, direct recent/new games, Browse/back, guest rules-only access, remembered mode, no automatic room connections and phone/desktop layouts.
- Offline v30 passed with all 39 games, 10 party games, 11 imported stylesheets, dictionary and Cup startup. The developer logic page passed. Cache tests now derive expected assets/version from the manifest.
- App Prettier and `git diff --check` passed. The bundled game client played both Stack and Golf and produced screenshots plus text state without console errors. Inspected actual lobby, Cup and arcade screenshots. Reports: /tmp/faceoff-cup-final; focused arcade screenshots: /tmp/faceoff-arcade; client output: /tmp/faceoff-cup-game-client.

No outstanding automated failures. Remaining checks are physical-device audio/touch/autoplay, Firefox/iOS and public PeerJS/WebRTC connectivity. All changes remain local and uncommitted; no push or deployment.

2026-12-16 — Daily Faceoff, seeded solo challenge links, Sum Dash, Flip Signal, Stack feedback and Golf shot states. Cache v36. Passed 43 Node tests, 246 Chrome matrix checks, simulated network, visuals, lobby, arcade including isolated challenge replay, Cup and offline checks across runs. Native share mocked. No deployment.

2026-12-16 — Added Blind Auction, Territory, Fake Out, Mirror Me and Gravity Switch in shared packs. v37 passed 43 unit tests, 262 Chrome matrix checks, simulated network, visuals, lobby, arcade, Cup and offline. Physical touch and public peer links remain untested.

## Faceoff design pass

- Updated shared feedback and results across solo, split, pass and multiplayer. Added previous-best comparisons and expandable match breakdowns.
- Improved feedback in Blind Auction, Territory, Fake Out, Mirror Me, Gravity Switch and Stack. Removed optional dares from exported result cards.
- Verified both split-screen Rematch controls fit at 320 × 568. Browser feedback and layouts were checked in Chrome. The first-time player review in DESIGN.md still needs human playtesting.

## After Dark v40

Updated the six existing games and adult Truth or Dare, added five date games, four mood choices, private-by-default results, shared skips and renewed intensity checks. Passed 43 unit tests, 274 Chrome gameplay checks, simulated networking, lobby, arcade, Cup and offline checks. Focused local checks covered 20 mood/game combinations, private skips and opting back into history. Real-device play and public peer connections remain unverified.

## Named version reset

The first public name is v1 · Wobbly Waffle. The cache keeps its own increasing number. Verified a first release, an unrelated commit, a retried hook and a second release in an isolated Git fixture. Chrome checked lobby contrast, local profile photo persistence and removal, match rules and the Settings label.

## 2026-12-16 · Sound refresh

- Added softer countdown, start, lock, input, miss, and win cues with distinct pitches and envelopes. Stack, Pocket Golf, quiz answers, Mirror Me, and Gravity Switch now use action-specific cues.
- Made audio activation silent and lowered the level of the Hz Match, Simon, and Copy the Rhythm tones. Bumped the Faceoff cache to v42.
- Chrome rendered all 12 cues with individual peaks below 0.05 of full scale. The Ready tap started audio, and the muted host still forwarded cues to the guest. Physical speaker and iOS playback remain unverified.

## 2026-12-16 · Animated player avatars

- Replaced local photo upload controls with four face styles and four expressions. Choices save per player and show in the editor, lobby, and same-device match headers.
- Verified independent editing, reload persistence, match display, reduced motion, and the 320px profile layout in Chrome. The app shell uses cache v43.

## 2026-12-22 · Chaos shelf

- Added Sumo Smash, Hot Potato, Monster Snap (split screen or two phones), Cliff Chicken and Micro Mayhem (also solo, pass and rooms) in `js/games/chaos.js` and `css/chaos.css`. New `chaos` category, listed first. 68 games.
- DOM and CSS only, tap input. Motion is off under reduced motion.
- Passed 43 unit tests, 290 Chrome checks and the format check; screenshots at 390×844 and 320×568. Physical touch, two-phone play of these five and game balance are unverified.

## 2026-12-24 · Rooms that stick, and Easter eggs

- Rooms survive locks, app switches, lost signal and reloads (two-phone and 3+). Each phone keeps its room code; the screen stays awake in a room. A host reload loses the round in progress, not the room.
- Hidden extras in `js/eggs.js`: seven taps on the wordmark (disco), tickling the Ready-screen character, triple tap on a name in a two-phone room (poke), twins/777/1337/404/0 results, secret winner names, snow around new year.
- Passed 43 unit tests, 290 Chrome matrix checks, the two-phone, reconnect (16 scenarios), visual, lobby, arcade, Cup and offline checks. Connect, drop, reload and rejoin also checked against the public PeerJS broker between two desktop tabs. Real phones, iOS lock behaviour and mobile networks are unverified.

2026-12-24, perception games:

- Added Trick Eye, Ricochet, Flash Spots, Twin Shape and How Full? in `js/games/senses.js`, with scoring and shape generation in `js/rules.js` (73 games). Ricochet, Flash Spots, How Full? and Trick Eye joined Cup pools.
- 47 unit tests and 315 browser checks passed; fit checked at 320 × 568, 390 × 844 and 844 × 390. Not yet played on a real phone.

2026-12-24, Arcade shelf:

- Added Pop Point, Candle Cake, Lily Leap, Soft Landing and Gone Fishing (78 games) in `js/games/funfair.js`, on a new Arcade category, and added them to Cup pools.
- 51 unit tests and 340 browser checks passed; fit checked at 320 × 568, 390 × 844 and 844 × 390, and each was played once across two simulated phones. Difficulty has not been tuned by real players, and nothing was tried on a real phone.

## 2026-12-25 · Two-player games in 3+ rooms

- The room splits into two teams and any teammate's tap counts; everyone else watches. `js/pair.js` stands in for the second phone, so `core.js` and the games are unchanged. After Dark stays out of rooms.
- Rooms now use PeerJS's default serialization: the JSON mode silently dropped messages over 16 KB.
- Phones send the number of the screen they tapped, so a late tap cannot press a button on the next screen.
- Verified in Chrome across separate contexts and on the live site over the public broker. Real phones and iOS are unverified.

## 2026-12-27 · Ten more perception games

- Added Tunnel, Balance Point, Vanishing Point, Average Size, Spin Match, Spirit Level, Drift, Keep Tabs, Cube Count and Dim to Bright in `js/games/sight.js` (88 games). Tunnel, Balance Point, Vanishing Point, Average Size, Spin Match and Spirit Level joined the Mixed and Precision Cup pools.
- 56 unit tests, 390 browser checks and the other browser scripts passed; fit checked at 320 × 568, 390 × 844 and 844 × 390. Difficulty has not been tuned by real players, and nothing was tried on a real phone.
- `tests/rooms.cjs` failed once while another browser job ran beside it (two result buttons matched the guest's Ready locator) and passed when run alone.
