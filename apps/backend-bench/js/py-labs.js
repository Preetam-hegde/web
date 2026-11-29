"use strict";

/* The Python version of each lab, for the page: file names, step text and commands.
   The code lives in py/<lab>/. The checks and simulators are shared with
   JavaScript, so only the wording changes here. */
(function (root) {
	const Bench = root.Bench;

	const NAMES = [
		["parseRequestLine", "parse_request_line"],
		["parseHeaders", "parse_headers"],
		["readRequest", "read_request"],
		["writeResponse", "write_response"],
		["createStore", "create_store"],
		["truncateTo", "truncate_to"],
		["writeTemp", "write_temp"],
		["fsyncTemp", "fsync_temp"],
		["renameTemp", "rename_temp"],
		["createQueue", "create_queue"],
		["runOnce", "run_once"],
		["jobId", "job_id"],
		["createLimiter", "create_limiter"],
		["retryAfter", "retry_after"],
		["createCache", "create_cache"],
		["getOrLoad", "get_or_load"],
		["createBalancer", "create_balancer"],
		["setHealth", "set_health"],
		["share one promise", "share one task"],
	];

	/* Code names only: for diagrams and anywhere a function is mentioned. */
	const rename = (text) =>
		NAMES.reduce((out, [js, py]) => out.replaceAll(js, py), String(text));

	const PHRASES = [
		["get, set and del.", "get, set and delete."],
		["after del", "after delete"],
		["use encode(text)", "use text.encode()"],
		["Pass { key } as the second argument of send.", "Pass key=... to send."],
		["not a promise", "not a coroutine"],
		[
			"A promise your code returned never settled.",
			"Something your code awaited never finished.",
		],
		["Expected an object", "Expected a dict"],
		["Return a headers object", "Return a headers dict"],
		["should return an array", "should return a list"],
	];

	/* Check names and messages, which are written for JavaScript. */
	const say = (text) =>
		PHRASES.reduce((out, [js, py]) => out.replaceAll(js, py), rename(text))
			.replace(/\bnull\b/g, "None")
			.replace(/\bundefined\b/g, "None");

	const NEEDS =
		"Needs Python 3.9 or newer. The commands use a macOS or Linux shell.";

	const SPLIT = `(printf 'GET / HT'; sleep 1; printf 'TP/1.1\\r\\nHost: x\\r\\nConnection: close\\r\\n\\r\\n') | nc localhost 8080`;

	const TEXT = {
		http: {
			file: "server.py",
			about: "your HTTP server on real TCP sockets.",
			steps: {
				line: {
					brief: `<p>The first line holds three things separated by single spaces. Return a dict with <code>method</code>, <code>path</code> and <code>version</code>. Return <code>None</code> if there are not exactly three parts, or the third does not start with <code>HTTP/</code>.</p>`,
					hints: [
						`<code>line.split(" ")</code> gives you the parts. Count them before you trust them.`,
					],
				},
				headers: {
					brief: `<p>Each line is <code>Name: value</code>. Return a dict. Lower-case the name, strip the value and split at the first colon only. Return <code>None</code> for a line with no colon, or with a space inside the name.</p>`,
					hints: [
						`<code>line.partition(":")</code> splits at the first colon and tells you whether there was one.`,
						`<code>any(c.isspace() for c in name)</code> is true when the name holds any space.`,
					],
				},
				whole: {
					brief: `<p><code>buffer</code> is every byte received so far, as <code>bytes</code>. Return <code>None</code> until the blank line and the full body have arrived. Then return a dict with <code>method</code>, <code>path</code>, <code>version</code>, <code>headers</code>, <code>body</code> as text and <code>length</code>, the number of bytes this request used. A broken request, or a <code>Content-Length</code> that is not digits, gives <code>{"error": 400}</code>.</p>`,
					hints: [
						`Start with <code>buffer.find(b"\\r\\n\\r\\n")</code>. A result of <code>-1</code> means the headers are still on their way.`,
						`<code>buffer[:end].decode().split("\\r\\n")</code> gives the request line followed by the header lines.`,
						`The body starts at <code>end + 4</code>. If <code>len(buffer)</code> is smaller than start plus the declared length, wait.`,
					],
				},
				write: {
					brief: `<p>Build the status line, one line per header, a <code>Content-Length</code> you work out yourself, a blank line and the body. Every line ends in <code>\\r\\n</code>. Return bytes.</p>`,
					hints: [
						`<code>headers.items()</code> gives name and value pairs.`,
						`The length is <code>len(body.encode())</code>. <code>len(body)</code> counts letters and breaks on <code>é</code>.`,
					],
				},
				route: {
					brief: `<p>Answer <code>GET /</code> with 200 and a greeting that contains <code>Hello</code>. Answer <code>GET /hello/ana</code> with a body that contains <code>ana</code>. Other paths are 404. Other methods on a known path are 405 with an <code>Allow: GET</code> header. A request with <code>"error"</code> gets that status. If the client sent <code>Connection: close</code>, put it in the response headers too.</p>`,
					hints: [
						`Check <code>"error" in request</code> first, because a broken request has no path.`,
						`Return a dict with <code>status</code>, <code>headers</code> and <code>body</code> every time.`,
					],
				},
				smuggle: {
					brief: `<p>Send a request that carries both <code>Content-Length</code> and <code>Transfer-Encoding</code>. A proxy and your server can then disagree about where it ends, and the leftover bytes become someone else’s request. Refuse it with <code>{"error": 400}</code>. Do the same for two different lengths: keep repeated headers joined with <code>", "</code> so neither one silently wins.</p>`,
					hints: [
						`In <code>parse_headers</code>, if the name is already there, add <code>", " + value</code> instead of replacing it.`,
						`In <code>read_request</code>, a <code>transfer-encoding</code> header is enough to refuse: this server cannot read chunked bodies anyway.`,
					],
				},
			},
			ship: {
				intro:
					"This file is your code plus a loop that accepts real sockets. Run it and point curl at it.",
				commands: [
					{
						run: "python3 server.py",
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
						run: SPLIT,
						note: "Send one request in two pieces. The server log shows two reads and one reply.",
					},
				],
				next: [
					"Add a time limit with connection.settimeout, so a slow client cannot hold a thread forever.",
					"Read chunked request bodies instead of refusing them.",
					"Compare your parser with http.server on the same requests.",
				],
			},
		},
		kv: {
			file: "kv.py",
			about: "your key-value store writing a real data.log.",
			checks: (checks) =>
				checks.map((check) => ({
					...check,
					options: check.options.map((option) =>
						option.replace("Maps require it", "Dictionaries require it"),
					),
				})),
			steps: {
				memory: {
					brief: `<p>The store needs <code>get(key)</code>, <code>set(key, value)</code> and <code>delete(key)</code>. A key that was never set gives <code>None</code>. Each store keeps its own data.</p>`,
					hints: [
						`Make the dict in <code>__init__</code> with <code>self.memory = {}</code>, so every store gets a new one.`,
						`<code>self.memory.get(key)</code> returns <code>None</code> for a missing key.`,
					],
				},
				log: {
					brief: `<p>Every <code>set</code> and <code>delete</code> appends one line of JSON to the log, ending in <code>\\n</code>: <code>{"op": "set", "key": "name", "value": "sam"}</code> or <code>{"op": "del", "key": "name"}</code>. Append before you change memory. If the append fails, memory must not change.</p>`,
					hints: [
						`<code>json.dumps(record) + "\\n"</code> is one line. JSON also escapes any newline inside a value. Add <code>import json</code> at the top.`,
						`Order matters: <code>self.disk.append(...)</code> on one line, the dict on the next.`,
					],
				},
				replay: {
					brief: `<p>A restart means a new <code>create_store(disk)</code> on the same disk. In <code>__init__</code>, read the log and apply each line in order, so the store comes back as it was.</p>`,
					hints: [
						`<code>self.disk.read().split("\\n")</code> gives the lines. The last piece is empty, so skip blanks.`,
						`Write one <code>_apply(record)</code> method and use it both here and in <code>set</code> and <code>delete</code>.`,
					],
				},
				fsync: {
					brief: `<p><code>append</code> only hands bytes to the operating system. Call <code>self.disk.fsync()</code> before <code>set</code> or <code>delete</code> returns, so an answer of OK means the change is on the disk.</p>`,
					hints: [`The order is append, then fsync, then memory.`],
				},
				torn: {
					brief: `<p>Power can fail in the middle of a write and leave half a line at the end of the log. On startup, apply the good lines, ignore a last line with no newline, and cut it off with <code>disk.truncate_to(good_text)</code>. Skip the cut and your next write gets glued to the garbage.</p>`,
					hints: [
						`A complete line always ends in <code>\\n</code>, so <code>log.split("\\n")[:-1]</code> holds only complete lines.`,
						`Collect the good lines into a string while you replay, then compare it with what you read.`,
						`Wrap <code>json.loads</code> in <code>try</code> and stop replaying at the first line that raises <code>json.JSONDecodeError</code>.`,
					],
				},
				compact: {
					brief: `<p>The log grows with every write. <code>compact()</code> writes one <code>set</code> line per live key to a temporary file with <code>write_temp</code>, flushes it with <code>fsync_temp</code>, then swaps it in with <code>rename_temp</code>, in that order.</p>`,
					hints: [
						`Build the new text from <code>self.memory.items()</code>, one <code>set</code> record per entry.`,
						`Rename before fsync and a power cut can leave an empty file where your data was.`,
					],
				},
			},
			ship: {
				intro:
					"The same create_store, with a disk made from real file calls and a prompt to type into.",
				commands: [
					{
						run: "python3 kv.py",
						note: "Type SET name sam and SET city paris at the prompt.",
					},
					{
						run: 'pkill -9 -f "[Pp]ython.* kv[.]py"',
						note: "From a second terminal, kill it without warning.",
					},
					{
						run: "python3 kv.py",
						note: "Type GET name. It should answer sam.",
					},
					{
						run: `printf '{"op":"set","key":"la' >> data.log`,
						note: "Stop the store first, then fake a torn write. Start it again and keep writing.",
					},
					{
						run: "cat data.log",
						note: "Read your database with your own eyes.",
					},
				],
				next: [
					"Add a checksum to each line, so a damaged line in the middle is caught too.",
					"Flush once per batch of writes and measure the difference.",
					"On a Mac, fsync can leave data in the drive’s own cache. Try fcntl.F_FULLFSYNC and time it.",
				],
			},
		},
		queue: {
			/* Not queue.py: that name would hide Python's own queue module. */
			file: "jobs.py",
			about: "your job queue behind a small signup server.",
			steps: {
				enqueue: {
					brief: `<p><code>enqueue(kind, data)</code> stores a dict with <code>id</code>, <code>type</code> set to the kind, <code>data</code> and <code>attempts</code> at 0, and returns a unique id. <code>waiting()</code> returns a list of the waiting jobs. <code>signup(queue, user)</code> enqueues a <code>send_email</code> job with <code>{"to": user}</code> and returns <code>{"status": 202, "job_id": …}</code> without sending anything.</p>`,
					hints: [
						`A counter gives unique ids: <code>f"job-{self.next_id}"</code>.`,
						`Name your list something like <code>self.line</code>. An attribute called <code>waiting</code> would replace the method.`,
						`202 means accepted: the work has not happened yet.`,
					],
				},
				fifo: {
					brief: `<p><code>take()</code> removes the oldest waiting job and returns it, or <code>None</code> when nothing is waiting. Remember it as in progress: the worker has not finished yet.</p>`,
					hints: [
						`<code>list.pop(0)</code> removes the first item.`,
						`Keep taken jobs in a dict by id. You need them again in step 3.`,
					],
				},
				worker: {
					brief: `<p><code>run_once</code> takes one job and awaits <code>mailer.send(job["data"]["to"])</code>. On success call <code>ack(job_id)</code> and return <code>"sent"</code>. If it raises, call <code>fail(job_id)</code> and return <code>"failed"</code>. With nothing to take, return <code>"idle"</code>. A failed job goes to the back of the line with one more attempt.</p>`,
					hints: [
						`Without <code>await</code>, a failed send is acknowledged before it fails. Put the send inside <code>try</code>.`,
						`<code>fail</code> moves the job from your in-progress dict back to the end of the waiting list.`,
					],
				},
				backoff: {
					brief: `<p>Retrying at once hammers a service that is already struggling. After the first failure a job waits 1 second, after the second 2 seconds. <code>take()</code> skips jobs that are not ready. The third failure moves the job to <code>dead()</code>.</p>`,
					hints: [
						`Give each job a <code>run_at</code> time. <code>take()</code> picks the first job with <code>run_at &lt;= self.clock()</code>: loop with <code>enumerate</code>, then <code>del</code> that item.`,
						`The wait in milliseconds is <code>1000 * 2 ** (attempts - 1)</code>.`,
					],
				},
				lease: {
					brief: `<p>A worker takes a job and crashes. No <code>ack</code>, no <code>fail</code>, and the job is stuck forever. Treat <code>take()</code> as a 30 second lease: once it runs out, the job is available again. A job that has already had three tries goes to <code>dead()</code> instead.</p>`,
					hints: [
						`In <code>take()</code>, set <code>job["lease_until"] = self.clock() + 30000</code> and add one to <code>attempts</code> there, so a crash counts as a try.`,
						`Before choosing a job, move every expired lease back. Loop over <code>list(self.in_flight.items())</code> so you can delete while looping.`,
					],
				},
				once: {
					brief: `<p>The email goes out, then the worker dies before <code>ack</code>. The lease ends and the job runs again, so a queue like this delivers <em>at least</em> once. Pass an idempotency key: <code>await mailer.send(to, key=job["id"])</code>. The mail service ignores a key it has already seen.</p>`,
					hints: [
						`The key must be the same on every attempt of one job and different between jobs. The job id fits.`,
					],
				},
			},
			ship: {
				intro:
					"Your queue behind a real POST /signup, with a mail server that is slow and fails three times in ten.",
				commands: [
					{ run: "python3 jobs.py", note: "Start the server and worker." },
					{
						run: 'for user in ana kai lee sam; do curl -s -X POST "http://localhost:8081/signup?user=$user"; done',
						note: "All four answers come back before the first email goes out. Watch the server log.",
					},
					{
						run: 'curl -s -X POST "http://localhost:8081/signup?user=mia"',
						note: "Send one more while the worker is busy.",
					},
				],
				next: [
					"This queue lives in memory, so a restart drops every job. Save it with the log from lab 2.",
					"Run two workers with asyncio.gather and check that no job goes to both.",
					"Add jitter to the backoff delay.",
				],
			},
		},
		rate: {
			file: "rate.py",
			about: "your rate limiter in front of a real server.",
			steps: {
				count: {
					brief: `<p>A new client starts with <code>capacity</code> tokens. Each <code>allow(key)</code> spends one and returns a dict with <code>ok</code> as <code>True</code> and <code>remaining</code>. With none left, <code>ok</code> is <code>False</code> and <code>remaining</code> is 0.</p>`,
					hints: [
						`Keep a dict from key to <code>{"tokens": …}</code>. Create the entry the first time you see a key.`,
					],
				},
				refill: {
					brief: `<p>Tokens come back at <code>per_second</code>, never above <code>capacity</code>. Do not use timers: on each call, add <code>elapsed seconds × per_second</code>. Fractions count, and <code>remaining</code> is the whole part.</p>`,
					hints: [
						`Store <code>seen</code>, the time of the last refill, next to the tokens.`,
						`<code>tokens = min(capacity, tokens + (now - seen) / 1000 * per_second)</code>. <code>int(tokens)</code> gives the whole part.`,
					],
				},
				clients: {
					brief: `<p>Each key has its own bucket. One greedy client must not use up another’s tokens.</p>`,
					hints: [`If step 1 used a dict, this may already pass.`],
				},
				retry: {
					brief: `<p>Add <code>retry_after</code>: whole seconds until a token will be ready, rounded up. It is <code>0</code> when the request is allowed.</p>`,
					hints: [
						`The missing part of a token is <code>1 - tokens</code>. Divide by <code>per_second</code>, then <code>math.ceil</code>.`,
					],
				},
				respond: {
					brief: `<p><code>respond(limiter, key)</code> returns a dict with <code>status</code> and <code>headers</code>: 200 with <code>X-RateLimit-Remaining</code>, or 429 with <code>Retry-After</code>. Header values are strings.</p>`,
					hints: [
						`Call <code>limiter.allow(key)</code> once and build the answer from what it returns.`,
					],
				},
				sweep: {
					brief: `<p>Every new key adds a bucket, so a bot that changes address fills your memory. A full bucket behaves exactly like no bucket. <code>sweep()</code> refills each one and deletes those that are full. <code>size()</code> counts what is left.</p>`,
					hints: [
						`Reuse your refill code inside <code>sweep()</code>. A dict cannot change size while you loop over it, so loop over <code>list(self.buckets.items())</code>.`,
					],
				},
			},
			ship: {
				intro:
					"Your limiter in front of a real server, keyed by the caller’s address.",
				commands: [
					{ run: "python3 rate.py", note: "Start the server." },
					{
						run: 'for i in $(seq 1 8); do curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8082/; done',
						note: "Five requests pass, the rest get 429.",
					},
					{
						run: "curl -i http://localhost:8082/",
						note: "Read the Retry-After or the remaining count.",
					},
				],
				next: [
					"Put the buckets in Redis so that two servers share one limit.",
					"Charge expensive routes more than one token.",
					"Compare against a sliding-window counter under the same traffic.",
				],
			},
		},
		cache: {
			file: "cache.py",
			about: "your cache in front of a slow database.",
			body: (body) =>
				body.replace("wait for its promise", "await the same task"),
			steps: {
				store: {
					brief: `<p><code>set(key, value)</code>, <code>get(key)</code> and <code>delete(key)</code>. A missing key gives <code>None</code>.</p>`,
					hints: [
						`A dict is enough for now, though <code>collections.OrderedDict</code> pays off in step 3. Store a small dict per key, because step 2 needs a time next to the value.`,
					],
				},
				ttl: {
					brief: `<p>An entry lives for <code>ttl_ms</code> after it is set. At that age or older, <code>get</code> returns <code>None</code>. Reading does not extend its life.</p>`,
					hints: [
						`Save <code>"expires": self.clock() + self.ttl_ms</code> in <code>set</code>, and compare it in <code>get</code>.`,
					],
				},
				lru: {
					brief: `<p>Keep at most <code>capacity</code> entries. When a new one would go over, drop the entry used longest ago. Both <code>get</code> and <code>set</code> count as a use. <code>keys()</code> returns a list of cached keys, oldest use first.</p>`,
					hints: [
						`<code>OrderedDict.move_to_end(key)</code> marks a key as just used.`,
						`<code>popitem(last=False)</code> removes the oldest.`,
					],
				},
				load: {
					brief: `<p><code>await get_or_load(key, loader)</code> gives the cached value. On a miss it awaits <code>loader(key)</code>, stores the result and returns it. This is a read-through cache.</p>`,
					hints: [
						`An <code>async def</code> that checks <code>get</code> first is enough for this step.`,
					],
				},
				stampede: {
					brief: `<p>A popular key expires and twenty requests miss at once. All twenty query the database. Remember the load in progress for each key, and have everyone who asks while it runs await the same task.</p>`,
					hints: [
						`Keep a second dict from key to task. <code>asyncio.create_task(...)</code> starts the load. Put the task in the dict before anything is awaited.`,
						`Remove it when the load finishes, on success and on failure.`,
					],
				},
				races: {
					brief: `<p>If the loader fails, every waiting reader gets the error and nothing is cached, so the next read tries again. If <code>set</code> or <code>delete</code> touches a key while it is loading, the late result is already stale: do not store it.</p>`,
					hints: [
						`Clear the in-progress entry on failure too, or the key fails forever.`,
						`Have <code>set</code> and <code>delete</code> remove the in-progress entry. When the load returns, store it only if the entry is still <code>asyncio.current_task()</code>.`,
					],
				},
			},
			ship: {
				intro:
					"Your cache in front of a pretend slow database, so you can time the difference.",
				commands: [
					{
						run: "python3 cache.py",
						note: "Twenty reads should cost one query, and the repeat read almost no time.",
					},
				],
				next: [
					"Add random jitter to each time to live so keys do not all expire together.",
					"Serve a stale value while one request refreshes it.",
					"Put it behind your server from lab 1.",
				],
			},
		},
		balancer: {
			file: "balancer.py",
			about: "your balancer in front of three small servers.",
			steps: {
				turns: {
					brief: `<p><code>pick()</code> returns the backend names in order, then starts again. This is round robin.</p>`,
					hints: [
						`Keep a counter. <code>names[counter % len(names)]</code> wraps around.`,
					],
				},
				skip: {
					brief: `<p><code>set_health(name, False)</code> takes a backend out of rotation and <code>True</code> puts it back. The others keep taking turns. With none healthy, <code>pick()</code> returns <code>None</code>.</p>`,
					hints: [
						`Try up to <code>len(names)</code> positions from your counter and return the first healthy one.`,
					],
				},
				checks: {
					brief: `<p><code>report(name, ok)</code> records one health check. Three failures in a row mark a backend down. Two successes in a row bring it back. <code>healthy()</code> returns a list of the names that are up.</p>`,
					hints: [
						`Count failures and successes per backend, and reset one count whenever the other goes up.`,
					],
				},
				least: {
					brief: `<p>Requests do not all take the same time. <code>start(name)</code> and <code>done(name)</code> count requests in progress, and <code>active(name)</code> reports them. <code>pick()</code> now chooses the healthy backend with the fewest. Equal backends still take turns.</p>`,
					hints: [
						`Walk the backends starting at your counter and keep the one with the smallest count. Replace it only on a strictly smaller count, so ties go in turn.`,
					],
				},
				retry: {
					brief: `<p><code>forward(balancer, request, send)</code> is an <code>async</code> function. It picks a backend and returns what <code>await send(name, request)</code> gives. If that raises, a request whose <code>request["method"]</code> is <code>GET</code> is tried on another backend, each at most once. A <code>POST</code> is not repeated: answer <code>{"status": 502}</code>. Use <code>pick(skip)</code> to leave out the names already tried.</p>`,
					hints: [
						`Keep a list of tried names and pass it to <code>pick</code>. Skip those names inside <code>pick</code>.`,
						`Loop until a send succeeds or <code>pick</code> returns <code>None</code>.`,
					],
				},
				honest: {
					brief: `<p>With no healthy backend, return <code>{"status": 503}</code> without calling <code>send</code>. Call <code>done</code> after every attempt, failed ones too, or a broken backend looks busy forever. Report each result with <code>report</code>, so failing real traffic counts as a failed check.</p>`,
					hints: [
						`<code>try: … finally: balancer.done(name)</code> runs on both outcomes.`,
					],
				},
			},
			ship: {
				intro:
					"One file that starts three tiny servers and your balancer in front of them.",
				commands: [
					{ run: "python3 balancer.py", note: "Starts everything." },
					{
						run: "for i in 1 2 3 4 5 6; do curl -s http://localhost:8083/; done",
						note: "The servers take turns.",
					},
					{
						run: "curl -s -X POST http://localhost:9002/toggle",
						note: "Knock out the second server, then run the loop again. Run this once more to revive it.",
					},
				],
				next: [
					"Add draining: stop sending new requests to a server but let its current ones finish.",
					"Give some servers a higher weight.",
					"Add a retry budget so retries stay below a tenth of traffic.",
				],
			},
		},
	};

	/* ---------- The code files ---------- */

	const sources = {};
	let loading = null;

	/* Fetches every starter, solution and harness once. */
	function load(version) {
		if (!loading)
			loading = Promise.all(
				Object.keys(TEXT).flatMap((id) =>
					["starter", "solution", "ship"].map(async (kind) => {
						const reply = await fetch(`py/${id}/${kind}.py${version}`);
						if (!reply.ok) throw new Error(`${id}/${kind}.py: ${reply.status}`);
						(sources[id] ||= {})[kind] = await reply.text();
					}),
				),
			).catch((error) => {
				loading = null;
				throw error;
			});
		return loading;
	}

	const ready = () =>
		Object.keys(TEXT).every(
			(id) => sources[id] && Object.keys(sources[id]).length === 3,
		);

	const file = (name, about, code, harness) => `# ${name}: ${about}
# Run it with: python3 ${name}

# ---------- your code ----------

${code.trim()}


# ---------- the real world ----------

${harness.trim()}
`;

	/* The same lab, in Python. */
	function localize(lab) {
		const text = TEXT[lab.id];
		const code = sources[lab.id];
		return {
			...lab,
			language: "py",
			key: `${lab.id}:py`,
			file: text.file,
			starter: code.starter,
			solution: code.solution,
			read: {
				...lab.read,
				body: text.body ? text.body(lab.read.body) : lab.read.body,
				checks: text.checks ? text.checks(lab.read.checks) : lab.read.checks,
			},
			steps: lab.steps.map((step) => ({
				...step,
				...text.steps[step.id],
				tests: step.tests.map((test) => ({ ...test, name: say(test.name) })),
			})),
			ship: {
				...text.ship,
				needs: NEEDS,
				build: (learner) => file(text.file, text.about, learner, code.ship),
			},
		};
	}

	Bench.py = { load, ready, localize, rename, say, text: TEXT };
})(globalThis);
