'use strict';

(() => {
	const C = AICourse;
	let labReady = false;
	const G = AIGuide,
		D = AIStudyData;
	const $ = (id) => document.getElementById(id);
	const escape = Teach.esc;
	const storageKey = 'ai-ml-visualizer-progress-v1';
	const validIds = new Set(C.lessons.map((lesson) => lesson.id));
	const validQuestions = new Set(
		C.lessons.flatMap((lesson) =>
			lesson.interview.map((_, i) => `${lesson.id}:${i}`),
		),
	);
	const state = {
		lesson: null,
		params: {},
		frames: [],
		index: 0,
		timer: null,
		tab: 'story',
		mode: 'study',
		studyPage: 'start',
		lastStudy: 'start',
		lastLab: 'regression',
		completed: new Set(),
		ratings: Object.create(null),
	};
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey));
		if (saved && Array.isArray(saved.completed))
			state.completed = new Set(
				saved.completed.filter((id) => validIds.has(id)),
			);
		if (saved && saved.ratings && typeof saved.ratings === 'object') {
			for (const [key, value] of Object.entries(saved.ratings)) {
				if (validQuestions.has(key) && ['review', 'ready'].includes(value))
					state.ratings[key] = value;
			}
		}
	} catch {
		$('save-status').textContent =
			'Saved progress could not be read. You can still study in this session.';
	}
	function saveProgress() {
		try {
			localStorage.setItem(
				storageKey,
				JSON.stringify({
					completed: [...state.completed],
					ratings: state.ratings,
				}),
			);
			$('save-status').textContent = 'Progress saved in this browser.';
		} catch {
			$('save-status').textContent =
				'Browser storage is unavailable. Progress will last for this session.';
		}
	}
	function pause() {
		clearInterval(state.timer);
		state.timer = null;
		$('btn-play').textContent = '▶';
		$('btn-play').setAttribute('aria-label', 'Play');
	}
	function play() {
		if (state.timer) return pause();
		if (state.index === state.frames.length - 1) state.index = 0;
		$('btn-play').textContent = 'Ⅱ';
		$('btn-play').setAttribute('aria-label', 'Pause');
		renderFrame();
		state.timer = setInterval(
			() => {
				state.index++;
				renderFrame();
				if (state.index === state.frames.length - 1) pause();
			},
			1100 / Number($('speed').value),
		);
	}
	function goToFrame(index) {
		pause();
		state.index = Math.max(0, Math.min(state.frames.length - 1, index));
		renderFrame();
	}
	function renderFrame() {
		const result = AIViews.render(
			state.lesson,
			state.params,
			state.index,
			state.frames,
		);
		$('stage').classList.toggle('has-compact', Boolean(result.compact));
		$('stage').innerHTML = result.svg + result.compact;
		$('diagram-data').hidden = !result.detail;
		$('diagram-values').textContent = result.detail;
		$('narration').textContent = result.note;
		$('stats').innerHTML = result.stats
			.map(
				([label, value]) =>
					`<div class="stat"><span>${escape(label)}</span><b>${escape(value)}</b></div>`,
			)
			.join('');
		$('scrub').max = state.frames.length - 1;
		$('scrub').value = state.index;
		$('scrub').setAttribute(
			'aria-valuetext',
			`Step ${state.index + 1} of ${state.frames.length}: ${result.note}`,
		);
		$('step-count').textContent = `${state.index + 1} / ${state.frames.length}`;
		$('btn-first').disabled = $('btn-prev').disabled = state.index === 0;
		$('btn-last').disabled = $('btn-next').disabled =
			state.index === state.frames.length - 1;
		document
			.querySelectorAll('.story-steps li')
			.forEach((li, i) => li.classList.toggle('active', i === result.phase));
	}
	function updateDiagramScroll() {
		const stage = $('stage');
		const max = stage.scrollWidth - stage.clientWidth;
		$('diagram-scroll').hidden = max <= 1;
		$('diagram-left').setAttribute('aria-disabled', String(stage.scrollLeft <= 1));
		$('diagram-right').setAttribute('aria-disabled', String(stage.scrollLeft >= max - 1));
	}
	$('stage').addEventListener('scroll', updateDiagramScroll, { passive: true });
	new ResizeObserver(updateDiagramScroll).observe($('stage'));
	for (const [id, direction] of [['diagram-left', -1], ['diagram-right', 1]]) {
		$(id).addEventListener('click', () => {
			const stage = $('stage');
			stage.scrollBy(direction * stage.clientWidth * 0.8, 0);
		});
	}

	function renderControls() {
		const descriptors = AIViews.controls(state.lesson);
		$('controls').replaceChildren();
		if (!descriptors.length) {
			const hint = document.createElement('p');
			hint.className = 'ctl-hint';
			hint.textContent =
				'Step through the idea. Read the story, then explain it in your own words.';
			$('controls').append(hint);
		}
		for (const control of descriptors) {
			state.params[control.key] = control.value;
			const label = document.createElement('label');
			label.className = 'ctl';
			const heading = document.createElement('span');
			heading.className = 'ctl-label';
			heading.textContent = control.label;
			const input = document.createElement(
				control.type === 'select' ? 'select' : 'input',
			);
			input.id = `experiment-${control.key}`;
			if (control.type === 'select') {
				for (const [value, title] of control.options)
					input.add(new Option(title, value));
			} else {
				input.type = 'range';
				input.min = control.min;
				input.max = control.max;
				input.step = control.step;
			}
			input.value = control.value;
			const output = document.createElement('output');
			output.htmlFor = input.id;
			output.textContent = control.type === 'range' ? control.value : '';
			heading.append(output);
			label.append(heading, input);
			$('controls').append(label);
			input.addEventListener(
				control.type === 'range' ? 'input' : 'change',
				() => {
					pause();
					state.params[control.key] =
						control.type === 'range' ? input.valueAsNumber : input.value;
					output.textContent = control.type === 'range' ? input.value : '';
					state.frames = AIViews.build(state.lesson, state.params);
					state.index = Math.min(state.index, state.frames.length - 1);
					renderFrame();
				},
			);
		}
	}
	function renderProgress() {
		$('course-progress').textContent =
			`${state.completed.size} / ${C.lessons.length} understood · 8 chapters`;
		const done = state.completed.has(state.lesson?.id);
		$('mark-complete').textContent = done
			? '✓ Understood · undo'
			: 'Mark as understood';
		$('mark-complete').setAttribute('aria-pressed', done);
		for (const button of document.querySelectorAll('[data-mark-complete]')) {
			const complete = state.completed.has(button.dataset.markComplete);
			button.textContent = complete
				? '✓ Understood · undo'
				: 'Mark as understood';
			button.setAttribute('aria-pressed', complete);
		}
	}
	function toggleCompletion(id) {
		if (state.completed.has(id)) state.completed.delete(id);
		else state.completed.add(id);
		saveProgress();
		renderProgress();
		renderNav();
		$('study-nav').innerHTML = G.renderNav(state.studyPage, state.completed);
	}
	function renderNav() {
		const query = $('lesson-search').value.trim().toLowerCase();
		const nav = $('nav');
		nav.replaceChildren();
		let count = 0;
		for (const group of C.groups) {
			const lessons = C.lessons.filter(
				(lesson) =>
					lesson.group === group.id &&
					(!query ||
						`${lesson.title} ${lesson.detail} ${lesson.interview.map((q) => q.q).join(' ')}`
							.toLowerCase()
							.includes(query)),
			);
			if (!lessons.length) continue;
			count += lessons.length;
			const open = Boolean(query) || state.lesson?.group === group.id;
			const head = document.createElement('button');
			head.type = 'button';
			head.className = `nav-group${open ? ' open' : ''}`;
			head.setAttribute('aria-expanded', open);
			head.innerHTML = `<span>${escape(group.title)}</span><small>${escape(group.hint)}</small>`;
			head.addEventListener('click', () => {
				location.hash = `lab/${lessons[0].id}`;
			});
			nav.append(head);
			if (!open) continue;
			const list = document.createElement('div');
			list.className = 'nav-algos';
			for (const lesson of lessons) {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'nav-algo';
				if (lesson.id === state.lesson?.id)
					button.setAttribute('aria-current', 'page');
				button.innerHTML = `${state.completed.has(lesson.id) ? '<span class="done" aria-label="Understood">✓</span>' : ''}<span>${escape(lesson.title)}</span>`;
				button.addEventListener('click', () => {
					location.hash = `lab/${lesson.id}`;
					if (matchMedia('(max-width: 860px)').matches) {
						$('topic-menu').open = false;
						$('workspace').focus({ preventScroll: true });
						$('workspace').scrollIntoView({ block: 'start' });
					}
				});
				list.append(button);
			}
			nav.append(list);
		}
		if (!count)
			nav.innerHTML =
				'<p class="empty-state">No concepts match. Try “gradient”, “data”, or “attention”.</p>';
		$('lesson-total').textContent = `${count} lesson${count === 1 ? '' : 's'}`;
	}
	function renderQuestion(lesson, q, index, practice = false) {
		const key = `${lesson.id}:${index}`,
			rating = state.ratings[key];
		const notes = D[lesson.id].interview[index],
			number = C.lessons.indexOf(lesson) * 4 + index + 1;
		return `<details class="question-card" data-question="${key}"><summary><span class="question-number">${String(number).padStart(3, '0')}</span><span><b>${escape(q.q)}</b><small>${escape(lesson.title)}${rating ? ` · ${rating === 'ready' ? 'Confident' : 'Needs practice'}` : ''}</small></span><span class="difficulty ${notes.level.toLowerCase()}">${notes.level}</span></summary><div class="question-body"><p class="question-example"><b>Scenario:</b> ${escape(notes.example)}</p><details class="answer-reveal" data-reveal="hint"><summary>Show a hint</summary><p>${escape(notes.hint)}</p></details><details class="answer-reveal" data-reveal="answer"><summary>Reveal answer &amp; reasoning</summary><div><h4>Answer &amp; reasoning</h4><p>${escape(q.a)}</p><h4>Go deeper</h4><p class="followup">${escape(q.followup)}</p><p class="solution-task">Close the answer and explain the scenario again. Change an assumption and decide whether your reasoning still holds.</p></div></details>${practice ? `<div class="review-actions"><button type="button" data-rating="review" aria-pressed="${rating === 'review'}">Needs practice</button><button type="button" data-rating="ready" aria-pressed="${rating === 'ready'}">Confident</button><a href="#study/${lesson.id}">Review this lesson →</a></div>` : ''}</div></details>`;
	}
	function renderNotes() {
		const l = state.lesson;
		$('lab-help').innerHTML = Teach.labHelp(l.id);
		$('pane-story').innerHTML =
			`${Teach.kid(l.id, '')}<div class="story-analogy"><strong>Picture this</strong><p>${escape(l.story)}</p></div><p>${escape(l.detail)}</p><h3>Step by step</h3><ol class="story-steps">${l.steps.map((step) => `<li>${escape(step)}</li>`).join('')}</ol><div class="pitfall"><h3>Watch out</h3><p>${escape(l.pitfall)}</p></div>`;
		$('pane-math').innerHTML =
			`<h3>The compact version</h3><code class="formula">${escape(l.formula)}</code><h3>Read the symbols</h3><p>${escape(l.symbols)}</p><div class="pitfall"><h3>What the equation leaves out</h3><p>${escape(l.pitfall)}</p></div>`;
		$('pane-code').innerHTML =
			`<p class="code-note">Python-style teaching snippet. Library imports, data setup, and helper names are abbreviated. Code is not executed here.</p><ol class="code-lines">${l.code
				.split('\n')
				.map((code) => `<li>${escape(code) || ' '}</li>`)
				.join('')}</ol><h3>Try it yourself</h3><p>${escape(l.challenge)}</p>`;
		$('pane-interview').innerHTML =
			`<p class="code-note">Attempt the scenario before opening a hint or answer.</p>${l.interview.map((q, i) => renderQuestion(l, q, i)).join('')}<p><a href="#study/questions?topic=${l.id}">Open this lesson’s interview practice →</a></p>`;
		$('sources').innerHTML = l.sources
			.map(
				(key) =>
					`<li><a href="${C.sources[key].url}" target="_blank" rel="noopener noreferrer">${escape(C.sources[key].title)} ↗</a></li>`,
			)
			.join('');
		setTab(state.tab);
	}
	function setTab(tab, focus = false) {
		state.tab = tab;
		for (const button of document.querySelectorAll('[data-tab]')) {
			const selected = button.dataset.tab === tab;
			button.classList.toggle('on', selected);
			button.setAttribute('aria-selected', selected);
			button.tabIndex = selected ? 0 : -1;
			$(`pane-${button.dataset.tab}`).hidden = !selected;
			if (selected && focus) button.focus();
		}
	}
	function renderCheck() {
		$('challenge').textContent = state.lesson.challenge;
		$('check-question').textContent = state.lesson.check.q;
		$('quiz-feedback').textContent = '';
		$('check-options').replaceChildren();
		state.lesson.check.options.forEach((option, index) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'answer-btn';
			button.textContent = `${String.fromCharCode(65 + index)} · ${option}`;
			button.setAttribute('aria-pressed', 'false');
			button.addEventListener('click', () => {
				const correct = index === state.lesson.check.answer;
				for (const sibling of $('check-options').children) {
					sibling.setAttribute('aria-pressed', sibling === button);
					sibling.classList.remove('correct');
				}
				button.classList.toggle('correct', correct);
				$('quiz-feedback').textContent =
					`${correct ? 'That’s right.' : 'Try the reasoning again.'} ${state.lesson.check.explanation}`;
			});
			$('check-options').append(button);
		});
	}
	function selectLesson(lesson, updateHash = false) {
		pause();
		state.lesson = lesson;
		state.lastLab = lesson.id;
		$('lab-study-link').href = `#study/${lesson.id}`;
		state.params = {};
		state.index = 0;
		$('stage').scrollLeft = 0;
		const position = C.lessons.indexOf(lesson);
		$('stage-title').textContent = lesson.title;
		$('lesson-kicker').textContent = C.groups.find(
			(group) => group.id === lesson.group,
		).title;
		$('lesson-position').textContent =
			`LESSON ${String(position + 1).padStart(2, '0')} / ${C.lessons.length}`;
		$('lab-kind').textContent = lesson.lab
			? 'Interactive experiment'
			: 'Concept walkthrough';
		$('example-note').textContent = lesson.lab
			? 'Small synthetic examples for intuition. Hand-set vectors and filters are not trained models.'
			: 'Concept diagram · follows the lesson’s four steps; no model is being trained.';
		$('next-lesson').disabled = position === C.lessons.length - 1;
		renderControls();
		state.frames = AIViews.build(lesson, state.params);
		renderNotes();
		renderFrame();
		requestAnimationFrame(updateDiagramScroll);
		renderNav();
		renderProgress();
		renderCheck();
		if (updateHash) location.hash = `lab/${lesson.id}`;
	}
	function renderQuestions() {
		const query = $('interview-search').value.trim().toLowerCase(),
			topic = $('interview-topic').value,
			level = $('interview-level').value,
			filter = $('review-filter').value;
		const detailsKey = (element) =>
			element.dataset.question ||
			`${element.closest('[data-question]').dataset.question}:${element.dataset.reveal}`;
		const open = new Set(
			[...$('questions').querySelectorAll('details[open]')].map(detailsKey),
		);
		const matches = C.lessons
			.flatMap((lesson) =>
				lesson.interview.map((q, i) => ({
					lesson,
					q,
					i,
					key: `${lesson.id}:${i}`,
				})),
			)
			.filter(
				({ lesson, q, key, i }) =>
					(!topic || lesson.id === topic) &&
					(!level || D[lesson.id].interview[i].level === level) &&
					(!query ||
						`${lesson.title} ${q.q} ${q.a} ${q.followup} ${D[lesson.id].interview[i].hint} ${D[lesson.id].interview[i].example}`
							.toLowerCase()
							.includes(query)) &&
					(filter === 'all' ||
						(filter === 'new'
							? !state.ratings[key]
							: state.ratings[key] === filter)),
			);
		$('questions').innerHTML =
			matches
				.map(({ lesson, q, i }) => renderQuestion(lesson, q, i, true))
				.join('') ||
			'<p class="empty-state">No questions match these filters. Try another term or review status.</p>';
		$('questions')
			.querySelectorAll('details')
			.forEach((details) => {
				details.open = open.has(detailsKey(details));
			});
		const confident = Object.values(state.ratings).filter(
			(value) => value === 'ready',
		).length;
		$('question-count').textContent =
			`${matches.length} / ${C.lessons.length * 4} questions · ${confident} self-rated confident`;
	}
	function setMode(mode) {
		pause();
		state.mode = mode;
		document.body.dataset.mode = mode === 'lab' ? 'lab' : 'study';
		$('lab-content').hidden = mode !== 'lab';
		$('study-content').hidden = mode !== 'study';
		$('interview-view').hidden = mode !== 'questions';
		$('lab-nav').hidden = mode !== 'lab';
		$('study-nav').hidden = mode === 'lab';
		for (const link of document.querySelectorAll('[data-mode-link]')) {
			if (link.dataset.modeLink === mode)
				link.setAttribute('aria-current', 'page');
			else link.removeAttribute('aria-current');
		}
	}
	let routeRequest = 0;
	async function followHash(initial = false) {
		const request = ++routeRequest;
		const route = G.resolveRoute(location.hash);
		$('lab-load-status').hidden = $('lab-load-retry').hidden = true;
		if (route.mode === 'lab' && !labReady) {
			$('lab-load-status').hidden = false;
			$('lab-load-status').textContent = 'Loading visual lab…';
			try {
				await loadStudyLab(['js/math.js', 'js/views.js']);
				labReady = true;
			} catch {
				if (request !== routeRequest) return;
				$('lab-load-status').textContent = 'The visual lab could not load.';
				$('lab-load-retry').hidden = false;
				return;
			}
			if (request !== routeRequest) return;
			$('lab-load-status').hidden = true;
		}
		setMode(route.mode);
		state.studyPage = route.page;
		let title;
		if (route.mode === 'lab') {
			selectLesson(C.lessons.find((l) => l.id === route.page));
			title = `${state.lesson.title} · Visual lab`;
		} else {
			const lesson = C.lessons.find((l) => l.id === route.page);
			if (route.mode === 'questions') {
				$('interview-topic').value = route.topic;
				$('interview-level').value = route.level;
				renderQuestions();
				title = 'Interview practice';
			} else {
				$('study-content').innerHTML = lesson
					? G.renderLesson(lesson, state.completed.has(lesson.id))
					: route.page === 'revision'
						? G.renderRevision()
						: route.page === 'resources'
							? G.renderResources()
							: G.renderStart();
				title = lesson
					? lesson.title
					: route.page === 'revision'
						? 'Revision desk'
						: route.page === 'resources'
							? 'Reading room'
							: 'All-in-one AI & ML guide';
				if (lesson || route.page === 'start') state.lastStudy = route.page;
				if (lesson) state.lastLab = lesson.id;
			}
			$('study-nav').innerHTML = G.renderNav(route.page, state.completed);
			const active = $('study-nav').querySelector('[aria-current="page"]');
			if (active && matchMedia('(max-width: 860px)').matches)
				$('study-nav').scrollLeft =
					active.offsetLeft -
					$('study-nav').clientWidth / 2 +
					active.clientWidth / 2;
		}
		document.querySelector('[data-mode-link="study"]').href =
			`#study/${state.lastStudy}`;
		document.querySelector('[data-mode-link="lab"]').href =
			`#lab/${state.lastLab}`;
		document.title = `${title} | AI & ML Study Studio`;
		renderProgress();
		if (!initial) {
			$('workspace').focus({ preventScroll: true });
			window.scrollTo(0, 0);
		}
	}
	$('btn-play').addEventListener('click', play);
	$('btn-first').addEventListener('click', () => goToFrame(0));
	$('btn-prev').addEventListener('click', () => goToFrame(state.index - 1));
	$('btn-next').addEventListener('click', () => goToFrame(state.index + 1));
	$('btn-last').addEventListener('click', () =>
		goToFrame(state.frames.length - 1),
	);
	$('scrub').addEventListener('input', (event) =>
		goToFrame(event.target.valueAsNumber),
	);
	$('speed').addEventListener('change', () => {
		if (state.timer) {
			pause();
			play();
		}
	});
	$('lesson-search').addEventListener('input', () => {
		$('topic-menu').open = true;
		renderNav();
	});
	$('mark-complete').addEventListener('click', () =>
		toggleCompletion(state.lesson.id),
	);
	$('next-lesson').addEventListener('click', () => {
		const next = C.lessons[C.lessons.indexOf(state.lesson) + 1];
		if (next) {
			location.hash = `lab/${next.id}`;
		}
	});
	for (const element of [
		$('interview-search'),
		$('interview-topic'),
		$('interview-level'),
		$('review-filter'),
	])
		element.addEventListener(
			element.tagName === 'INPUT' ? 'input' : 'change',
			renderQuestions,
		);
	C.lessons.forEach((lesson) =>
		$('interview-topic').add(new Option(lesson.title, lesson.id)),
	);
	$('questions').addEventListener('click', (event) => {
		const button = event.target.closest('[data-rating]');
		if (!button) return;
		const key = button.closest('[data-question]').dataset.question;
		if (state.ratings[key] === button.dataset.rating) delete state.ratings[key];
		else state.ratings[key] = button.dataset.rating;
		saveProgress();
		renderQuestions();
		const replacement = [
			...$('questions').querySelectorAll('[data-question]'),
		].find((details) => details.dataset.question === key);
		if (replacement)
			replacement
				.querySelector(`[data-rating="${button.dataset.rating}"]`)
				.focus();
		else {
			$('question-count').tabIndex = -1;
			$('question-count').focus();
		}
	});
	const tabs = [...document.querySelectorAll('[data-tab]')];
	tabs.forEach((tab, index) => {
		tab.addEventListener('click', () => setTab(tab.dataset.tab));
		tab.addEventListener('keydown', (event) => {
			let next;
			if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
			if (event.key === 'ArrowLeft')
				next = (index + tabs.length - 1) % tabs.length;
			if (event.key === 'Home') next = 0;
			if (event.key === 'End') next = tabs.length - 1;
			if (next !== undefined) {
				event.preventDefault();
				setTab(tabs[next].dataset.tab, true);
			}
		});
	});
	document.addEventListener('keydown', (event) => {
		if (
			event.target.closest('#stage') &&
			$('stage').scrollWidth > $('stage').clientWidth
		)
			return;
		if (
			state.mode !== 'lab' ||
			event.altKey ||
			event.ctrlKey ||
			event.metaKey ||
			event.target.closest(
				'input, select, textarea, button, a, summary, [contenteditable="true"]',
			)
		)
			return;
		if (![' ', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
			return;
		event.preventDefault();
		if (event.key === ' ') play();
		if (event.key === 'ArrowLeft') goToFrame(state.index - 1);
		if (event.key === 'ArrowRight') goToFrame(state.index + 1);
		if (event.key === 'Home') goToFrame(0);
		if (event.key === 'End') goToFrame(state.frames.length - 1);
	});
	document.querySelector('.skip-link').addEventListener('click', (event) => {
		event.preventDefault();
		$('workspace').focus();
	});
	document.addEventListener('visibilitychange', () => {
		if (document.hidden) pause();
	});
	$('study-content').addEventListener('click', (event) => {
		const jump = event.target.closest('[data-jump]');
		if (jump) {
			const section = $(jump.dataset.jump);
			section.dispatchEvent(new Event('study:expand', { bubbles: true }));
			section.tabIndex = -1;
			section.focus({ preventScroll: true });
			section.scrollIntoView();
		}
		const complete = event.target.closest('[data-mark-complete]');
		if (complete) toggleCompletion(complete.dataset.markComplete);
		const choice = event.target.closest('[data-check-choice]');
		if (choice) {
			const lesson = C.lessons.find((l) => l.id === choice.dataset.lesson),
				correct = Number(choice.dataset.checkChoice) === lesson.check.answer;
			choice.parentElement.querySelectorAll('button').forEach((button) => {
				button.setAttribute('aria-pressed', button === choice);
				button.classList.toggle('correct', button === choice && correct);
			});
			$('study-feedback').textContent =
				`${correct ? 'That’s right.' : 'Try the reasoning again.'} ${lesson.check.explanation}`;
		}
	});
	$('lab-load-retry').addEventListener('click', () => followHash(false));
	window.addEventListener('hashchange', () => followHash(false));
	if (matchMedia('(max-width: 860px)').matches) $('topic-menu').open = false;
	followHash(true);
})();
