"use strict";

const releaseTracker = (() => {
	const source = new URL("releases.json", document.currentScript.src);
	let request;

	function load() {
		request ??= fetch(source, { cache: "no-cache" }).then((response) => {
			if (!response.ok) throw new Error("Release history unavailable");
			return response.json();
		});
		return request;
	}

	function updateLink(anchor, slug) {
		return load().then(({ releases }) => {
			const release = releases.find(({ apps }) => Object.hasOwn(apps, slug));
			if (release) {
				const url = new URL(anchor.href);
				url.searchParams.set("v", release.id);
				anchor.href = url.href;
			}
			return release;
		});
	}

	function element(tag, text) {
		const node = document.createElement(tag);
		if (text) node.textContent = text;
		return node;
	}

	function notesList(notes) {
		const list = element("ul");
		list.append(...notes.map((note) => element("li", note)));
		return list;
	}

	const history = document.getElementById("release-history");
	if (history) {
		load()
			.then(({ releases }) => {
				const names = new Map(
					projects
						.filter(({ link }) => link.startsWith("apps/"))
						.map((project) => [project.link.split("/")[1], project]),
				);
				const filter = document.getElementById("release-app");
				for (const [slug, project] of [...names].sort((a, b) =>
					a[1].name.localeCompare(b[1].name),
				)) {
					const option = element("option", project.name);
					option.value = slug;
					filter.append(option);
				}
				const requested = new URLSearchParams(location.search).get("app");
				if (names.has(requested)) filter.value = requested;

				function render() {
					const slug = filter.value;
					const visible = slug
						? releases.filter(({ apps }) => Object.hasOwn(apps, slug))
						: releases;
					history.replaceChildren();
					if (!visible.length)
						history.append(
							element("p", "No updates recorded for this app yet."),
						);
					for (const release of visible) {
						const section = element("article");
						const heading = element("h2", release.title);
						const date = element("time", release.date);
						date.dateTime = release.date;
						const meta = element("p", `Release ${release.id} · `);
						meta.append(date);
						meta.className = "release-meta";
						section.append(heading, meta);
						if (!slug && release.site?.length) {
							section.append(element("h3", "Website"), notesList(release.site));
						}
						for (const [app, change] of Object.entries(release.apps)) {
							if (slug && slug !== app) continue;
							const project = names.get(app);
							const title = change.version ? ` · ${change.version}` : "";
							const appHeading = element("h3");
							if (project) {
								const link = element("a", project.name);
								link.href = `../${project.link}`;
								updateLink(link, app).catch(() => {});
								appHeading.append(link, title);
							} else appHeading.textContent = app + title;
							section.append(appHeading, notesList(change.notes));
						}
						history.append(section);
					}
					const url = new URL(location.href);
					if (slug) url.searchParams.set("app", slug);
					else url.searchParams.delete("app");
					window.history.replaceState(null, "", url);
				}

				filter.addEventListener("change", render);
				filter.disabled = false;
				render();
			})
			.catch(() => {
				history.textContent =
					"Release history is unavailable. Reload to try again.";
			});
	}
	return { load, updateLink };
})();
