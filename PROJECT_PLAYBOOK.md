# Project Playbook

Maintenance guide for the portfolio and its mini-apps. See [AGENTS.md](AGENTS.md) for contributor conventions and [README.md](README.md) for the project list.

## Repository map

| Path | Purpose |
| --- | --- |
| `index.html`, `v1/home.css`, `v1/script.js`, `v1/ansi.js` | Modern portfolio, including the experience section and project cards |
| `index-classic.html`, `v0/style.css`, `v0/script.js` | Classic terminal-style portfolio |
| `projects.js` | Shared project catalog and Lucide icon definitions used by both portfolios |
| `resource/` | Resume Markdown and PDF, the classic resume parser, and shared images |
| `apps/<slug>/` | Self-contained mini-apps, each with its own entry point and assets |

The portfolio is served as static HTML, CSS, and JavaScript from the repository root. Use relative paths for repository assets and app links so they resolve on GitHub Pages and from a local server. Keep app-specific dependencies and integrations inside the app folder.

## Run locally

From the repository root, start a static server.

```bash
python3 -m http.server 4173
```

Open [the modern portfolio](http://localhost:4173/index.html) and [the classic portfolio](http://localhost:4173/index-classic.html). The server also exposes each local app at `/apps/<slug>/index.html`.

## Add or update a project

1. For a local app, create `apps/<slug>/index.html` and keep its assets inside the app folder. Use a lowercase kebab-case slug such as `aim-trainer`.
2. Add or edit one entry in the `projects` array in `projects.js`. Set `name`, `category`, `description`, `tech` (an array of strings), `icon`, and `link`. Use an existing category such as `games`, `personal`, or `fcc` when it fits. Use `apps/<slug>/index.html` for local apps and the full HTTPS URL for externally hosted projects.
3. Set `icon` to a key in `projectIcons`. If a new [Lucide icon](https://lucide.dev/icons) is needed, add its inner SVG markup to that map and let the UI set its color.
4. For the modern portfolio, add a short `blurb` for a playground card or a `story` for a card in Selected work. Cards without a `story` appear in the filterable playground. The `featured` flag sets the **Live product** label. The classic portfolio uses `description`.
5. Set `shot` to a relative screenshot path. Put new portfolio screenshots in `resource/Image/projects/` and use a 16:10 image, ideally 960 × 600 for Selected work or 640 × 400 for the playground. Cards use the project icon when `shot` is omitted.
6. Update the project list in `README.md`. Check that the entry opens from both portfolios and that its category filter and screenshot work in the modern portfolio.

## Update the resume

- **Classic portfolio.** Edit `resource/RESUME.md`. Preserve the heading and bullet structure read by `resource/resume-common.js` and confirm the terminal resume views load.
- **Modern portfolio.** Edit the Experience section in `index.html` when resume changes affect the content shown there. The modern page links to the PDF and stores its Experience content directly in the HTML.
- **PDF.** Replace `resource/pdf/Preetam_resume_2026.pdf` when the filename stays the same. If you rename it, update the links and terminal references in `index.html`, `index-classic.html`, and `v0/script.js`, along with any documentation. If the year changes, update the visible PDF label on the modern page.

## Validate changes

- Open both portfolios from the local server. Check project links, filters, resume content, and PDF downloads. If you change themes, check the modern time-based colors and the classic theme switcher.
- For homepage layout changes, check desktop, intermediate, and narrow widths. Use widths such as 643px and 320px to catch navigation wrapping and horizontal overflow.
- For new apps, open the app route in Chromium and Firefox and check the browser console for errors. Follow any app-specific testing instructions in its README.

Run the checks relevant to the change from the repository root.

```bash
find apps -maxdepth 1 -mindepth 1 -type d | sort
rg -n 'apps/[A-Z]' -g '*.html' -g '*.js' -g '*.md'
rg -n 'Preetam_resume_2026\.pdf|resource/RESUME\.md' index.html index-classic.html v0/script.js
node --check v1/script.js && node --check v1/ansi.js
npx prettier@latest --check "**/*.{html,css,js}" --use-tabs
```

## Deploy

GitHub Pages publishes from `main`. The custom domain is `preetamhegde.in`, configured in [CNAME](CNAME). Once Pages finishes deploying, hard-refresh the [modern portfolio](https://preetamhegde.in/) and [classic portfolio](https://preetamhegde.in/index-classic.html), then open the changed app or asset from the live site.

## App and website releases

[Release history](apps/releases.html) reads [apps/releases.json](apps/releases.json). Add a new entry at the top when preparing a release. Use a unique `YYYY.MM.DD.N` ID and record the changes visitors can see. Put website changes in `site` and app changes in `apps`, keyed by the folder slug. Each app takes a `notes` array and can include its own `version` label. Record only affected apps. An app without recorded changes still opens normally.

The Apps directory uses the most recent release that mentions an app as the version query on its entry URL. The release page revalidates the shared JSON with the server. GitHub Pages publishes these files with the rest of the site. External apps are deployed independently.

The entry URL version refreshes the app document. If an app keeps long-lived asset URLs or uses an offline service worker, bump its affected asset versions using that app's existing scheme. Faceoff uses a separate commit hook.

### Faceoff versions

Enable the tracked hook once in a new checkout with `git config --local core.hooksPath .githooks`. Check for existing hooks before switching directories. A commit with staged runtime changes under `apps/faceoff` advances the public release name and the offline cache counter. Reloading the app, running tests, updating documentation or committing another app leaves the release alone. The first named release is v1 · Wobbly Waffle, using cache 41 to avoid reusing an older cache.

Stage a new entry in `apps/releases.json` with the changes users will see. The hook fills in the version. If no new entry exists, the hook generates one from the changed areas. It checks the previous commit to make retries idempotent and stops before overwriting unstaged edits to files it needs to stamp. The hook runs locally, so commits made through GitHub’s web editor or with hooks disabled bypass it.
