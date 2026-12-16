'use strict';

const loomProjects = typeof projects === 'undefined' ? [] : projects;
const loomCategories = { games: 'Game', personal: 'Independent build', fcc: 'Interactive study' };

document.addEventListener('DOMContentLoaded', () => {
	renderLoomProjects();
	setupLoomStats();
	renderHeroFaces();
	setupLoomNavigation();
	setupLoomContact();
	document.getElementById('loom-year').textContent = new Date().getFullYear();
});

function setupLoomStats() {
	const counts = { all: loomProjects.length };
	document.querySelectorAll('[data-stat]').forEach((item) => { if (counts[item.dataset.stat]) item.textContent = counts[item.dataset.stat]; });
}

// The hero's thumbnail stack is drawn from the catalog, so it never goes stale.
function renderHeroFaces() {
	const faces = document.getElementById('hero-faces');
	if (!faces) return;
	const picks = loomProjects.filter((project) => !project.story && project.shot).slice(0, 4);
	const more = document.createElement('span');
	more.textContent = `+${loomProjects.length - picks.length}`;
	faces.replaceChildren(...picks.map((project) => {
		const image = document.createElement('img');
		image.alt = '';
		image.width = image.height = 48;
		image.src = project.thumb || project.shot;
		return image;
	}), more);
}

function setupLoomNavigation() {
	const header = document.querySelector('[data-site-header]');
	if (!header) return;
	const links = [...document.querySelectorAll('[data-nav-link]')];
	const sections = links.map((link) => document.querySelector(link.getAttribute('href'))).filter(Boolean);
	const updateHeader = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
	updateHeader();
	window.addEventListener('scroll', updateHeader, { passive: true });
	// With enlarged text the nav scrolls sideways; bring a focused link fully into view.
	header.querySelector('.loom-nav')?.addEventListener('focusin', (event) => event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
	const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
		if (entry.isIntersecting) links.forEach((link) => link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`));
	}), { rootMargin: '-40% 0px -55% 0px' });
	sections.forEach((section) => observer.observe(section));
}

function setupLoomContact() {
	const contact = document.getElementById('contact');
	if (!contact) return;
	const times = document.querySelectorAll('[data-time]');
	const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
	const tick = () => { const now = formatter.format(new Date()); times.forEach((time) => { time.textContent = now; }); };
	tick();
	window.setInterval(tick, 30000);

	const copy = contact.querySelector('.copy');
	copy.addEventListener('click', async () => {
		try {
			await navigator.clipboard.writeText(copy.dataset.copy);
			copy.textContent = 'Copied ✓';
		} catch {
			const range = document.createRange();
			range.selectNodeContents(contact.querySelector('.mail-link'));
			window.getSelection().removeAllRanges();
			window.getSelection().addRange(range);
			copy.textContent = 'Selected';
		}
		copy.classList.add('is-done');
		window.setTimeout(() => { copy.textContent = 'Copy'; copy.classList.remove('is-done'); }, 1800);
	});
}

// Every project sits in one bento grid: the live products lead, then the other projects with a `story`.
function renderLoomProjects() {
	const grid = document.getElementById('loom-grid');
	const filters = document.getElementById('loom-filters');
	if (!grid || !filters) return;
	const ordered = [...loomProjects.filter((project) => project.story), ...loomProjects.filter((project) => !project.story)];
	const cards = ordered.map((project) => {
		const card = createProjectCard(project, Boolean(project.story));
		if (project.featured) card.dataset.category = 'live';
		return card;
	});
	grid.replaceChildren(...cards);
	const narrow = window.matchMedia('(max-width: 1000px)');
	const layout = () => layoutBento(cards.filter((card) => !card.hidden), narrow.matches);
	narrow.addEventListener('change', layout);
	layout();

	const categoryLabels = { live: 'Live products', games: 'Games', personal: 'Independent builds', fcc: 'Interactive studies' };
	const preferredOrder = Object.keys(categoryLabels);
	const presentCategories = [...new Set(cards.map((card) => card.dataset.category))];
	const orderedCategories = [
		...preferredOrder.filter((category) => presentCategories.includes(category)),
		...presentCategories.filter((category) => !preferredOrder.includes(category))
	];
	const options = [['all', 'All'], ...orderedCategories.map((category) => [category, categoryLabels[category] || category.toUpperCase()])];
	filters.replaceChildren(...options.map(([value, label]) => {
		const count = value === 'all' ? cards.length : cards.filter((card) => card.dataset.category === value).length;
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'loom-filter';
		button.setAttribute('aria-pressed', String(value === 'all'));
		button.innerHTML = `${label} <span>${String(count).padStart(2, '0')}</span>`;
		button.addEventListener('click', () => {
			const apply = () => {
				filters.querySelectorAll('.loom-filter').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
				cards.forEach((card) => { card.hidden = value !== 'all' && card.dataset.category !== value; });
				layout();
			};
			if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
			// Name the cards only for the length of the transition so they can glide to their new slots.
			cards.forEach((card, index) => { card.style.viewTransitionName = `card-${index}`; });
			const clearNames = () => cards.forEach((card) => { card.style.viewTransitionName = ''; });
			const transition = document.startViewTransition(apply);
			transition.ready.catch(() => {});
			transition.finished.then(clearNames, clearNames);
		});
		return button;
	}));
}

// Tile sizes are dealt in blocks that each fill complete rows, so no filter leaves a hole.
const bentoBlocks = {
	wide: [
		['big', 'small', 'small', 'small', 'small'],
		['wide', 'small', 'small', 'small', 'small', 'wide'],
		['small', 'small', 'big', 'small', 'small'],
		['small', 'small', 'wide', 'wide', 'small', 'small']
	],
	narrow: [['wide', 'small', 'small'], ['small', 'small', 'wide']]
};
// How the last few tiles close the grid.
const bentoTails = {
	wide: [[], ['banner'], ['wide', 'wide'], ['wide', 'small', 'small'], ['small', 'small', 'small', 'small']],
	narrow: [[], ['wide'], ['small', 'small']]
};

function layoutBento(cards, narrow) {
	const mode = narrow ? 'narrow' : 'wide';
	const sizes = [];
	// The live products open the grid side by side.
	const lead = cards.filter((card) => card.dataset.category === 'live').length;
	for (let index = 0; index < lead; index += 1) sizes.push('big');
	if (!narrow && lead % 2) sizes[lead - 1] = 'banner';
	let turn = 0;
	while (sizes.length < cards.length) {
		const left = cards.length - sizes.length;
		let block = bentoBlocks[mode][turn % bentoBlocks[mode].length];
		// Avoid ending on a single stranded tile when a shorter block would close more neatly.
		if (!narrow && left - block.length === 1 && block.length > 4) block = ['wide', 'wide'];
		const tail = bentoTails[mode];
		if (!narrow && left === 5) block = bentoBlocks.wide[0];
		sizes.push(...(left < block.length ? tail[Math.min(left, tail.length - 1)] : block));
		turn += 1;
	}
	// Large tiles take turns at the brighter colours; small ones stay dark so the screenshots lead.
	const tones = { big: ['cream', 'lime'], wide: ['jade', 'cream'], banner: ['jade'], small: ['forest'] };
	const dealt = {};
	cards.forEach((card, index) => {
		const size = sizes[index];
		dealt[size] = (dealt[size] || 0) + 1;
		card.dataset.size = size;
		card.dataset.tone = tones[size][(dealt[size] - 1) % tones[size].length];
	});
}

let loomCardCount = 0;

function createProjectCard(project, spotlight) {
	const external = /^https?:\/\//.test(project.link);
	const card = document.createElement('a');
	card.className = spotlight ? 'loom-card is-spotlight' : 'loom-card';
	card.href = project.link;
	if (project.link.startsWith('apps/')) {
		releaseTracker.updateLink(card, project.link.split('/')[1]).catch(() => {});
	}
	card.dataset.category = project.category;
	if (external) { card.target = '_blank'; card.rel = 'noopener noreferrer'; }
	const visual = document.createElement('div');
	visual.className = 'loom-card-visual';
	if (project.shot) {
		const shot = document.createElement('img');
		// loading must be set before src, or the browser starts the fetch eagerly.
		shot.loading = 'lazy';
		shot.decoding = 'async';
		shot.alt = '';
		shot.width = spotlight ? 960 : 640;
		shot.height = spotlight ? 600 : 400;
		// Oversized shots carry a lighter `thumb` for the smaller grid tiles.
		shot.src = (!spotlight && project.thumb) || project.shot;
		visual.append(shot);
	} else visual.innerHTML = projectIcon(project.icon);
	const body = document.createElement('div');
	body.className = 'loom-card-body';
	const category = document.createElement('p');
	category.className = 'loom-project-category';
	category.textContent = project.featured ? 'Live product' : (loomCategories[project.category] || 'Project');
	const title = document.createElement('h3');
	title.textContent = project.name;
	const description = document.createElement('p');
	description.className = 'loom-card-description';
	description.textContent = project.story || project.blurb || project.description;
	const tech = document.createElement('ul');
	tech.className = 'loom-project-tech';
	tech.append(...project.tech.slice(0, spotlight ? 5 : 3).map((label) => { const item = document.createElement('li'); item.textContent = label; return item; }));
	const cta = document.createElement('span');
	cta.className = 'loom-card-cta';
	cta.textContent = external ? 'Visit live' : 'Open project';
	body.append(category, title, description, tech, cta);
	// Name the link by its title; otherwise the whole card is read out as the name.
	loomCardCount += 1;
	title.id = `loom-card-title-${loomCardCount}`;
	description.id = `loom-card-description-${loomCardCount}`;
	card.setAttribute('aria-labelledby', title.id);
	card.setAttribute('aria-describedby', description.id);
	card.append(visual, body);
	return card;
}
