"use strict";

const categories = [
	["games", "Games"],
	["fcc", "Interactive studies"],
	["personal", "Independent builds"],
];

const apps = projects.filter(({ link }) => link.startsWith("apps/"));
const groups = document.getElementById("groups");
const filters = document.getElementById("filters");
const search = document.getElementById("search");
const statusLine = document.getElementById("status");
const empty = document.getElementById("empty");

let activeCategory = "all";

function createCard(project) {
	const item = document.createElement("li");
	const card = document.createElement("a");
	card.className = "card";
	card.href = `../${project.link}`;

	const visual = document.createElement("span");
	visual.className = "card-visual";
	const source = project.thumb || project.shot;
	if (source) {
		const shot = document.createElement("img");
		// loading must be set before src, or the browser starts the fetch eagerly.
		shot.loading = "lazy";
		shot.decoding = "async";
		shot.alt = "";
		shot.width = 640;
		shot.height = 400;
		shot.addEventListener("error", () => {
			visual.innerHTML = projectIcon(project.icon);
		});
		shot.src = `../${source}`;
		visual.append(shot);
	} else visual.innerHTML = projectIcon(project.icon);

	const body = document.createElement("span");
	body.className = "card-body";
	const title = document.createElement("h3");
	title.textContent = project.name;
	const description = document.createElement("span");
	description.className = "card-description";
	description.textContent =
		project.blurb || project.story || project.description;
	const tech = document.createElement("span");
	tech.className = "card-tech";
	// Every app is HTML and CSS underneath, so those say nothing about one.
	tech.textContent = project.tech
		.filter((label) => !/^(HTML5|CSS3)$/.test(label))
		.slice(0, 3)
		.join(" · ");
	body.append(title, description, tech);

	// Name the link by its title; otherwise the whole card is read out as the name.
	const slug = project.link.split("/")[1];
	const releaseLabel = document.createElement("span");
	releaseLabel.className = "card-release";
	releaseLabel.hidden = true;
	body.append(releaseLabel);
	releaseTracker
		.updateLink(card, slug)
		.then((release) => {
			if (!release) return;
			const { version } = release.apps[slug];
			releaseLabel.textContent = version
				? `${version} · Updated ${release.date}`
				: `Updated ${release.date}`;
			releaseLabel.hidden = false;
		})
		.catch(() => {});
	title.id = `title-${slug}`;
	description.id = `description-${slug}`;
	card.setAttribute("aria-labelledby", title.id);
	releaseLabel.id = `release-${slug}`;
	card.setAttribute("aria-describedby", `${description.id} ${releaseLabel.id}`);
	card.append(visual, body);
	item.append(card);
	return item;
}

const sections = categories.map(([key, label]) => {
	const members = apps.filter((project) => project.category === key);
	const section = document.createElement("section");
	const heading = document.createElement("h2");
	heading.id = `group-${key}`;
	heading.textContent = label;
	section.setAttribute("aria-labelledby", heading.id);
	const list = document.createElement("ul");
	list.className = "grid";
	const entries = members.map((project) => ({
		element: createCard(project),
		text: [
			project.name,
			label,
			project.blurb,
			project.story,
			project.description,
			...project.tech,
		]
			.join(" ")
			.toLowerCase(),
	}));
	list.append(...entries.map((entry) => entry.element));
	section.append(heading, list);
	return { key, label, section, entries };
});

// A category added to the catalog later must not drop its apps from this page.
const known = new Set(categories.map(([key]) => key));
const unlisted = apps.filter((project) => !known.has(project.category));
if (unlisted.length) {
	const section = document.createElement("section");
	const heading = document.createElement("h2");
	heading.textContent = "More";
	const list = document.createElement("ul");
	list.className = "grid";
	const entries = unlisted.map((project) => ({
		element: createCard(project),
		text: [project.name, project.description, ...project.tech]
			.join(" ")
			.toLowerCase(),
	}));
	list.append(...entries.map((entry) => entry.element));
	section.append(heading, list);
	sections.push({ key: "more", label: "More", section, entries });
}

groups.append(...sections.map((group) => group.section));
document.getElementById("total").textContent = apps.length;

const options = [
	["all", "All", apps.length],
	...sections.map((group) => [group.key, group.label, group.entries.length]),
];
const buttons = options.map(([key, label, count]) => {
	const button = document.createElement("button");
	button.type = "button";
	button.dataset.category = key;
	const number = document.createElement("span");
	number.textContent = count;
	button.append(`${label} `, number);
	button.addEventListener("click", () => {
		activeCategory = key;
		render();
	});
	return button;
});
filters.append(...buttons);

function render() {
	const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
	let shown = 0;
	for (const group of sections) {
		let inGroup = 0;
		for (const { element, text } of group.entries) {
			const match =
				(activeCategory === "all" || activeCategory === group.key) &&
				words.every((word) => text.includes(word));
			element.hidden = !match;
			if (match) inGroup += 1;
		}
		group.section.hidden = inGroup === 0;
		shown += inGroup;
	}
	buttons.forEach((button) =>
		button.setAttribute(
			"aria-pressed",
			String(button.dataset.category === activeCategory),
		),
	);
	const narrowed = words.length > 0 || activeCategory !== "all";
	statusLine.textContent =
		narrowed && shown ? `${shown} of ${apps.length} apps` : "";
	empty.hidden = shown > 0;

	// Keep the view in the address, so it survives Back and can be shared.
	const params = new URLSearchParams();
	if (words.length) params.set("q", search.value.trim());
	if (activeCategory !== "all") params.set("category", activeCategory);
	const query = params.toString();
	history.replaceState(null, "", query ? `?${query}` : location.pathname);
}

function reset() {
	search.value = "";
	activeCategory = "all";
	render();
	search.focus();
}

search.addEventListener("input", render);
search.addEventListener("keydown", (event) => {
	if (event.key === "Escape" && search.value) {
		event.preventDefault();
		search.value = "";
		render();
	}
	// Enter opens the first result.
	if (event.key === "Enter")
		groups.querySelector("section:not([hidden]) li:not([hidden]) a")?.click();
});
document.getElementById("reset").addEventListener("click", reset);
document.addEventListener("keydown", (event) => {
	if (
		event.key !== "/" ||
		event.ctrlKey ||
		event.metaKey ||
		event.altKey ||
		event.target === search
	)
		return;
	event.preventDefault();
	search.focus();
});

const initial = new URLSearchParams(location.search);
search.value = initial.get("q") || "";
if (options.some(([key]) => key === initial.get("category")))
	activeCategory = initial.get("category");
document.getElementById("controls").hidden = false;
render();

releaseTracker
	.load()
	.then(({ releases }) => {
		const link = document.querySelector(".release-link");
		if (releases[0]) link.textContent = `Release history · ${releases[0].id}`;
	})
	.catch(() => {});
