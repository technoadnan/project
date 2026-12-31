import { BASICS } from "./basics.js";

/* The topics. The basics come first and have a file of their own. lab: what you do. notes: what to know. say: a sentence for the interview. cards: say it, then check. read: ids in resources.js. book: pages of the PDF. */
export const GROUPS = [
  { id: "start", name: "The basics" },
  { id: "base", name: "Fundamentals" },
  { id: "db", name: "Database design" },
  { id: "tools", name: "Tools you will name" },
  { id: "dist", name: "Distributed systems" },
];

export const TOPICS = [
...BASICS,
{
  id: "delivery", g: "base", name: "Delivery framework", line: "Five steps in the same order every time, so you never wonder what to do next.",
  lab: { k: "sort", title: "Which step does it belong to?", set: "delivery" },
  notes: `
<h3>The five steps</h3>
<table><thead><tr><th>Step</th><th>Of 45 min</th><th>You leave it with</th></tr></thead><tbody>
<tr><td>Requirements</td><td>6</td><td>Three things users can do, and three or four qualities with numbers</td></tr>
<tr><td>Core entities</td><td>3</td><td>The nouns: Order, User, Package. No columns yet</td></tr>
<tr><td>API</td><td>6</td><td>One endpoint per functional requirement</td></tr>
<tr><td>High-level design</td><td>16</td><td>Boxes and arrows that satisfy every endpoint</td></tr>
<tr><td>Deep dives</td><td>14</td><td>Each non-functional requirement met, with its tradeoff</td></tr>
</tbody></table>
<h3>Why the order works</h3>
<p>Each step uses the one before it. An endpoint exists because a requirement needs it. A box exists because an endpoint needs it. A deep dive exists because a non-functional requirement isn't met yet. If you can't say which requirement a box serves, take it out.</p>
<h3>Where people lose points</h3>
<ul><li><b>Vague qualities.</b> "Fast and scalable" says nothing. "Under 200 ms at p99, for 10 million users a day" gives you something to design for.</li>
<li><b>Deep dives too early.</b> Get a simple design that works first. Note the problem ("this row gets hot, I'll come back to it") and go on.</li>
<li><b>Maths without a purpose.</b> Calculate when the answer decides something, such as whether one database is enough.</li>
<li><b>Silence.</b> The interviewer grades what they hear.</li></ul>`,
  say: "I'll start with the requirements, then entities and the API, draw a simple design that covers them, and use the rest of the time for the hard parts. Does that work for you?",
  cards: [
    ["What are the five steps, in order?", "Requirements, core entities, API, high-level design, deep dives."],
    ["Functional or non-functional: “users see new prices within 200 ms”?", "Non-functional. It says how well the system does something. “Users can see live prices” is the functional one."],
    ["What decides what you talk about in the deep dives?", "Your own non-functional requirements. Go through them one by one: where does the simple design break it, what are the options, which one do you take and what does it cost."],
    ["You notice a hot row while drawing the high-level design. What do you do?", "Say it out loud, write it at the side of the board, and finish the simple design first. Come back to it in the deep dives."],
    ["When is a capacity estimate worth the time?", "When the result changes the design: one machine or many, memory or disk, whether to shard. If it changes nothing, skip it and say so."],
  ],
  read: ["delivery", "hurry"], book: [162, 134], words: "framework steps requirements interview time",
},
{
  id: "concepts", g: "base", name: "Core concepts", line: "Scaling, caching, sharding, consistency, and the numbers that tell you when you need them.",
  lab: { k: "estimate", title: "Estimate it in your head" },
  notes: `
<h3>Numbers worth knowing</h3>
<p>All of them are rough. In an interview the power of ten is what counts.</p>
<table><thead><tr><th>Thing</th><th>About</th></tr></thead><tbody>
<tr><td>Seconds in a day</td><td>86,400, so call it 100,000</td></tr>
<tr><td>Read from memory, over the network (Redis)</td><td>under 1 ms</td></tr>
<tr><td>Read from SSD</td><td>0.1 ms</td></tr>
<tr><td>Round trip inside a region</td><td>0.5 to 2 ms</td></tr>
<tr><td>Round trip between continents</td><td>70 to 150 ms</td></tr>
<tr><td>One Redis node</td><td>100,000 operations a second</td></tr>
<tr><td>One good Postgres machine</td><td>several thousand writes and tens of thousands of simple reads a second</td></tr>
</tbody></table>
<h3>The order in which to scale</h3>
<ol><li>Index the query, fix the N+1.</li><li>Cache what is read often and changes rarely.</li><li>Add read replicas. Reads can now be slightly old.</li><li>Move slow work to a queue.</li><li>Shard, when writes or storage outgrow one machine. It costs you joins and transactions across shards.</li></ol>
<h3>Consistency or availability</h3>
<p>When the network between two copies breaks, a system can refuse some requests (consistent) or answer with data that may be old (available). Decide per feature, not per system: a bank balance is refused, a like count is allowed to be old.</p>
<h3>Caching</h3>
<p><b>Cache-aside</b> is the default: look in the cache, on a miss read the database and store it with a TTL. Know what goes wrong: old data after a write (delete the key when you write), many misses at once when a hot key expires (let one request refill it), and a full cache (evict the least recently used).</p>`,
  say: "That's about 1,200 writes a second at peak, which one Postgres machine can take, so I won't shard yet. I'd shard when we pass a few thousand.",
  cards: [
    ["10 million users make 5 requests a day each. How many requests a second?", "50 million / 100,000 = about 500 on average. Say 1,500 to 2,500 at peak."],
    ["What do you try before sharding a database?", "Indexes and better queries, a cache, read replicas, a bigger machine, moving old data away. Sharding is last because joins and transactions across shards get hard."],
    ["What does CAP make you choose, and when?", "Only while the network between copies is broken: refuse requests to stay consistent, or answer with possibly old data to stay available."],
    ["A hot cache key expires and 5,000 requests hit the database at once. What do you do?", "Let one request refill it while the others wait or get the old value. Also spread expiry times with a random part, or refresh before the key expires."],
    ["Why is p99 more useful than the average?", "The average hides the slow requests. p99 says that 1 in 100 is slower than this, and a user who makes 100 requests meets it."],
  ],
  read: ["concepts", "hurry"], book: [134, 22, 248, 246, 301, 358, 429, 59], words: "scaling caching sharding cap numbers latency estimate capacity",
},
{
  id: "tech", g: "base", name: "Key technologies", line: "Know one tool of each kind well, and the reason you'd pick it.",
  lab: { k: "sort", title: "Which one would you take?", set: "tech" },
  notes: `
<h3>One of each kind</h3>
<table><thead><tr><th>You need</th><th>Take</th><th>Because</th></tr></thead><tbody>
<tr><td>Data with relations and transactions</td><td>Postgres</td><td>Constraints, joins and real transactions. The default</td></tr>
<tr><td>Huge write volume, known queries</td><td>Cassandra, DynamoDB</td><td>Partitioned by design. You model for the query</td></tr>
<tr><td>Flexible documents read as a whole</td><td>MongoDB</td><td>One document holds what one screen needs</td></tr>
<tr><td>Speed, counters, locks with a TTL, rankings</td><td>Redis</td><td>In memory, one command at a time, rich types</td></tr>
<tr><td>A stream many consumers read, replay</td><td>Kafka</td><td>Keeps an ordered log per partition</td></tr>
<tr><td>Jobs that one worker should do</td><td>SQS, RabbitMQ, BullMQ</td><td>Acknowledge, retry, dead letters</td></tr>
<tr><td>Images, video, backups</td><td>S3 and a CDN</td><td>Cheap and durable. The browser uploads directly with a presigned URL</td></tr>
<tr><td>Search by words</td><td>Elasticsearch</td><td>Inverted index. Fed from your main database, never the only copy</td></tr>
<tr><td>Push to the client</td><td>SSE or WebSocket</td><td>SSE for server to client only, WebSocket for both ways</td></tr>
</tbody></table>
<h3>How to name a technology</h3>
<p>Say the need first, the tool second, and what it costs third. "I need a counter that many servers share, so Redis. If it fails I lose the counts, and that's fine for a limiter."</p>
<p>Don't defend SQL against NoSQL in general. Say which feature you use: a unique constraint, a transaction, partitioning.</p>`,
  say: "I'll take Postgres, because creating an order and reserving the money has to be one transaction. Nothing here needs more writes than one primary can do.",
  cards: [
    ["Kafka or a job queue such as SQS: what's the difference?", "Kafka keeps a log. Consumers track their own position, many groups can read the same event, and you can replay. A job queue gives each message to one worker and deletes it after the acknowledgement."],
    ["SSE or WebSocket for live prices?", "SSE. Prices go only from server to client, it's plain HTTP and the browser reconnects by itself. WebSocket when the client also sends a lot, as in an editor or a game."],
    ["Why shouldn't Elasticsearch be your main database?", "It has no transactions across documents, new data shows up in search after a delay, and it's costly to keep right. Write to your database and copy changes to the index."],
    ["How does a 2 GB video get to S3 without going through your server?", "The server checks the user and gives out a presigned URL. The browser uploads to S3 directly, in parts, and tells the server when it's done."],
  ],
  read: ["tech", "concepts"], book: [417, 419, 69, 97, 83, 106, 425, 312], words: "postgres dynamodb cassandra kafka elasticsearch s3 websocket sse",
},
{
  id: "primary", g: "db", name: "Primary keys", line: "One value that names one row for ever. Its order decides how fast you can insert.",
  lab: { k: "pages", title: "Watch inserts land in the index" },
  notes: `
<h3>What it does</h3>
<p>A primary key is unique and never null, and the database builds an index on it. In MySQL (InnoDB) the rows themselves are stored in primary key order. In Postgres they aren't, but the index still is.</p>
<h3>Which kind</h3>
<table><thead><tr><th>Key</th><th>Good</th><th>Bad</th></tr></thead><tbody>
<tr><td>Auto-increment</td><td>Small, always lands at the end</td><td>One place hands out numbers. Outsiders can guess the next one and count your orders</td></tr>
<tr><td>UUID v4 (random)</td><td>Any machine can make one</td><td>16 bytes, and lands in a random page of the index</td></tr>
<tr><td>UUID v7, ULID, Snowflake</td><td>Any machine can make one, and it starts with the time, so it lands near the end</td><td>Shows when the row was made</td></tr>
<tr><td>A real-world value (email)</td><td>No extra column</td><td>It changes, and then every foreign key has to change</td></tr>
</tbody></table>
<h3>Rule of thumb</h3>
<p>Make up a key with no meaning, and put a <b>unique index</b> on the real-world value. Use a time-ordered id when several machines create rows.</p>`,
  say: "The id is a UUIDv7, so any server can create it and inserts still go to the end of the index. The email gets its own unique index.",
  cards: [
    ["Why are random UUIDs slow to insert into a big table?", "Each one belongs in a random page of the index. Pages have to be read from disk, and full pages split. Ids that grow with time always go to the last page, which is in memory."],
    ["Why not use the email as the primary key?", "People change it. Then every table that points at the user has to change. Use an id without meaning and a unique index on the email."],
    ["What does an auto-increment id tell a stranger?", "How many rows you have, and what the next id is. If you forget one permission check, they can walk through all of them."],
    ["How does a Snowflake id stay unique without asking a central server?", "It holds a timestamp, a machine number and a counter for that millisecond. Two machines have different numbers, and one machine counts up."],
  ],
  read: ["concepts"], book: [226, 214, 240], words: "uuid ulid snowflake auto increment id btree",
},
{
  id: "foreign", g: "db", name: "Foreign keys", line: "The database refuses a row that points at nothing.",
  lab: { k: "parent", title: "Delete the customer" },
  notes: `
<h3>What it does</h3>
<p><code>orders.customer_id REFERENCES customers(id)</code> means that an order for a customer who doesn't exist can't be saved, by any code, ever. What happens when the customer is deleted is your choice:</p>
<ul><li><b>RESTRICT</b> (or the default, NO ACTION): refuse while orders exist. Right for money.</li>
<li><b>CASCADE</b>: delete the orders, too. Right for parts of a whole, such as the items of a cart.</li>
<li><b>SET NULL</b>: keep the orders and forget the customer. Right for "assigned to".</li></ul>
<h3>What it costs</h3>
<ul><li>Every insert checks the parent row, and takes a light lock on it.</li>
<li>Postgres doesn't index the child column for you. Without that index, each delete of a parent reads the whole child table.</li>
<li>It works inside one database only. When tables live on different shards or in different services, your code has to keep them in line, often with events and a job that looks for strays.</li></ul>
<h3>One-to-many and many-to-many</h3>
<p>One customer, many orders: the key goes on the many side. Students and courses: a third table with both keys, <code>enrolment(student_id, course_id)</code>, and the pair as its primary key.</p>`,
  say: "Orders point at customers with a foreign key and RESTRICT, since I never want to lose an order. If we shard by customer later, both tables get the same shard key, so the constraint still holds inside a shard.",
  cards: [
    ["On which side does the foreign key of a one-to-many go?", "On the many side: each order has a customer_id. A column can hold one value, so the customer can't hold a list of orders."],
    ["CASCADE, RESTRICT or SET NULL for payments of a deleted user?", "RESTRICT. You have to keep payments. Mark the user as deleted and remove the personal data instead."],
    ["Why add an index on a foreign key column?", "To find all children of a parent, which joins and deletes need. Postgres doesn't create it by itself; MySQL does."],
    ["Why do very large systems sometimes give up foreign keys?", "They can't reach across shards or services, and the check costs a little on each write. The price is that your code has to prevent and find rows that point at nothing."],
  ],
  read: ["concepts"], book: [151, 214, 202], words: "references cascade restrict join relation",
},
{
  id: "composite", g: "db", name: "Composite keys", line: "Two or more columns as one key. The order of the columns decides which queries are fast.",
  lab: { k: "index", title: "Which rows does the query read?" },
  notes: `
<h3>Two uses</h3>
<ul><li><b>Uniqueness of a pair.</b> <code>PRIMARY KEY (student_id, course_id)</code>: a student can't join the same course twice.</li>
<li><b>Fast lookups.</b> An index on <code>(user_id, created_at)</code> is sorted by user, and by time within each user, like a phone book by last name and then first name.</li></ul>
<h3>The leftmost rule</h3>
<table><thead><tr><th>Query on (user_id, created_at)</th><th>Uses the index?</th></tr></thead><tbody>
<tr><td><code>user_id = 7</code></td><td>Yes, one block of rows</td></tr>
<tr><td><code>user_id = 7 ORDER BY created_at DESC LIMIT 20</code></td><td>Yes, and no sorting is needed</td></tr>
<tr><td><code>user_id = 7 AND created_at &gt; …</code></td><td>Yes, a part of the block</td></tr>
<tr><td><code>created_at &gt; …</code></td><td>Hardly. The rows are spread over all users</td></tr>
</tbody></table>
<h3>Order of the columns</h3>
<p>First the columns you compare with <code>=</code>, then the one you sort by or take a range of. After a range, later columns no longer narrow the search.</p>
<h3>In DynamoDB and Cassandra</h3>
<p>The first part is the <b>partition key</b> and picks the machine. The second is the <b>sort key</b> and orders the rows there. Same idea, but there you can't query without the first part at all.</p>`,
  say: "The main query is the latest orders of one user, so the index is (user_id, created_at). Equality first, then the column we sort by.",
  cards: [
    ["Index on (a, b). Does WHERE b = 5 use it well?", "No. The index is sorted by a first, so rows with b = 5 are spread all over it. You need an index that starts with b."],
    ["WHERE status = 'open' AND created_at > yesterday: which column first?", "status. It's compared with =, so all open rows are together, sorted by time. The range on created_at then takes one piece."],
    ["How do you stop a user from liking a post twice?", "A unique key on (user_id, post_id). The second insert fails, even if two requests arrive together."],
    ["What is a covering index?", "One that holds every column the query asks for, so the database answers from the index and never opens the table."],
  ],
  read: ["concepts", "mongo-unique"], book: [226, 46, 240, 202], words: "compound index leftmost prefix covering sort key",
},
{
  id: "partition", g: "db", name: "Partition keys", line: "The value that picks the machine. A bad one sends everything to the same place.",
  lab: { k: "shards", title: "Spread the load over eight machines" },
  notes: `
<h3>What makes a good one</h3>
<ol><li><b>Many different values</b>, so there's enough to spread. Country has few, user id has many.</li>
<li><b>Even traffic.</b> Many values don't help if one of them gets half the requests.</li>
<li><b>It's in your main query.</b> If not, each read has to ask every machine and wait for the slowest.</li></ol>
<h3>Hot partitions</h3>
<p>Today's date as the key puts every write of the day on one machine. A celebrity's id does the same for one user. Ways out:</p>
<ul><li>Add a second part to the key: <code>(channel_id, week)</code>.</li>
<li>Add a random suffix to the hot keys only: <code>celebrity#0</code> to <code>celebrity#9</code>. Writes spread over ten, and reads ask ten and merge.</li>
<li>Put a cache in front, if the heat is reading.</li></ul>
<h3>Consistent hashing</h3>
<p>With <code>hash(key) % N</code>, going from 8 to 9 machines moves almost every key. With consistent hashing the machines sit on a ring, and a new one takes over only its neighbours' share: about 1/9.</p>`,
  say: "I partition messages by channel_id, because we always read one channel. A huge channel would get hot, so I add a time bucket to the key.",
  cards: [
    ["What are the three signs of a good partition key?", "Many different values, traffic spread evenly over them, and it appears in your most common query."],
    ["Why is the date a bad partition key for new events?", "All writes of today go to one partition while the others do nothing. Put something with many values first and keep the date as the sort key."],
    ["One customer makes 40% of all writes. What do you do?", "Split only that key: add a suffix from 0 to 9 and write to a random one. Reads for that customer ask all ten and merge. Or give that customer their own partition."],
    ["What does consistent hashing save you?", "Moving data. When a machine comes or goes, only about 1/N of the keys move, not nearly all of them."],
    ["What is scatter-gather, and why avoid it?", "A query without the partition key asks every partition and waits for the slowest. The more machines you add, the more likely one of them is slow."],
  ],
  read: ["concepts", "tech"], book: [59, 134, 46, 22], words: "sharding hot partition consistent hashing celebrity scatter gather",
},
{
  id: "redis", g: "tools", name: "Redis", line: "Data structures in memory, one command at a time. That second part is why it's good at counting and locking.",
  lab: { k: "redis", title: "Do it with real commands" },
  notes: `
<h3>Type by type</h3>
<table><thead><tr><th>Type</th><th>Commands</th><th>Good for</th></tr></thead><tbody>
<tr><td>String</td><td><code>SET key v EX 60</code>, <code>INCR</code></td><td>Cache, counters, locks</td></tr>
<tr><td>Hash</td><td><code>HSET</code>, <code>HINCRBY</code></td><td>One object with fields, a token bucket</td></tr>
<tr><td>Sorted set</td><td><code>ZADD</code>, <code>ZINCRBY</code>, <code>ZREVRANGE</code></td><td>Rankings, sliding windows, delayed jobs</td></tr>
<tr><td>Set</td><td><code>SADD</code>, <code>SISMEMBER</code></td><td>Seen before?</td></tr>
<tr><td>Stream</td><td><code>XADD</code>, <code>XREADGROUP</code></td><td>A small queue with acknowledgements</td></tr>
<tr><td>Pub/Sub</td><td><code>PUBLISH</code></td><td>Live updates. Whoever isn't listening misses them</td></tr>
</tbody></table>
<h3>Atomic</h3>
<p>Commands run one after the other, so <code>INCR</code> can't lose a count. But a <code>GET</code> and then a <code>SET</code> are two commands, and another client can come in between. When you need read, decide, write, put it in a <b>Lua script</b>: Redis runs it without interruption.</p>
<h3>What it isn't</h3>
<ul><li><b>Not your only copy.</b> Snapshots lose the last minutes, the append-only file up to about a second, and replicas lag. After a failover the newest writes can be gone.</li>
<li><b>Not endless.</b> It holds what fits in memory. Set a TTL and an eviction policy.</li>
<li><b>One hot key is one node.</b> A cluster spreads keys, not the load on one key.</li></ul>`,
  say: "Redis runs commands one at a time, so INCR is atomic without a lock. For check-then-write I use a Lua script, since two commands could be interleaved.",
  cards: [
    ["Why can't two INCR commands lose a count?", "Redis runs one command at a time. INCR reads, adds and writes as a single step, so nothing can happen in between."],
    ["How do you take a lock in Redis, in one command?", "SET lock:42 my-token NX EX 30. NX sets it only if it's free, EX makes it expire if you crash. Release it with a script that deletes it only if the value is still my-token."],
    ["Which type for a leaderboard, and which commands?", "A sorted set. ZINCRBY board 10 ana adds points, ZREVRANGE board 0 9 WITHSCORES gives the top ten."],
    ["Redis dies and a replica takes over. What can you lose?", "The writes that weren't copied yet, because replication is asynchronous. A lock taken in the last moment can be lost, so two clients may hold it."],
    ["When do you need a Lua script?", "When you read, decide in between, and write: a token bucket, or releasing a lock only if it's yours. The script runs without interruption."],
  ],
  read: ["redis", "kleppmann", "bullmq-rate"], book: [318, 97, 83, 246], words: "incr lua sorted set lock ttl cache",
},
{
  id: "mongodb", g: "tools", name: "MongoDB", line: "Documents instead of rows. Changes to one document are atomic, so put together what changes together.",
  lab: { k: "mongo", title: "Do it in the shell" },
  notes: `
<h3>Embed or reference</h3>
<ul><li><b>Embed</b> what is read with the parent, belongs only to it, and stays small: the lines of an order, an address.</li>
<li><b>Reference</b> what grows without end or is shared: the comments of a popular post, the products in an order. A document can have at most 16 MB.</li></ul>
<h3>Atomic by document</h3>
<p>An update to one document happens completely or not at all. So a check can live in the filter:</p>
<pre>db.jobs.findOneAndUpdate(
  { status: "waiting" },
  { $set: { status: "active", worker: "w1" } }
)</pre>
<p>Two workers can't get the same job: the second one finds a document that no longer matches. Transactions over several documents exist, but if you need them all the time, your documents are cut wrong, or you want Postgres.</p>
<h3>Unique indexes</h3>
<p><code>createIndex({ email: 1 }, { unique: true })</code>. The second insert gets error <b>E11000</b>, and catching it is how you handle duplicates. Checking with <code>findOne</code> first doesn't help, because two requests can both find nothing. A missing field counts as null, so only one document may lack it, unless you make the index partial. On a sharded collection a unique index has to start with the shard key.</p>
<h3>Copies</h3>
<p>A replica set has one primary for writes. <code>w: "majority"</code> waits until most members have the write, so it survives a failover. Reads from secondaries can be old.</p>`,
  say: "I claim a job with findOneAndUpdate and the status in the filter. The check and the change are one atomic step on one document, so I don't need a lock.",
  cards: [
    ["When do you embed, and when do you reference?", "Embed what is read together, belongs to one parent and stays small. Reference what grows without end or is shared by many."],
    ["Two sign-ups with the same email arrive together. What makes sure only one wins?", "A unique index on email. One insert succeeds, the other gets E11000, which you turn into “already registered”. A findOne before the insert can't guarantee it."],
    ["How does a worker claim a job without a lock?", "findOneAndUpdate with status “waiting” in the filter and “active” in the update. It's atomic per document, so only one worker gets it."],
    ["What does w: \"majority\" give you?", "The write is confirmed after most members of the replica set have it. If the primary dies, the new one has it, too."],
  ],
  read: ["mongo-unique"], book: [220, 417, 83], words: "document embed reference e11000 findOneAndUpdate replica set",
},
{
  id: "queues", g: "tools", name: "Message queues", line: "Take the work now, do it later. Every message may come twice, so plan for that.",
  lab: { k: "queue", title: "Crash the worker" },
  notes: `
<h3>When to add one</h3>
<ul><li>The user doesn't have to wait for it: emails, thumbnails, reports.</li><li>Traffic comes in peaks and the workers can catch up later.</li><li>The other side may be down, and you want to try again.</li></ul>
<p>Don't add one when the user needs the answer in the same request.</p>
<h3>At least once</h3>
<p>A worker takes a message, does the work, then acknowledges it. If it dies before that, the queue gives the message to someone else after a timeout. If it died after the work but before the acknowledgement, the work happens twice. So you make the work <b>idempotent</b>: the second time changes nothing. Usual ways are a unique index on the message id, or writing a result ("status is paid") and not a change ("add 10").</p>
<h3>Stalled jobs</h3>
<p>BullMQ gives a worker a lock on the job that it keeps renewing. If the worker's event loop is blocked by heavy computing, it can't renew, the job counts as <b>stalled</b> and another worker starts it, while the first one is still busy.</p>
<h3>The rest of the vocabulary</h3>
<ul><li><b>Dead letter queue:</b> where a message goes after, say, 3 failed tries, so it doesn't block the others.</li>
<li><b>Backoff with jitter:</b> wait 1, 2, 4 seconds plus a random part, so that not everyone retries together.</li>
<li><b>Back pressure:</b> when the queue keeps growing, add workers, slow the senders, or refuse. Watch the age of the oldest message.</li>
<li><b>Order:</b> Kafka keeps it inside a partition. Use the thing that needs order, such as the order id, as the key.</li></ul>`,
  say: "The queue delivers at least once, so the worker stores the event id under a unique index in the same transaction as the work. A second delivery then does nothing.",
  cards: [
    ["Why can a message be processed twice even if your code has no bug?", "The worker can do the work and die before the acknowledgement. The queue can't tell this from not having done it, so it delivers again."],
    ["What does idempotent mean, and how do you get it?", "Doing it twice has the same result as once. Store the message id under a unique index together with the work, or write final values, not changes."],
    ["What is a stalled job in BullMQ?", "A job whose worker stopped renewing its lock, often because heavy computing blocked the event loop. It goes back to waiting and may run a second time."],
    ["How do you keep the events of one order in order in Kafka?", "Use the order id as the message key. The same key always goes to the same partition, and a partition is read in order by one consumer of the group."],
    ["What do you watch to know that a queue is healthy?", "The age of the oldest message, more than the length. Also how many end in the dead letter queue."],
  ],
  read: ["bullmq-stalled", "bullmq-rate"], book: [206, 310, 419, 330, 69, 351], words: "kafka rabbitmq sqs bullmq dead letter idempotent retry backoff stalled",
},
{
  id: "contention", g: "base", name: "Dealing with contention", line: "Two people want the last ticket. Make the check and the change one step.",
  lab: { k: "race", title: "Sell the last ticket twice", set: "ticket" },
  notes: `
<h3>From simple to heavy</h3>
<p>Go down this list and stop at the first one that is enough.</p>
<ol>
<li><b>One conditional statement.</b> <code>UPDATE tickets SET owner = 'ana' WHERE id = 1 AND owner IS NULL</code>, then look at the number of changed rows. 0 means that somebody was faster.</li>
<li><b>A row lock</b> (pessimistic). <code>SELECT … FOR UPDATE</code> inside a transaction: others wait. Good when conflicts are common and the work in between is short. Never call another service while you hold it.</li>
<li><b>A version number</b> (optimistic). Read version 7, write <code>WHERE version = 7</code>, start again if nothing changed. Good when conflicts are rare. With many conflicts everyone keeps starting again.</li>
<li><b>A distributed lock with a TTL.</b> For things that take minutes, such as holding a seat while the user pays. The database still has to refuse a second sale, because the lock can expire.</li>
<li><b>A queue per item.</b> All bids for one auction go through one worker, one after the other. Order is certain, and the price is waiting.</li>
</ol>
<h3>Several rows, several databases</h3>
<ul><li>Two locks taken in different order can wait for each other for ever: a <b>deadlock</b>. Always lock in the same order, for example by id.</li>
<li>Across services there's no shared transaction. Use a <b>saga</b>: reserve the seat, charge the card, and if the charge fails, release the seat.</li></ul>`,
  say: "First I try to keep it in one conditional update, since the row is the thing people fight over. While the user pays, the seat has a hold that expires after ten minutes, and the final sale still checks the row.",
  cards: [
    ["Two buyers, one ticket. What's the simplest correct solution in SQL?", "One conditional update: UPDATE … SET owner = ? WHERE id = ? AND owner IS NULL. Check the number of changed rows: 1 means it's yours, 0 means it's gone."],
    ["Optimistic or pessimistic: how do you decide?", "By how often people collide. Rarely: optimistic, no locks and now and then a retry. Often: pessimistic, because waiting is cheaper than starting over again and again."],
    ["How does a deadlock happen, and how do you avoid it?", "A holds row 1 and wants row 2, B holds row 2 and wants row 1. Always take locks in the same order, keep transactions short, and be ready to retry."],
    ["Why hold a seat with a TTL and not with a database transaction?", "The user needs minutes to pay. An open transaction would block the row and a connection that long, and stay open if the user leaves. A hold expires by itself."],
    ["What is a saga?", "A chain of local transactions over several services, each with a step that undoes it. If the payment fails, the seat is released."],
  ],
  read: ["contention", "kleppmann"], book: [63, 280], words: "pessimistic optimistic lock transaction deadlock saga for update version ticket",
},
{
  id: "races", g: "dist", name: "Race conditions", line: "Read, decide, write: between any two of them someone else can act.",
  lab: { k: "race", title: "Count two votes, keep only one", set: "count" },
  notes: `
<h3>The three classics</h3>
<table><thead><tr><th>What happens</th><th>Example</th><th>Way out</th></tr></thead><tbody>
<tr><td>Lost update</td><td>Both read 5, both write 6</td><td>Atomic operation: <code>INCR</code>, <code>SET n = n + 1</code>, <code>$inc</code></td></tr>
<tr><td>Check, then act</td><td>Both see "name is free", both insert</td><td>Unique index, and catch the error</td></tr>
<tr><td>Done twice</td><td>The client times out and sends the payment again</td><td>An idempotency key under a unique index</td></tr>
</tbody></table>
<h3>Deduplication</h3>
<p>Give each logical action an id that stays the same over retries. The <b>client</b> creates it before the first try. The server saves it under a unique index in the same transaction as the work. On a second request it returns the saved answer.</p>
<pre>BEGIN;
INSERT INTO processed(event_id) VALUES ('ev_91')
  ON CONFLICT DO NOTHING;     -- 0 rows: seen before, stop here
UPDATE accounts SET balance = balance + 10 WHERE id = 7;
COMMIT;</pre>
<p>If the two writes aren't in one transaction, a crash between them loses the work or does it twice.</p>
<h3>A test in your code isn't enough</h3>
<p>With several servers a lock in memory protects only one of them. The decision has to be made where the data is: in the database or in Redis.</p>`,
  say: "The check and the write have to be one atomic step where the data lives. Here a unique index does it: I insert, and treat the duplicate error as “already done”.",
  cards: [
    ["Two servers read 5 and both write 6. What is it called, and what fixes it?", "A lost update. Let the database add: UPDATE … SET n = n + 1, INCR in Redis, $inc in MongoDB."],
    ["Why doesn't “SELECT first, then INSERT” prevent duplicates?", "Two requests can both select before either inserts, and both find nothing. Only a unique index is checked at the moment of the insert."],
    ["Who creates an idempotency key, and when?", "The client, before the first try. All retries of the same action send the same key. If the server made it, a retry would get a new one."],
    ["You save “event processed” and the work in two separate transactions. What can go wrong?", "A crash in between. Marked first: the work is lost. Work first: it's done twice after a retry. Put both in one transaction."],
  ],
  read: ["mongo-unique", "contention"], book: [280, 355, 191], words: "atomic unique index deduplication idempotency lost update check then act",
},
{
  id: "ratelimit", g: "dist", name: "Rate limiting", line: "Let a client do so much and no more, and tell it when to come back.",
  lab: { k: "bucket", title: "Send too many requests" },
  notes: `
<h3>Four algorithms</h3>
<table><thead><tr><th>Algorithm</th><th>Keeps per client</th><th>Good to know</th></tr></thead><tbody>
<tr><td>Token bucket</td><td>Tokens and the last time</td><td>Allows short bursts. The usual choice</td></tr>
<tr><td>Fixed window</td><td>One counter</td><td>Simplest. Twice the limit can pass around the edge of a window</td></tr>
<tr><td>Sliding log</td><td>The time of every request</td><td>Exact, but takes memory</td></tr>
<tr><td>Sliding counter</td><td>Two counters</td><td>Weighs the last window. Nearly exact and small</td></tr>
</tbody></table>
<h3>Token bucket in Redis</h3>
<p>Reading the tokens and writing them back are two steps, so it's one Lua script:</p>
<pre>local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap, rate = tonumber(ARGV[1]), tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) * rate)
local ok = tokens >= 1
if ok then tokens = tokens - 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('EXPIRE', KEYS[1], math.ceil(cap / rate) * 2)
return ok and 1 or 0</pre>
<p>Nothing runs in the background. The tokens that came in since the last request are worked out when the next one arrives.</p>
<h3>The answer to the client</h3>
<p><code>429 Too Many Requests</code> with <code>Retry-After: 12</code>, and headers for the limit and what's left. A good client waits with backoff and jitter.</p>
<h3>If Redis is down</h3>
<p><b>Fail open</b> lets everyone through: the API lives on, unprotected. <b>Fail closed</b> refuses: safe, but now the limiter took your API down. For a public API people usually fail open and keep a rough limit in each server's memory. For login tries, fail closed.</p>`,
  say: "Token bucket in Redis, as a Lua script, so reading and writing the tokens is one step. If Redis is down I fail open, with a rough limit in each gateway's memory.",
  cards: [
    ["How does a token bucket work, and what are its two settings?", "A bucket holds up to capacity tokens and fills at a fixed rate. Each request takes one, and with none left it's refused. Capacity is the size of a burst, the rate is the long-term average."],
    ["What is wrong with a fixed window?", "The edge. With 100 a minute, a client can send 100 at 0:59 and 100 at 1:00: 200 requests in about a second."],
    ["Why a Lua script and not GET and then SET?", "Two gateways could both read 1 token left and both let a request through. Redis runs the script without interruption."],
    ["Which status code and which header?", "429 Too Many Requests, with Retry-After saying in how many seconds to try again."],
    ["The limiter's Redis is down. Fail open or closed?", "Open for a normal API: losing the limit for a moment is better than losing the API. Closed where the limit is protection, such as login tries. Say which one you take, and why."],
  ],
  read: ["stripe", "p-ratelimiter", "bullmq-rate"], book: [59, 134, 65, 262], words: "token bucket 429 lua redis fixed window sliding burst retry-after",
},
{
  id: "leader", g: "dist", name: "Leader election", line: "Many machines, one job that only one of them may do. The leader holds a lease that runs out.",
  lab: { k: "lease", title: "Kill the leader", set: "failover" },
  notes: `
<h3>Why a lease</h3>
<p>A lock without an end stays locked if its owner dies. A <b>lease</b> is a lock with a time limit. The leader renews it while it's healthy. When it stops, the lease runs out and somebody else takes it.</p>
<pre>SET leader node-a NX PX 10000      -- take it, if it's free
-- every 3 s, as a script: extend only if it's still mine
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], 10000)
end</pre>
<h3>Choosing the times</h3>
<ul><li><b>Short lease:</b> a new leader comes quickly, but one slow moment costs a healthy leader its job.</li>
<li><b>Long lease:</b> calm, but after a crash nobody leads until it runs out.</li>
<li>Renew at about a third of the lease, so that two renewals may fail.</li></ul>
<h3>Where to keep it</h3>
<table><thead><tr><th>Store</th><th>Good to know</th></tr></thead><tbody>
<tr><td>etcd, ZooKeeper, Consul</td><td>Made for this. Most of the members have to agree, and you get a number that only grows</td></tr>
<tr><td>DynamoDB, Postgres</td><td>A row with owner and expiry, changed with a condition. Fine if you have it already</td></tr>
<tr><td>Redis</td><td>Simple, but a failover can lose the lease. Fine if two leaders for a moment do no harm</td></tr>
</tbody></table>
<h3>Do you need a leader?</h3>
<p>Often not. If the work is idempotent, or each worker has its own part of the keys, no one has to lead. A leader is one place that can be slow, wrong or gone.</p>`,
  say: "One scheduler leads, with a 10-second lease in etcd that it renews every 3 seconds. After a crash there's no leader for up to 10 seconds, which is fine for this job.",
  cards: [
    ["What's the difference between a lock and a lease?", "A lease ends by itself after a time. If the owner crashes, others can go on without anyone having to clean up."],
    ["The lease is 10 seconds. How often do you renew, and why?", "About every 3 seconds, a third of it. Two renewals in a row can then fail before you lose the lease."],
    ["How long can you be without a leader after a crash?", "At most about the length of the lease, plus the time until the next one tries to take it."],
    ["Why must renewing check that the lease is still yours?", "You may have been paused while it ran out, and someone else has it. Extending it blindly would extend or steal theirs."],
    ["How do you avoid needing a leader?", "Make the work idempotent so that two workers do no harm, or split it so that each worker owns its own keys."],
  ],
  read: ["aws", "kleppmann"], book: [163, 59], words: "lease ttl lock etcd zookeeper raft failover renew heartbeat",
},
{
  id: "splitbrain", g: "dist", name: "Split-brain", line: "The old leader wakes up and doesn't know it was replaced. Now there are two.",
  lab: { k: "lease", title: "Pause the leader, then wake it", set: "fence" },
  notes: `
<h3>How you get two leaders</h3>
<ul><li>The leader is <b>paused</b>: garbage collection, a moved virtual machine, a busy CPU. Its lease runs out while it sleeps, and it goes on where it stopped.</li>
<li>The <b>network breaks</b>. It works on, but its renewals don't arrive.</li>
<li>The <b>clock</b> jumps, and it thinks it has time left.</li></ul>
<p>Checking the lease just before each write doesn't solve it. The pause can come between the check and the write.</p>
<h3>Fencing tokens</h3>
<p>With each lease comes a number that only grows: 33, then 34. Every write carries it. The <b>storage</b> remembers the highest number it has seen, and refuses anything lower. The old leader wakes up, writes with 33, and is turned away.</p>
<pre>UPDATE state SET value = $1, token = $2
WHERE id = 1 AND token &lt;= $2;     -- 0 rows: you're not the leader any more</pre>
<p>The point is who decides: not the leader, which can be wrong about itself, but the place where the data is.</p>
<h3>Redlock</h3>
<p>Redlock takes the lock on most of five separate Redis nodes, so that one may fail. It still gives you no growing number, so a paused owner can do harm. Fine if two workers at once only waste work. Not enough if they would break data.</p>
<h3>Majority</h3>
<p>For the store itself, a leader needs the votes of more than half: 2 of 3, or 3 of 5. Two halves of a broken network can't both have a majority. That's why clusters have an odd number of members, and why the smaller side stops accepting writes.</p>
<h3>Is it worth it?</h3>
<p>Kleppmann's question is why you need the lock. For <b>efficiency</b> (don't send the same report twice), a simple Redis lock is fine. For <b>correctness</b> (don't corrupt the file), you need fencing.</p>`,
  say: "A lease alone can't stop a paused leader that wakes up. So each lease comes with a growing number, and the database refuses writes with an older one.",
  cards: [
    ["How can there be two leaders although the lease works as it should?", "The first is paused, by garbage collection for example. Its lease runs out, a second takes over, then the first wakes up and goes on, without knowing."],
    ["What is a fencing token?", "A number that grows with each new lease. Writes carry it, and the storage refuses any that is lower than the highest it has seen."],
    ["Why isn't it enough to check the lease right before writing?", "The pause can come after the check and before the write arrives. Only the storage sees the true order."],
    ["Why do consensus clusters have 3 or 5 members and not 4?", "You need more than half. With 4 you need 3, so you can lose one, the same as with 3 members. The fourth costs money and adds nothing."],
    ["When is a simple Redis lock good enough?", "When it only saves double work. If two holders at once would damage data, you need fencing or a database constraint."],
  ],
  read: ["kleppmann", "aws"], book: [163, 59], words: "fencing token two leaders gc pause quorum majority partition",
},
{
  id: "starvation", g: "dist", name: "Starvation", line: "The average is fine, and still somebody waits for ever. Look at p95 and p99.",
  lab: { k: "match", title: "Match players without leaving anyone behind" },
  notes: `
<h3>Where it comes from</h3>
<ul><li><b>Strict priority:</b> as long as important jobs come in, the others never run.</li>
<li><b>One big customer</b> fills the queue, and everyone else stands behind them.</li>
<li><b>Picky matching:</b> a 2,700-rated player waits for another 2,700-rated one, who isn't there.</li>
<li><b>Optimistic retries:</b> a slow transaction loses against fast ones, again and again.</li></ul>
<h3>Ways out</h3>
<table><thead><tr><th>Idea</th><th>How</th></tr></thead><tbody>
<tr><td>Aging</td><td>The longer something waits, the higher its priority</td></tr>
<tr><td>Wider range over time</td><td>Look within ±50 rating first, then ±100, then ±200</td></tr>
<tr><td>A queue per customer</td><td>Take from each in turn (round robin), or by weight</td></tr>
<tr><td>Reserved share</td><td>20% of the workers only do low-priority jobs</td></tr>
<tr><td>A longest wait</td><td>After 60 seconds, take anyone</td></tr>
</tbody></table>
<h3>How you see it</h3>
<p>The average hides it: 99 people waiting 1 second and one waiting 5 minutes makes an average of 4 seconds. Sort all waits. <b>p50</b> is the one in the middle, <b>p95</b> is what 5 in 100 exceed, <b>p99</b> what 1 in 100 exceeds. Measure per group as well: the p99 of new customers, of high ratings, of each region.</p>
<p>Every fix trades something. A wider range means shorter waits and less even games.</p>`,
  say: "I'd look at p99 of the waiting time, by rating group. The range starts narrow and widens every few seconds, so quality goes down a little and nobody waits for ever.",
  cards: [
    ["What is starvation?", "Some work never gets its turn, or only after very long, because other work always goes first. The system as a whole looks healthy."],
    ["p95 is 4 seconds. What does that mean?", "95 of 100 waited 4 seconds or less, and 5 of 100 waited longer."],
    ["One customer sends 100,000 jobs and the others wait behind them. What do you change?", "Give each customer their own queue and take from them in turn, or limit how many jobs one customer may have running."],
    ["How do you match players quickly and still fairly?", "Start with a narrow rating range and widen it the longer someone waits. Most get an even game at once, and rare ratings still get one."],
    ["What is aging?", "Raising the priority of a job the longer it waits, so that even the least important one is first at some point."],
  ],
  read: ["chess"], book: [358, 429], words: "fairness p99 p95 matching aging priority round robin tail latency",
},
];
export const topic = id => TOPICS.find(t => t.id === id);
