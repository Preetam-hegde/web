# Reflex Arena

A browser warm-up to run before queueing for Valorant. Five drills at head height, using your own sensitivity. Built with Three.js and plain JavaScript, no build step.

## The routine

| # | Drill | Trains | Score |
|---|---|---|---|
| 1 | Tracking | Staying on a strafing bot | % of time on target |
| 2 | Flicks | Snapping to heads; one headshot kills, four body shots | Kills per minute |
| 3 | Micro-adjust | Small corrections between close heads | Kills per minute |
| 4 | Hold the angle | Crosshair placement and reaction to a peek | Median reaction (ms) |
| 5 | Counter-strafe | Strafe with A/D, stop, then shoot | Kills per minute |

Quick, Standard and Full run about 3, 5 and 10 minutes. Any drill can also be played on its own.

After a warm-up, each score is compared with your average of the last five runs on the same difficulty, so you can see whether you are warm yet.

## Matching Valorant

- Enter your in-game sensitivity and mouse DPI. One mouse count turns `0.07 × sensitivity` degrees, as in Valorant.
- Field of view is fixed at 103° horizontal on a 16:9 screen.
- Raw mouse input is requested, so Windows acceleration is skipped (Chrome and Edge).
- If a full turn takes a different distance than the page says, adjust **Fine-tune** in Settings. Some browsers scale mouse movement with the display scaling setting.
- Counter-strafe movement is an approximation, not a copy of Valorant's.

## Controls

| Input | Action |
|---|---|
| Mouse | Aim |
| Left click | Shoot (hold in Tracking) |
| A / D | Strafe (Counter-strafe) |
| Esc | Pause |
| Space or Enter | Resume |

## Files

| File | Contents |
|---|---|
| `js/store.js` | Settings, history, sensitivity maths |
| `js/audio.js` | Procedural sound effects |
| `js/range.js` | 3D range, bots, hit detection |
| `js/drills.js` | The five drills |
| `js/app.js` | Screens and session flow |

## Deploying changes

The live site's CDN caches CSS and JS for four hours. After editing any of them, raise the `?v=` number on the links in `index.html`, or visitors can get a new page with old files.

## Data

Settings and history are stored in `localStorage` under `reflex:v3`. Sensitivity (from the old Valorant profile) and volume are carried over from `reflex:v2`.

A fan-made trainer, not affiliated with Riot Games.
