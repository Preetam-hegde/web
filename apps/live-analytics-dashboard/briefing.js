"use strict";

import "./monitor.js";
import "./panels.js";
import { repoLibrary } from "./repo-library.js";
import {
	hnDiscussion,
	loadHn,
	loadHnComments,
	loadLatestRelease,
	loadSnapshots,
	readLocal,
	writeLocal,
} from "./feeds.js";
import {
	$,
	age,
	day,
	emit,
	formatted,
	item,
	link,
	node,
	number,
	renderList,
	selectFilter,
	svg,
	time,
	timestamp,
} from "./ui.js";

const repoPattern = /^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i;
const maxWatched = 8;
const modelBoards = {
	arenaText: {
		method: "Human preference on text prompts.",
		source: "https://arena.ai/leaderboard/chat/text",
		score: "Arena rating",
		evidence: "Votes",
	},
	arenaWebdev: {
		method: "Human preference on generated websites.",
		source: "https://arena.ai/leaderboard/code/webdev",
		score: "Arena rating",
		evidence: "Votes",
	},
	arenaAgent: {
		method: "Overall index from Arena Agent Mode sessions.",
		source: "https://arena.ai/leaderboard/agent",
		score: "Agent index",
		evidence: "Sessions",
	},
};
const oldSettings = new URLSearchParams(location.search);
if (oldSettings.has("user") || oldSettings.has("theme")) {
	location.replace(`tools.html${location.search}${location.hash}`);
} else {
	startBriefing();
}

function action(text, run) {
	const button = node("button", "text-button", text);
	button.type = "button";
	button.addEventListener("click", run);
	return button;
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

function startRepoLibrary() {
	const search = $("library-search");
	const more = $("library-more");
	const list = $("library-list");
	const status = $("library-status");
	const fallback = $("library-copy-fallback");
	const groups = Object.entries(repoLibrary);
	const records = groups.flatMap(([group, entries], index) =>
		entries.map((record) => ({ record, group, tone: index % 6 })),
	);
	const checked = new Set(readLocal("library-checked", []));
	const repoUrl = (name) => `https://github.com/${name}`;
	const starter = new Set([
		"obra/superpowers",
		"thedotmack/claude-mem",
		"upstash/context7",
		"yamadashy/repomix",
	]);
	let category = groups[0][0];
	let limit = 12;

	const tabs = [["All", records], ...groups].map(([name], index) => {
		const tab = node("button", "shelf");
		tab.type = "button";
		tab.dataset.name = name;
		if (index) tab.dataset.tone = (index - 1) % 6;
		const ring = node("span", "shelf-ring");
		tab.append(ring, node("b", "", name), node("small", ""));
		tab.addEventListener("click", () => {
			category = name;
			limit = 12;
			render();
		});
		return tab;
	});
	$("library-shelves").replaceChildren(...tabs);

	function renderProgress() {
		for (const tab of tabs) {
			const name = tab.dataset.name;
			const members = records.filter(
				({ group }) => name === "All" || group === name,
			);
			const done = members.filter(({ record }) =>
				checked.has(record[0]),
			).length;
			tab.setAttribute("aria-pressed", String(name === category));
			tab.querySelector("small").textContent = `${done} / ${members.length}`;
			tab.firstChild.style.setProperty(
				"--done",
				`${(done / members.length) * 100}%`,
			);
		}
	}

	function card({ record: [repo, title, description], group, tone }) {
		const row = node("li", "library-row");
		row.dataset.tone = tone;
		const owner = repo.split("/")[0];
		const avatar = node("span", "avatar", title.slice(0, 1));
		const image = node("img");
		image.src = `https://github.com/${owner}.png?size=96`;
		image.alt = "";
		image.loading = "lazy";
		image.addEventListener("error", () => image.remove());
		avatar.append(image);
		const content = node("div", "tile-body");
		content.append(
			link(title, repoUrl(repo), "item-title"),
			node("span", "meta", owner),
			node("p", "item-text", description),
		);
		const foot = node("div", "tile-foot");
		foot.append(node("span", "tag", group));
		if (starter.has(repo)) foot.append(node("span", "tag pick", "★ Start here"));
		const toggle = node("label", "review");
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
		toggle.append(checkbox, "Reviewed");
		foot.append(toggle);
		row.append(avatar, content, foot);
		return row;
	}

	function render() {
		const query = search.value.trim().toLowerCase();
		const matches = records
			.filter(
				({ record, group }) =>
					(category === "All" || group === category) &&
					record.join(" ").toLowerCase().includes(query),
			)
			.sort(
				(a, b) => starter.has(b.record[0]) - starter.has(a.record[0]),
			);
		list.replaceChildren(
			...(matches.length
				? matches.slice(0, limit).map(card)
				: [node("li", "empty", "No repositories match.")]),
		);
		more.hidden = matches.length <= limit;
		renderProgress();
	}

	search.addEventListener("input", () => {
		limit = 12;
		render();
	});
	more.addEventListener("click", () => {
		const index = list.children.length;
		limit += 12;
		render();
		list.children[index]?.querySelector("a")?.focus();
	});
	$("library-copy").addEventListener("click", async () => {
		const text = records.map(({ record }) => repoUrl(record[0])).join("\n");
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
		hnLimit: 30,
		hnRecord: null,
		hnRequest: 0,
		metric: "comments",
		activityStory: null,
		repo: "featured",
		repoLimit: 12,
		modelBoard: "arenaText",
		modelLimit: 20,
		newsLimit: 30,
		snapshots: {},
		watched: readLocal("watched", []),
		saved: readLocal("saved", []),
		watchRequest: 0,
	};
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

	function renderActivity() {
		const plot = $("activity-points");
		const scale = $("activity-scale");
		const axis = $("activity-axis");
		const detail = $("activity-detail");
		const feed = { top: "Top", new: "New", ask: "Ask HN", show: "Show HN" }[
			state.hn
		];
		const hours = Number($("activity-range").value);
		const now = Date.now() / 1000;
		const cutoff = hours ? now - hours * 3600 : 0;
		const stories = (state.hnRecord?.data ?? [])
			.filter(
				({ time }) => Number.isFinite(time) && time >= cutoff && time <= now,
			)
			.slice(0, 12)
			.sort((a, b) => a.time - b.time);
		plot.replaceChildren();
		scale.replaceChildren();
		axis.replaceChildren();
		detail.replaceChildren();
		if (!stories.length) {
			$("activity-status").textContent = `${feed} · No stories to plot`;
			detail.textContent = state.hnRecord
				? "Try a wider window or switch Hacker News feeds."
				: "The chart fills when the Hacker News feed loads.";
			return;
		}

		$("activity-status").textContent =
			`${feed} · ${stories.length} stories by posting time`;
		const count = (story) =>
			(state.metric === "points" ? story.score : story.descendants) ?? 0;
		const largest = Math.max(2, ...stories.map(count));
		const interval = 10 ** Math.floor(Math.log10(largest / 2));
		const ceiling = Math.ceil(largest / (2 * interval)) * 2 * interval;
		const start = cutoff || stories[0].time;
		const end = hours ? now : Math.max(start + 60, stories.at(-1).time);
		scale.append(
			...[ceiling, ceiling / 2, 0].map((tick) =>
				node("span", "", number.format(tick)),
			),
		);
		axis.append(
			node("span", "", formatted(time, start * 1000)),
			node("span", "", formatted(time, end * 1000)),
		);
		const active =
			stories.find(({ id }) => id === state.activityStory) ??
			stories.reduce((lead, story) =>
				count(story) > count(lead) ? story : lead,
			);
		const markers = stories.map((story) => {
			const marker = node("button", "activity-point");
			marker.type = "button";
			marker.style.setProperty(
				"--x",
				`${((story.time - start) / (end - start)) * 100}%`,
			);
			marker.style.setProperty("--y", `${(count(story) / ceiling) * 100}%`);
			marker.setAttribute(
				"aria-label",
				`${story.title}, ${count(story)} ${state.metric}, posted ${formatted(time, story.time * 1000)}`,
			);
			marker.title = story.title;
			marker.addEventListener("click", () => select(story));
			return marker;
		});
		function select(story) {
			state.activityStory = story.id;
			markers.forEach((marker, index) =>
				marker.setAttribute("aria-pressed", String(stories[index] === story)),
			);
			detail.replaceChildren(
				link(story.title, story.url || hnDiscussion(story.id), "item-title"),
				node(
					"span",
					"meta",
					`${number.format(count(story))} ${state.metric} · ${age(story.time)}`,
				),
				link("Discussion", hnDiscussion(story.id), "activity-thread"),
			);
		}
		plot.append(...markers);
		select(active);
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
		renderActivity();
	}

	function renderModels() {
		const record = state.snapshots[state.modelBoard];
		const board = modelBoards[state.modelBoard];
		const entries = record?.data.models ?? [];
		$("model-status").textContent = record
			? `Arena · Published ${record.data.published}`
			: "Arena rankings unavailable";
		$("model-method").textContent = board.method;
		$("model-source").href = board.source;

		// Dots on a shared scale: ratings have no meaningful zero, so no bars.
		const values = entries.flatMap(({ low, score, high }) =>
			[low, score, high].filter(Number.isFinite),
		);
		const floor = Math.min(...values);
		const span = Math.max(...values) - floor || 1;
		const at = (value) => `${((value - floor) / span) * 100}%`;
		const vendor = (model) =>
			["anthropic", "google", "openai"].includes(model.provider)
				? model.provider
				: "other";
		const score = (model) => number.format(Math.round(model.score));

		$("model-podium").replaceChildren(
			...entries.slice(0, 3).map((model, index) => {
				const card = node("div", `podium-step place-${index + 1}`);
				card.dataset.vendor = vendor(model);
				card.append(
					node("span", "podium-rank", String(index + 1)),
					node("b", "", model.name),
					node("span", "meta", `${model.provider} · ${score(model)}`),
				);
				return card;
			}),
		);
		$("model-axis").replaceChildren(
			...(values.length
				? [floor, floor + span / 2, floor + span].map((tick) =>
						node("span", "", number.format(Math.round(tick))),
					)
				: []),
		);
		renderList(
			$("model-list"),
			entries.slice(0, state.modelLimit),
			(model) => {
				const row = node("details", "model-row");
				row.dataset.vendor = vendor(model);
				const heading = node("summary");
				const label = node("span", "model-name", model.name);
				label.append(node("small", "", model.provider ?? ""));
				const track = node("span", "model-track");
				const ranged =
					Number.isFinite(model.low) && Number.isFinite(model.high);
				if (ranged) {
					const range = node("i", "model-range");
					range.style.left = at(model.low);
					range.style.right = `${100 - parseFloat(at(model.high))}%`;
					track.append(range);
				}
				const dot = node("i", "model-dot");
				dot.style.left = at(model.score);
				track.append(dot);
				track.title = `${board.score} ${score(model)}${
					ranged
						? ` (${Math.round(model.low)}–${Math.round(model.high)})`
						: ""
				}`;
				heading.append(
					node("span", "model-rank", `#${model.rank}`),
					label,
					track,
					node("span", "model-score", score(model)),
				);
				const details = node("dl", "model-details");
				const facts = [
					["Developer", model.provider],
					["License", model.license],
					[
						board.evidence,
						Number.isFinite(model.count) ? number.format(model.count) : null,
					],
					[
						"Rating interval",
						ranged
							? `${number.format(Math.round(model.low))}–${number.format(Math.round(model.high))}`
							: null,
					],
				];
				for (const [term, value] of facts) {
					if (value !== null && value !== undefined)
						details.append(node("dt", "", term), node("dd", "", value));
				}
				row.append(heading, details);
				return row;
			},
			"No rankings available for this benchmark.",
		);
		$("model-more").hidden = entries.length <= state.modelLimit;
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
			record?.data.items ?? [],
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
		const chart = svg("svg");
		const title = svg("title");
		title.id = "radar-title";
		title.textContent =
			"Relative application-layer DDoS activity observed by Cloudflare";
		chart.setAttribute("viewBox", "0 0 480 112");
		chart.setAttribute("role", "img");
		chart.setAttribute("aria-labelledby", title.id);
		chart.append(title);
		const series = svg("polyline");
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

	async function refreshFeeds(refresh = false) {
		const button = $("refresh");
		button.disabled = true;
		const snapshots = loadSnapshots(refresh, (data) => {
			state.snapshots = data;
			renderRepos(true);
			renderModels();
			renderNews();
			renderSecurity();
			if (!state.hnRecord && data[`hn-${state.hn}`]) {
				state.hnRecord = { ...data[`hn-${state.hn}`], stale: true };
				renderHn();
			}
			emit("data", data);
		});
		await Promise.allSettled([
			snapshots,
			updateHn(refresh),
			renderWatch(refresh),
		]);
		button.disabled = false;
	}

	selectFilter($("hn-filter"), (feed) => {
		state.hn = feed;
		state.hnLimit = 30;
		const record = state.snapshots[`hn-${feed}`];
		state.hnRecord = record ? { ...record, stale: true } : null;
		if (record) renderHn();
		else {
			$("hn-list").replaceChildren();
			renderActivity();
		}
		$("hn-more").hidden = true;
		updateHn();
	});
	selectFilter($("activity-filter"), (metric) => {
		state.metric = metric;
		renderActivity();
	});
	$("activity-range").addEventListener("change", renderActivity);
	selectFilter($("model-filter"), (feed) => {
		state.modelBoard = feed;
		state.modelLimit = 20;
		renderModels();
	});
	selectFilter($("repo-filter"), (feed) => {
		state.repo = feed;
		state.repoLimit = 12;
		renderRepos(true);
	});
	for (const [button, field, render] of [
		["hn-more", "hnLimit", renderHn],
		["repo-more", "repoLimit", renderRepos],
		["news-more", "newsLimit", renderNews],
		["model-more", "modelLimit", renderModels],
	])
		$(button).addEventListener("click", () => {
			state[field] += 12;
			render();
		});

	$("repo-search").addEventListener("input", () => renderRepos());
	$("repo-language").addEventListener("change", () => renderRepos());
	$("refresh").addEventListener("click", () => {
		emit("refresh", true);
		refreshFeeds(true);
	});
	setInterval(() => {
		if ($("auto-refresh").checked && !document.hidden) {
			emit("refresh", false);
			refreshFeeds();
		}
	}, 300000);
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
