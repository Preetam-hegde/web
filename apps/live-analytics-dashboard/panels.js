"use strict";

import { cachedFeed, fetchJson } from "./feeds.js";
import {
	$,
	age,
	compact,
	day,
	formatted,
	item,
	link,
	node,
	on,
	renderList,
	selectFilter,
	svg,
	timestamp,
} from "./ui.js";

const HOUR = 3600000;
const runtimes = [
	["nodejs", "Node.js"],
	["python", "Python"],
	["go", "Go"],
	["postgresql", "PostgreSQL"],
	["kubernetes", "Kubernetes"],
	["ubuntu", "Ubuntu"],
	["php", "PHP"],
	["ruby", "Ruby"],
];
const packageSets = {
	ui: ["react", "vue", "svelte", "@angular/core", "solid-js"],
	tooling: ["vite", "webpack", "esbuild", "typescript", "eslint"],
	server: ["express", "fastify", "hono", "next", "@nestjs/core"],
	ai: ["openai", "@anthropic-ai/sdk", "ai", "langchain"],
};

const textSources = {
	advisories: {
		list: "advisory-list",
		status: "advisory-status",
		label: "GitHub Advisory Database",
		maxAge: HOUR,
		url: "https://api.github.com/advisories?per_page=20&type=reviewed",
		rows: (data) =>
			data.map((entry) => ({
				title: entry.summary,
				url: entry.html_url,
				meta: entry.severity,
				text: `${entry.cve_id ?? entry.ghsa_id} · ${entry.vulnerabilities?.[0]?.package?.name ?? "package"} · ${age(Date.parse(entry.published_at) / 1000)}`,
				level: entry.severity,
			})),
	},
	models: {
		list: "hf-list",
		status: "hf-status",
		label: "Hugging Face",
		maxAge: HOUR,
		url: "https://huggingface.co/api/models?sort=trendingScore&limit=20",
		rows: (data) =>
			data.map((entry) => ({
				title: entry.id,
				url: `https://huggingface.co/${entry.id}`,
				text: `${entry.pipeline_tag ?? "model"} · ${compact.format(entry.downloads ?? 0)} downloads · ${compact.format(entry.likes ?? 0)} likes`,
			})),
	},
	papers: {
		list: "hf-list",
		status: "hf-status",
		label: "Hugging Face daily papers",
		maxAge: HOUR,
		url: "https://huggingface.co/api/daily_papers?limit=20",
		rows: (data) =>
			data.map(({ paper }) => ({
				title: paper.title,
				url: `https://huggingface.co/papers/${paper.id}`,
				text: `${paper.upvotes ?? 0} upvotes · ${formatted(day, paper.publishedAt)}`,
			})),
	},
	devto: {
		list: "community-list",
		status: "community-status",
		label: "DEV Community",
		maxAge: HOUR,
		url: "https://dev.to/api/articles?top=1&per_page=20",
		rows: (data) =>
			data.map((entry) => ({
				title: entry.title,
				url: entry.url,
				text: `${entry.public_reactions_count} reactions · ${entry.reading_time_minutes} min · ${entry.tag_list.slice(0, 3).join(", ")}`,
			})),
	},
	stack: {
		list: "community-list",
		status: "community-status",
		label: "Stack Overflow hot",
		maxAge: HOUR,
		url: "https://api.stackexchange.com/2.3/questions?site=stackoverflow&sort=hot&pagesize=20",
		rows: (data) =>
			data.items.map((entry) => ({
				// The API returns HTML entities in titles.
				title: new DOMParser().parseFromString(entry.title, "text/html").body
					.textContent,
				url: entry.link,
				text: `${entry.score} score · ${entry.answer_count} answers · ${entry.tags.slice(0, 3).join(", ")}`,
			})),
	},
};
const selected = { ai: "models", community: "devto", packages: "ui" };
const requests = {};

async function showList(name, refresh) {
	const source = textSources[name];
	const request = (requests[source.list] = name);
	const status = $(source.status);
	status.textContent = `${source.label} · loading…`;
	let record = null;
	try {
		record = await cachedFeed(
			`panel:${name}`,
			async () => source.rows(await fetchJson(source.url)),
			{ refresh, maxAge: source.maxAge },
		);
	} catch {
		record = null;
	}
	if (requests[source.list] !== request) return;
	timestamp(status, record, source.label);
	renderList(
		$(source.list),
		record?.data ?? [],
		(row) => {
			const article = item(row.title, row.url, row.meta, row.text);
			if (row.level) article.dataset.level = row.level;
			return article;
		},
		"This source is unavailable right now. Refresh to try again.",
	);
}

function sparkline(values) {
	const chart = svg("svg", {
		viewBox: "0 0 100 24",
		preserveAspectRatio: "none",
		"aria-hidden": "true",
	});
	const low = Math.min(...values);
	const span = Math.max(...values) - low || 1;
	chart.append(
		svg("polyline", {
			points: values
				.map(
					(value, index) =>
						`${(index * 100) / Math.max(1, values.length - 1)},${22 - ((value - low) / span) * 20}`,
				)
				.join(" "),
		}),
	);
	return chart;
}

async function showPackages(set, refresh) {
	const request = (requests.packages = set);
	const names = packageSets[set];
	const status = $("package-status");
	status.textContent = "npm weekly downloads · loading…";
	const results = await Promise.allSettled(
		names.map((name) =>
			cachedFeed(
				`npm:${name}`,
				async () => {
					const data = await fetchJson(
						`https://api.npmjs.org/downloads/range/last-year/${name}`,
					);
					const weeks = [];
					// Count back from the newest full day so partial weeks drop off.
					const days = data.downloads.slice(0, -1);
					for (let end = days.length; end >= 7 && weeks.length < 26; end -= 7)
						weeks.unshift(
							days
								.slice(end - 7, end)
								.reduce((sum, entry) => sum + entry.downloads, 0),
						);
					return weeks;
				},
				{ refresh, maxAge: 12 * HOUR },
			),
		),
	);
	if (requests.packages !== request) return;
	status.textContent = "npm weekly downloads · last 26 weeks";
	$("package-list").replaceChildren(
		...names.map((name, index) => {
			const weeks = results[index].value?.data;
			const row = node("article", "feed-item package-row");
			row.append(
				link(name, `https://www.npmjs.com/package/${name}`, "item-title"),
			);
			if (!weeks?.length) {
				row.append(node("span", "meta", "unavailable"));
				return row;
			}
			const latest = weeks.at(-1);
			const before = weeks.at(-5) ?? weeks[0];
			const change = before ? ((latest - before) / before) * 100 : 0;
			const trend = node(
				"span",
				"meta",
				`${change >= 0 ? "+" : ""}${change.toFixed(1)}% / 4w`,
			);
			trend.dataset.trend = change >= 0 ? "up" : "down";
			row.append(sparkline(weeks), node("b", "", compact.format(latest)), trend);
			return row;
		}),
	);
}

async function showRuntimes(refresh) {
	const results = await Promise.allSettled(
		runtimes.map(([product]) =>
			cachedFeed(
				`eol:${product}`,
				() => fetchJson(`https://endoflife.date/api/${product}.json`),
				{ refresh, maxAge: 24 * HOUR },
			),
		),
	);
	const rows = runtimes.flatMap(([product, name], index) => {
		const cycles = results[index].value?.data;
		if (!cycles) return [];
		const today = Date.now();
		const supported = cycles.filter(
			({ eol }) => eol === false || Date.parse(eol) > today,
		);
		const latest = supported[0] ?? cycles[0];
		const next = supported.at(-1);
		const left =
			next?.eol && Math.ceil((Date.parse(next.eol) - today) / 86400000);
		const article = item(
			`${name} ${latest.latest}`,
			`https://endoflife.date/${product}`,
			left ? `${left}d` : "",
			left
				? `${next.cycle} reaches end of life ${formatted(day, next.eol)}`
				: "No end-of-life date announced",
		);
		if (left && left < 120) article.dataset.level = "high";
		return [article];
	});
	$("runtime-status").textContent = rows.length
		? "endoflife.date · days until the oldest supported line expires"
		: "endoflife.date · unavailable";
	renderList(
		$("runtime-list"),
		rows,
		(row) => row,
		"Release dates are unavailable right now.",
	);
}

function refreshPanels(refresh) {
	showList("advisories", refresh);
	showList(selected.ai, refresh);
	showList(selected.community, refresh);
	showPackages(selected.packages, refresh);
	showRuntimes(refresh);
}

if (!/[?&](user|theme)=/.test(location.search)) {
	for (const [filter, key, show] of [
		["hf-filter", "ai", showList],
		["community-filter", "community", showList],
		["package-filter", "packages", showPackages],
	])
		selectFilter($(filter), (value) => {
			selected[key] = value;
			show(value);
		});
	on("refresh", refreshPanels);
	refreshPanels(false);
}
