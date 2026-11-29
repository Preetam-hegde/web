"use strict";

(function () {
	const bytes = (text) => Bench.encode(text);

	const GET = "GET / HTTP/1.1\r\nHost: localhost:8080\r\nAccept: */*\r\n\r\n";
	const POST =
		"POST /signup HTTP/1.1\r\nHost: localhost:8080\r\nContent-Length: 8\r\n\r\nname=ana";

	const header = (headers, name) => {
		const key = Object.keys(headers || {}).find(
			(k) => k.toLowerCase() === name.toLowerCase(),
		);
		return key ? String(headers[key]) : undefined;
	};

	const starter = `// An HTTP server, one function at a time.
// Two helpers are ready: encode(text) gives bytes, decode(bytes) gives text.

const REASONS = { 200: 'OK', 400: 'Bad Request', 404: 'Not Found', 405: 'Method Not Allowed' };

// Given: the position of the first "\\r\\n\\r\\n" in the bytes, or -1.
function findHeaderEnd(bytes) {
	for (let i = 0; i + 3 < bytes.length; i++) {
		if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return i;
	}
	return -1;
}

// Step 1. 'GET / HTTP/1.1' gives { method, path, version }. A wrong line gives null.
function parseRequestLine(line) {

}

// Step 2. ['Host: localhost:8080'] gives { host: 'localhost:8080' }. A wrong line gives null.
function parseHeaders(lines) {

}

// Step 3. All bytes received so far give null (keep waiting), { error: 400 },
// or { method, path, version, headers, body, length }.
function readRequest(buffer) {

}

// Step 4. Returns the bytes to write back to the socket.
function writeResponse(status, headers, body) {

}

// Step 5. A request gives { status, headers, body }.
function handle(request) {

}
`;

	const solution = `const REASONS = { 200: 'OK', 400: 'Bad Request', 404: 'Not Found', 405: 'Method Not Allowed' };

function findHeaderEnd(bytes) {
	for (let i = 0; i + 3 < bytes.length; i++) {
		if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return i;
	}
	return -1;
}

function parseRequestLine(line) {
	const parts = line.split(' ');
	if (parts.length !== 3) return null;
	const [method, path, version] = parts;
	if (!method || !path || !version.startsWith('HTTP/')) return null;
	return { method, path, version };
}

function parseHeaders(lines) {
	const headers = {};
	for (const line of lines) {
		const colon = line.indexOf(':');
		if (colon < 1) return null;
		const name = line.slice(0, colon);
		if (/\\s/.test(name)) return null; // "Host : x" is a known smuggling trick
		const key = name.toLowerCase();
		const value = line.slice(colon + 1).trim();
		// A repeated header keeps every value, so two lengths cannot hide each other.
		headers[key] = Object.hasOwn(headers, key) ? headers[key] + ', ' + value : value;
	}
	return headers;
}

function readRequest(buffer) {
	const end = findHeaderEnd(buffer);
	if (end === -1) return null;

	const [first, ...rest] = decode(buffer.subarray(0, end)).split('\\r\\n');
	const requestLine = parseRequestLine(first);
	const headers = parseHeaders(rest);
	if (!requestLine || !headers) return { error: 400 };

	// We do not read chunked bodies, and two ways to measure a body is an attack.
	if (Object.hasOwn(headers, 'transfer-encoding')) return { error: 400 };

	const declared = headers['content-length'] ?? '0';
	if (!/^\\d+$/.test(declared)) return { error: 400 };

	const start = end + 4;
	const length = start + Number(declared);
	if (buffer.length < length) return null;

	return { ...requestLine, headers, body: decode(buffer.subarray(start, length)), length };
}

function writeResponse(status, headers, body) {
	let head = 'HTTP/1.1 ' + status + ' ' + (REASONS[status] || 'Unknown') + '\\r\\n';
	for (const [name, value] of Object.entries(headers)) head += name + ': ' + value + '\\r\\n';
	head += 'Content-Length: ' + encode(body).length + '\\r\\n\\r\\n';
	return encode(head + body);
}

function handle(request) {
	const reply = (status, body, extra = {}) => ({
		status,
		headers: { 'Content-Type': 'text/plain; charset=utf-8', ...extra },
		body,
	});
	if (request.error) return reply(request.error, 'Bad request\\n', { Connection: 'close' });

	const wantsClose = (request.headers.connection || '').toLowerCase() === 'close';
	const extra = wantsClose ? { Connection: 'close' } : {};

	const greeting = request.path.startsWith('/hello/');
	if (request.path !== '/' && !greeting) return reply(404, 'Not found\\n', extra);
	if (request.method !== 'GET') return reply(405, 'Only GET works here\\n', { ...extra, Allow: 'GET' });
	if (greeting) return reply(200, 'Hello, ' + request.path.slice(7) + '\\n', extra);
	return reply(200, 'Hello from a raw socket\\n', extra);
}
`;

	const steps = [
		{
			id: "line",
			title: "Read the request line",
			needs: ["parseRequestLine"],
			brief: `<p>The first line holds three things separated by single spaces. Return <code>{ method, path, version }</code>. Return <code>null</code> if there are not exactly three parts, or the third does not start with <code>HTTP/</code>.</p>`,
			hints: [
				`<code>line.split(' ')</code> gives you the parts. Count them before you trust them.`,
			],
			tests: [
				{
					name: "Reads GET / HTTP/1.1",
					run(m, t) {
						const r = m.parseRequestLine("GET / HTTP/1.1");
						t.ok(r, "Expected an object, got " + Bench.show(r));
						t.equal(r.method, "GET", "method");
						t.equal(r.path, "/", "path");
						t.equal(r.version, "HTTP/1.1", "version");
					},
				},
				{
					name: "Keeps the query string in the path",
					run(m, t) {
						t.equal(
							m.parseRequestLine("POST /signup?plan=free HTTP/1.1")?.path,
							"/signup?plan=free",
							"path",
						);
					},
				},
				{
					name: "Refuses a line with a part missing or extra",
					run(m, t) {
						t.equal(m.parseRequestLine("GET /"), null, "two parts");
						t.equal(
							m.parseRequestLine("GET / HTTP/1.1 please"),
							null,
							"four parts",
						);
					},
				},
				{
					name: "Refuses a protocol that is not HTTP",
					run(m, t) {
						t.equal(m.parseRequestLine("GET / FTP/1.0"), null, "FTP line");
					},
				},
			],
		},
		{
			id: "headers",
			title: "Read the headers",
			needs: ["parseHeaders"],
			brief: `<p>Each line is <code>Name: value</code>. Lower-case the name, trim the value and split at the first colon only. Return <code>null</code> for a line with no colon, or with a space inside the name.</p>`,
			hints: [
				`<code>indexOf(':')</code> finds the first colon. <code>slice()</code> takes the text on each side.`,
				`<code>/\\s/.test(name)</code> is true when the name holds any space.`,
			],
			tests: [
				{
					name: "Splits at the first colon only",
					run(m, t) {
						t.equal(
							m.parseHeaders(["Host: localhost:8080"])?.host,
							"localhost:8080",
							"host",
						);
					},
				},
				{
					name: "Lower-cases names and trims values",
					run(m, t) {
						const h = m.parseHeaders([
							"Content-TYPE:text/plain",
							"X-Pad:    padded   ",
						]);
						t.equal(h?.["content-type"], "text/plain", "content-type");
						t.equal(h?.["x-pad"], "padded", "x-pad");
					},
				},
				{
					name: "Refuses a line with no colon",
					run(m, t) {
						t.equal(m.parseHeaders(["nonsense"]), null, "result");
					},
				},
				{
					name: "Refuses a space before the colon",
					run(m, t) {
						t.equal(m.parseHeaders(["Host : example.com"]), null, "result");
					},
				},
			],
		},
		{
			id: "whole",
			title: "Wait for the whole request",
			needs: ["readRequest"],
			brief: `<p><code>buffer</code> is every byte received so far. Return <code>null</code> until the blank line and the full body have arrived. Then return the request with <code>headers</code>, <code>body</code> as text and <code>length</code>, the number of bytes this request used. A broken request, or a <code>Content-Length</code> that is not digits, gives <code>{ error: 400 }</code>.</p>`,
			hints: [
				`Start with <code>findHeaderEnd(buffer)</code>. A result of <code>-1</code> means the headers are still on their way.`,
				`<code>decode(buffer.subarray(0, end)).split('\\r\\n')</code> gives the request line followed by the header lines.`,
				`The body starts at <code>end + 4</code>. If <code>buffer.length</code> is smaller than start plus the declared length, wait.`,
			],
			tests: [
				{
					name: "Waits while headers are still arriving",
					run(m, t) {
						t.equal(
							m.readRequest(bytes("GET / HTTP/1.1\r\nHost: lo")),
							null,
							"half a request",
						);
					},
				},
				{
					name: "Reads a whole GET",
					run(m, t) {
						const r = m.readRequest(bytes(GET));
						t.ok(r, "Expected a request, got " + Bench.show(r));
						t.equal(r.method, "GET", "method");
						t.equal(r.path, "/", "path");
						t.equal(r.headers?.host, "localhost:8080", "headers.host");
						t.equal(r.body, "", "body");
						t.equal(r.length, bytes(GET).length, "length");
					},
				},
				{
					name: "Waits for the rest of the body",
					run(m, t) {
						t.equal(
							m.readRequest(
								bytes("POST / HTTP/1.1\r\nContent-Length: 11\r\n\r\nhello"),
							),
							null,
							"short body",
						);
					},
				},
				{
					name: "Reads the body",
					run(m, t) {
						const r = m.readRequest(bytes(POST));
						t.equal(r?.body, "name=ana", "body");
						t.equal(r?.length, bytes(POST).length, "length");
					},
				},
				{
					name: "Counts bytes, not letters",
					run(m, t) {
						const r = m.readRequest(
							bytes("POST / HTTP/1.1\r\nContent-Length: 6\r\n\r\nhéllo"),
						);
						t.equal(r?.body, "héllo", "body");
					},
				},
				{
					name: "Stops where the first request ends",
					run(m, t) {
						t.equal(
							m.readRequest(bytes(POST + GET))?.length,
							bytes(POST).length,
							"length",
						);
					},
				},
				{
					name: "Answers 400 to a broken request",
					run(m, t) {
						t.equal(m.readRequest(bytes("HELLO\r\n\r\n"))?.error, 400, "error");
						t.equal(
							m.readRequest(
								bytes("POST / HTTP/1.1\r\nContent-Length: abc\r\n\r\n"),
							)?.error,
							400,
							"error for a bad length",
						);
					},
				},
			],
		},
		{
			id: "write",
			title: "Write the response",
			needs: ["writeResponse"],
			brief: `<p>Build the status line, one line per header, a <code>Content-Length</code> you work out yourself, a blank line and the body. Every line ends in <code>\\r\\n</code>. Return bytes.</p>`,
			hints: [
				`<code>Object.entries(headers)</code> gives name and value pairs.`,
				`The length is <code>encode(body).length</code>. <code>body.length</code> counts letters and breaks on <code>é</code>.`,
			],
			tests: [
				{
					name: "Starts with the status line",
					run(m, t) {
						const out = m.writeResponse(200, {}, "hi");
						t.ok(
							out instanceof Uint8Array,
							"Return bytes: use encode(text). Got " + Bench.show(out),
						);
						t.ok(
							Bench.decode(out).startsWith("HTTP/1.1 200 OK\r\n"),
							"First line should be HTTP/1.1 200 OK followed by \\r\\n.",
						);
						t.ok(
							Bench.decode(m.writeResponse(404, {}, "")).startsWith(
								"HTTP/1.1 404 Not Found\r\n",
							),
							"A 404 should say Not Found.",
						);
					},
				},
				{
					name: "Writes each header on its own line",
					run(m, t) {
						const text = Bench.decode(
							m.writeResponse(200, { "Content-Type": "text/plain" }, "hi"),
						);
						t.ok(
							text.includes("\r\nContent-Type: text/plain\r\n"),
							"Missing the line Content-Type: text/plain.",
						);
					},
				},
				{
					name: "Counts Content-Length in bytes",
					run(m, t) {
						const text = Bench.decode(m.writeResponse(200, {}, "héllo"));
						t.ok(
							text.includes("\r\nContent-Length: 6\r\n"),
							"héllo is 6 bytes, so the header should read Content-Length: 6.",
						);
					},
				},
				{
					name: "Puts one blank line before the body",
					run(m, t) {
						const text = Bench.decode(
							m.writeResponse(200, { A: "1" }, "body here"),
						);
						const split = text.indexOf("\r\n\r\n");
						t.ok(
							split !== -1,
							"No blank line (\\r\\n\\r\\n) between headers and body.",
						);
						t.equal(text.slice(split + 4), "body here", "body");
						t.ok(
							!/[^\r]\n/.test(text.slice(0, split)),
							"A header line ends in \\n without \\r.",
						);
					},
				},
			],
		},
		{
			id: "route",
			title: "Route the request",
			needs: ["handle"],
			brief: `<p>Answer <code>GET /</code> with 200 and a greeting that contains <code>Hello</code>. Answer <code>GET /hello/ana</code> with a body that contains <code>ana</code>. Other paths are 404. Other methods on a known path are 405 with an <code>Allow: GET</code> header. A request with <code>error</code> gets that status. If the client sent <code>Connection: close</code>, put it in the response headers too.</p>`,
			hints: [
				`Check <code>request.error</code> first, because a broken request has no path.`,
				`Return <code>{ status, headers, body }</code> every time, with <code>headers</code> as an object.`,
			],
			tests: [
				{
					name: "Greets GET /",
					run(m, t) {
						const r = m.handle({ method: "GET", path: "/", headers: {} });
						t.equal(r?.status, 200, "status");
						t.ok(
							String(r.body).includes("Hello"),
							"The body should contain Hello.",
						);
						t.ok(
							r.headers && typeof r.headers === "object",
							"Return a headers object, even an empty one.",
						);
					},
				},
				{
					name: "Reads a name from the path",
					run(m, t) {
						const r = m.handle({
							method: "GET",
							path: "/hello/ana",
							headers: {},
						});
						t.equal(r?.status, 200, "status");
						t.ok(
							String(r.body).includes("ana"),
							"The body should contain ana.",
						);
					},
				},
				{
					name: "Says 404 for an unknown path",
					run(m, t) {
						t.equal(
							m.handle({ method: "GET", path: "/nope", headers: {} })?.status,
							404,
							"status",
						);
					},
				},
				{
					name: "Says 405 for the wrong method",
					run(m, t) {
						const r = m.handle({ method: "POST", path: "/", headers: {} });
						t.equal(r?.status, 405, "status");
						t.equal(header(r.headers, "allow"), "GET", "Allow header");
					},
				},
				{
					name: "Passes a parse error through",
					run(m, t) {
						t.equal(m.handle({ error: 400 })?.status, 400, "status");
					},
				},
				{
					name: "Closes only when asked",
					run(m, t) {
						const closing = m.handle({
							method: "GET",
							path: "/",
							headers: { connection: "close" },
						});
						t.equal(
							header(closing?.headers, "connection"),
							"close",
							"Connection header",
						);
						const staying = m.handle({ method: "GET", path: "/", headers: {} });
						t.equal(
							header(staying?.headers, "connection"),
							undefined,
							"Connection header when not asked",
						);
					},
				},
			],
		},
		{
			id: "smuggle",
			title: "Break it: two lengths",
			needs: ["readRequest", "parseHeaders"],
			brief: `<p>Send a request that carries both <code>Content-Length</code> and <code>Transfer-Encoding</code>. A proxy and your server can then disagree about where it ends, and the leftover bytes become someone else’s request. Refuse it with <code>{ error: 400 }</code>. Do the same for two different lengths: keep repeated headers joined with <code>', '</code> so neither one silently wins.</p>`,
			hints: [
				`In <code>parseHeaders</code>, if the name is already there, add <code>', ' + value</code> instead of replacing it.`,
				`In <code>readRequest</code>, a <code>transfer-encoding</code> header is enough to refuse: this server cannot read chunked bodies anyway.`,
			],
			tests: [
				{
					name: "Refuses Content-Length with Transfer-Encoding",
					run(m, t) {
						const attack =
							"POST / HTTP/1.1\r\nContent-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n";
						t.equal(m.readRequest(bytes(attack))?.error, 400, "error");
					},
				},
				{
					name: "Refuses two different lengths",
					run(m, t) {
						const attack =
							"POST / HTTP/1.1\r\nContent-Length: 30\r\nContent-Length: 3\r\n\r\nabc";
						t.equal(m.readRequest(bytes(attack))?.error, 400, "error");
					},
				},
				{
					name: "Keeps both values of a repeated header",
					run(m, t) {
						t.equal(
							m.parseHeaders(["Accept: a", "Accept: b"])?.accept,
							"a, b",
							"accept",
						);
					},
				},
				{
					name: "Still reads an honest POST",
					run(m, t) {
						t.equal(m.readRequest(bytes(POST))?.body, "name=ana", "body");
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	const PRESETS = {
		get: {
			label: "GET /",
			text: "GET / HTTP/1.1\nHost: localhost:8080\nUser-Agent: curl/8.7.1\n\n",
		},
		name: {
			label: "GET /hello/ana",
			text: "GET /hello/ana HTTP/1.1\nHost: localhost:8080\n\n",
		},
		post: {
			label: "POST with a body",
			text: "POST / HTTP/1.1\nHost: localhost:8080\nContent-Length: 8\n\nname=ana",
		},
		missing: {
			label: "Missing page",
			text: "GET /nope HTTP/1.1\nHost: localhost:8080\n\n",
		},
		smuggle: {
			label: "Two lengths",
			text: "POST / HTTP/1.1\nHost: localhost:8080\nContent-Length: 5\nTransfer-Encoding: chunked\n\n0\n\n",
		},
		pipeline: {
			label: "Two at once",
			text: "GET / HTTP/1.1\nHost: localhost:8080\n\nGET /hello/kai HTTP/1.1\nHost: localhost:8080\nConnection: close\n\n",
		},
	};

	function receive(s, piece) {
		if (!s.open) return;
		const joined = new Uint8Array(s.buffer.length + piece.length);
		joined.set(s.buffer);
		joined.set(piece, s.buffer.length);
		s.buffer = joined;
		s.log.push({ tone: "plain", text: `Received ${piece.length} bytes.` });
		for (let round = 0; round < 8; round++) {
			const request = s.m.readRequest(s.buffer);
			if (request === null) {
				s.log.push({
					tone: "cool",
					text: "Not a whole request yet. Keep the bytes and wait.",
				});
				return;
			}
			if (!request)
				throw new Error("readRequest returned nothing. Return null to wait.");
			const response = s.m.handle(request);
			s.response = Bench.decode(
				s.m.writeResponse(response.status, response.headers, response.body),
			);
			s.parsed = request.error ? { error: request.error } : request;
			const what = request.error
				? "A broken request"
				: `${request.method} ${request.path}`;
			s.log.push({
				tone: response.status < 400 ? "ok" : "bad",
				text: `${what} answered with ${response.status}.`,
			});
			if (request.error || header(response.headers, "connection") === "close") {
				s.open = false;
				s.pending = [];
				s.buffer = new Uint8Array(0);
				s.log.push({ tone: "plain", text: "Server closed the connection." });
				return;
			}
			if (!(request.length > 0))
				throw new Error(
					"readRequest must say how many bytes it used, in length.",
				);
			s.buffer = s.buffer.slice(request.length);
			if (!s.buffer.length) return;
		}
	}

	const sim = {
		intro:
			"Type a request, cut it into pieces and watch what your server does after each piece.",
		create(m) {
			return {
				m,
				draft: PRESETS.get.text,
				split: "3",
				buffer: new Uint8Array(0),
				pending: [],
				open: true,
				parsed: null,
				response: "",
				log: [],
			};
		},
		actions: {
			preset(s, p) {
				s.draft = PRESETS[p.preset].text;
				s.split = p.split || s.split;
				s.pending = [];
			},
			send(s, p) {
				s.draft = p.request ?? s.draft;
				s.split = p.split || s.split;
				if (!s.open) {
					s.open = true;
					s.log.push({ tone: "plain", text: "New connection opened." });
				}
				const all = Bench.encode(s.draft.replace(/\r?\n/g, "\r\n"));
				const count = Math.max(1, Math.min(Number(s.split) || 1, all.length));
				const size = Math.ceil(all.length / count);
				s.pending = [];
				for (let at = 0; at < all.length; at += size)
					s.pending.push(all.slice(at, at + size));
				if (s.pending.length) receive(s, s.pending.shift());
			},
			next(s) {
				if (s.pending.length) receive(s, s.pending.shift());
			},
			rest(s) {
				while (s.pending.length) receive(s, s.pending.shift());
			},
		},
		view(s) {
			return {
				draft: s.draft,
				split: s.split,
				open: s.open,
				buffer: Bench.decode(s.buffer),
				held: s.buffer.length,
				pending: s.pending.map((piece) => Bench.decode(piece)),
				parsed: s.parsed,
				response: s.response,
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const presets = Object.entries(PRESETS)
			.map(
				([key, p]) =>
					`<button type="button" class="btn btn-small" data-act="preset" data-preset="${key}">${h.esc(p.label)}</button>`,
			)
			.join("");
		const splits = [
			["1", "One piece"],
			["2", "Two pieces"],
			["3", "Three pieces"],
			["8", "Eight pieces"],
		]
			.map(
				([value, label]) =>
					`<option value="${value}"${v.split === value ? " selected" : ""}>${label}</option>`,
			)
			.join("");
		const parsed = !v.parsed
			? h.empty("Nothing parsed yet.")
			: v.parsed.error
				? h.empty(`Refused with ${h.esc(v.parsed.error)}.`)
				: h.facts([
						["Method", v.parsed.method],
						["Path", v.parsed.path],
						["Version", v.parsed.version],
						...Object.entries(v.parsed.headers || {}),
						["Body", v.parsed.body || "(empty)"],
					]);
		return `
<div class="sim">
	<section class="panel">
		<header class="panel-head"><h2>The client</h2></header>
		<div class="panel-body">
			<div class="button-row">${presets}</div>
			<label class="field">Request text
				<textarea name="request" class="input input-code" rows="7" spellcheck="false">${h.esc(v.draft)}</textarea>
			</label>
			<label class="field">How TCP delivers it
				<select name="split" class="input">${splits}</select>
			</label>
			<div class="button-row">
				<button type="button" class="btn btn-primary" data-act="send">Send</button>
				<button type="button" class="btn" data-act="next"${v.pending.length ? "" : " disabled"}>Next piece</button>
				<button type="button" class="btn" data-act="rest"${v.pending.length ? "" : " disabled"}>All the rest</button>
			</div>
			<p class="note">${v.pending.length ? `${v.pending.length} ${v.pending.length === 1 ? "piece" : "pieces"} still in flight.` : "Nothing in flight."}</p>
			${v.pending.length ? h.wire(v.pending[0], "Next piece") : ""}
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>Your server</h2>${v.open ? h.chip("Connection open", "cool") : h.chip("Connection closed", "plain")}</header>
		<div class="panel-body">
			<h3>Waiting in the buffer, ${v.held} bytes</h3>
			${v.buffer ? h.wire(v.buffer, "Buffer") : h.empty("The buffer is empty.")}
			<h3>Last parsed request</h3>
			${parsed}
			<h3>Bytes written back</h3>
			${v.response ? h.wire(v.response, "Response") : h.empty("No response yet.")}
		</div>
	</section>
	<section class="panel sim-wide">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log, "Press Send to deliver the first piece.")}</div>
	</section>
</div>`;
	}

	/* ---------- Real sockets ---------- */

	function harness() {
		const net = require("node:net");
		const MAX_REQUEST = 64 * 1024;

		const server = net.createServer((socket) => {
			let buffer = Buffer.alloc(0);
			let open = true;

			socket.on("data", (chunk) => {
				if (!open) return;
				console.log(`received ${chunk.length} bytes`);
				buffer = Buffer.concat([buffer, chunk]);
				try {
					let request;
					while ((request = readRequest(buffer))) {
						const response = handle(request);
						socket.write(
							writeResponse(response.status, response.headers, response.body),
						);
						console.log(
							request.error
								? `bad request: ${response.status}`
								: `${request.method} ${request.path}: ${response.status}`,
						);
						const closing = Object.entries(response.headers).some(
							([name, value]) =>
								name.toLowerCase() === "connection" && value === "close",
						);
						if (request.error || closing || !request.length) {
							open = false;
							socket.end();
							return;
						}
						buffer = buffer.subarray(request.length);
					}
					if (buffer.length > MAX_REQUEST) socket.destroy();
				} catch (error) {
					console.error(error);
					socket.destroy();
				}
			});

			socket.on("error", (error) =>
				console.log("socket error:", error.message),
			);
		});

		server.listen(8080, () =>
			console.log("listening on http://localhost:8080"),
		);
	}

	Bench.lab({
		id: "http",
		number: 1,
		title: "HTTP server on raw sockets",
		short: "HTTP server",
		summary:
			"Turn the bytes curl sends into a request, then write the reply by hand.",
		file: "server.js",
		exports: [
			"parseRequestLine",
			"parseHeaders",
			"readRequest",
			"writeResponse",
			"handle",
		],
		read: {
			intro: `
<p class="lead">HTTP is text sent over a TCP connection. Parse one request and write one reply by hand, and you will know what a framework does for you.</p>
<h2>What curl actually sends</h2>
<p>Run <code>curl http://localhost:8080/</code> and these bytes arrive. The <code>\\r\\n</code> pairs are real characters, a carriage return and a line feed.</p>
<pre class="wire"><code>GET / HTTP/1.1<b>\\r\\n</b>
Host: localhost:8080<b>\\r\\n</b>
User-Agent: curl/8.7.1<b>\\r\\n</b>
Accept: */*<b>\\r\\n</b>
<b>\\r\\n</b></code></pre>
<dl class="terms">
<dt>Request line</dt><dd>Method, path and version, separated by single spaces.</dd>
<dt>Headers</dt><dd>One <code>Name: value</code> per line. Names ignore capital letters.</dd>
<dt>Blank line</dt><dd><code>\\r\\n\\r\\n</code> says the headers are over.</dd>
<dt>Body</dt><dd>Present when <code>Content-Length</code> says so. The number counts bytes.</dd>
</dl>`,
			caption: "One request, delivered by TCP in two pieces.",
			body: `
<h2>One read is not one request</h2>
<p>TCP promises that bytes arrive in order. It promises nothing about where one message stops. Your first read may hold <code>GET / HT</code>, or two whole requests stuck together. So a server keeps a buffer and asks one question after every read: is there a complete request in here yet?</p>
<h2>The reply has the same shape</h2>
<pre class="wire"><code>HTTP/1.1 200 OK<b>\\r\\n</b>
Content-Type: text/plain<b>\\r\\n</b>
Content-Length: 6<b>\\r\\n</b>
<b>\\r\\n</b>
hello\\n</code></pre>
<p>HTTP/1.1 keeps the connection open for the next request. That works only because <code>Content-Length</code> tells the client where this body ends. Either side can send <code>Connection: close</code> to hang up instead.</p>
<h2>What a framework does for you</h2>
<p>It does the parsing you are about to write, then adds routing, size limits, timeouts for slow clients, chunked bodies, compression and TLS. Parsers still get this wrong. When a proxy and a server measure the same request differently, an attacker can hide a second request inside the first, which is called request smuggling.</p>`,
			checks: [
				{
					q: "Your first read holds only “GET / HT”. What should the server do?",
					options: [
						"Reply 400 right away",
						"Keep the bytes and wait for more",
						"Treat HT as the version",
					],
					answer: 1,
					why: "TCP can cut a message anywhere. The request is only broken if it is still wrong after the blank line arrives.",
				},
				{
					q: "A response body is the text héllo. What is its Content-Length?",
					options: ["5", "6", "10"],
					answer: 1,
					why: "é takes two bytes in UTF-8. Content-Length counts bytes.",
				},
				{
					q: "Which bytes tell the server the headers are finished?",
					options: ["\\r\\n\\r\\n", "The connection closing", "The first \\n"],
					answer: 0,
					why: "An empty line, so two line endings in a row.",
				},
			],
		},
		steps,
		starter,
		solution,
		sim,
		panel,
		ship: {
			intro:
				"This file is your code plus 40 lines that open a real socket. Run it and point curl at it.",
			build: (code) =>
				Bench.nodeFile({
					name: "server.js",
					about: "your HTTP server on real TCP sockets.",
					code,
					harness,
				}),
			commands: [
				{
					run: "node server.js",
					note: "Start the server. Leave it running and open a second terminal.",
				},
				{
					run: "curl -v http://localhost:8080/",
					note: "The lines starting with > are what curl sent. Lines starting with < are yours.",
				},
				{
					run: "curl -i http://localhost:8080/hello/ana",
					note: "A name taken from the path.",
				},
				{
					run: 'curl -i -X POST -d "x=1" http://localhost:8080/',
					note: "Expect 405 and an Allow header.",
				},
				{
					run: `(printf 'GET / HT'; sleep 1; printf 'TP/1.1\\r\\nHost: x\\r\\nConnection: close\\r\\n\\r\\n') | nc localhost 8080`,
					note: "Send one request in two pieces. The server log shows two reads and one reply.",
				},
			],
			next: [
				"Add a time limit so a client that sends one byte a minute cannot hold a socket forever.",
				"Read chunked request bodies instead of refusing them.",
				"Compare your parser with node:http on the same requests.",
			],
		},
	});
})();
