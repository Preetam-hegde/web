'use strict';

/* The 18+ gate for adult couple games. Each player picks a level in turn (or at once in split screen) and the
   milder of the two picks wins, so nobody gets a hotter game than they chose. Level 0 means not tonight. */
const heat = (() => {
	const NAMES = ['Not tonight', 'Spicy', 'Extreme'];
	const ICONS = ['', '🌶️', '😈'];
	function ask(cs, then, message = 'How hot?') {
		const picks = [0, 0];
		turns(
			(p, next) => {
				const st = cs[p].stage;
				st.classList.add('scroll', 'tod');
				st.onclick = null;
				const button = (h, cls) =>
					`<button class="${cls}" type="button" data-h="${h}">${ICONS[h]} ${NAMES[h]}</button>`;
				st.innerHTML = `<div class="gname">18+ · ${esc(nameOf(p))}</div><div class="lbl">${message} Milder pick wins.<br><small>Adults only · ${store.darkPrivate === false ? 'Scores saved' : 'Private match'} · Skip anything.</small></div>
				<div class="btns">${button(1, 'btn')}${button(2, 'btn')}</div>${button(0, 'chipbtn')}`;
				$$('[data-h]', st).forEach((b) => {
					b.onclick = () => {
						picks[p] = +b.dataset.h;
						sfx.lock();
						st.innerHTML = `<div class="res tie">Locked in ✓</div><div class="hint">Waiting for ${esc(nameOf(1 - p))}…</div>`;
						next();
					};
				});
			},
			() => {
				const level = Math.min(...picks);

				then(level);
			},
			true,
		);
	}

	function skip(cs) {
		if (!cs.every((c) => c.alive())) return;
		m.cfg.skipped = true;
		m.skips = (m.skips || 0) + 1;
		cs.forEach((c) => c.done(0, 'Skipped'));
	}
	function offerPass(c, pass) {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'chipbtn';
		button.textContent = 'Skip';
		button.dataset.pass = '';
		button.onclick = () => {
			if (c.alive()) pass();
		};
		c.stage.append(button);
	}
	return {
		skip,
		offerPass,
		ask,

		label: (h) => `${ICONS[h]} ${NAMES[h]}`,
	};
})();
