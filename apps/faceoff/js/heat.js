'use strict';

/* The 18+ gate for adult couple games. Each player picks a level in turn (or at once in split screen) and the
   milder of the two picks wins, so nobody gets a hotter game than they chose. Level 0 means not tonight. */
const heat = (() => {
	const NAMES = ['Not tonight', 'Spicy', 'Extreme'];
	const ICONS = ['', '🌶️', '😈'];
	let unlocked = 0; // highest level both players have agreed to since the page loaded

	function ask(cs, then) {
		const picks = [0, 0];
		turns(
			(p, next) => {
				const st = cs[p].stage;
				st.classList.add('scroll', 'tod');
				st.onclick = null;
				const button = (h, cls) =>
					`<button class="${cls}" type="button" data-h="${h}">${ICONS[h]} ${NAMES[h]}</button>`;
				st.innerHTML = `<div class="gname">18+ · ${esc(nameOf(p))}</div><div class="lbl">How hot? Milder pick wins.<br><small>Adults only. Skip anything.</small></div>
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
				unlocked = Math.max(unlocked, level);
				then(level);
			},
			true,
		);
	}

	return {
		ask,
		unlocked: () => unlocked,
		label: (h) => `${ICONS[h]} ${NAMES[h]}`,
	};
})();
