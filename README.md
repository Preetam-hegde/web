# Preetam Hegde's Portfolio

[Modern portfolio](https://preetamhegde.in/) · [Classic terminal portfolio](https://preetamhegde.in/index-classic.html) · [GitHub](https://github.com/preetam-hegde) · [LinkedIn](https://www.linkedin.com/in/preetam-hegde-8b53311a7/)

This repository contains two versions of my portfolio and a collection of browser games, simulations, study labs, and tools. Both portfolios read the same [project catalog](projects.js). GitHub Pages serves the portfolio and bundled apps as static files.

## Projects

### Publishing and design

| Project | What it does |
| --- | --- |
| [Inkwell Editorial](https://inkwell.preetamhegde.in) | A reading and publishing platform with bookmarks, an AI drafting assistant, and an editorial analytics dashboard. |
| [System Design Prototype](https://sysdesign.preetamhegde.in) | A whiteboard for drawing distributed systems and exporting architecture diagrams. |

### Study labs and developer tools

| Project | What it does |
| --- | --- |
| [Backend Bench](apps/backend-bench/index.html) | Build a job queue, rate limiter, and other backend components through six interactive JavaScript or Python labs. |
| [DSA Study Studio](apps/analyser/index.html) | Practice data structures and algorithms with worked examples, interview questions, and interactive visualizations. |
| [AI & ML Study Studio](apps/ai-ml-lab/index.html) | Study machine learning through lessons, numerical examples, interview questions, and visual experiments. |
| [DevPulse](apps/live-analytics-dashboard/index.html) | Read Hacker News, discover GitHub repositories, and follow releases and security updates. [Tools](apps/live-analytics-dashboard/tools.html) includes the original telemetry and diagnostics. |

### Games and simulations

| Project | What it does |
| --- | --- |
| [Wyrdboard](apps/wyrdboard/index.html) | Solve a daily deduction puzzle by probing a stone and identifying five hidden rules. |
| [Faceoff](apps/faceoff/index.html) | Play short two-player games on a shared device or join remotely with a room code. |
| [VectorDrift](apps/vectordrift/index.html) | Dodge bullet patterns, score by grazing them, and review your run afterward. |
| [Reflex Arena](apps/aim-trainer/index.html) | Warm up for Valorant with five aim drills and compare performance across runs. |
| [Keystorm](apps/keystorm/index.html) | Play five typing modes and track speed and accuracy with per-key analytics. |
| [Bharatvarsha](apps/bharatvarsha/index.html) | Guide a Vedic-era settlement through nine chapters of strategy and story. |
| [Idle Empire Builder](apps/dreamscape/index.html) | Invest in real estate and automate an expanding idle-game economy. |
| [Natural Selection Simulator](apps/natural-selection-sim/index.html) | Observe how inherited traits, competition, and biomes shape simulated populations. |
| [Particle Life](apps/particle-life/index.html) | Adjust attraction and repulsion between particle species to see what patterns emerge. |
| [Illusion Museum](apps/illusion-museum/index.html) | Explore interactive optical illusions, particle exhibits, and a 3D starfield. |
| [Star Savior Guide](apps/star-savior-guide/index.html) | Browse character guides and tier lists, then build teams from your roster. |

### Everyday tools

| Project | What it does |
| --- | --- |
| [Dear Diary](apps/dear-diary/index.html) | Make and share digital scrapbook pages with stickers, photos, and freehand doodles. |
| [GeoLocation Explorer](apps/geo-location/index.html) | View your browser-reported coordinates and accuracy on a map and share a location link. |
| [Pomodoro Timer](apps/pomodoro/index.html) | Set work and break intervals with audio alerts and session history. |
| [Random Quote Generator](apps/quote/index.html) | Fetch and share quotes from a public API. |

## Run locally

From the repository root, start a static server with Python 3.

```bash
python3 -m http.server 4173
```

Open the [modern portfolio](http://localhost:4173/index.html) or the [classic portfolio](http://localhost:4173/index-classic.html). Use either portfolio to launch an app, or open its `/apps/<slug>/index.html` route directly.

## Repository layout

| Path | Contents |
| --- | --- |
| [`index.html`](index.html) and [`v1/`](v1/) | Modern portfolio and its frontend assets |
| [`index-classic.html`](index-classic.html) and [`v0/`](v0/) | Classic terminal portfolio and its frontend assets |
| [`projects.js`](projects.js) | Project metadata and icons used by both portfolios |
| [`apps/`](apps/) | Self-contained browser apps with their own entry points and assets |
| [`resource/`](resource/) | Resume files and shared images |

## Contributing

Add the app under `apps/<kebab-case-slug>/`, register it in `projects.js`, and update the project list above. Keep local asset paths relative and verify that both portfolio views open the app. See the [project playbook](PROJECT_PLAYBOOK.md) and [repository guidelines](AGENTS.md) for development and testing details.

GitHub Pages publishes the portfolio from `main`. The custom domain is configured in [`CNAME`](CNAME).
