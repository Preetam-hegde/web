"use strict";

/* Lesson diagrams. Inline SVG so they follow the app's colour tokens.
   Amber marks the part the learner writes, cool blue marks calls over a wire. */
(function (root) {
	const WIDTH = 720;

	const marker = (slug, kind) =>
		`<marker id="${slug}-${kind}" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon class="dg-head-${kind}" points="0 0, 8 3, 0 6"/></marker>`;

	function svg(slug, height, title, desc, body) {
		return `<svg class="diagram" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" role="img" aria-labelledby="${slug}-title ${slug}-desc" xmlns="http://www.w3.org/2000/svg">
<title id="${slug}-title">${title}</title>
<desc id="${slug}-desc">${desc}</desc>
<defs>${marker(slug, "plain")}${marker(slug, "you")}${marker(slug, "wire")}</defs>
${body}
</svg>`;
	}

	function box(x, y, w, h, name, sub, kind = "step", radius = 6) {
		const middle = y + h / 2;
		return `<rect class="dg-mask" x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"/>
<rect class="dg-node dg-${kind}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"/>
<text class="dg-name" x="${x + w / 2}" y="${sub ? middle - 2 : middle + 5}" text-anchor="middle">${name}</text>
${sub ? `<text class="dg-sub" x="${x + w / 2}" y="${middle + 16}" text-anchor="middle">${sub}</text>` : ""}`;
	}

	function diamond(cx, cy, w, h, name, kind = "step") {
		const points = `${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2} ${cx - w / 2},${cy}`;
		return `<polygon class="dg-node dg-${kind}" points="${points}"/>
<text class="dg-name" x="${cx}" y="${cy + 5}" text-anchor="middle">${name}</text>`;
	}

	function edge(slug, d, kind = "plain", dashed = false) {
		return `<path class="dg-edge dg-edge-${kind}${dashed ? " dg-dashed" : ""}" d="${d}" marker-end="url(#${slug}-${kind})"/>`;
	}

	/* A label centred above a horizontal run at lineY, 8px clear of the stroke. */
	function above(cx, lineY, text) {
		const width = Math.ceil(text.length * 6.8) + 8;
		return `<rect class="dg-mask" x="${cx - width / 2}" y="${lineY - 23}" width="${width}" height="15" rx="2"/>
<text class="dg-label" x="${cx}" y="${lineY - 12}" text-anchor="middle">${text}</text>`;
	}

	function below(cx, lineY, text) {
		const width = Math.ceil(text.length * 6.8) + 8;
		return `<rect class="dg-mask" x="${cx - width / 2}" y="${lineY + 8}" width="${width}" height="15" rx="2"/>
<text class="dg-label" x="${cx}" y="${lineY + 19}" text-anchor="middle">${text}</text>`;
	}

	/* A label to the right of a vertical run at lineX. */
	function beside(lineX, cy, text) {
		const width = Math.ceil(text.length * 6.8) + 8;
		return `<rect class="dg-mask" x="${lineX + 8}" y="${cy - 8}" width="${width}" height="15" rx="2"/>
<text class="dg-label" x="${lineX + 12}" y="${cy + 3}">${text}</text>`;
	}

	function http() {
		const s = "dg-http";
		const life = (x) =>
			`<line class="dg-life" x1="${x}" y1="64" x2="${x}" y2="424"/>`;
		const self = (y) =>
			`M 624,${y} H 648 Q 656,${y} 656,${y + 8} V ${y + 16} Q 656,${y + 24} 648,${y + 24} H 624`;
		return svg(
			s,
			440,
			"One request over TCP",
			"curl writes a request, the server receives it in two pieces, waits for the blank line, then parses it and writes the response.",
			`${life(88)}${life(344)}${life(624)}
${edge(s, "M 88,112 H 344", "wire")}${above(216, 112, "connect :8080")}
${edge(s, "M 88,152 H 344", "wire")}${above(216, 152, "write request")}
${edge(s, "M 344,188 H 624")}${above(484, 188, "data: GET / HT")}
${edge(s, self(204))}<text class="dg-label" x="610" y="221" text-anchor="end">wait for more</text>
${edge(s, "M 344,268 H 624")}${above(484, 268, "data: TP/1.1…")}
${edge(s, self(284))}<text class="dg-label" x="610" y="301" text-anchor="end">parse, route</text>
${edge(s, "M 624,360 H 88", "you")}${above(216, 360, "200 OK + body")}
${edge(s, "M 88,408 H 344", "plain", true)}${above(216, 408, "next or close")}
${box(16, 16, 144, 48, "curl", "", "input")}
${box(272, 16, 144, 48, "TCP socket", "", "store")}
${box(544, 16, 160, 48, "Your server", "", "you")}`,
		);
	}

	function kv() {
		const s = "dg-kv";
		return svg(
			s,
			296,
			"Write path and recovery",
			"A write is appended to the log, flushed to disk with fsync, applied to memory and only then acknowledged; on restart the log on disk is replayed into memory.",
			`${edge(s, "M 160,64 H 248", "wire")}${above(204, 64, "1 SET")}
${edge(s, "M 248,96 H 160", "plain", true)}${below(204, 96, "5 OK")}
${edge(s, "M 408,80 H 520", "you")}${above(464, 80, "2 append")}
${edge(s, "M 604,112 V 200", "you")}${beside(604, 156, "3 fsync")}
${edge(s, "M 328,112 V 200", "you")}${beside(328, 156, "4 apply")}
${edge(s, "M 520,228 H 408", "plain", true)}${below(464, 228, "on restart")}
${box(16, 48, 144, 64, "Client", "SET name sam", "input")}
${box(248, 48, 160, 64, "Your store", "createStore()", "you")}
${box(520, 48, 168, 64, "OS cache", "data.log", "store")}
${box(248, 200, 160, 64, "Memory", "a Map", "step")}
${box(520, 200, 168, 64, "Disk", "survives power", "store")}`,
		);
	}

	function queue() {
		const s = "dg-queue";
		const slot = (x, name) =>
			`<rect class="dg-slot" x="${x}" y="64" width="52" height="28" rx="4"/><text class="dg-sub" x="${x + 26}" y="82" text-anchor="middle">${name}</text>`;
		return svg(
			s,
			304,
			"A queue between the request and the work",
			"The signup handler adds a job and replies at once; a worker takes the oldest job and sends the email, puts failures back with a delay and moves a job to dead letters after three tries.",
			`${edge(s, "M 152,68 H 208", "wire")}
${edge(s, "M 480,56 H 560")}${above(520, 56, "take")}
${edge(s, "M 560,96 H 480", "plain", true)}${below(520, 96, "retry")}
${edge(s, "M 632,112 V 200", "wire")}${beside(632, 156, "send")}
${edge(s, "M 288,112 V 200", "plain", true)}${beside(288, 156, "after 3 tries")}
${box(16, 40, 136, 64, "POST /signup", "replies 202", "input")}
<rect class="dg-mask" x="208" y="24" width="272" height="88" rx="6"/>
<rect class="dg-node dg-you" x="208" y="24" width="272" height="88" rx="6"/>
<text class="dg-name" x="344" y="48" text-anchor="middle">Your queue</text>
${slot(224, "sam")}${slot(284, "lee")}${slot(344, "kai")}${slot(404, "ana")}
<text class="dg-label" x="430" y="104" text-anchor="middle">next out</text>
${box(560, 48, 144, 64, "Your worker", "runOnce()", "you-soft")}
${box(208, 200, 160, 64, "Dead letters", "look by hand", "step")}
${box(560, 200, 144, 64, "Mail server", "slow, flaky", "store")}`,
		);
	}

	function rate() {
		const s = "dg-rate";
		return svg(
			s,
			392,
			"Token bucket decision",
			"Each request first refills the bucket for the time that has passed, then spends one token if there is one, or is refused with 429 and a Retry-After header.",
			`${edge(s, "M 288,56 V 88")}
${edge(s, "M 288,144 V 172")}
${edge(s, "M 360,208 H 496")}${above(428, 208, "no")}
${edge(s, "M 288,244 V 272", "you")}${beside(288, 258, "yes")}
${edge(s, "M 288,320 V 344", "you")}
${box(200, 16, 176, 40, "Request arrives", "", "input", 20)}
${box(184, 88, 208, 56, "Refill the bucket", "elapsed × rate", "step")}
${diamond(288, 208, 144, 72, "1 token?", "you")}
${box(496, 180, 192, 56, "429, stop here", "Retry-After: 2", "step")}
${box(200, 272, 176, 48, "Spend 1 token", "", "step")}
${box(200, 344, 176, 40, "Serve 200", "", "input", 20)}`,
		);
	}

	function cache() {
		const s = "dg-cache";
		return svg(
			s,
			440,
			"Read-through cache with one load per key",
			"A read returns a fresh cached copy if there is one, otherwise joins a load already running for that key, otherwise queries the database once and stores the result.",
			`${edge(s, "M 264,56 V 80")}
${edge(s, "M 360,116 H 496")}${above(428, 116, "yes")}
${edge(s, "M 264,152 V 192")}${beside(264, 172, "no")}
${edge(s, "M 360,228 H 496", "you")}${above(428, 228, "yes")}
${edge(s, "M 264,264 V 304")}${beside(264, 284, "no")}
${edge(s, "M 264,360 V 384", "wire")}
${box(176, 16, 176, 40, "getOrLoad(key)", "", "input", 20)}
${diamond(264, 116, 192, 72, "Fresh copy?")}
${box(496, 88, 192, 56, "Return it", "no database", "step")}
${diamond(264, 228, 192, 72, "Loading now?", "you")}
${box(496, 200, 192, 56, "Wait for it", "share one promise", "you-soft")}
${box(176, 304, 176, 56, "Query database", "once", "store")}
${box(176, 384, 176, 40, "Store, return", "", "input", 20)}`,
		);
	}

	function balancer() {
		const s = "dg-balancer";
		return svg(
			s,
			344,
			"A balancer in front of three servers",
			"The balancer sends requests to the first and third servers and has taken the second out of rotation after its health checks failed.",
			`${edge(s, "M 144,172 H 224", "wire")}
${edge(s, "M 392,156 H 448 Q 456,156 456,148 V 68 Q 456,60 464,60 H 536", "wire")}
${edge(s, "M 392,172 H 536", "plain", true)}${above(498, 172, "check ×")}
${edge(s, "M 392,188 H 448 Q 456,188 456,196 V 276 Q 456,284 464,284 H 536", "wire")}
${box(16, 144, 128, 56, "Clients", "curl", "input")}
${box(224, 136, 168, 72, "Your balancer", "pick()", "you")}
${box(536, 32, 152, 56, "api-1", "up", "store")}
${box(536, 144, 152, 56, "api-2", "down, skipped", "down")}
${box(536, 256, 152, 56, "api-3", "up", "store")}`,
		);
	}

	root.Bench = root.Bench || {};
	root.Bench.diagrams = {
		http: http(),
		kv: kv(),
		queue: queue(),
		rate: rate(),
		cache: cache(),
		balancer: balancer(),
	};
})(globalThis);
