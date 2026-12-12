"use strict";

import { cachedFeed, fetchJson, loadServices } from "./feeds.js";
import {
	$,
	age,
	compact,
	emit,
	formatted,
	item,
	link,
	node,
	on,
	renderList,
	selectFilter,
	svg,
	time,
	timestamp,
} from "./ui.js";

const LAND = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json";
const COLOS =
	"https://cdn.jsdelivr.net/gh/Netrvin/cloudflare-colo-list@main/DC-Colos.json";
const CF_COMPONENTS =
	"https://www.cloudflarestatus.com/api/v2/components.json";
const GCP = "https://status.cloud.google.com/incidents.json";

// Approximate Google Cloud region locations: [longitude, latitude].
const gcpRegions = {
	"africa-south1": [28, -26.2],
	"asia-east1": [120.5, 24],
	"asia-east2": [114.2, 22.3],
	"asia-northeast1": [139.7, 35.7],
	"asia-northeast2": [135.5, 34.7],
	"asia-northeast3": [127, 37.5],
	"asia-south1": [72.9, 19.1],
	"asia-south2": [77.2, 28.6],
	"asia-southeast1": [103.8, 1.35],
	"asia-southeast2": [106.8, -6.2],
	"australia-southeast1": [151.2, -33.9],
	"australia-southeast2": [145, -37.8],
	"europe-central2": [21, 52.2],
	"europe-north1": [27.2, 60.6],
	"europe-southwest1": [-3.7, 40.4],
	"europe-west1": [3.8, 50.5],
	"europe-west2": [-0.1, 51.5],
	"europe-west3": [8.7, 50.1],
	"europe-west4": [6.8, 53.4],
	"europe-west6": [8.5, 47.4],
	"europe-west8": [9.2, 45.5],
	"europe-west9": [2.35, 48.9],
	"europe-west10": [13.4, 52.5],
	"europe-west12": [7.7, 45.1],
	"me-central1": [51.5, 25.3],
	"me-central2": [50.1, 26.4],
	"me-west1": [34.8, 32.1],
	"northamerica-northeast1": [-73.6, 45.5],
	"northamerica-northeast2": [-79.4, 43.7],
	"northamerica-south1": [-100.4, 20.6],
	"southamerica-east1": [-46.6, -23.5],
	"southamerica-west1": [-70.7, -33.4],
	"us-central1": [-95.9, 41.3],
	"us-east1": [-80, 33.2],
	"us-east4": [-77.5, 39],
	"us-east5": [-83, 40],
	"us-south1": [-96.8, 32.8],
	"us-west1": [-121.2, 45.6],
	"us-west2": [-118.2, 34.1],
	"us-west3": [-111.9, 40.8],
	"us-west4": [-115.1, 36.2],
};

// Approximate AWS region locations, shown as places only (no live status).
const awsRegions = {
	"us-east-1": [-77.5, 39],
	"us-east-2": [-83, 40],
	"us-west-1": [-122, 37.4],
	"us-west-2": [-119.7, 45.8],
	"ca-central-1": [-73.6, 45.5],
	"ca-west-1": [-114, 51],
	"mx-central-1": [-100.4, 20.6],
	"sa-east-1": [-46.6, -23.5],
	"eu-west-1": [-6.3, 53.3],
	"eu-west-2": [-0.1, 51.5],
	"eu-west-3": [2.35, 48.9],
	"eu-central-1": [8.7, 50.1],
	"eu-central-2": [8.5, 47.4],
	"eu-north-1": [18, 59.3],
	"eu-south-1": [9.2, 45.5],
	"eu-south-2": [-0.9, 41.6],
	"me-south-1": [50.6, 26.2],
	"me-central-1": [54.4, 24.5],
	"il-central-1": [34.8, 32.1],
	"af-south-1": [18.4, -33.9],
	"ap-south-1": [72.9, 19.1],
	"ap-south-2": [78.5, 17.4],
	"ap-east-1": [114.2, 22.3],
	"ap-northeast-1": [139.7, 35.7],
	"ap-northeast-2": [127, 37.5],
	"ap-northeast-3": [135.5, 34.7],
	"ap-southeast-1": [103.8, 1.35],
	"ap-southeast-2": [151.2, -33.9],
	"ap-southeast-3": [106.8, -6.2],
	"ap-southeast-4": [145, -37.8],
	"ap-southeast-5": [101.7, 3.1],
	"ap-southeast-7": [100.5, 13.8],
};
const hubs = [
	["Apple, Cupertino", -122, 37.3],
	["Google, Mountain View", -122.1, 37.4],
	["Meta, Menlo Park", -122.15, 37.48],
	["Anthropic and OpenAI, San Francisco", -122.4, 37.8],
	["Microsoft and Amazon, Seattle", -122.3, 47.6],
	["Shopify, Ottawa", -75.7, 45.4],
	["SAP, Walldorf", 8.6, 49.3],
	["Spotify, Stockholm", 18.1, 59.3],
	["DeepMind and Arm, United Kingdom", -0.1, 51.9],
	["Mistral, Paris", 2.35, 48.85],
	["Infosys and Flipkart, Bengaluru", 77.6, 13],
	["Tencent, Shenzhen", 114.1, 22.5],
	["Alibaba and DeepSeek, Hangzhou", 120.2, 30.3],
	["Samsung, Suwon", 127, 37.3],
	["Sony, Tokyo", 139.75, 35.6],
	["Grab and Sea, Singapore", 103.85, 1.3],
	["Atlassian and Canva, Sydney", 151.2, -33.87],
	["Mercado Libre, Buenos Aires", -58.4, -34.6],
];
const QUAKES =
	"https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson";

// Equirectangular projection, 1000 units wide.
const x = (longitude) => ((longitude + 180) / 360) * 1000;
const y = (latitude) => ((90 - latitude) / 360) * 1000;
const views = {
	world: [0, 20, 1000, 390],
	americas: [40, 40, 400, 370],
	europe: [440, 55, 200, 110],
	asia: [650, 80, 260, 190],
	africa: [430, 130, 250, 220],
	oceania: [780, 220, 220, 160],
};
const podStates = {
	operational: "Operational",
	under_maintenance: "Maintenance",
	partial_outage: "Re-routed",
	degraded_performance: "Degraded",
	major_outage: "Outage",
};

const state = {
	services: [],
	snapshots: {},
	pops: [],
	gcp: [],
	quakes: [],
	days: 7,
	box: [...views.world],
};

const inRange = (value) =>
	!state.days || Date.now() - new Date(value) <= state.days * 86400000;

function landPath(topology) {
	const [sx, sy] = topology.transform.scale;
	const [tx, ty] = topology.transform.translate;
	const arcs = topology.arcs.map((arc) => {
		let px = 0;
		let py = 0;
		return arc.map(([dx, dy]) => {
			px += dx;
			py += dy;
			return [px * sx + tx, py * sy + ty];
		});
	});
	const ring = (indexes) =>
		indexes.flatMap((index) =>
			index < 0 ? [...arcs[~index]].reverse() : arcs[index],
		);
	const shape = topology.objects.land;
	return (shape.geometries ?? [shape])
		.flatMap((geometry) =>
			geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs,
		)
		.flat()
		.map((indexes) => {
			const points = ring(indexes);
			// Antarctica wraps the whole globe and sits below the view.
			if (points.every(([, latitude]) => latitude < -55)) return "";
			let previous = points[0][0];
			const unwrapped = points.map(([longitude, latitude]) => {
				// Keep rings continuous across the date line.
				while (longitude - previous > 180) longitude -= 360;
				while (previous - longitude > 180) longitude += 360;
				previous = longitude;
				return [longitude, latitude];
			});
			const longitudes = unwrapped.map(([longitude]) => longitude);
			const low = Math.min(...longitudes);
			const high = Math.max(...longitudes);
			// A ring may start on either side of the date line, so draw every
			// copy that lands on the map.
			return [-360, 0, 360]
				.filter((shift) => high + shift > -180 && low + shift < 180)
				.map(
					(shift) =>
						`M${unwrapped
							.map(
								([longitude, latitude]) =>
									`${x(longitude + shift).toFixed(1)} ${y(latitude).toFixed(1)}`,
							)
							.join("L")}Z`,
				)
				.join("");
		})
		.join("");
}

async function drawLand() {
	try {
		const topology = await fetchJson(LAND);
		$("map-land").setAttribute("d", landPath(topology));
	} catch {
		$("map-note").textContent = "Coastlines unavailable. Locations still plot.";
	}
}

function describe(title, detail, url) {
	$("map-detail").replaceChildren(
		url ? link(title, url, "item-title") : node("b", "", title),
		node("span", "meta", detail),
	);
}

function zoomRatio() {
	const element = $("map-svg");
	const [, , width, height] = state.box;
	// User units per screen pixel, so markers keep their size while zooming.
	return (
		Math.max(width / element.clientWidth, height / element.clientHeight) || 1
	);
}

function marker(shape, longitude, latitude, size, className, label, show) {
	const unit = zoomRatio();
	const half = (size * unit) / 2;
	const px = x(longitude);
	const py = y(latitude);
	const element =
		shape === "square"
			? svg("rect", {
					x: px - half,
					y: py - half,
					width: half * 2,
					height: half * 2,
				})
			: shape === "diamond"
				? svg("path", {
						d: `M${px} ${py - half}L${px + half} ${py}L${px} ${py + half}L${px - half} ${py}Z`,
					})
				: svg("circle", { cx: px, cy: py, r: half });
	element.setAttribute("class", className);
	const title = svg("title");
	title.textContent = label;
	element.append(title);
	element.addEventListener("click", show);
	return element;
}

function renderMap() {
	const layer = (name) =>
		document.querySelector(`[data-layer="${name}"]`).checked;
	const markers = [];
	if (layer("quakes"))
		for (const quake of state.quakes.filter((entry) => inRange(entry.time)))
			markers.push(
				marker(
					"circle",
					quake.lon,
					quake.lat,
					Math.max(8, (quake.mag - 4) * 11),
					"quake",
					`M${quake.mag} ${quake.place}`,
					() =>
						describe(
							`M${quake.mag} earthquake, ${quake.place}`,
							`${age(quake.time / 1000)} · USGS`,
							quake.url,
						),
				),
			);
	if (layer("aws"))
		for (const [region, [longitude, latitude]] of Object.entries(awsRegions))
			markers.push(
				marker(
					"diamond",
					longitude,
					latitude,
					10,
					"aws",
					`AWS ${region}`,
					() =>
						describe(
							`AWS ${region}`,
							"Location only. Check the AWS health page for status.",
							"https://health.aws.amazon.com/health/status",
						),
				),
			);
	if (layer("pops")) {
		const order = { operational: 0, under_maintenance: 1 };
		// A few sites have no published coordinates: counted, not plotted.
		for (const pop of state.pops.filter((entry) => Number.isFinite(entry.lat)).sort(
			(a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2),
		)) {
			const label = podStates[pop.status] ?? pop.status;
			markers.push(
				marker(
					"circle",
					pop.lon,
					pop.lat,
					pop.status === "operational" ? 5 : 7,
					`pop ${pop.status}`,
					`${pop.name}: ${label}`,
					() =>
						describe(
							pop.name,
							`Cloudflare ${pop.code} · ${label}`,
							"https://www.cloudflarestatus.com",
						),
				),
			);
		}
	}
	if (layer("gcp")) {
		const active = new Map();
		for (const incident of state.gcp.filter((entry) => !entry.end))
			for (const region of incident.regions) active.set(region, incident);
		for (const [region, [longitude, latitude]] of Object.entries(gcpRegions)) {
			const incident = active.get(region);
			markers.push(
				marker(
					"square",
					longitude,
					latitude,
					incident ? 16 : 8,
					incident ? "gcp alert" : "gcp",
					`Google Cloud ${region}${incident ? ": active incident" : ""}`,
					() =>
						describe(
							`Google Cloud ${region}`,
							incident ? incident.title : "No active incident",
							incident?.url ?? "https://status.cloud.google.com",
						),
				),
			);
		}
	}
	if (layer("hubs"))
		for (const [name, longitude, latitude] of hubs)
			markers.push(
				marker("diamond", longitude, latitude, 12, "hub", name, () =>
					describe(name, "Company headquarters"),
				),
			);
	$("map-markers").replaceChildren(...markers);
}

let frame = 0;
function setBox([left, top, width, height]) {
	const clamped = Math.min(1000, Math.max(40, width));
	const tall = (height * clamped) / width;
	state.box = [
		Math.min(1000 - clamped / 2, Math.max(-clamped / 2, left)),
		Math.min(440 - tall / 2, Math.max(-tall / 2, top)),
		clamped,
		tall,
	];
	$("map-svg").setAttribute("viewBox", state.box.join(" "));
	cancelAnimationFrame(frame);
	frame = requestAnimationFrame(renderMap);
}

function zoom(factor, cx, cy) {
	const [left, top, width, height] = state.box;
	const px = cx ?? left + width / 2;
	const py = cy ?? top + height / 2;
	const next = Math.min(1000, Math.max(40, width * factor));
	const applied = next / width;
	setBox([
		px - (px - left) * applied,
		py - (py - top) * applied,
		next,
		height * applied,
	]);
}

function startMapControls() {
	const map = $("map-svg");
	const point = (event) =>
		new DOMPoint(event.clientX, event.clientY).matrixTransform(
			map.getScreenCTM().inverse(),
		);
	let drag = null;
	map.addEventListener("pointerdown", (event) => {
		drag = { x: event.clientX, y: event.clientY, box: state.box };
	});
	map.addEventListener("pointermove", (event) => {
		if (!drag) return;
		const dx = event.clientX - drag.x;
		const dy = event.clientY - drag.y;
		if (!map.hasPointerCapture(event.pointerId)) {
			// Capture only once it is a drag, so marker clicks still land.
			if (Math.hypot(dx, dy) < 5) return;
			map.setPointerCapture(event.pointerId);
		}
		const unit = zoomRatio();
		const [left, top, width, height] = drag.box;
		setBox([left - dx * unit, top - dy * unit, width, height]);
	});
	for (const name of ["pointerup", "pointercancel", "pointerleave"])
		map.addEventListener(name, () => (drag = null));
	map.addEventListener(
		"wheel",
		(event) => {
			// Plain scrolling moves the page; pinch or modifier scroll zooms.
			if (!event.ctrlKey && !event.metaKey && !document.fullscreenElement)
				return;
			event.preventDefault();
			const { x: cx, y: cy } = point(event);
			zoom(event.deltaY > 0 ? 1.15 : 0.87, cx, cy);
		},
		{ passive: false },
	);
	map.addEventListener("dblclick", (event) => {
		const { x: cx, y: cy } = point(event);
		zoom(0.6, cx, cy);
	});
	map.addEventListener("keydown", (event) => {
		const [left, top, width, height] = state.box;
		const moves = {
			ArrowLeft: [-0.1, 0],
			ArrowRight: [0.1, 0],
			ArrowUp: [0, -0.1],
			ArrowDown: [0, 0.1],
		};
		if (moves[event.key])
			setBox([
				left + moves[event.key][0] * width,
				top + moves[event.key][1] * height,
				width,
				height,
			]);
		else if (event.key === "+" || event.key === "=") zoom(0.75);
		else if (event.key === "-") zoom(1.33);
		else return;
		event.preventDefault();
	});
	$("zoom-in").addEventListener("click", () => zoom(0.7));
	$("zoom-out").addEventListener("click", () => zoom(1.4));
	$("zoom-home").addEventListener("click", () => {
		$("map-region").value = "world";
		setBox(views.world);
	});
	$("map-region").addEventListener("change", (event) =>
		setBox(views[event.target.value]),
	);
	$("map-full").addEventListener("click", () => {
		if (document.fullscreenElement) document.exitFullscreen();
		else $("panel-map").requestFullscreen?.();
	});
	for (const box of document.querySelectorAll("[data-layer]"))
		box.addEventListener("change", renderMap);
	selectFilter($("map-range"), (days) => {
		state.days = Number(days);
		renderMap();
		renderIncidents();
	});
	new ResizeObserver(() => setBox(state.box)).observe(map);
	if (matchMedia("(max-width: 40rem)").matches)
		document.querySelector(".map-layers").open = false;
}

async function loadMap(refresh) {
	const pops = cachedFeed(
		"edge-list",
		async () => {
			const [{ components }, colos] = await Promise.all([
				fetchJson(CF_COMPONENTS),
				fetchJson(COLOS),
			]);
			return components.flatMap((component) => {
				const code = component.name.match(/\(([A-Z]{3})\)/)?.[1];
				const colo = colos[code];
				return code
					? [
							{
								code,
								name: component.name.replace(/\s*-?\s*\([A-Z]{3}\)/, ""),
								status: component.status,
								lat: colo?.lat,
								lon: colo?.lon,
							},
						]
					: [];
			});
		},
		{ refresh },
	);
	const cloud = cachedFeed(
		"gcp-history",
		async () =>
			(await fetchJson(GCP)).slice(0, 40).map((incident) => ({
				title: incident.external_desc.split("\n")[0].slice(0, 160),
				url: `https://status.cloud.google.com/${incident.uri}`,
				begin: incident.begin,
				end: incident.end ?? null,
				regions: (incident.end
					? incident.previously_affected_locations
					: incident.currently_affected_locations
				)?.map(({ id }) => id),
			})),
		{ refresh },
	);
	const quakes = cachedFeed(
		"quakes",
		async () =>
			(await fetchJson(QUAKES)).features.map(({ properties, geometry }) => ({
				mag: Math.round(properties.mag * 10) / 10,
				place: properties.place,
				time: properties.time,
				url: properties.url,
				lon: geometry.coordinates[0],
				lat: geometry.coordinates[1],
			})),
		{ refresh, maxAge: 600000 },
	);
	const [popRecord, cloudRecord, quakeRecord] = await Promise.allSettled([
		pops,
		cloud,
		quakes,
	]);
	state.quakes = quakeRecord.value?.data ?? [];
	state.pops = popRecord.value?.data ?? [];
	state.gcp = (cloudRecord.value?.data ?? []).map((entry) => ({
		...entry,
		regions: entry.regions ?? [],
	}));
	timestamp($("map-status"), popRecord.value, "Cloudflare, Google Cloud, USGS");
	renderMap();
	renderIncidents();
	renderSummary();
}

function providerState({ key, record }) {
	const data = record ?? state.snapshots[key];
	const current = record && !record.stale;
	const indicator = data?.data.indicator;
	const health = !data
		? "Unavailable"
		: !current
			? "Cached"
			: indicator === "none"
				? "Operational"
				: indicator === "minor" || indicator === "maintenance"
					? "Minor"
					: "Major";
	return { health, data: data?.data };
}

function renderServices() {
	const rows = state.services.map((service) => {
		const { health, data } = providerState(service);
		const row = link("", service.url, "provider");
		row.dataset.health = health;
		row.title = data?.description ?? "Status unavailable";
		row.append(node("b", "", service.name), node("span", "", health));
		return row;
	});
	$("service-list").replaceChildren(...rows);
	$("service-status").textContent = rows.length
		? "Official provider status pages"
		: "Service status unavailable.";
}

function openIncidents() {
	const incidents = [];
	for (const service of state.services) {
		const { health, data } = providerState(service);
		if (health === "Cached" || health === "Unavailable") continue;
		for (const incident of data?.incidents ?? [])
			incidents.push({ ...incident, source: service.name });
	}
	for (const incident of state.gcp.filter((entry) => !entry.end))
		incidents.push({
			name: incident.title,
			url: incident.url,
			status: "active",
			at: incident.begin,
			source: "Google Cloud",
		});
	return incidents.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function renderIncidents() {
	const incidents = openIncidents();
	const resolved = state.gcp
		.filter((entry) => entry.end && inRange(entry.begin))
		.slice(0, 20)
		.map((entry) => ({
			name: entry.title,
			url: entry.url,
			status: "resolved",
			at: entry.begin,
			source: "Google Cloud",
		}));
	const affected = state.pops.filter((pop) => pop.status !== "operational");
	const rows = [...incidents, ...resolved].map((incident) => {
		const article = item(
			incident.name,
			incident.url,
			"",
			`${incident.source} · ${incident.status} · ${age(Date.parse(incident.at) / 1000)}`,
		);
		article.dataset.level =
			incident.status === "resolved" ? "resolved" : "open";
		return article;
	});
	if (affected.length) {
		const details = node("details", "feed-item");
		details.append(
			node(
				"summary",
				"",
				`${affected.length} Cloudflare locations re-routed or in maintenance`,
			),
			node("p", "item-text", affected.map((pop) => pop.name).join(" · ")),
		);
		rows.push(details);
	}
	renderList(
		$("incident-list"),
		rows,
		(row) => row,
		"No open incidents reported.",
	);
	$("incident-status").textContent = `${incidents.length} open now`;
}

function renderSummary() {
	const health = state.services.map((service) => providerState(service).health);
	const count = (value) => health.filter((entry) => entry === value).length;
	const incidents = openIncidents().length;
	const known = health.length - count("Unavailable") - count("Cached");
	const level = !known
		? "Unknown"
		: count("Major") || count("Minor") >= 4
			? "Disrupted"
			: count("Minor")
				? "Watch"
				: "Calm";
	const condition = $("condition");
	condition.dataset.level = level;
	condition.textContent = `Internet ${level.toLowerCase()}`;

	const week = Date.now() - 7 * 86400000;
	const kev = state.snapshots.kev?.data.items;
	const stories = state.snapshots["hn-top"]?.data ?? [];
	const lead = stories.reduce(
		(best, story) => (story.score > (best?.score ?? 0) ? story : best),
		null,
	);
	const rerouted = state.pops.filter((pop) => pop.status !== "operational");
	const model = state.snapshots.arenaText?.data.models[0];
	const tiles = [
		[
			"Services healthy",
			known ? `${count("Operational")}/${known}` : "–",
			"status",
		],
		["Open incidents", health.length ? incidents : "–", "incidents"],
		[
			"Edge sites re-routed",
			state.pops.length ? `${rerouted.length}/${state.pops.length}` : "–",
			"map",
		],
		[
			"Exploited CVEs, 7 days",
			kev ? kev.filter((e) => Date.parse(e.dateAdded) >= week).length : "–",
			"security",
		],
		["Top HN story", lead ? `${compact.format(lead.score)} pts` : "–", "hn"],
		["Top text model", model?.name ?? "–", "models"],
	];
	$("kpis").replaceChildren(
		...tiles.map(([label, value, panel]) => {
			const tile = node("a", "kpi");
			tile.href = `#panel-${panel}`;
			tile.append(node("span", "", label), node("b", "", String(value)));
			return tile;
		}),
	);
	renderTicker(stories, kev ?? []);
}

function renderTicker(stories, kev) {
	const entries = [
		...openIncidents()
			.slice(0, 5)
			.map((entry) => ["Incident", `${entry.source}: ${entry.name}`, entry.url]),
		...kev
			.slice(0, 3)
			.map((entry) => [
				"Exploited",
				`${entry.cveID} ${entry.vendorProject} ${entry.product}`,
				`https://www.cve.org/CVERecord?id=${encodeURIComponent(entry.cveID)}`,
			]),
		...stories
			.slice(0, 6)
			.map((story) => [
				"HN",
				story.title,
				story.url || `https://news.ycombinator.com/item?id=${story.id}`,
			]),
	];
	const track = $("ticker-track");
	const key = JSON.stringify(entries);
	if (track.dataset.key === key) return;
	track.dataset.key = key;
	track.replaceChildren(
		...entries.map(([tag, title, url]) => {
			const anchor = link("", url);
			anchor.append(node("b", "", tag), ` ${title}`);
			return anchor;
		}),
	);
	track.style.animationDuration = `${Math.max(40, entries.length * 9)}s`;
}

async function refreshStatus(refresh) {
	const map = loadMap(refresh);
	state.services = await loadServices(refresh);
	renderServices();
	renderIncidents();
	renderSummary();
	await map;
}

const stopWords = new Set(
	"about after again against also and are because been before being best better between build building built but can does doing down every first for from has have here how into its just like made make makes making more most much new not now off one only open our out over own release released says should show some still than that the their them then there these they this those through time tool tools under use used using very was way what when where which while who why will with without work would you your year years free first ever".split(
		" ",
	),
);

function renderTrends() {
	const titles = [
		...["hn-top", "hn-new", "hn-show", "hn-ask"].flatMap(
			(key) => state.snapshots[key]?.data ?? [],
		),
		...(state.snapshots.lobsters?.data ?? []),
		...(state.snapshots.changelog?.data ?? []),
	].map((entry) => entry.title);
	const counts = new Map();
	for (const title of titles) {
		const words = title.match(/[A-Za-z][A-Za-z0-9+#.-]*[A-Za-z0-9+#]/g) ?? [];
		for (const word of new Set(words.map((entry) => entry.toLowerCase()))) {
			if (word.length < 3 && !["ai", "go", "c++", "c#"].includes(word))
				continue;
			if (!stopWords.has(word) && !["ask", "hn"].includes(word))
				counts.set(word, (counts.get(word) ?? 0) + 1);
		}
	}
	const top = [...counts]
		.filter(([, total]) => total > 1)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 14);
	$("trends").replaceChildren(
		...top.map(([word, total]) => {
			const button = node("button", "", `${word} ${total}`);
			button.type = "button";
			button.addEventListener("click", () => {
				const input = $("deck-filter");
				input.value = input.value === word ? "" : word;
				applyFilter();
			});
			return button;
		}),
	);
}

function applyFilter() {
	const query = $("deck-filter").value.trim().toLowerCase();
	for (const element of document.querySelectorAll(
		".deck .feed-item, .deck .library-row, .deck .model-row",
	))
		element.classList.toggle(
			"filtered-out",
			Boolean(query) && !element.textContent.toLowerCase().includes(query),
		);
	$("filter-clear").hidden = !query;
}

function startPanels() {
	const key = "devpulse-briefing-v1:hidden-panels";
	let hidden = [];
	try {
		hidden = JSON.parse(localStorage.getItem(key)) ?? [];
	} catch {
		hidden = [];
	}
	const panels = [...document.querySelectorAll("[data-panel]")];
	let view = "all";
	function apply() {
		for (const panel of panels)
			panel.hidden =
				hidden.includes(panel.dataset.panel) ||
				(view !== "all" && !panel.dataset.group.split(" ").includes(view));
	}
	selectFilter($("view-tabs"), (next) => {
		view = next;
		apply();
	});
	$("panel-options").replaceChildren(
		...panels.map((panel) => {
			const label = node("label");
			const box = node("input");
			box.type = "checkbox";
			box.checked = !hidden.includes(panel.dataset.panel);
			box.addEventListener("change", () => {
				hidden = hidden.filter((name) => name !== panel.dataset.panel);
				if (!box.checked) hidden.push(panel.dataset.panel);
				try {
					localStorage.setItem(key, JSON.stringify(hidden));
				} catch {
					// The choice lasts for this visit only.
				}
				apply();
			});
			label.append(box, panel.querySelector("h2").textContent);
			return label;
		}),
	);
	apply();
}

function countPanels() {
	for (const panel of document.querySelectorAll("[data-panel]")) {
		const total = panel.querySelectorAll(".panel-body .feed-item").length;
		const heading = panel.querySelector("h2");
		if (total) heading.dataset.count = total;
		else delete heading.dataset.count;
	}
}

function tick() {
	const now = new Date();
	$("clock").textContent =
		`${now.toISOString().slice(11, 19)} UTC · ${formatted(time, now)}`;
}

function start() {
	startPanels();
	tick();
	setInterval(tick, 1000);
	drawLand();
	startMapControls();
	countPanels();
	$("ticker-pause").addEventListener("click", (event) => {
		const paused = $("ticker").classList.toggle("paused");
		event.currentTarget.textContent = paused ? "Play" : "Pause";
	});
	$("deck-filter").addEventListener("input", applyFilter);
	$("filter-clear").addEventListener("click", () => {
		$("deck-filter").value = "";
		applyFilter();
	});
	document.addEventListener("keydown", (event) => {
		const typing = event.target.closest?.("input, textarea, select");
		if (
			(event.key === "/" && !typing) ||
			((event.metaKey || event.ctrlKey) && event.key === "k")
		) {
			event.preventDefault();
			$("deck-filter").focus();
		} else if (event.key === "Escape" && event.target === $("deck-filter")) {
			event.target.value = "";
			applyFilter();
		}
	});
	new MutationObserver(() => {
		applyFilter();
		countPanels();
	}).observe($("deck"), {
		childList: true,
		subtree: true,
	});
	on("data", (snapshots) => {
		state.snapshots = snapshots;
		renderServices();
		renderSummary();
		renderTrends();
	});
	on("refresh", refreshStatus);
	refreshStatus(false).then(() => emit("status"));
}

if (!/[?&](user|theme)=/.test(location.search)) start();
