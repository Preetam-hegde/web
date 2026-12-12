# DevPulse

A one-screen developer monitor in the style of World Monitor: a live infrastructure map, incidents, news, security advisories, models, repos, packages and runtime lifecycles. Open `index.html` from a static web server. The GitHub profile, npm, browser, network, and Plausible dashboards stay separate at `tools.html`. Existing `?user=…` and `?theme=…` links open Tools.

## Map and controls

- Layers: Cloudflare edge status (live), Google Cloud regions with active incidents (live), AWS regions (location only), USGS earthquakes M4.5+ (live), and tech headquarters (static).
- Drag to pan; use the buttons, double-click, pinch or modifier-scroll to zoom. The time range filters earthquakes and resolved cloud incidents.
- `⌘K` or `/` searches the loaded items in every panel. The view tabs and Panels menu choose what is shown.
- The browser also reads provider status pages, the GitHub Advisory Database, Hugging Face, DEV Community, Stack Overflow, the npm downloads API and endoflife.date directly, with local caching. Coastlines and edge-site coordinates come from jsDelivr.

## Data and refresh

- Hacker News and official provider status feeds refresh on demand, with browser caching when requests fail. Discussions load when expanded. The release watch reads public GitHub releases and excludes drafts and prereleases.
- GitHub discovery, Lobsters, GitHub Changelog, CISA, and fallback items come from a timestamped JSON snapshot. Featured is curated. Popular ranks active repositories by total stars. New covers repositories created in the last 30 days. Rising ranks positive star gains among sampled repositories after a prior-day sample exists, and each entry identifies its baseline date.
- `.github/workflows/devpulse-feeds.yml` refreshes the snapshot every six hours and can run manually. It publishes only to the `devpulse-data` branch, which the page reads from raw GitHub content. A bundled snapshot supplies the first visit and protects against a failed refresh. A source that fails retains its previous data and timestamp.
- The public Cloudflare Radar dashboard is linked by default. To include its aggregate DDoS chart, set the repository Actions secret `CLOUDFLARE_RADAR_TOKEN` to a read token authorized for the Radar API. The collector publishes only daily relative volumes and timestamps.
- Saved items and release watches are stored in this browser. Each visitor can watch up to eight repos to limit anonymous GitHub traffic.

Run the bundled snapshot refresh locally with Python 3.10+ from the repository root:

```sh
python3 apps/live-analytics-dashboard/data/collect.py apps/live-analytics-dashboard/data/feeds.json
```

The collector can use the optional `GITHUB_TOKEN` for higher API limits. Browser code never receives either token.

## Local Plausible proxy

An optional Node proxy serves both pages and exposes `POST /api/plausible`. Only the local proxy reads the API key from the environment.

```sh
cd apps/live-analytics-dashboard/proxy
PLAUSIBLE_API_KEY=your_token_here npm start
```

Open <http://localhost:4173/tools.html>, enable **Use Local Plausible Proxy**, set the **Plausible Site ID**, and leave the API key field blank.
