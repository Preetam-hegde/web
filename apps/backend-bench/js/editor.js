"use strict";

/* A small code editor: a transparent textarea over a highlighted copy of the text. */
(function (root) {
	const TOKEN =
		/(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|('(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?|`(?:[^`\\]|\\.)*`?)|\b(\d+(?:\.\d+)?)\b|\b(async|await|break|case|catch|class|const|continue|default|delete|do|else|extends|false|finally|for|function|if|in|instanceof|let|new|null|of|return|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)\b/g;

	/* The same four groups as above: comment, string, number, keyword. */
	const PYTHON =
		/(#[^\n]*)|((?:\b[rRbBfF]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|'(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?))|\b(\d[\d_]*(?:\.\d+)?)\b|\b(False|None|True|and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b/g;

	function highlight(code, language) {
		let out = "";
		let last = 0;
		for (const found of code.matchAll(language === "py" ? PYTHON : TOKEN)) {
			const kind = found[1]
				? "comment"
				: found[2]
					? "string"
					: found[3]
						? "number"
						: "keyword";
			out +=
				Bench.esc(code.slice(last, found.index)) +
				`<span class="tk-${kind}">${Bench.esc(found[0])}</span>`;
			last = found.index + found[0].length;
		}
		return out + Bench.esc(code.slice(last));
	}

	function create(host, { value, label, language, onChange, onRun }) {
		const python = language === "py";
		const unit = python ? "    " : "\t";
		host.innerHTML = `
<div class="editor">
	<div class="editor-sheet">
		<pre class="editor-gutter" aria-hidden="true"></pre>
		<div class="editor-stack">
			<pre class="editor-paint" aria-hidden="true"><code></code></pre>
			<textarea class="editor-input" aria-label="${Bench.esc(label)}" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off"></textarea>
		</div>
	</div>
</div>`;
		const scroller = host.querySelector(".editor");
		const gutter = host.querySelector(".editor-gutter");
		const paint = host.querySelector(".editor-paint code");
		const input = host.querySelector(".editor-input");
		let lineCount = 0;
		let escaped = false;

		function draw() {
			paint.innerHTML = `${highlight(input.value, language)}\n `;
			const count = input.value.split("\n").length;
			if (count !== lineCount) {
				lineCount = count;
				gutter.textContent = Array.from(
					{ length: count },
					(unused, i) => i + 1,
				).join("\n");
			}
			input.scrollTop = 0;
			input.scrollLeft = 0;
		}

		/* execCommand keeps the browser's own undo history. */
		function insert(text) {
			/* "delete" with nothing selected would eat the character before the caret. */
			if (!text && input.selectionStart === input.selectionEnd) return;
			const command = text ? "insertText" : "delete";
			if (!document.execCommand(command, false, text)) {
				input.setRangeText(
					text,
					input.selectionStart,
					input.selectionEnd,
					"end",
				);
				input.dispatchEvent(new Event("input"));
			}
		}

		function shift(outdent) {
			const { value: text, selectionStart: from, selectionEnd: to } = input;
			const start = text.lastIndexOf("\n", from - 1) + 1;
			const lines = text.slice(start, to).split("\n");
			const changed = lines
				.map((l) => (outdent ? l.replace(/^(\t| {1,4})/, "") : unit + l))
				.join("\n");
			input.setSelectionRange(start, to);
			insert(changed);
			input.setSelectionRange(start, start + changed.length);
		}

		input.addEventListener("keydown", (event) => {
			const mod = event.metaKey || event.ctrlKey;
			if (mod && (event.key === "Enter" || event.key.toLowerCase() === "s")) {
				event.preventDefault();
				onRun();
				return;
			}
			if (event.key === "Escape") {
				escaped = true;
				return;
			}
			if (event.key === "Tab") {
				if (escaped) {
					escaped = false;
					return; // let focus move on
				}
				event.preventDefault();
				const many = input.value
					.slice(input.selectionStart, input.selectionEnd)
					.includes("\n");
				if (event.shiftKey || many) shift(event.shiftKey);
				else insert(unit);
				return;
			}
			/* In Python, Backspace inside the indentation removes one level. */
			if (
				python &&
				event.key === "Backspace" &&
				!mod &&
				!event.altKey &&
				input.selectionStart === input.selectionEnd
			) {
				const at = input.selectionStart;
				const before = input.value.slice(
					input.value.lastIndexOf("\n", at - 1) + 1,
					at,
				);
				if (before.length > 1 && /^ +$/.test(before)) {
					event.preventDefault();
					input.setSelectionRange(at - (before.length % 4 || 4), at);
					insert("");
				}
			}
			if (event.key === "Enter" && !event.isComposing) {
				event.preventDefault();
				const at = input.selectionStart;
				const before = input.value.slice(
					input.value.lastIndexOf("\n", at - 1) + 1,
					at,
				);
				let indent = before.match(/^\s*/)[0];
				const opens = (python ? /([{([]|:)\s*$/ : /[{([]\s*$/).test(before);
				const closes = /^[})\]]/.test(input.value.slice(input.selectionEnd));
				/* After return or raise, the next Python line steps back out. */
				if (python && /^\s*(return|raise|pass|break|continue)\b/.test(before))
					indent = indent.slice(0, -unit.length);
				insert(`\n${indent}${opens ? unit : ""}`);
				if (opens && closes) {
					const caret = input.selectionStart;
					insert(`\n${indent}`);
					input.setSelectionRange(caret, caret);
				}
			}
			if (event.key !== "Shift") escaped = false;
		});

		input.addEventListener("input", () => {
			draw();
			onChange(input.value);
		});

		input.value = value;
		draw();

		return {
			get: () => input.value,
			set(text) {
				input.value = text;
				draw();
				onChange(text);
			},
			goToLine(line) {
				const lines = input.value.split("\n");
				const index = Math.max(0, Math.min(line - 1, lines.length - 1));
				const start = lines
					.slice(0, index)
					.reduce((sum, l) => sum + l.length + 1, 0);
				input.focus({ preventScroll: true });
				input.setSelectionRange(start, start + lines[index].length);
				const height = parseFloat(getComputedStyle(input).lineHeight) || 22;
				scroller.scrollTop = Math.max(
					0,
					index * height - scroller.clientHeight / 3,
				);
				scroller.scrollLeft = 0;
			},
		};
	}

	root.Bench.editor = { create, highlight };
})(globalThis);
