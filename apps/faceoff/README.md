# Faceoff

88 solo/duel games (eleven of them in the 18+ After Dark category, hidden until switched on in Settings) and 10 party games, served as plain HTML/CSS/JavaScript on GitHub Pages. There is no production build or runtime npm dependency. Keep assets relative to this folder.

## Run and check

From this folder, with Node.js 20 or newer:

```sh
npm ci
npx playwright install chromium
npm test                 # DOM-free rules, registry, lifecycle, loader and cache tests
npm run test:browser     # starts its own local server; game matrix, two-phone sync and room reconnects
npm run check            # unit tests + browser tests
npm run format:check
```

The lobby shows every game as a character under the player switch, with category filters, Quick Match and Faceoff Cup on the same screen. It remembers solo/one-phone play; joining another phone always remains explicit. Quick Match avoids its previous pick and respects room eligibility and sound requirements.

Faceoff Cup selects five distinct games from Mixed, Reflex or Precision presets. Each game is one round: a win earns 3 points, shared first earns 1 each, and failed attempts earn 0. The host advances room Cups. Solo Cups count personal bests across five games and update the usual per-game records. Cup completion writes one history entry; quitting does not write an unfinished Cup. Shared-phone party cards keep their separate social flow.

Solo → Daily Faceoff rotates three of Stack, Pocket Golf, Sum Dash and Flip Signal at midnight UTC. A daily link opens the current day. The last completed daily summary stays in the existing browser store. Sum Dash and Flip Signal give one point per correct answer across ten prompts in 15 seconds.

For those four games, the solo result can share the final round via the system share sheet or clipboard. The URL fragment includes the player name, game ID, seed and unverified score. The recipient plays one matching round. No account, broker or backend is involved. Keep seeded generation stable for existing links.

Blind Auction uses the shared secret-turn flow. Each player has ten coins for five lots. Both bids are spent and tied lots go unsold. Pass mode hides the handoff. Territory and Fake Out require simultaneous input. Territory gives each square to the first tap received on the host. Fake Out alternates the caller over four rounds with a 900 ms reaction window.

Mirror Me accepts swipes or arrow buttons in sequences of two through six moves. Gravity Switch uses a fixed 5 ms physics step, with survival time as the score. Both use the ordinary solo, duel and room lifecycle.

Stack ends after 12 layers, a miss or 24 seconds; most layers wins and retained width breaks ties. Pocket Golf supports pulling back from the ball or using the Aim/Power controls; it ends after a hole, five shots or 35 seconds. A holed ball always beats an unfinished course, and the same course is supplied to competitors.

Trick Eye, Ricochet, Flash Spots, Twin Shape and How Full are in `js/games/senses.js`. Their scoring and shape generation are pure functions in `js/rules.js`. Tunnel, Balance Point, Vanishing Point, Average Size, Spin Match, Spirit Level, Drift, Keep Tabs, Cube Count and Dim to Bright are in `js/games/sight.js`, with their puzzle generators in `js/rules.js` too. Perception games keep their in-play instruction in `.lbl`, because short split screens hide `.hint`.

The Arcade shelf (Pop Point, Candle Cake, Lily Leap, Soft Landing, Gone Fishing) is in `js/games/funfair.js`. Each draws on a canvas 100 world units wide, so every screen size plays the same game; physics and timing rules are pure functions in `js/rules.js`. Confetti is skipped under reduced motion.

The browser checks default to Playwright's Chromium. To use installed Chrome, run `FACEOFF_BROWSER_CHANNEL=chrome npm run check`. `FACEOFF_OUTPUT` optionally changes the screenshot/report folder (default `/tmp/faceoff-qa`). Tests never contact the public room broker; two-phone tests connect the real message handlers with an in-memory transport.

For manual play, serve the repository root with `python3 -m http.server 4173` and open `http://localhost:4173/apps/faceoff/`. The existing `test.html` also runs browser logic checks.

## Where changes belong

| File                                       | Responsibility                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `js/registry.js`                           | Game contract, unique IDs, categories and solo/room eligibility                                       |
| `js/manifest.js`                           | Ordered script paths, stylesheet paths and release version                                            |
| `js/boot.js`                               | Ordered loading and a visible recovery screen if loading fails                                        |
| `js/core.js`                               | Match state, ready-up, countdowns, turns and the game context                                         |
| `js/runtime.js`                            | Turn-owned timers, frames, event listeners and cleanup                                                |
| `js/results.js`                            | Results, points, personal bests, history and rematches                                                |
| `js/cup-rules.js`, `js/cup.js`             | Five-game selection, validated standings, progression, room authority and Cup history                 |
| `js/rules.js`                              | Pure board/scoring/geometry/colour/rhythm logic; no DOM                                               |
| `js/arcade-rules.js`, `js/games/arcade.js` | Pure overlap/golf physics and the registered Stack/Pocket Golf controls                               |
| `js/heat.js`                               | The 18+ level choice both players make before After Dark games and hot Truth or Dare moods            |
| `js/game-ui.js`                            | Shared canvas, pointer, time-bar and beat-light helpers                                               |
| `js/games/`                                | Private game packs that register their definitions                                                    |
| `js/audio.js`, `share.js`, `icons.js`      | Sound cues, share images and icon rendering                                                           |
| `js/main.js`, `js/ui/`                     | Lobby catalogue, navigation, settings and history screens                                             |
| `js/mascot.js`                             | The character drawn for each game, derived from its id                                                |
| `js/party.js`, `spy.js`, `table.js`        | Party engine, hidden-role games and saved own-phone tables                                            |
| `js/net.js`, `group.js`                    | Two-phone mirroring/local scoring and 3–10-player rooms                                               |
| `js/pair.js`                               | Two-player games in a 3+ room: team picker, mirroring to each team, watchers and the room scoreboard  |
| `js/link.js`                               | Keeping rooms alive: saved room, reconnect dialling, sleep/wake, screen wake lock and the status bar  |
| `js/eggs.js`                               | Hidden extras; they never change a score or block a tap                                               |
| `css/`                                     | Shell, party/theme rules, timer/rhythm instruments, boards, precision controls and responsive layouts |

`npm run check` includes the complete game matrix, two-phone Cup synchronization, focused lobby/arcade/Cup flows and a fresh service-worker offline reload. The Cup tests cover solo/split/pass/group progression, one final record, replay, stale callbacks and host-only advancement. Arcade tests exercise real controls, rotated drag, cancellation, keyboard, scoring and no-input deadlines. Offline checks derive the asset list from the manifest so registering a game does not require updating a second cache fixture.

Game packs use private function scopes so local names cannot collide with another game. Shared rules and rendering helpers belong in shared modules, not another game's file. Colour Recall intentionally reuses the registered Colour Match definition, so the manifest loads `more.js` before `match.js`.

## Rooms

A room outlives its connections. Only **Leave** ends one. A phone that locks, switches apps, loses signal or reloads dials back in by itself; the host replays where the match had got to and hands a returning player their seat, using the token their phone saved. Every message a host replays must therefore be safe to receive twice. Each phone keeps its own room code. A host who reloads keeps the room, seats and scoreboard, but the round in progress is lost.

In a room of 3 to 10, one-score games are played by everyone at once. Two-player games (`pairOk`, everything with `duel` outside After Dark) are played by two teams: the host picks the sides, any teammate's tap is their side's move, and anyone sitting out or joining mid-match watches. `js/pair.js` does this by giving `core.js` a stand-in for the second phone, so the games themselves do not know about teams.

Connections use PeerJS's default serialization. Its JSON mode drops any message over 16 KB, which a scoreboard or a mirrored board can exceed.

`tests/rooms.cjs` locks, cuts off and reloads phones. `tests/teams.cjs` plays every two-player game across five phones and runs every one-score game through a room (`FACEOFF_GAMES=ttt,snap` narrows it). Both use `tests/phones.cjs`: each phone is its own browser context against a stand-in PeerJS.

## Add a scored game

Add a definition to the relevant existing pack. A new pack needs one entry in `FACEOFF_SCRIPTS` before `main.js`; the loader and service worker both use that list. A new category belongs in `gameCatalog.categories`.

```js
(() => {
	'use strict';
	registerGame({
		id: 'one-second',
		name: 'One Second',
		icon: '⏱️',
		group: 'timing',
		blurb: 'Tap one second after the round starts.',
		lowerIsBetter: true,
		config: () => ({ target: 1000 }),
		intro: () => 'Tap after <b>one second</b>.',
		play(ctx) {
			const started = performance.now();
			ctx.stage.innerHTML = '<button class="btn" type="button">Stop</button>';
			ctx.on(ctx.stage.querySelector('button'), 'pointerdown', (event) => {
				const error = Math.abs(tsOf(event) - started - ctx.cfg.target);
				ctx.done(error, `${Math.round(error)} ms off`);
			});
			ctx.after(10000, () => ctx.fail('Timed out'));
		},
	});
})();
```

The engine supplies the same config to both players. `ctx.done(number, labelHtml)` finishes exactly once; `ctx.fail(label)` supplies the losing infinity score. Escape player-supplied text with `esc()` before using it in HTML.

Use `ctx.after(ms, fn)`, `ctx.loop(fn)`, and `ctx.on(element, event, handler, options)` so timers, animation frames, and listeners stop when a turn ends. Returning `false` stops a loop. Register other resources with `ctx.onCleanup(fn)`. Avoid unowned timers or document listeners.

A plain game automatically supports solo, split-screen, pass-and-play, two-phone local scoring, and eligible group rooms. A `duel` game is played in group rooms by two teams, so it must take any number of thumbs per side: act on the first valid tap and ignore repeats. Add flags only when needed:

- `duel: true`: engine calls `play(ctx0, ctx1)` once for shared/secret state. Use `turns()`, `focus()` and `handoff()` for player flow.
- `coop: true`: also provide `verdict(score)` and `summary(total, rounds)`; the pair scores together.
- `passOnly`, `splitOnly`, `words`, `soloOk`, `turnBased`: existing device, dictionary, solo and turn-indicator requirements. `canSolo` and `groupOk` determine where a game appears.
- `rounds`: optional positive fixed match length.

An SVG entry in `GAME_ICONS` is optional; an unfamiliar game ID displays its registered emoji instead. Put testable rules in `rules.js` and add a small Node test. Exercise normal input, no-input timeout, repeat taps, quit/rematch, and both player orientations in the browser.

## Add a party game

Use `registerPartyGame({ id, name, blurb, need, steps, win, run })`. The party engine owns roster, rules, dock and final scores. `run()` uses `draw(html, handlers)`, `pass()`, `btn()`, and the current `ps` session. Every screen change clears its running party countdown. Reuse the existing 2/3/6/10-player browser checks and assert minimum-player gates for hidden-role games.

## Release

Bump `FACEOFF_VERSION` in `js/manifest.js`, manifest/boot/stylesheet versions in `index.html`, stylesheet import versions in `styles.css`, and the manifest import in `sw.js` together. Keep the version-consistency test passing. New manifest files are cached automatically; the dictionary is cached on demand. Increment `SPY_DATA` if hidden-role deals or word lists change so older phones reject incompatible table codes.
