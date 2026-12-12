"use strict";

import { repoLibrary } from "./repo-library.js";
import {
	hnDiscussion,
	loadHn,
	loadHnComments,
	loadLatestRelease,
	loadServices,
	loadSnapshots,
	readLocal,
	writeLocal,
} from "./feeds.js";

const $ = (id) => document.getElementById(id);
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const time = new Intl.DateTimeFormat(undefined, {
	dateStyle: "medium",
	timeStyle: "short",
});
const number = new Intl.NumberFormat();
const repoPattern = /^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i;
const maxWatched = 8;
const oldSettings = new URLSearchParams(location.search);
if (oldSettings.has("user") || oldSettings.has("theme")) {
	location.replace(`tools.html${location.search}${location.hash}`);
} else {
	startBriefing();
}

function node(tag, className, text) {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
}

function link(text, url, className) {
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
			throw new Error("Unsupported URL");
		const anchor = node("a", className, text);
		anchor.href = parsed.href;
		return anchor;
	} catch {
		return node("span", className, text);
	}
}

function action(text, run) {
	const button = node("button", "text-button", text);
	button.type = "button";
	button.addEventListener("click", run);
	return button;
}

function renderList(target, items, render, empty) {
	target.replaceChildren(
		...(items.length ? items.map(render) : [node("p", "empty", empty)]),
	);
}

function formatted(formatter, value) {
	const date = new Date(value);
	return Number.isFinite(date.getTime()) ? formatter.format(date) : "";
}

function age(seconds) {
	const minutes = Math.max(0, Math.floor((Date.now() / 1000 - seconds) / 60));
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function hostname(url) {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return "news.ycombinator.com";
	}
}

function plainText(html) {
	const template = document.createElement("template");
	template.innerHTML = html.replace(/<\/?p\b[^>]*>|<br\s*\/?\s*>/gi, "\n");
	return template.content.textContent.trim();
}

function timestamp(target, record, label) {
	const stale =
		record?.stale ||
		(record && Date.now() - Date.parse(record.at) > 26 * 3600000);
	target.dataset.state = stale ? "stale" : "";
	target.textContent = record
		? `${label} · ${stale ? "Cached " : "Updated "}${formatted(time, record.at)}`
		: `${label} · unavailable`;
}

function item(title, url, meta, description) {
	const article = node("article", "feed-item");
	const header = node("div", "item-head");
	header.append(link(title, url, "item-title"));
	if (meta) header.append(node("span", "meta", meta));
	article.append(header);
	if (description) article.append(node("p", "item-text", description));
	return article;
}

function selectFilter(container, onChange) {
	container.addEventListener("click", (event) => {
		const button = event.target.closest("button[data-feed]");
		if (!button || button.getAttribute("aria-pressed") === "true") return;
		for (const candidate of container.querySelectorAll("button")) {
			candidate.setAttribute("aria-pressed", String(candidate === button));
		}
		onChange(button.dataset.feed);
	});
}

function startRepoLibrary() {
	const category = $("library-category");
	const search = $("library-search");
	const more = $("library-more");
	const list = $("library-list");
	const progress = $("library-progress");
	const status = $("library-status");
	const fallback = $("library-copy-fallback");
	const records = Object.values(repoLibrary).flat();
	const checked = new Set(readLocal("library-checked", []));
	const repoUrl = (name) => `https://github.com/${name}`;
	const starter = new Set([
		"obra/superpowers",
		"thedotmack/claude-mem",
		"upstash/context7",
		"yamadashy/repomix",
	]);
	let limit = 8;

	category.append(...Object.keys(repoLibrary).map((name) => new Option(name)));
	category.append(new Option("All categories"));
	$("library-starter").replaceChildren(
		...records
			.filter(([repo]) => starter.has(repo))
			.map(([repo, title]) => {
				const row = node("li");
				row.append(link(title, repoUrl(repo)));
				return row;
			}),
	);

	function renderProgress() {
		const reviewed = records.filter(([repo]) => checked.has(repo)).length;
		progress.textContent = `${reviewed} of ${records.length} reviewed`;
	}

	function render() {
		const source = repoLibrary[category.value] ?? records;
		const query = search.value.trim().toLowerCase();
		const matches = source.filter((record) =>
			record.join(" ").toLowerCase().includes(query),
		);
		const rows = matches.slice(0, limit).map(([repo, title, description]) => {
			const row = node("li", "library-row");
			const checkbox = node("input");
			checkbox.type = "checkbox";
			checkbox.checked = checked.has(repo);
			checkbox.setAttribute("aria-label", `Mark ${title} reviewed`);
			checkbox.addEventListener("change", () => {
				if (checkbox.checked) checked.add(repo);
				else checked.delete(repo);
				status.textContent = writeLocal("library-checked", [...checked])
					? ""
					: "Browser storage is unavailable. Checkmarks last for this visit.";
				renderProgress();
			});
			const content = node("div");
			content.append(
				link(title, repoUrl(repo), "item-title"),
				node("p", "item-text", description),
			);
			row.append(checkbox, content);
			return row;
		});
		list.replaceChildren(
			...(rows.length ? rows : [node("li", "empty", "No repositories match.")]),
		);
		more.hidden = matches.length <= limit;
		renderProgress();
	}

	for (const [control, event] of [
		[category, "change"],
		[search, "input"],
	]) {
		control.addEventListener(event, () => {
			limit = 8;
			render();
		});
	}
	more.addEventListener("click", () => {
		const index = list.children.length;
		limit += 8;
		render();
		list.children[index]?.querySelector("a")?.focus();
	});
	$("library-copy").addEventListener("click", async () => {
		const text = records.map(([repo]) => repoUrl(repo)).join("\n");
		try {
			await navigator.clipboard.writeText(text);
			status.textContent = `Copied ${records.length} GitHub links.`;
			fallback.hidden = true;
		} catch {
			fallback.value = text;
			fallback.hidden = false;
			fallback.select();
			status.textContent = "Links selected. Use your browser’s copy shortcut.";
		}
	});
	render();
}

function startBriefing() {
	startRepoLibrary();
	const state = {
		hn: "top",
		hnLimit: 7,
		hnRecord: null,
		hnRequest: 0,
		repo: "featured",
		repoLimit: 6,
		newsLimit: 6,
		snapshots: {},
		watched: readLocal("watched", []),
		saved: readLocal("saved", []),
		watchRequest: 0,
	};
	const edition = $("edition-date");
	edition.dateTime = new Date().toISOString();
	edition.textContent = formatted(day, Date.now());

	function saveButton(entry) {
		const saved = () =>
			state.saved.some((candidate) => candidate.url === entry.url);
		const button = action("", () => {
			state.saved = saved()
				? state.saved.filter((candidate) => candidate.url !== entry.url)
				: [entry, ...state.saved];
			const persisted = writeLocal("saved", state.saved);
			$("save-status").textContent = persisted
				? saved()
					? `Saved ${entry.title}.`
					: `Removed ${entry.title}.`
				: "Browser storage is unavailable. Changes last for this visit.";
			renderSaved();
			for (const current of document.querySelectorAll("button[data-save]")) {
				if (current.dataset.save === entry.url) updateButton(current);
			}
		});
		function updateButton(target) {
			target.textContent = saved() ? "Saved" : "Save";
			target.setAttribute("aria-pressed", String(saved()));
		}
		button.dataset.save = entry.url;
		button.setAttribute("aria-label", `Save ${entry.title}`);
		updateButton(button);
		return button;
	}

	function renderSaved() {
		renderList(
			$("saved-list"),
			state.saved,
			(entry) => {
				const article = item(entry.title, entry.url, entry.type);
				article.append(saveButton(entry));
				return article;
			},
			"Save a story or repository to find it here later.",
		);
	}

	function storyRow(story) {
		const discussion = hnDiscussion(story.id);
		const url = story.url || discussion;
		const article = item(story.title, url, `${story.score ?? 0} pts`);
		article.append(
			node(
				"p",
				"item-text",
				`${hostname(url)} · ${age(story.time)} · ${story.by}`,
			),
		);
		const actions = node("div", "item-actions");
		const count = story.descendants ?? 0;
		actions.append(
			link(
				`${count} ${count === 1 ? "comment" : "comments"} on HN`,
				discussion,
			),
			saveButton({
				title: story.title,
				url,
				type: "Hacker News",
			}),
		);
		article.append(actions);
		if (story.text || story.kids?.length) {
			const details = node("details");
			const content = node("div", "detail-content");
			details.append(node("summary", "", "Preview discussion"), content);
			details.addEventListener("toggle", async () => {
				if (!details.open || content.childElementCount) return;
				if (story.text)
					content.append(node("p", "item-text", plainText(story.text)));
				if (!story.kids?.length) return;
				const feedback = node("p", "empty", "Loading comments…");
				content.append(feedback);
				const comments = await loadHnComments(story.kids);
				feedback.remove();
				if (!comments.length)
					content.append(
						node(
							"p",
							"empty",
							"Comments unavailable. Open the full thread on Hacker News.",
						),
					);
				for (const comment of comments) {
					const row = node("div", "discussion-line");
					row.append(
						link(
							comment.by || "Hacker News comment",
							hnDiscussion(comment.id),
							"meta",
						),
						node("p", "item-text", plainText(comment.text)),
					);
					content.append(row);
				}
			});
			article.append(details);
		}
		return article;
	}

	function renderHn() {
		const record = state.hnRecord;
		timestamp($("hn-status"), record, "Hacker News API");
		const stories = record?.data ?? [];
		renderList(
			$("hn-list"),
			stories.slice(0, state.hnLimit),
			storyRow,
			record
				? "This feed has no stories right now."
				: "Could not load this feed. Refresh to try again.",
		);
		$("hn-more").hidden = stories.length <= state.hnLimit;
	}

	async function updateHn(refresh = false) {
		const feed = state.hn;
		const request = ++state.hnRequest;
		if (!state.hnRecord) $("hn-status").textContent = "Loading Hacker News…";
		try {
			const record = await loadHn(feed, refresh);
			if (request === state.hnRequest) state.hnRecord = record;
		} catch {
			if (request === state.hnRequest) {
				const backup = state.snapshots[`hn-${feed}`];
				state.hnRecord = backup ? { ...backup, stale: true } : null;
			}
		}
		if (request === state.hnRequest) renderHn();
	}

	function repoRow(repo) {
		const stars =
			repo.gain > 0
				? `+${number.format(repo.gain)} stars`
				: `${number.format(repo.stars)} stars`;
		const article = item(
			repo.name,
			repo.url,
			stars,
			repo.reason || repo.description,
		);
		const actions = node("div", "item-actions");
		const watched = () =>
			state.watched.some(
				(name) => name.toLowerCase() === repo.name.toLowerCase(),
			);
		const watch = action(watched() ? "Watching" : "Watch releases", () => {
			addWatch(repo.name);
			watch.textContent = watched() ? "Watching" : "Watch releases";
			watch.setAttribute("aria-pressed", String(watched()));
		});
		watch.setAttribute("aria-label", `Watch releases for ${repo.name}`);
		watch.setAttribute("aria-pressed", String(watched()));
		actions.append(
			watch,
			saveButton({ title: repo.name, url: repo.url, type: "Repository" }),
		);
		if (repo.skill) actions.append(link("View SKILL.md", repo.skill));
		article.append(actions);
		const details = node("details");
		const meta = [
			repo.language,
			repo.license && repo.license !== "NOASSERTION" ? repo.license : null,
			repo.pushed ? `Last push ${formatted(day, repo.pushed)}` : null,
			repo.since ? `Growth since ${repo.since}` : null,
		]
			.filter(Boolean)
			.join(" · ");
		details.append(node("summary", "", "Repository details"));
		const content = node("div", "detail-content");
		content.append(
			node("p", "meta", meta),
			node("p", "item-text", repo.topics?.join(" · ") || "No topics listed."),
		);
		details.addEventListener("toggle", async () => {
			if (!details.open || content.querySelector(".release-preview")) return;
			const preview = node(
				"p",
				"item-text release-preview",
				"Checking the latest release…",
			);
			content.append(preview);
			try {
				const { data: release } = await loadLatestRelease(repo.name);
				preview.replaceChildren(
					...(release
						? [
								link(release.title, release.url),
								` · ${formatted(day, release.date)}`,
							]
						: ["No stable GitHub release found."]),
				);
			} catch {
				preview.textContent = "Release feed unavailable.";
			}
		});
		details.append(content);
		article.append(details);
		return article;
	}

	function renderRepos(updateLanguages = false) {
		const record = state.snapshots[state.repo];
		const repos = record?.data ?? [];
		const select = $("repo-language");
		if (updateLanguages) {
			const previous = select.value;
			const languages = [
				...new Set(repos.map((repo) => repo.language).filter(Boolean)),
			].sort();
			select.replaceChildren(
				new Option("All languages", ""),
				...languages.map((language) => new Option(language)),
			);
			select.value = languages.includes(previous) ? previous : "";
		}
		const query = $("repo-search").value.trim().toLowerCase();
		const filtered = repos.filter(
			(repo) =>
				(!select.value || select.value === repo.language) &&
				`${repo.name} ${repo.description} ${repo.topics?.join(" ")}`
					.toLowerCase()
					.includes(query),
		);
		timestamp($("repo-status"), record, "GitHub snapshot");
		const empty =
			state.repo === "rising" && (!record || !repos.length)
				? "Rising appears after repeat GitHub samples show positive star growth."
				: record
					? "No repositories match."
					: "Snapshot unavailable. Refresh to try again.";
		renderList(
			$("repo-list"),
			filtered.slice(0, state.repoLimit),
			repoRow,
			empty,
		);
		$("repo-more").hidden = filtered.length <= state.repoLimit;
	}

	function renderNews() {
		const records = [
			state.snapshots.lobsters,
			state.snapshots.changelog,
		].filter(Boolean);
		const unique = new Map();
		for (const record of records) {
			for (const entry of record.data) {
				try {
					const url = new URL(entry.url);
					url.hash = "";
					for (const key of [...url.searchParams.keys()]) {
						if (key.startsWith("utm_")) url.searchParams.delete(key);
					}
					unique.set(url.href.replace(/\/$/, ""), entry);
				} catch {
					continue;
				}
			}
		}
		const headlines = [...unique.values()].sort(
			(a, b) => Date.parse(b.date) - Date.parse(a.date),
		);
		$("news-status").textContent = records.length
			? records
					.map(
						(record) =>
							`${record.data[0]?.source || "Feed"} · ${formatted(time, record.at)}`,
					)
					.join(" / ")
			: "Engineering news · unavailable";
		$("news-status").dataset.state = records.some(
			(record) => Date.now() - Date.parse(record.at) > 26 * 3600000,
		)
			? "stale"
			: "";
		renderList(
			$("news-list"),
			headlines.slice(0, state.newsLimit),
			(entry) => {
				const article = item(
					entry.title,
					entry.url,
					formatted(day, entry.date),
					entry.source,
				);
				article.append(
					saveButton({
						title: entry.title,
						url: entry.url,
						type: entry.source,
					}),
				);
				return article;
			},
			"No headlines available. Refresh to try again.",
		);
		$("news-more").hidden = headlines.length <= state.newsLimit;
	}

	function addWatch(raw) {
		const name = raw.trim();
		const status = $("watch-status");
		if (!repoPattern.test(name) || [".", ".."].includes(name.split("/")[1])) {
			status.textContent = "Enter a GitHub repository as owner/repository.";
			return false;
		}
		if (
			state.watched.some((repo) => repo.toLowerCase() === name.toLowerCase())
		) {
			status.textContent = `Already watching ${name}.`;
			return true;
		}
		if (state.watched.length >= maxWatched) {
			status.textContent = `You can watch up to ${maxWatched} repositories. Remove one to add another.`;
			return false;
		}
		state.watched.push(name);
		writeLocal("watched", state.watched);
		renderWatch();
		return true;
	}

	function removeWatch(name) {
		state.watched = state.watched.filter((repo) => repo !== name);
		writeLocal("watched", state.watched);
		renderRepos();
		renderWatch();
	}

	async function renderWatch(refresh = false) {
		const request = ++state.watchRequest;
		const names = [...state.watched];
		const status = $("watch-status");
		status.textContent = names.length ? "Checking latest stable releases…" : "";
		if (!names.length) {
			renderList($("watch-list"), [], null, "No repositories watched yet.");
			return;
		}
		const results = await Promise.allSettled(
			names.map((name) => loadLatestRelease(name, refresh)),
		);
		if (request !== state.watchRequest) return;
		status.textContent = `${names.length} of ${maxWatched} repositories watched`;
		renderList(
			$("watch-list"),
			names,
			(name) => {
				const record = results[names.indexOf(name)].value;
				const release = record?.data;
				const repoUrl = `https://github.com/${name}`;
				const article = item(
					name,
					repoUrl,
					"",
					release
						? ""
						: record
							? "No stable GitHub release found."
							: "Release feed unavailable.",
				);
				if (release)
					article.append(
						link(release.title, release.url, "section-link"),
						node("p", "meta", formatted(day, release.date)),
					);
				if (record) {
					const checked = node("p", "source-status");
					timestamp(checked, record, "GitHub Releases");
					article.append(checked);
				}
				article.append(action("Unwatch", () => removeWatch(name)));
				return article;
			},
			"",
		);
	}

	function renderSecurity() {
		const record = state.snapshots.kev;
		timestamp($("kev-status"), record, "CISA catalog");
		renderList(
			$("kev-list"),
			record?.data.items.slice(0, 5) ?? [],
			(entry) =>
				item(
					entry.cveID,
					`https://www.cve.org/CVERecord?id=${encodeURIComponent(entry.cveID)}`,
					entry.dateAdded,
					`${entry.vendorProject} · ${entry.product} · ${entry.vulnerabilityName}`,
				),
			"Advisories unavailable. Open the CISA catalog for the latest entries.",
		);
		const radar = state.snapshots.radar;
		const container = $("radar-data");
		container.replaceChildren();
		if (!radar?.data.points?.length) {
			container.append(
				node(
					"p",
					"item-text",
					"Cloudflare Radar has the public view of mitigated DDoS activity.",
				),
			);
			return;
		}
		const points = radar.data.points;
		const ns = "http://www.w3.org/2000/svg";
		const chart = document.createElementNS(ns, "svg");
		const title = document.createElementNS(ns, "title");
		title.id = "radar-title";
		title.textContent =
			"Relative application-layer DDoS activity observed by Cloudflare";
		chart.setAttribute("viewBox", "0 0 480 112");
		chart.setAttribute("role", "img");
		chart.setAttribute("aria-labelledby", title.id);
		chart.append(title);
		const series = document.createElementNS(ns, "polyline");
		const maximum = Math.max(...points.map(({ value }) => value), 1);
		series.setAttribute(
			"points",
			points
				.map(
					({ value }, i) =>
						`${4 + (i * 472) / Math.max(1, points.length - 1)},${108 - (value / maximum) * 102}`,
				)
				.join(" "),
		);
		series.setAttribute("fill", "none");
		series.setAttribute("stroke", "currentColor");
		series.setAttribute("stroke-width", "2");
		chart.append(series);
		const range = node(
			"p",
			"meta",
			`${formatted(day, points[0].at)} – ${formatted(day, points.at(-1).at)} · Relative volume`,
		);
		const checked = node("p", "source-status");
		timestamp(
			checked,
			{ ...radar, at: radar.data.updated || radar.at },
			"Cloudflare Radar",
		);
		const values = node("details");
		values.append(node("summary", "", "Daily values"));
		const list = node("ul", "meta");
		for (const point of points)
			list.append(
				node(
					"li",
					"",
					`${formatted(day, point.at)} · ${number.format(point.value)}`,
				),
			);
		values.append(list);
		container.append(chart, range, checked, values);
	}

	let services = [];
	function renderServiceResults() {
		renderList(
			$("service-list"),
			services,
			({ name, key, url, record }) => {
				const snapshot = state.snapshots[key];
				const status = record?.data ?? snapshot?.data;
				const article = item(name, url, "", "");
				const label = node(
					"p",
					"item-text service-state",
					status?.description ?? "Status unavailable",
				);
				label.dataset.indicator = status?.indicator ?? "unknown";
				const checked = node("p", "source-status");
				timestamp(
					checked,
					record ?? (snapshot && { ...snapshot, stale: true }),
					"Provider status",
				);
				article.append(label, checked);
				for (const incident of status?.incidents ?? [])
					article.append(link(incident.name, incident.url, "section-link"));
				return article;
			},
			"Service status unavailable.",
		);
	}

	async function refreshFeeds(refresh = false) {
		const button = $("refresh");
		button.disabled = true;
		const snapshots = loadSnapshots(refresh, (data) => {
			state.snapshots = data;
			renderRepos(true);
			renderNews();
			renderSecurity();
			if (!state.hnRecord && data[`hn-${state.hn}`]) {
				state.hnRecord = { ...data[`hn-${state.hn}`], stale: true };
				renderHn();
			}
			if (services.length) renderServiceResults();
		});
		const status = loadServices(refresh).then((data) => {
			services = data;
			$("service-status").textContent = "Official provider feeds";
			renderServiceResults();
		});
		await Promise.allSettled([
			snapshots,
			status,
			updateHn(refresh),
			renderWatch(refresh),
		]);
		button.disabled = false;
	}

	selectFilter($("hn-filter"), (feed) => {
		state.hn = feed;
		state.hnLimit = 7;
		const record = state.snapshots[`hn-${feed}`];
		state.hnRecord = record ? { ...record, stale: true } : null;
		if (record) renderHn();
		else $("hn-list").replaceChildren();
		$("hn-more").hidden = true;
		updateHn();
	});
	selectFilter($("repo-filter"), (feed) => {
		state.repo = feed;
		state.repoLimit = 6;
		renderRepos(true);
	});
	for (const [button, field, render] of [
		["hn-more", "hnLimit", renderHn],
		["repo-more", "repoLimit", renderRepos],
		["news-more", "newsLimit", renderNews],
	])
		$(button).addEventListener("click", () => {
			state[field] += 7;
			render();
		});

	$("repo-search").addEventListener("input", () => renderRepos());
	$("repo-language").addEventListener("change", () => renderRepos());
	$("refresh").addEventListener("click", () => refreshFeeds(true));
	$("watch-form").addEventListener("submit", (event) => {
		event.preventDefault();
		if (addWatch($("watch-input").value)) {
			$("watch-input").value = "";
			renderRepos();
		}
	});
	renderSaved();
	refreshFeeds();
}
