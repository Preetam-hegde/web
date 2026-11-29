"use strict";

(function () {
	class PowerCut extends Error {
		constructor() {
			super("The power went out halfway through a write.");
			this.name = "PowerCut";
		}
	}

	/* A pretend disk with the two layers that matter: what the operating system
	   holds in memory (cache) and what would survive a power cut (durable). */
	function makeDisk() {
		let cache = "";
		let durable = "";
		let temp = null;
		let torn = false;
		return {
			read: () => cache,
			append(text) {
				if (torn) {
					torn = false;
					durable += String(text).slice(0, Math.ceil(String(text).length / 2));
					cache = durable;
					throw new PowerCut();
				}
				cache += text;
			},
			fsync() {
				durable = cache;
			},
			truncateTo(goodText) {
				cache = String(goodText);
			},
			writeTemp(text) {
				temp = { cache: String(text), durable: "" };
			},
			fsyncTemp() {
				if (temp) temp.durable = temp.cache;
			},
			renameTemp() {
				if (!temp)
					throw new Error("renameTemp() was called before writeTemp().");
				cache = temp.cache;
				durable = temp.durable;
				temp = null;
			},
			/* Controls for tests and the simulator. A real disk has no such buttons. */
			powerCut() {
				cache = durable;
				temp = null;
			},
			tearNextWrite() {
				torn = true;
			},
			durableText: () => durable,
		};
	}

	const lines = (text) => text.split("\n").filter(Boolean);

	const parsed = (text, t) =>
		lines(text).map((line) => {
			try {
				return JSON.parse(line);
			} catch {
				t.ok(false, `This log line is not JSON: ${Bench.show(line)}`);
				return null;
			}
		});

	const starter = `// A key-value store that remembers. disk gives you:
//   disk.read()            the whole log, as one string
//   disk.append(text)      add text to the end of the log
//   disk.fsync()           force what was written onto the disk
//   disk.truncateTo(text)  cut the log back to this good beginning
//   disk.writeTemp(text), disk.fsyncTemp(), disk.renameTemp()   used for compaction

function createStore(disk) {
	// Step 1. Keep values in memory. A Map works well.

	return {
		get(key) {

		},
		set(key, value) {

		},
		del(key) {

		},
		compact() {
			// Step 6.
		},
	};
}
`;

	const solution = `function createStore(disk) {
	const memory = new Map();

	function apply(record) {
		if (record.op === 'set') memory.set(record.key, record.value);
		if (record.op === 'del') memory.delete(record.key);
	}

	// Recovery: replay the log from the top.
	const log = disk.read();
	let good = '';
	// The piece after the last newline is either empty or a half-written line.
	for (const line of log.split('\\n').slice(0, -1)) {
		let record;
		try {
			record = JSON.parse(line);
		} catch {
			break; // everything after a broken line is suspect
		}
		apply(record);
		good += line + '\\n';
	}
	// Cut off the broken tail, or the next write would be glued onto it.
	if (good !== log) {
		disk.truncateTo(good);
		disk.fsync();
	}

	function write(record) {
		disk.append(JSON.stringify(record) + '\\n'); // 1. log it
		disk.fsync();                                // 2. make it durable
		apply(record);                               // 3. only now change memory
	}

	return {
		get: (key) => memory.get(key),
		set: (key, value) => write({ op: 'set', key, value }),
		del: (key) => write({ op: 'del', key }),
		compact() {
			let text = '';
			for (const [key, value] of memory) text += JSON.stringify({ op: 'set', key, value }) + '\\n';
			disk.writeTemp(text);
			disk.fsyncTemp(); // the new file must be on disk before it replaces the old one
			disk.renameTemp();
		},
	};
}
`;

	const open = (m, t, disk) => {
		const store = m.createStore(disk);
		t.ok(
			store &&
				typeof store.get === "function" &&
				typeof store.set === "function",
			"createStore(disk) should return an object with get, set and del.",
		);
		return store;
	};

	const steps = [
		{
			id: "memory",
			title: "SET, GET and DEL in memory",
			needs: ["createStore"],
			brief: `<p>Return <code>get(key)</code>, <code>set(key, value)</code> and <code>del(key)</code>. A key that was never set gives <code>undefined</code>. Each store keeps its own data.</p>`,
			hints: [
				`Make the <code>Map</code> inside <code>createStore</code>, so every store gets a new one.`,
			],
			tests: [
				{
					name: "Reads back what was set",
					run(m, t) {
						const store = open(m, t, makeDisk());
						store.set("name", "sam");
						store.set("city", "paris");
						t.equal(store.get("name"), "sam", "name");
						t.equal(store.get("city"), "paris", "city");
					},
				},
				{
					name: "Overwrites and deletes",
					run(m, t) {
						const store = open(m, t, makeDisk());
						store.set("lang", "go");
						store.set("lang", "rust");
						t.equal(store.get("lang"), "rust", "lang after a second set");
						store.del("lang");
						t.equal(store.get("lang"), undefined, "lang after del");
					},
				},
				{
					name: "Gives undefined for an unknown key",
					run(m, t) {
						const first = open(m, t, makeDisk());
						first.set("name", "sam");
						t.equal(first.get("name"), "sam", "name in the first store");
						t.equal(
							open(m, t, makeDisk()).get("name"),
							undefined,
							"the same key in a second store",
						);
					},
				},
			],
		},
		{
			id: "log",
			title: "Write it down first",
			needs: ["createStore"],
			brief: `<p>Every <code>set</code> and <code>del</code> appends one line of JSON to the log, ending in <code>\\n</code>: <code>{"op":"set","key":"name","value":"sam"}</code> or <code>{"op":"del","key":"name"}</code>. Append before you change memory. If the append fails, memory must not change.</p>`,
			hints: [
				`<code>JSON.stringify(record) + '\\n'</code> is one line. JSON also escapes any newline inside a value.`,
				`Order matters: <code>disk.append(...)</code> on one line, the Map on the next.`,
			],
			tests: [
				{
					name: "Appends one line per set",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						store.set("city", "paris");
						t.ok(disk.read().endsWith("\n"), "Each line should end in \\n.");
						t.equal(
							parsed(disk.read(), t),
							[
								{ op: "set", key: "name", value: "sam" },
								{ op: "set", key: "city", value: "paris" },
							],
							"log",
						);
					},
				},
				{
					name: "Logs deletes too",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						store.del("name");
						t.equal(
							parsed(disk.read(), t)[1],
							{ op: "del", key: "name" },
							"second line",
						);
					},
				},
				{
					name: "Leaves memory alone if the log write fails",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						disk.append = () => {
							throw new Error("disk full");
						};
						t.throws(
							() => store.set("name", "sam"),
							"set() should fail when the append fails.",
						);
						t.equal(
							store.get("name"),
							undefined,
							"name after the failed write",
						);
					},
				},
			],
		},
		{
			id: "replay",
			title: "Replay the log on startup",
			needs: ["createStore"],
			brief: `<p>A restart means a new <code>createStore(disk)</code> on the same disk. Before returning, read the log and apply each line in order, so the store comes back as it was.</p>`,
			hints: [
				`<code>disk.read().split('\\n')</code> gives the lines. The last piece is empty, so skip blanks.`,
				`Write one <code>apply(record)</code> function and use it both here and in <code>set</code> and <code>del</code>.`,
			],
			tests: [
				{
					name: "Recovers values after a restart",
					run(m, t) {
						const disk = makeDisk();
						const before = open(m, t, disk);
						before.set("name", "sam");
						before.set("city", "paris");
						before.set("lang", "go");
						const after = open(m, t, disk);
						t.equal(after.get("name"), "sam", "name");
						t.equal(after.get("lang"), "go", "lang");
					},
				},
				{
					name: "Applies lines in order",
					run(m, t) {
						const disk = makeDisk();
						const before = open(m, t, disk);
						before.set("lang", "go");
						before.set("lang", "zig");
						before.set("city", "paris");
						before.del("city");
						const after = open(m, t, disk);
						t.equal(after.get("lang"), "zig", "lang");
						t.equal(after.get("city"), undefined, "a deleted city");
					},
				},
				{
					name: "Does not log the replay again",
					run(m, t) {
						const disk = makeDisk();
						open(m, t, disk).set("name", "sam");
						const size = disk.read().length;
						const after = open(m, t, disk);
						t.equal(after.get("name"), "sam", "name after a restart");
						t.equal(disk.read().length, size, "log length after a restart");
					},
				},
			],
		},
		{
			id: "fsync",
			title: "Survive a power cut",
			needs: ["createStore"],
			brief: `<p><code>append</code> only hands bytes to the operating system. Call <code>disk.fsync()</code> before <code>set</code> or <code>del</code> returns, so an answer of OK means the change is on the disk.</p>`,
			hints: [`The order is append, then fsync, then memory.`],
			tests: [
				{
					name: "Keeps a set after the power goes",
					run(m, t) {
						const disk = makeDisk();
						open(m, t, disk).set("name", "sam");
						disk.powerCut();
						t.equal(
							open(m, t, disk).get("name"),
							"sam",
							"name after a power cut",
						);
					},
				},
				{
					name: "Keeps a delete after the power goes",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						store.set("city", "paris");
						store.del("name");
						disk.powerCut();
						const after = open(m, t, disk);
						t.equal(after.get("city"), "paris", "city after a power cut");
						t.equal(
							after.get("name"),
							undefined,
							"the deleted name after a power cut",
						);
					},
				},
			],
		},
		{
			id: "torn",
			title: "Break it: half a line",
			needs: ["createStore"],
			brief: `<p>Power can fail in the middle of a write and leave half a line at the end of the log. On startup, apply the good lines, ignore a last line with no newline, and cut it off with <code>disk.truncateTo(goodText)</code>. Skip the cut and your next write gets glued to the garbage.</p>`,
			hints: [
				`A complete line always ends in <code>\\n</code>, so the final piece of <code>split('\\n')</code> is never a complete line.`,
				`Collect the good lines into a string while you replay, then compare it with what you read.`,
				`Wrap <code>JSON.parse</code> in <code>try</code> and stop replaying at the first line that fails.`,
			],
			tests: [
				{
					name: "Starts up after a torn write",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						disk.tearNextWrite();
						t.throws(
							() => store.set("city", "paris"),
							"The torn write should reach your caller as an error.",
						);
						const after = open(m, t, disk);
						t.equal(after.get("name"), "sam", "name");
						t.equal(after.get("city"), undefined, "the half-written city");
					},
				},
				{
					name: "Keeps writes made after the recovery",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						disk.tearNextWrite();
						t.throws(
							() => store.set("city", "paris"),
							"The torn write should reach your caller as an error.",
						);
						open(m, t, disk).set("lang", "go");
						disk.powerCut();
						const last = open(m, t, disk);
						t.equal(last.get("lang"), "go", "lang, written after recovery");
						t.equal(last.get("name"), "sam", "name");
					},
				},
			],
		},
		{
			id: "compact",
			title: "Compact the log",
			needs: ["createStore"],
			brief: `<p>The log grows with every write. <code>compact()</code> writes one <code>set</code> line per live key to a temporary file with <code>writeTemp</code>, flushes it with <code>fsyncTemp</code>, then swaps it in with <code>renameTemp</code>, in that order.</p>`,
			hints: [
				`Build the new text from your Map, one <code>set</code> record per entry.`,
				`Rename before fsync and a power cut can leave an empty file where your data was.`,
			],
			tests: [
				{
					name: "Shrinks the log to one line per key",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						for (let i = 0; i < 20; i++) store.set("count", String(i));
						store.set("name", "sam");
						store.set("gone", "x");
						store.del("gone");
						store.compact();
						t.equal(lines(disk.read()).length, 2, "lines after compacting");
						const after = open(m, t, disk);
						t.equal(after.get("count"), "19", "count");
						t.equal(after.get("gone"), undefined, "the deleted key");
					},
				},
				{
					name: "Survives a power cut right after compacting",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						store.set("city", "paris");
						store.compact();
						disk.powerCut();
						const after = open(m, t, disk);
						t.equal(after.get("name"), "sam", "name");
						t.equal(after.get("city"), "paris", "city");
					},
				},
				{
					name: "Keeps accepting writes afterwards",
					run(m, t) {
						const disk = makeDisk();
						const store = open(m, t, disk);
						store.set("name", "sam");
						store.compact();
						t.equal(lines(disk.read()).length, 1, "lines after compacting");
						store.set("lang", "go");
						disk.powerCut();
						t.equal(open(m, t, disk).get("lang"), "go", "lang");
					},
				},
			],
		},
	];

	/* ---------- Simulator ---------- */

	function boot(s) {
		s.store = s.m.createStore(s.disk);
		s.log.push({ tone: "cool", text: "Process started and read the log." });
	}

	function run(s, text) {
		const [verb = "", key, ...rest] = String(text).trim().split(/\s+/);
		const command = verb.toUpperCase();
		if (!command) return;
		if (!s.store) {
			s.log.push({
				tone: "bad",
				text: `${text}: the process is down. Restart it first.`,
			});
			return;
		}
		if (command === "SET" && key && rest.length) {
			s.store.set(key, rest.join(" "));
			s.keys.add(key);
			s.log.push({ tone: "ok", text: `${text}: OK` });
		} else if (command === "GET" && key) {
			const value = s.store.get(key);
			s.log.push({
				tone: "plain",
				text: `${text}: ${value === undefined ? "(nil)" : value}`,
			});
		} else if (command === "DEL" && key) {
			s.store.del(key);
			s.log.push({ tone: "ok", text: `${text}: OK` });
		} else {
			s.log.push({
				tone: "bad",
				text: `${text}: use SET key value, GET key or DEL key.`,
			});
		}
	}

	const sim = {
		intro:
			"Send commands, then crash the process or cut the power and see what comes back.",
		create(m) {
			const s = {
				m,
				disk: makeDisk(),
				store: null,
				keys: new Set(),
				log: [],
				draft: "SET name sam",
			};
			boot(s);
			return s;
		},
		actions: {
			command(s, p) {
				s.draft = p.command ?? s.draft;
				run(s, p.quick || s.draft);
			},
			crash(s) {
				s.store = null;
				s.log.push({
					tone: "bad",
					text: "kill -9: the process is gone. The operating system kept its cache.",
				});
			},
			power(s) {
				s.store = null;
				s.disk.powerCut();
				s.log.push({
					tone: "bad",
					text: "Power cut: anything not flushed to disk is gone.",
				});
			},
			tear(s) {
				if (!s.store) {
					s.log.push({
						tone: "bad",
						text: "Restart the process before tearing a write.",
					});
					return;
				}
				s.disk.tearNextWrite();
				try {
					s.store.set("role", "admin");
					s.keys.add("role");
					s.log.push({
						tone: "plain",
						text: "SET role admin did not touch the disk, so nothing tore.",
					});
				} catch (error) {
					if (!(error instanceof PowerCut)) throw error;
					s.store = null;
					s.log.push({
						tone: "bad",
						text: "The power failed halfway through SET role admin.",
					});
				}
			},
			restart(s) {
				s.store = null;
				boot(s);
			},
			compact(s) {
				if (!s.store) {
					s.log.push({
						tone: "bad",
						text: "Restart the process before compacting.",
					});
					return;
				}
				s.store.compact();
				s.log.push({ tone: "ok", text: "COMPACT: OK" });
			},
		},
		view(s) {
			const cache = s.disk.read();
			const durable = s.disk.durableText();
			let shared = 0;
			while (shared < cache.length && cache[shared] === durable[shared])
				shared++;
			const memory = s.store
				? [...s.keys]
						.map((k) => [k, s.store.get(k)])
						.filter(([, v]) => v !== undefined)
				: null;
			return {
				draft: s.draft,
				up: Boolean(s.store),
				memory,
				flushed: cache.slice(0, shared),
				unflushed: cache.slice(shared),
				log: s.log.slice(-9),
			};
		},
	};

	function panel(v, h) {
		const quick = [
			"SET name sam",
			"SET city paris",
			"SET lang go",
			"DEL city",
			"GET name",
		]
			.map(
				(c) =>
					`<button type="button" class="btn btn-small" data-act="command" data-quick="${c}">${c}</button>`,
			)
			.join("");
		return `
<div class="sim">
	<section class="panel">
		<header class="panel-head"><h2>Commands</h2></header>
		<div class="panel-body">
			<div class="button-row">${quick}</div>
			<label class="field">Your own command
				<input name="command" class="input input-code" value="${h.esc(v.draft)}" data-enter="command" autocomplete="off" spellcheck="false">
			</label>
			<div class="button-row"><button type="button" class="btn btn-primary" data-act="command">Send</button><button type="button" class="btn" data-act="compact">Compact</button></div>
			<h3>Break it</h3>
			<div class="button-row">
				<button type="button" class="btn" data-act="crash">Kill the process</button>
				<button type="button" class="btn" data-act="power">Cut the power</button>
				<button type="button" class="btn" data-act="tear">Tear a write</button>
				<button type="button" class="btn" data-act="restart">Restart</button>
			</div>
		</div>
	</section>
	<section class="panel">
		<header class="panel-head"><h2>Memory</h2>${v.up ? h.chip("Process running", "ok") : h.chip("Process down", "bad")}</header>
		<div class="panel-body">
			${!v.memory ? h.empty("Memory is gone. Restart to rebuild it from the log.") : v.memory.length ? h.facts(v.memory) : h.empty("No keys yet.")}
			<h3>data.log, safe on disk</h3>
			${v.flushed ? h.code(v.flushed) : h.empty("Nothing flushed yet.")}
			<h3>Only in the operating system cache</h3>
			${v.unflushed ? h.code(v.unflushed, "pending") : h.empty("Nothing waiting. A power cut now loses nothing.")}
		</div>
	</section>
	<section class="panel sim-wide">
		<header class="panel-head"><h2>What happened</h2></header>
		<div class="panel-body">${h.log(v.log)}</div>
	</section>
</div>`;
	}

	/* ---------- Real files ---------- */

	function harness() {
		const fs = require("node:fs");
		const path = require("node:path");
		const readline = require("node:readline");

		function openDisk(file) {
			const temp = file + ".tmp";
			let fd = fs.openSync(file, "a");
			return {
				read: () => fs.readFileSync(file, "utf8"),
				append: (text) => fs.writeFileSync(fd, text),
				fsync: () => fs.fsyncSync(fd),
				truncateTo: (goodText) =>
					fs.truncateSync(file, Buffer.byteLength(goodText)),
				writeTemp: (text) => fs.writeFileSync(temp, text),
				fsyncTemp() {
					const handle = fs.openSync(temp, "r+");
					fs.fsyncSync(handle);
					fs.closeSync(handle);
				},
				renameTemp() {
					fs.renameSync(temp, file);
					try {
						// Flush the directory too, so the rename itself survives.
						const folder = fs.openSync(path.dirname(path.resolve(file)), "r");
						fs.fsyncSync(folder);
						fs.closeSync(folder);
					} catch {
						// Windows cannot flush a directory this way.
					}
					fs.closeSync(fd); // the old handle still points at the old file
					fd = fs.openSync(file, "a");
				},
			};
		}

		const store = createStore(openDisk("data.log"));
		const rl = readline.createInterface({
			input: process.stdin,
			output: process.stdout,
			prompt: "> ",
		});
		console.log(
			`process ${process.pid}. Commands: SET key value, GET key, DEL key, COMPACT`,
		);
		rl.prompt();
		rl.on("line", (line) => {
			const [verb = "", key, ...rest] = line.trim().split(/\s+/);
			const command = verb.toUpperCase();
			if (command === "SET" && key && rest.length) {
				store.set(key, rest.join(" "));
				console.log("OK");
			} else if (command === "GET" && key) {
				console.log(store.get(key) ?? "(nil)");
			} else if (command === "DEL" && key) {
				store.del(key);
				console.log("OK");
			} else if (command === "COMPACT") {
				store.compact();
				console.log("OK");
			} else if (command) {
				console.log("Unknown command");
			}
			rl.prompt();
		});
	}

	Bench.lab({
		id: "kv",
		number: 2,
		title: "Key-value store with a write-ahead log",
		short: "Key-value store",
		summary:
			"Start with a dictionary, add a log, then crash it and get everything back.",
		file: "kv.js",
		exports: ["createStore"],
		read: {
			intro: `
<p class="lead">Start with a dictionary in memory. By the end of this lab it keeps your data through a crash and a power cut.</p>
<h2>Memory is fast and forgets</h2>
<p><code>SET name sam</code> into a dictionary takes almost no time. Stop the process and the dictionary is gone.</p>
<h2>Write the change down first</h2>
<p>Before changing memory, append the change to a file. On startup, read the file from the top and apply every line. This file is a write-ahead log, and reading it back is recovery.</p>
<pre class="wire"><code>{"op":"set","key":"name","value":"sam"}
{"op":"set","key":"city","value":"paris"}
{"op":"del","key":"city"}</code></pre>`,
			caption: "The order of a write, and what happens on restart.",
			body: `
<h2>When a write is really saved</h2>
<p>A normal file write hands bytes to the operating system, which keeps them in memory and puts them on disk later. <code>fsync</code> waits until the disk has them.</p>
<dl class="terms">
<dt>Process crash</dt><dd>Your program dies. The operating system still holds the bytes and writes them out.</dd>
<dt>Power cut</dt><dd>The whole machine stops. Anything not flushed with <code>fsync</code> is lost.</dd>
<dt>Torn write</dt><dd>Power fails mid-write and leaves half a line. Recovery has to notice and cut it off.</dd>
</dl>
<p>Flushing every write is safe and slow. Databases offer the choice: Redis lets you flush on every write, once a second or whenever the system likes.</p>
<h2>The log cannot grow forever</h2>
<p>Compaction writes a new file holding only current values, flushes it, and renames it over the old one. A rename is atomic: you get the old file or the new one, never a mix.</p>
<h2>Where you have seen this</h2>
<p>Postgres has its WAL, Redis its append-only file and SQLite a WAL mode. Real systems add checksums, batching and checkpoints or snapshots to the idea you are about to build. Postgres also learned that after <code>fsync</code> fails, a retry can report success while the data is gone, so treat that error as fatal.</p>`,
			checks: [
				{
					q: "A write returned but was never flushed. Then someone runs kill -9. Is it still there after a restart?",
					options: [
						"Yes, the operating system still has it",
						"No, kill -9 clears it",
					],
					answer: 0,
					why: "Killing a process does not clear the system’s file cache. A power cut would.",
				},
				{
					q: "Why append to the log before changing memory?",
					options: [
						"It is faster",
						"So nothing can be read that the log does not hold",
						"Maps require it",
					],
					answer: 1,
					why: "If the append fails, memory still matches the log. The other order can show a value that vanishes on restart.",
				},
				{
					q: "During compaction you rename the new file before flushing it. What can a power cut do?",
					options: [
						"Nothing, rename is atomic",
						"Leave an empty or partial file as your database",
					],
					answer: 1,
					why: "Atomic means old or new. If the new file’s bytes never reached the disk, “new” can be empty.",
				},
			],
		},
		steps,
		starter,
		solution,
		sim,
		panel,
		makeDisk,
		ship: {
			intro:
				"The same createStore, with a disk made from real file calls and a prompt to type into.",
			build: (code) =>
				Bench.nodeFile({
					name: "kv.js",
					about: "your key-value store writing a real data.log.",
					code,
					harness,
				}),
			commands: [
				{
					run: "node kv.js",
					note: "Type SET name sam and SET city paris at the prompt.",
				},
				{
					run: 'pkill -9 -f "node kv.js"',
					note: "From a second terminal, kill it without warning.",
				},
				{ run: "node kv.js", note: "Type GET name. It should answer sam." },
				{
					run: `printf '{"op":"set","key":"la' >> data.log`,
					note: "Stop the store first, then fake a torn write. Start it again and keep writing.",
				},
				{ run: "cat data.log", note: "Read your database with your own eyes." },
			],
			next: [
				"Add a checksum to each line, so a damaged line in the middle is caught too.",
				"Flush once per batch of writes and measure the difference.",
				"Serve the commands over TCP using what you learned in lab 1.",
			],
		},
	});
})();
