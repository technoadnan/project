/* More problems, easy. The same shape as in problems.js. */
export const EASY = [
{
  id: "url-shortener", n: 5, level: "Easy", name: "URL shortener", aka: "TinyURL, Bitly, Pastebin", hi: "Bitly", src: "p-bitly", focus: "Unique short codes, caching, redirects", topics: ["primary", "redis", "concepts"], book: [81, 262, 91, 301],
  prompt: "Long links look ugly in messages. Design a service that turns a long link into a short one and sends everybody who opens the short link to the right place.",
  req: {
    ask: [["Can people choose the short name themselves?", "Yes, as an option. That means two people can want the same name, so something has to make sure that only one gets it."], ["How often is a link opened, compared with how often one is made?", "About a thousand times more often. This number decides the whole design: make reading fast, and don't worry about writing."]],
    check: [
      ["Make a short link from a long one", "With an optional own name and an optional last day.", "short|create|generate"],
      ["Opening the short link leads to the long one", "The part that everybody uses.", "redirect|open|visit|lead|301|302"],
      ["Codes are unique", "Two long links behind one code would send people to the wrong page.", "unique|collision|same code|duplicate"],
      ["Opening is fast, with a number", "Under 100 ms, because it comes on top of the real page.", "\\d+\\s*ms|latency"],
      ["How many links and how many visits, with numbers", "For example 1 billion links and 100 million visits a day. That is about 1,000 a second, and many more at peak.", "\\d+\\s*(k|m|b|million|billion|,000)"],
      ["Being there counts more than being exact", "A dead redirect breaks links all over the web. It's fine if a new link works a second later.", "availab|99\\.9|eventual|consisten"],
    ],
    model: `<p><b>Users can</b></p><ul><li>create a short link from a long one, with an own name or a last day if they want</li><li>open a short link and are redirected to the long one</li></ul><p><b>It has to be</b></p><ul><li>unique: one code never stands for two links</li><li>fast: the redirect takes under 100 ms</li><li>available 99.99% of the time, even if a new link needs a second to work everywhere</li><li>big enough: 1 billion links, 100 million visits a day, a thousand reads for each write</li></ul><p><b>Left out:</b> accounts, statistics, finding dangerous links.</p>`,
  },
  ent: {
    ask: [["Is the short code the primary key?", "Yes. Every read asks for exactly that code, and it has to be unique anyway. One index does both jobs."]],
    check: [["Short link", "Code, long link, owner, made on, valid until.", "short|code|link|url"], ["Long link", "Often just a column of the short link.", "long|original|target|destination"], ["User", "Who made it, if there are accounts.", "user|owner|creator"]],
    model: `<ul><li><b>Short link</b>: the code, the long (original) link, valid until</li><li><b>User</b>: who made it</li></ul>`,
  },
  api: {
    ask: [["301 or 302 for the redirect?", "302 if you want to see each visit or change the target later: the browser asks you every time. With 301 the browser remembers the answer. That saves traffic, but you never hear of the visit again."]],
    check: [
      ["Create", "POST /urls with the long link. The answer is the short one.", "post.{0,20}(url|link|short)|create"],
      ["Open", "GET /{code} answers with a redirect.", "get.{0,12}(code|short|/)|redirect"],
      ["301 or 302, with a reason", "302 keeps control, 301 saves traffic.", "301|302|temporary|permanent"],
    ],
    model: `<pre>POST /urls      { longUrl, name?, validUntil? }
  → 201 { shortUrl: "https://sho.rt/x7Kp2a" }
  → 409 if the name is taken

GET /{code}
  → 302 Found, Location: the long link
  → 404 unknown, 410 no longer valid</pre>`,
  },
  hld: {
    ask: [["Which database, and does it matter?", "1 billion links of 500 bytes are 500 GB, and there's only one kind of question: give me this code. Postgres can do that, DynamoDB too. Say that both work and take the one you know."]],
    check: [
      ["A service for creating and one for opening, or a reason for one", "Reads are a thousand times more. Apart, they can grow apart.", "read service|write service|separate|one service|scale"],
      ["The database has the code as its key", "One lookup per visit.", "primary key|index|key.{0,20}code|code.{0,20}key"],
      ["A cache in front of the database", "A few links get most visits.", "cache|redis|cdn"],
      ["Says how a code is made", "A counter written in base 62, or a hash with a check.", "counter|base.?62|hash|random"],
      ["Both ways are drawn: create and open", "They use different boxes.", "redirect|302|301|create"],
    ],
    model: `<p>To <b>create</b> a link, the write service takes the next number from a counter in Redis, writes it with the 62 characters 0–9, a–z, A–Z and saves the row. The code is the primary key. To <b>open</b> one, the read service looks in the cache first and in the database second, and answers with a 302 redirect. The two are separate because there are a thousand reads for each write.</p>`,
    flow: {
      h: 340, nodes: { c: [90, 170, "Browser", "", "client"], g: [270, 170, "API gateway", "", "net"], w: [460, 75, "Write service", "", "server"], r: [460, 265, "Read service", "×10", "server"], n: [668, 75, "Counter", "Redis INCR", "cache"], k: [668, 265, "Cache", "Redis", "cache"], d: [668, 170, "Links", "Postgres", "db"] },
      edges: [["c", "g"], ["g", "w"], ["g", "r"], ["w", "n"], ["r", "k"], ["w", "d"], ["r", "d"]],
      steps: [
        { path: ["c", "g", "w"], tag: "POST /urls", note: "Somebody wants a short link." },
        { path: ["w", "n", "w"], tag: "125,000,017", note: "The write service takes the next number. In base 62 it's <code>8sudj</code>. No number comes twice, so <b>no code does</b>." },
        { path: ["w", "d"], tag: "INSERT", tone: "ok", note: "The row is saved. The code is the primary key, so an own name that is taken fails right here." },
        { path: ["c", "g", "r"], tag: "GET /8sudj", note: "Somebody opens the link. This happens a thousand times more often." },
        { path: ["r", "k", "r"], tag: "found", tone: "ok", note: "Most visits go to a few popular links, and the cache has those." },
        { path: ["r", "d", "r"], tag: "not found", note: "A rare link isn't in the cache. Then the database is asked, and the cache keeps the answer for next time." },
        { path: ["r", "g", "c"], tag: "302", tone: "ok", note: "The browser gets the long link and goes there." },
      ],
    },
  },
  deep: {
    ask: [["Your counter in Redis is asked for every link. What if it's down?", "Each write service takes a block of 1,000 numbers at once and uses them from memory. Then it needs Redis a thousand times less. If a server crashes, some numbers are never used, and that's fine."], ["With a counter, can I guess the next link?", "Yes, 8sudj is followed by 8sudk. If that matters, mix the number up with a secret and reversible step first, such as sqids or multiplying modulo the size of the space. Or use random codes and check."], ["How long does the code have to be?", "62 to the power of 6 is 57 billion. With 1 billion links, six characters are plenty."], ["One link is in the news and gets 100,000 visits a second. What breaks?", "Nothing, if the redirect comes from a CDN or from the memory of the read servers. Keep it there for a minute."]],
    check: [
      ["How codes stay unique", "A counter never repeats. A hash or random code needs a unique index and another try.", "counter|unique|collision|retry|index"],
      ["The length of the code, worked out", "62^6 is 57 billion.", "62|billion|length|characters|\\b(6|7) char"],
      ["The counter isn't a bottleneck", "Blocks of numbers for each server.", "block|batch|range|chunk"],
      ["Codes can be guessed", "Say whether that's a problem, and how to hide the order.", "guess|predict|enumerat|sequential|sqids|secret"],
      ["Popular links", "Cache, CDN, memory of the server.", "hot|popular|cdn|cache|viral"],
      ["Links that are no longer valid", "Check the date when reading, and clean up at night.", "expir|valid until|ttl|clean.?up|410"],
    ],
    dives: [
      ["Making the code", [["The first characters of a hash", "The same link gives the same code", "Collisions get likely. Needs a check and another try"], ["Random characters", "Nobody can guess them", "Each insert can collide, so it needs a unique index and a retry"], ["A counter in base 62", "Never collides, short", "Needs one shared counter, and can be guessed"]], "The counter, handed out in blocks. Mix the number up if guessing matters."],
      ["Making the redirect fast", [["Database with an index", "Simple, a few milliseconds", "Every visit reaches the database"], ["Redis in front", "Under a millisecond, takes most of the load", "One more thing to run. Old answers after a change"], ["CDN", "Close to the visitor", "You don't see the visit, and changes take time"]], "Redis for all links, and a CDN if the visitors are all over the world."],
    ],
  },
},
{
  id: "id-generator", n: 6, level: "Easy", name: "Unique ID generator", aka: "Snowflake, distributed IDs", hi: "Snowflake", src: "snowflake", focus: "No coordination, order by time, clocks", topics: ["primary", "partition", "splitbrain"], book: [226, 240, 59], lab: { k: "pages", title: "Watch inserts land in the index" },
  prompt: "Our orders are stored on many database machines now, so counting up in one table no longer works. Design a service that gives out unique IDs for the whole company.",
  req: {
    ask: [["Do the IDs have to be numbers, and how long may they be?", "Numbers that fit into 64 bits, because our tables use BIGINT. That rules out UUIDs, which have 128."], ["Do they have to be in exact order?", "Roughly by time is enough: an ID made a second later is bigger. Exact order across machines would need one place that everybody asks."]],
    check: [
      ["IDs are unique everywhere", "Across all machines and for ever.", "unique|never twice|duplicate"],
      ["They sort by time, roughly", "Then the newest rows are next to each other in the index.", "sort|order|time|increas"],
      ["They fit into 64 bits", "Ask for the size. It rules out UUIDs.", "64|bit|bigint|number"],
      ["How many a second, with a number", "For example 100,000 a second, all machines together.", "\\d+\\s*(k|m|million|,000)|per second|a second"],
      ["Fast, with a number", "Under 1 ms. Each insert waits for it.", "\\d+\\s*ms|latency|fast"],
      ["It never stops", "Without IDs nobody can place an order.", "availab|single point|never stop|down"],
    ],
    model: `<p><b>Services can</b></p><ul><li>get a new ID, or a hundred at once</li></ul><p><b>It has to be</b></p><ul><li>unique, over all machines and for ever</li><li>a number of 64 bits at most</li><li>sorted roughly by time</li><li>fast: under 1 ms, for 100,000 IDs a second at peak</li><li>available when a machine or a data center is down</li></ul><p><b>Left out:</b> IDs without gaps, such as invoice numbers. IDs that nobody can guess.</p>`,
  },
  ent: {
    ask: [["Is there anything to store at all?", "Almost nothing: which machine number belongs to which machine. The IDs themselves are made in memory and never saved by us."]],
    check: [["ID", "Time, machine number, and a counter within the millisecond.", "\\bid\\b|identifier"], ["Machine (worker)", "Each has a number of its own.", "worker|machine|node|server"]],
    model: `<ul><li><b>ID</b>: made of the time, the number of the machine and a counter</li><li><b>Worker</b>: a machine that makes IDs, with a number that only it has</li></ul>`,
  },
  api: {
    ask: [["Does it have to be a service with an API?", "No. A library inside each service is faster and can't be down by itself. A service makes sense if the callers are written in many languages or there are more of them than machine numbers."]],
    check: [["Get one ID or many", "GET /ids?count=100. Many at once saves trips.", "get|next|count|batch"], ["Or a library instead of a service", "nextId() costs no network.", "library|local|in.?process|nextid|sdk"]],
    model: `<pre>As a library:   nextId() → 7231406519582195712

As a service:   GET /ids?count=100
                → { ids: ["7231406519582195712", …] }</pre><p>As text in JSON, because JavaScript can't hold whole numbers above 2<sup>53</sup> exactly.</p>`,
  },
  hld: {
    ask: [["How does a machine get its number?", "From etcd or ZooKeeper when it starts, as a lease that it renews. Two machines with the same number would make the same IDs, so this is the one place that needs care."]],
    check: [
      ["The ID is put together from parts", "41 bits of time, 10 for the machine, 12 for the counter.", "timestamp|41|bits|time.{0,30}(machine|worker)"],
      ["No machine asks another one", "That makes it fast and hard to stop.", "without coordinat|no coordinat|independent|in memory|locally|asks nobody"],
      ["Machine numbers come from one place", "etcd, ZooKeeper, or the number of the pod.", "etcd|zookeeper|lease|config|assign"],
      ["A counter within one millisecond", "12 bits give 4,096 IDs in each millisecond.", "sequence|counter|4,?096|12 bit"],
    ],
    model: `<p>Each machine makes IDs by itself, without asking anybody. It takes the milliseconds since a start date (41 bits, enough for 69 years), its own machine number (10 bits, 1,024 machines) and a counter that starts again each millisecond (12 bits, 4,096 IDs). Only once, when it starts, it asks etcd for a machine number and holds it with a lease.</p>`,
    flow: {
      h: 310, nodes: { o: [90, 80, "Order service", "", "server"], p: [90, 230, "Pay service", "", "server"], a: [340, 80, "ID worker 1", "time + 1 + counter", "server"], b: [340, 230, "ID worker 2", "time + 2 + counter", "server"], e: [600, 155, "etcd", "who has which no.", "db"] },
      edges: [["o", "a"], ["p", "b"], ["a", "e"], ["b", "e"]],
      steps: [
        { path: ["a", "e", "a"], tag: "number 1", note: "When it starts, a worker takes a free <b>machine number</b> and renews its lease from then on." },
        { path: ["b", "e", "b"], tag: "number 2", note: "The second one gets another number. From here on they don't need each other." },
        { path: ["o", "a", "o"], tag: "…195712", tone: "ok", note: "An ID is made in memory: the time, the machine number, the counter. No network, no disk." },
        { path: ["p", "b", "p"], tag: "…199808", tone: "ok", note: "In the same millisecond the other worker makes one too. It has another machine number, so the IDs <b>can't be the same</b>." },
      ],
    },
  },
  deep: {
    ask: [["The clock of a machine jumps back by two seconds. What happens?", "It could give out IDs a second time. So it remembers the last time it used. If the clock is behind that, it waits, and if the gap is big, it stops and calls for help."], ["What if more than 4,096 IDs are needed in one millisecond?", "The counter is full, so the worker waits for the next millisecond. If that happens often, take more workers."], ["Why not simply UUIDs?", "They're the right answer if 128 bits are allowed. Version 7 even starts with the time. Here the tables want 64 bits, and shorter keys make every index smaller."], ["Two workers have the same number after a network problem. Then what?", "Both could make the same ID. A worker that can't renew its lease has to stop before the lease ends, and a new one waits a little longer than that."]],
    check: [
      ["The clock goes backwards", "Remember the last time. Wait, or stop.", "clock|backward|ntp|drift|skew"],
      ["Two machines with one number", "Lease, and stop when it can't be renewed.", "lease|same (number|worker|id)|renew|duplicate worker|split"],
      ["The bits, worked out", "41 bits are 69 years, 10 bits are 1,024 machines, 12 bits are 4,096 a millisecond.", "69|1,?024|4,?096|\\bbits?\\b"],
      ["Compares it with UUID and a counter in a database", "And says why not.", "uuid|auto.?increment|ticket|database"],
      ["What IDs tell strangers", "The time, and how many you make. Show another ID to the outside if that matters.", "guess|leak|reveal|expose|secret|public"],
    ],
    dives: [
      ["Where unique IDs come from", [["AUTO_INCREMENT in one database", "Exact order, simple", "One machine for everybody. If it stops, all stop"], ["UUID v4", "Needs nobody", "128 bits, and random: inserts land all over the index"], ["UUID v7", "Needs nobody, sorts by time", "Still 128 bits"], ["Time, machine and counter", "64 bits, sorts by time, very fast", "Needs machine numbers and a good clock"]], "Time, machine and counter if 64 bits are a must. Otherwise UUID v7."],
      ["Handing out blocks instead", [["A database gives each server 1,000 numbers at once", "No clock to worry about, short numbers", "The order between servers is lost, and a crash leaves a gap"], ["Snowflake", "Sorted by time over all servers", "Depends on clocks"]], "Blocks are fine if order doesn't matter, as in a URL shortener."],
    ],
  },
},
{
  id: "file-storage", n: 7, level: "Easy", name: "Dropbox", aka: "Google Drive, OneDrive, file sync", hi: "Dropbox", src: "p-dropbox", focus: "Big uploads, chunks, sync between devices", topics: ["tech", "queues", "composite"], book: [106, 59, 425, 91],
  prompt: "Design a service like Dropbox: people store files, open them on any device, and share them with others.",
  req: {
    ask: [["How big can a file be?", "Up to 50 GB. That's the most important question here. 50 GB in one request would take more than an hour, and one broken connection would ruin it."], ["Do two people edit the same file at once?", "Out of scope. If two devices change a file offline, the later one wins and the other version is kept as a copy."]],
    check: [
      ["Upload a file from any device", "", "upload|store|put"],
      ["Download it on any device", "", "download|open|read|get"],
      ["Share files with others", "", "shar|permission|access"],
      ["Devices stay in sync by themselves", "Both ways: local changes go up, others come down.", "sync|other device|automatic"],
      ["The biggest file, with a number", "50 GB. It decides how uploads work.", "\\d+\\s*(gb|mb|tb)"],
      ["Uploads survive a broken connection", "Go on where it stopped.", "resum|broken|continue|go on|retry|connection"],
      ["Files are never lost, and it's always there", "Being there counts more than seeing a change at once.", "durab|lost|availab|eventual"],
    ],
    model: `<p><b>Users can</b></p><ul><li>upload a file and download it on any device</li><li>share a file with others</li><li>have their devices sync by themselves</li></ul><p><b>It has to be</b></p><ul><li>good with big files: up to 50 GB, and an upload can go on after the connection broke</li><li>safe: files are never lost, and only people with access can open them</li><li>available. A change may take a few seconds to reach other devices</li><li>fast: as fast as the user's connection allows</li></ul><p><b>Left out:</b> editing together, preview pictures, virus scans.</p>`,
  },
  ent: {
    ask: [["Do you store the file in the database?", "No. The content goes to object storage such as S3. The database only has facts about it: name, size, owner, where the pieces are."]],
    check: [["File (its metadata)", "Name, size, owner, status, version.", "file|metadata"], ["Chunk", "A piece of 5 to 10 MB, named after the hash of its content.", "chunk|part|piece|block"], ["User", "", "user|owner"], ["Share", "Which file, which user, which rights.", "shar|permission|access"]],
    model: `<ul><li><b>File</b>: its metadata, such as name, size, owner and status</li><li><b>Chunk</b>: a piece of a file, named after the hash of its content</li><li><b>Share</b>: which user may open which file</li><li><b>User</b></li></ul>`,
  },
  api: {
    ask: [["Do the bytes go through your servers?", "No. We give out a signed address that works for a few minutes, and the client uploads straight to S3. Our servers would only be a slow stop on the way."]],
    check: [
      ["Start an upload and get signed addresses", "POST /files with the names of the chunks. One address for each chunk that is missing.", "presign|signed|post.{0,15}(file|upload)"],
      ["Finish or confirm the upload", "", "complete|finish|confirm|patch|status"],
      ["Download", "GET /files/{id} gives a signed address too, best from a CDN.", "get.{0,15}file|download"],
      ["Share", "", "shar"],
      ["Ask for changes since the last time", "GET /changes?since=…", "change|since|cursor|delta"],
    ],
    model: `<pre>POST /files                { name, size, chunks: [hash, …] }
  → { fileId, upload: [ { hash, signedUrl }, … ] }   only the missing ones
POST /files/{id}/complete
GET  /files/{id}           → { name, chunks: [ { hash, signedUrl }, … ] }
POST /files/{id}/shares    { userIds, right: "read" }
GET  /changes?since=cursor → { files: […], cursor }</pre>`,
  },
  hld: {
    ask: [["How does a second device find out about a change?", "It gets a short message over a WebSocket or SSE: something is new. Then it asks GET /changes. And it asks every few minutes anyway, in case a message was lost."]],
    check: [
      ["Content in object storage, facts in a database", "S3 for bytes, Postgres or DynamoDB for the rest.", "s3|blob|object storage"],
      ["The client uploads straight to the storage", "With signed addresses.", "presign|signed|direct|straight"],
      ["Files are cut into chunks", "By the client, 5 to 10 MB each.", "chunk|multipart|part"],
      ["Downloads come from a CDN", "Close to the user.", "cdn|edge|cloudfront"],
      ["Other devices are told", "A message, and asking now and then.", "notif|websocket|sse|poll|push"],
      ["A program on the device watches the folder", "It sees changes, cuts files and keeps a small local database.", "watch|agent|client app|local"],
    ],
    model: `<p>A program on the device watches the folder. When a file changes, it cuts it into chunks of 5 MB, works out a hash of each and tells the file service. That answers with signed addresses for the chunks we don't have yet, and the client uploads them straight to S3. When all are there, the file is marked as ready and the owner's other devices are notified. They download only the chunks they don't have, from the CDN.</p>`,
    flow: {
      h: 340, nodes: { a: [90, 75, "Laptop", "watches a folder", "client"], b: [90, 300, "Phone", "", "client"], f: [340, 75, "File service", "", "server"], n: [240, 205, "Sync service", "WebSocket", "net"], d: [600, 75, "Metadata", "Postgres", "db"], s: [600, 265, "Chunks", "S3 and CDN", "ext"] },
      edges: [["a", "f"], ["f", "d"], ["a", "s"], ["f", "n"], ["n", "b"], ["b", "s"]],
      steps: [
        { path: ["a", "f", "d"], tag: "hashes", note: "A file changed. The laptop cuts it into chunks and sends only their <b>hashes</b>." },
        { path: ["f", "a"], tag: "2 missing", note: "Two of 40 chunks are new. It gets a signed address for each." },
        { path: ["a", "s"], tag: "10 MB", tone: "ok", note: "The two chunks go <b>straight to S3</b>, not through our servers." },
        { path: ["f", "n", "b"], tag: "changed", note: "The file is complete. The phone hears that something is new." },
        { path: ["b", "s", "b"], tag: "2 chunks", tone: "ok", note: "It downloads only what it doesn't have yet." },
      ],
    },
  },
  deep: {
    ask: [["The connection breaks at 80% of 50 GB. What happens?", "Chunks that arrived stay. The client asks which hashes are missing and sends only those."], ["How do you know that all chunks really arrived? The client could lie.", "Don't believe the client. Ask S3 for the parts it has, or let S3 tell you, and only then mark the file as ready."], ["Someone adds one letter at the beginning of a big file. How much is uploaded?", "With pieces of fixed size, everything: all borders moved. If the borders depend on the content, only the first piece changes. That's content-defined chunking, the idea behind rsync."], ["How do you keep a shared file private?", "Signed addresses that end after a few minutes, a check in the database before you hand one out, and encryption on the way and on the disk."]],
    check: [
      ["Big files in chunks, in parallel, and going on after a break", "", "chunk|resum|parallel|multipart"],
      ["Hashes find what's there already", "Saves uploads and space.", "hash|fingerprint|sha|dedup"],
      ["Only the changed parts are sent", "Delta sync.", "delta|only.{0,20}(chang|missing|new)|diff|rsync"],
      ["Checks that the upload is complete", "By asking the storage, not the client.", "verify|etag|event|complete|list ?parts|trust"],
      ["Two devices changed the same file", "The last one wins, and a copy of the other is kept.", "conflict|last write|version|copy"],
      ["Who may open what", "Signed addresses that end soon.", "expir|signed|permission|encrypt|minutes"],
      ["Compression, when it helps", "Text yes, photos and videos no: they are compressed already.", "compress|gzip|zstd"],
    ],
    dives: [
      ["Uploading 50 GB", [["One request through our server", "Simple", "Time limits, and everything starts again after a break"], ["One request straight to S3", "Our servers are free", "Still starts again after a break. S3 takes 5 GB at most in one go"], ["Chunks straight to S3", "Parallel, and goes on after a break", "The client has more to do"]], "Chunks, with S3's multipart upload."],
      ["Telling other devices", [["Ask every few seconds", "Simple", "Millions of requests for nothing"], ["Only WebSocket", "At once", "A lost message is never repaired"], ["Message, and ask every few minutes", "Fast, and repairs itself", "Two ways to build"]], "Both together."],
    ],
  },
},
{
  id: "yelp", n: 8, level: "Easy", name: "Yelp", aka: "Nearby places, Google Places, TripAdvisor", hi: "Yelp", src: "p-yelp", focus: "Search by place, ratings, one review each", topics: ["mongodb", "races", "concepts"], book: [59, 240, 226, 417],
  prompt: "Design a service like Yelp: people look for restaurants near them, read reviews, and write their own.",
  req: {
    ask: [["May somebody review the same place twice?", "No, one review for each person and place. They may change it. That's a rule the database has to enforce, not only the code."], ["How fresh does the average rating have to be?", "A few seconds late is fine. Nobody notices whether it's 4.31 or 4.32."]],
    check: [
      ["Search places by name, kind and position", "", "search|near|find"],
      ["See a place with its reviews", "", "view|see|read|detail"],
      ["Write a review with stars", "", "review|rat(e|ing)|star"],
      ["One review per person and place", "A rule that's easy to forget.", "one review|once|only one|unique|duplicate"],
      ["Search is fast, with a number", "Under 500 ms.", "\\d+\\s*ms|latency"],
      ["How many, with numbers", "10 million places, 100 million users a day. Few of them write.", "\\d+\\s*(k|m|million|,000)"],
      ["Reading counts more than writing", "And a review may show up a moment later.", "read.?heavy|more read|eventual|availab"],
    ],
    model: `<p><b>Users can</b></p><ul><li>search places by name, kind and distance</li><li>see a place with its reviews</li><li>write a review: one to five stars and a text, one review per place</li></ul><p><b>It has to be</b></p><ul><li>fast: search takes under 500 ms</li><li>big enough: 10 million places and 100 million users a day</li><li>available rather than exact: a new review may show up a few seconds later. Reads are a thousand times more than writes</li></ul><p><b>Left out:</b> adding places, photos, reservations, fake reviews.</p>`,
  },
  ent: {
    ask: [["Where do you keep the average rating?", "On the place itself, with the number of reviews. Working it out for each search would mean reading thousands of rows."]],
    check: [["Place", "Name, kind, position, average, number of reviews.", "place|business|restaurant"], ["Review", "Who, which place, stars, text.", "review|rating"], ["User", "", "user"]],
    model: `<ul><li><b>Place</b>: name, kind, position, and its average rating</li><li><b>Review</b>: one user, one place, stars and a text</li><li><b>User</b></li></ul>`,
  },
  api: {
    ask: [["Why no user id in the review request?", "It comes from the login. If the client could send it, anybody could write in anybody's name."]],
    check: [
      ["Search", "GET /places?q=sushi&lat=…&lng=…&radius=…", "get.{0,20}(place|business|search)|lat|radius"],
      ["One place, and its reviews page by page", "", "/reviews|page|cursor|get.{0,20}(place|business)"],
      ["Write a review", "PUT fits well: writing again changes it.", "(post|put).{0,30}review"],
    ],
    model: `<pre>GET /places?q=sushi&amp;lat=52.5&amp;lng=13.4&amp;radius=2km&amp;cursor=…
GET /places/{id}
GET /places/{id}/reviews?cursor=…
PUT /places/{id}/reviews/me     { stars: 4, text }</pre>`,
  },
  hld: {
    ask: [["Would Postgres alone do?", "For 10 million places, yes: PostGIS for the position and full-text search for the words. That's a good first answer. Bring in Elasticsearch when search gets more demanding, and say what it costs: a second copy to keep up to date."]],
    check: [
      ["A service for places and one for reviews, or one with a reason", "", "service|server"],
      ["Reviews and places are in a database with a unique rule", "UNIQUE (user_id, place_id).", "postgres|sql|unique|database"],
      ["An index for positions", "PostGIS, geohash or a quadtree. A normal index can't do two directions at once.", "postgis|geo|quad|elastic|spatial"],
      ["An index for words", "", "elastic|full.?text|inverted|gin"],
      ["The average is stored with the place", "", "average|avg|rating.{0,30}(place|business|store|column)"],
    ],
    model: `<p>Places and reviews live in Postgres. Search goes to an index that knows words and positions: PostGIS and full-text search to begin with, or Elasticsearch. A new review is saved together with the new average of the place, in one transaction. Changes of places flow to the search index a moment later.</p>`,
    flow: {
      h: 330, nodes: { c: [90, 165, "Phone", "", "client"], g: [275, 165, "API gateway", "", "net"], s: [460, 70, "Search service", "", "server"], r: [460, 260, "Review service", "", "server"], e: [668, 70, "Search index", "words, positions", "cache"], d: [668, 260, "Places, reviews", "Postgres", "db"] },
      edges: [["c", "g"], ["g", "s"], ["g", "r"], ["s", "e"], ["r", "d"], ["d", "e"]],
      steps: [
        { path: ["c", "g", "s", "e"], tag: "sushi, 2 km", note: "A search asks the index for a word <b>and</b> a position at once." },
        { path: ["e", "s", "g", "c"], tag: "20 places", tone: "ok", note: "The average rating comes with each place. Nothing has to be worked out." },
        { path: ["c", "g", "r", "d"], tag: "4 stars", note: "Someone writes a review. It's saved together with the new average, in <b>one transaction</b>." },
        { path: ["r", "g", "c"], tag: "409", tone: "bad", note: "A second review by the same person breaks the unique rule. They can change the first one instead." },
        { path: ["d", "e"], tag: "changes", note: "The new average reaches the search index a moment later." },
      ],
    },
  },
  deep: {
    ask: [["Two people rate the same place at the same moment. Can the average get lost?", "If you read it, change it and write it back, yes. Let the database do it in one update: count = count + 1, sum = sum + 4. Or check a version number."], ["Why can't a normal index on latitude and longitude do this?", "It can narrow down one of them. You'd get a strip around the whole earth and have to look through all of it. A geohash turns both into one text, and places near each other mostly start the same."], ["How do you search in “Kreuzberg” instead of a circle?", "Store the outline of areas as polygons and ask which places are inside. Work it out once when a place is added and save the names of its areas with it. Then it's a simple filter."]],
    check: [
      ["The average stays right with two reviews at once", "Atomic update, or a version check.", "atomic|optimistic|version|\\+ ?1|lock|transaction"],
      ["One review per person is enforced by the database", "A check in the code loses against two clicks.", "unique|constraint|composite|primary key"],
      ["Explains the index for positions", "Geohash, quadtree or R-tree.", "geohash|quad|r-?tree|h3|postgis"],
      ["Keeps the search index up to date", "By change data capture or an event, not by writing twice.", "cdc|change data|event|queue|sync|outbox"],
      ["Searches by the name of an area", "Polygons, worked out ahead.", "polygon|area|city|neighbou?rhood|region"],
      ["Caches or copies for reading", "", "cache|replica|cdn"],
    ],
    dives: [
      ["The average rating", [["AVG() at each search", "Always right", "Reads thousands of rows for each place"], ["A job each night", "Cheap", "A new place has no rating for a day"], ["Count and sum on the place, changed with each review", "Right at once, cheap", "Needs care when two reviews come at once"]], "Count and sum on the place, in the same transaction as the review."],
      ["Finding what's near", [["Index on latitude and longitude", "Every database has it", "Uses only one of the two well"], ["Geohash", "Works in any database, as a text", "Neighbors across a border have different texts: look in the eight cells around too"], ["PostGIS (R-tree)", "Made for it, exact distances", "Postgres only"]], "PostGIS if you have Postgres anyway."],
    ],
  },
},
{
  id: "leaderboard", n: 9, level: "Easy", name: "Game leaderboard", aka: "Top players, ranking, high scores", hi: "Game Leaderboard", src: "redis-board", focus: "Sorted sets, ranks, seasons", topics: ["redis", "partition", "races"], book: [97, 318, 240, 212], lab: { k: "redis", title: "Do it with real commands" },
  prompt: "Our mobile game needs a leaderboard. Players see the ten best of the month, and where they stand themselves.",
  req: {
    ask: [["Who tells you that a player won?", "Our game server, never the phone. Otherwise the best players will be the ones who can edit a request."], ["Two players have the same points. Who is first?", "The one who got there first. Ask this: it changes how the points are stored."]],
    check: [
      ["See the top 10", "", "top.?(10|ten|k|n|players)|best"],
      ["See your own rank", "The hard part. The top 10 is easy.", "own rank|my rank|rank|position|where (i|they)"],
      ["See the players around you", "", "around|neighbou?r|above and below|nearby"],
      ["Points go up after a match", "", "score|point|win|match"],
      ["A new board each month", "And the old ones stay.", "month|season|reset|week"],
      ["Changes show up at once, with a number", "Within a second.", "real.?time|second|at once|\\d+\\s*ms"],
      ["How many players, with a number", "25 million in a month, 5 million a day. 500 matches a second, 2,500 at peak.", "\\d+\\s*(k|m|million|,000)"],
    ],
    model: `<p><b>Players can</b></p><ul><li>see the top 10 of this month</li><li>see their own rank, and the four players above and below them</li></ul><p>After each match the game server adds points to the winner.</p><p><b>It has to be</b></p><ul><li>quick: a new score counts within a second, and the board opens in under 100 ms</li><li>big enough: 25 million players a month and 2,500 matches a second at peak</li><li>right: no match counts twice or is lost</li></ul><p><b>Left out:</b> boards for friends or countries, finding cheaters.</p>`,
  },
  ent: {
    ask: [["Is the leaderboard the truth?", "No. The matches are. The board can be built again from them at any time, and that's what saves you if Redis loses data."]],
    check: [["Player", "", "player|user"], ["Match (result)", "Who won how many points, with an id. The truth.", "match|game|result|score event"], ["Board", "One for each month: player and points, sorted.", "board|ranking|leaderboard|season"]],
    model: `<ul><li><b>Player</b></li><li><b>Match</b>: its id, who won, how many points</li><li><b>Leaderboard</b>: one a month, players sorted by points</li></ul>`,
  },
  api: {
    ask: [["What if the game server reports a match twice?", "The match has an id. The second time we see it, we do nothing and answer with success."]],
    check: [
      ["Report a match, from the server only", "POST /matches with an id.", "post.{0,20}(score|match|point)"],
      ["Top 10", "GET /boards/2026-05/top", "get.{0,30}(top|board|leader)"],
      ["My rank and the ones around me", "GET /boards/2026-05/me", "/me|rank|around"],
    ],
    model: `<pre>POST /matches                 { matchId, winnerId, points }   game server only
GET  /boards/2026-05/top?limit=10
GET  /boards/2026-05/me       → { rank: 48213, points: 912, around: […] }</pre>`,
  },
  hld: {
    ask: [["Why not a table with an index on points?", "The top 10 would be quick. But “which rank do I have” means counting everybody above me. For a player in the middle that's 12 million rows. A sorted set knows it after about 25 steps."]],
    check: [
      ["A sorted set in Redis", "ZINCRBY adds points, ZREVRANGE gives the top, ZREVRANK the rank.", "sorted.?set|zadd|zincrby|zset|skip.?list"],
      ["Matches are saved in a database first", "So the board can be built again.", "postgres|mysql|database|dynamo|sql"],
      ["Names and pictures come from somewhere else", "The set only has ids. Keep the details in a hash or a cache.", "profile|name|hash|detail|user service"],
      ["Only the game server may add points", "", "game server|server.?side|auth|cheat"],
      ["One set for each month", "The key has the month in it.", "month|season|board:|key"],
    ],
    model: `<p>The game server reports a match. The score service saves it in the database, then adds the points to the sorted set of the month: <code>ZINCRBY board:2026-05 25 ana</code>. The top 10 is <code>ZREVRANGE board:2026-05 0 9 WITHSCORES</code>, the own rank <code>ZREVRANK board:2026-05 ana</code>. Names and pictures come from a cache of player profiles.</p>`,
    flow: {
      h: 330, nodes: { g: [90, 75, "Game server", "", "server"], c: [90, 255, "Phone", "", "client"], s: [325, 165, "Board service", "", "server"], d: [580, 60, "Matches", "Postgres", "db"], z: [640, 165, "Board of May", "Redis sorted set", "cache"], p: [580, 270, "Profiles", "Redis hashes", "cache"] },
      edges: [["g", "s"], ["c", "s"], ["s", "d"], ["s", "z"], ["s", "p"]],
      steps: [
        { path: ["g", "s", "d"], tag: "Ana won", note: "The game server reports the match. It's saved first, with its id. A second report of it changes nothing." },
        { path: ["s", "z"], tag: "ZINCRBY 25", tone: "ok", note: "Then Ana's points go up in the <b>sorted set</b>. It's in order again at once." },
        { path: ["c", "s", "z", "s"], tag: "ZREVRANK", note: "Ana opens the board. Redis finds her rank among 25 million in about 25 steps." },
        { path: ["s", "p", "s", "c"], tag: "names", tone: "ok", note: "The set only has ids, so names and pictures are added from the profiles." },
      ],
    },
  },
  deep: {
    ask: [["Does it fit into one Redis?", "25 million entries of about 100 bytes are 2.5 GB, and 2,500 changes a second are nothing for Redis. One node with a replica is enough. Say so. Don't split what doesn't need it."], ["And with 500 million players?", "Split by points: one shard for 0 to 999, one for 1,000 to 1,999. The rank is the place in your shard plus the size of all shards above. Or give everybody outside the top 100,000 a rough rank, such as “top 12%”."], ["Redis restarts and the last second is gone. What now?", "Build the set again from the matches in the database. Keep a snapshot, and you only have to replay the matches after it."], ["How does the first one to reach 900 points stay in front?", "Put the time into the score: points as the whole part, and a fraction that gets smaller the later it was."]],
    check: [
      ["Works out the memory", "25 million × 100 bytes are 2.5 GB.", "\\bgb\\b|memory|bytes"],
      ["What happens when Redis loses data", "Rebuild it from the matches.", "rebuild|replica|replay|snapshot|persist|aof"],
      ["A match counts once", "Its id is unique in the database.", "idempot|twice|unique|once|dedup"],
      ["Same number of points", "The earlier one first, with the time in the score.", "tie|same (score|point)|equal|timestamp|fraction"],
      ["Splitting, if there are far more players", "By points, not by player id.", "shard|partition|range|split"],
      ["The change of the month", "New key, old board kept in the database, then deleted from Redis.", "month|archive|expire|season|rollover"],
    ],
    dives: [
      ["Finding the rank", [["COUNT(*) of all with more points", "Any database can do it", "Millions of rows for each question"], ["A job that numbers everybody each hour", "Cheap to read", "Up to an hour old"], ["Redis sorted set", "At once, a few microseconds", "In memory, so it has to be built again after a loss"]], "The sorted set, with the matches in a database behind it."],
      ["Splitting a board that is too big", [["By player id", "Even", "The top 10 needs all shards, and nobody knows a rank"], ["By points", "The top is in one shard, and ranks can be added up", "Shards fill unevenly and need new borders"]], "By points."],
    ],
  },
},
];
