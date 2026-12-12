"use strict";

const HN = "https://hacker-news.firebaseio.com/v0/";
const SNAPSHOT =
	"https://raw.githubusercontent.com/Preetam-hegde/web/devpulse-data/feeds.json";
const STORAGE_PREFIX = "devpulse-briefing-v1:";
const pending = new Map();

export function readLocal(key, fallback) {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_PREFIX + key)) ?? fallback;
	} catch {
		return fallback;
	}
}

export function writeLocal(key, value) {
	try {
		localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
		return true;
	} catch {
		return false;
	}
}

export async function fetchJson(url) {
	const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
	if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
	return response.json();
}

export async function cachedFeed(
	key,
	loader,
	{ refresh = false, maxAge = 300000 } = {},
) {
	const saved = readLocal(key, null);
	if (!refresh && saved && Date.now() - Date.parse(saved.at) < maxAge)
		return saved;
	if (!pending.has(key)) {
		const request = (async () => {
			try {
				const record = { data: await loader(), at: new Date().toISOString() };
				writeLocal(key, record);
				return record;
			} catch (error) {
				if (saved) return { ...saved, stale: true };
				throw error;
			}
		})().finally(() => pending.delete(key));
		pending.set(key, request);
	}
	return pending.get(key);
}

export const hnDiscussion = (id) =>
	`https://news.ycombinator.com/item?id=${id}`;
const hnItem = (id) => fetchJson(`${HN}item/${id}.json`);
const isStory = (item) =>
	item?.type === "story" && item.title && !item.dead && !item.deleted;

export function loadHn(feed, refresh) {
	return cachedFeed(
		`hn:${feed}`,
		async () => {
			const ids = await fetchJson(`${HN}${feed}stories.json`);
			const stories = [];
			for (let offset = 0; offset < Math.min(ids.length, 36); offset += 10) {
				const batch = await Promise.allSettled(
					ids.slice(offset, offset + 10).map(hnItem),
				);
				stories.push(...batch.map((result) => result.value).filter(isStory));
				if (stories.length >= 18) break;
			}
			if (!stories.length && ids.length)
				throw new Error("Hacker News items are unavailable");
			return stories;
		},
		{ refresh },
	);
}

export async function loadHnComments(ids) {
	const batch = await Promise.allSettled(ids.slice(0, 8).map(hnItem));
	return batch
		.map((result) => result.value)
		.filter((item) => item?.text && !item.deleted && !item.dead)
		.slice(0, 3);
}

export async function loadSnapshots(refresh, onUpdate) {
	const merged = {};
	function merge(data) {
		for (const [key, record] of Object.entries(data)) {
			if (record.at && (!merged[key] || record.at >= merged[key].at))
				merged[key] = record;
		}
		onUpdate({ ...merged });
	}
	const results = await Promise.allSettled([
		fetchJson(new URL("./data/feeds.json", import.meta.url)).then(merge),
		cachedFeed("snapshot", () => fetchJson(SNAPSHOT), {
			maxAge: 900000,
			refresh,
		}).then((record) => merge(record.data)),
	]);
	if (results.every(({ status }) => status === "rejected")) onUpdate(merged);
}

export function loadLatestRelease(name, refresh) {
	const encodedName = name.split("/").map(encodeURIComponent).join("/");
	return cachedFeed(
		`release:${name.toLowerCase()}`,
		async () => {
			const response = await fetch(
				`https://api.github.com/repos/${encodedName}/releases?per_page=5`,
				{
					signal: AbortSignal.timeout(9000),
				},
			);
			if (!response.ok)
				throw new Error(
					response.status === 404
						? "Repository unavailable"
						: "Release feed unavailable",
				);
			const items = await response.json();
			const latest = items.find((item) => !item.draft && !item.prerelease);
			return (
				latest && {
					title: latest.name || latest.tag_name,
					url: latest.html_url,
					date: latest.published_at,
				}
			);
		},
		{ refresh, maxAge: 3600000 },
	);
}

export const statuses = [
	["githubStatus", "GitHub", "www.githubstatus.com"],
	["cloudflareStatus", "Cloudflare", "www.cloudflarestatus.com"],
	["npmStatus", "npm", "status.npmjs.org"],
	["pythonStatus", "Python / PyPI", "status.python.org"],
	["vercelStatus", "Vercel", "www.vercel-status.com"],
	["netlifyStatus", "Netlify", "www.netlifystatus.com"],
	["renderStatus", "Render", "status.render.com"],
	["flyStatus", "Fly.io", "status.flyio.net"],
	["digitaloceanStatus", "DigitalOcean", "status.digitalocean.com"],
	["supabaseStatus", "Supabase", "status.supabase.com"],
	["openaiStatus", "OpenAI", "status.openai.com"],
	["claudeStatus", "Claude", "status.claude.com"],
	["atlassianStatus", "Atlassian", "status.atlassian.com"],
].map(([key, name, domain]) => ({ key, name, domain }));

export async function loadServices(refresh) {
	return Promise.all(
		statuses.map(async (provider) => {
			const url = `https://${provider.domain}`;
			try {
				const record = await cachedFeed(
					provider.key,
					async () => {
						const data = await fetchJson(`${url}/api/v2/summary.json`);
						return {
							description: data.status.description,
							indicator: data.status.indicator,
							incidents: (data.incidents ?? [])
								.filter(
									(item) => !["resolved", "postmortem"].includes(item.status),
								)
								.slice(0, 4)
								.map((item) => ({
									name: item.name,
									url: item.shortlink || url,
									status: item.status,
									at: item.updated_at || item.created_at,
								})),
						};
					},
					{ refresh, maxAge: 180000 },
				);
				return { ...provider, url, record };
			} catch {
				return { ...provider, url, record: null };
			}
		}),
	);
}
