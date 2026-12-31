/* The basics: eleven lessons for somebody who starts from zero. The same shape as in topics.js. notesFirst: read before you try. more: a second thing to try, after the notes. */
export const BASICS = [
{
  id: "web", g: "start", name: "How a page gets to you", line: "What happens between pressing Enter and seeing the page.",
  lab: { k: "stages", title: "Follow the request", set: "web" },
  notes: `
<h3>Client and server</h3>
<p>Two computers talk. The <b>client</b> is the one that asks: your browser or an app on your phone. The <b>server</b> is the one that answers: a computer somewhere else that is always on and waits for questions. Nearly every design in an interview begins with these two boxes and an arrow.</p>
<h3>Finding the server: IP and DNS</h3>
<p>Each computer on the internet has an address made of numbers, the <b>IP address</b>, such as 203.0.113.10. People remember names, so there is a phone book that turns names into numbers. It's called <b>DNS</b>.</p>
<h3>Talking to it: TCP, TLS, HTTP</h3>
<ul><li><b>TCP</b> is the line between the two. It makes sure that everything arrives, and in the right order.</li>
<li><b>TLS</b> locks the line, so nobody in between can read along. That's the S in HTTPS.</li>
<li><b>HTTP</b> is the language they speak: “GET /index.html, please” and “200 OK, here it is”.</li></ul>
<h3>Why it takes time</h3>
<p>Each question and answer is a <b>round trip</b>. In the same region it takes 1 or 2 ms, from Europe to California about 150 ms. A first visit needs several round trips before the first byte of the page arrives. That's why people keep connections open, keep copies close to the user, and remember answers.</p>`,
  say: "The client looks up the address with DNS, opens a secure connection and sends an HTTP request to our servers. Let me draw what happens behind that.",
  cards: [
    ["What is the difference between a client and a server?", "The client asks, the server answers. A browser or an app is a client. The server is always on and waits for requests."],
    ["What does DNS do?", "It turns a name such as example.com into an IP address, the number under which the server can be reached."],
    ["What does the S in HTTPS add?", "Encryption with TLS: nobody in between can read or change what is sent, and the browser checks that it talks to the right server."],
    ["What is a round trip?", "One question to the server and its answer back. Far away it takes 100 ms or more, so fewer round trips make a page faster."],
    ["Why is the second visit faster than the first?", "The address is remembered, the connection may still be open, and pictures and scripts are in the browser's own cache."],
  ],
  read: ["hi-net"], book: [18, 423, 334, 256], words: "dns ip tcp tls https browser client server internet network basics beginner",
},
{
  id: "http", g: "start", name: "HTTP and APIs", line: "How programs ask each other for things, and what the answers mean.",
  notesFirst: true, lab: { k: "http", title: "Talk to an API yourself" },
  notes: `
<h3>What an API is</h3>
<p>A menu. It lists what you can ask a server for, and how. You don't see the kitchen. In an interview you write this menu in the third step, before you draw any boxes.</p>
<h3>A request has four parts</h3>
<table><thead><tr><th>Part</th><th>Example</th><th>Says</th></tr></thead><tbody>
<tr><td>Method</td><td>POST</td><td>What to do</td></tr><tr><td>Path</td><td>/books</td><td>With what</td></tr><tr><td>Headers</td><td>Authorization: …</td><td>Who is asking, and other extras</td></tr><tr><td>Body</td><td>{ "title": "Dune" }</td><td>The data, mostly as JSON</td></tr></tbody></table>
<h3>Five methods</h3>
<table><thead><tr><th>Method</th><th>Does</th><th>Twice is fine?</th></tr></thead><tbody>
<tr><td>GET</td><td>Reads. Never changes anything</td><td>Yes</td></tr><tr><td>POST</td><td>Makes something new</td><td>No, you get two</td></tr><tr><td>PUT</td><td>Replaces the whole thing</td><td>Yes</td></tr><tr><td>PATCH</td><td>Changes a part</td><td>Mostly</td></tr><tr><td>DELETE</td><td>Removes</td><td>Yes</td></tr></tbody></table>
<h3>The answer starts with a number</h3>
<ul><li><b>2xx</b>: it worked. 200 OK, 201 created.</li><li><b>3xx</b>: look over there.</li><li><b>4xx</b>: you made a mistake. 400 wrong data, 401 who are you, 403 not allowed, 404 not there, 429 too often.</li><li><b>5xx</b>: we made a mistake. 500 crash, 503 overloaded.</li></ul>
<h3>REST</h3>
<p>A habit for naming things: the path is a noun in the plural (<code>/books/7</code>), the method is the verb. So <code>DELETE /books/7</code>, and not <code>/deleteBook?id=7</code>.</p>`,
  say: "I'll use a REST API. POST /books creates one and returns 201 with its id, GET /books/{id} reads it.",
  cards: [
    ["What is an API?", "An agreement about what one program may ask another one for, in which form, and what comes back."],
    ["GET, POST, PUT, DELETE: what does each one do?", "GET reads, POST makes something new, PUT replaces, DELETE removes."],
    ["What do 200, 404 and 500 mean?", "200: it worked. 404: this thing doesn't exist. 500: the server made a mistake."],
    ["4xx or 5xx: who has to fix it?", "4xx: the one who asked sent something wrong. 5xx: the server failed, and trying again later may help."],
    ["Why is sending a POST twice a problem?", "It may make two orders. GET, PUT and DELETE have the same result once or twice."],
  ],
  read: ["hi-api"], book: [411, 262, 143, 421], words: "rest json api method status code get post put delete endpoint basics beginner",
},
{
  id: "servers", g: "start", name: "From one server to many", line: "What breaks as more people come, and which box fixes it.",
  lab: { k: "stages", title: "Grow from 1 user to 10 million", set: "grow" },
  notes: `
<h3>Bigger or more</h3>
<p>If one server gets too slow, you have two ways. <b>Vertical scaling</b>: buy a bigger machine. That's easy, but there's a biggest one, and if it breaks, everything is gone. <b>Horizontal scaling</b>: take more machines of the same kind. That goes on for ever, but somebody has to share out the work.</p>
<h3>The load balancer</h3>
<p>It stands in front and gives each request to one of the servers, like the person at the entrance of a restaurant who brings you to a free table. It also notices when a server doesn't answer any more, and sends nobody there.</p>
<h3>Servers that remember nothing</h3>
<p>If server 1 keeps your shopping cart in its own memory, your next request must not go to server 2. So servers keep nothing: carts, logins and files live in a database, a cache or a file storage that all of them share. This is called <b>stateless</b>, and it's what makes adding servers easy.</p>
<h3>The database is next</h3>
<p>Ten servers can do ten times the work, but they all ask the same database. So that becomes the slow part. The next lessons are about this: indexes, caches and copies.</p>
<h3>Don't build the last picture first</h3>
<p>In an interview start with the smallest design that works. Add a box only when you can say what breaks without it.</p>`,
  say: "The servers are stateless behind a load balancer, so I can add more of them. The database is what I'd watch next.",
  cards: [
    ["Vertical or horizontal scaling?", "Vertical: a bigger machine. Horizontal: more machines. The first is simpler, the second has no end and survives a broken machine."],
    ["What does a load balancer do?", "It shares requests out over several servers and leaves out the ones that don't answer."],
    ["What does stateless mean?", "The server remembers nothing between two requests. So any server can take any request."],
    ["You have ten app servers and it's still slow. What do you look at?", "What they all share, most likely the database."],
    ["What is a single point of failure?", "A part that exists only once. If it breaks, everything stops. So have at least two of it."],
  ],
  read: ["concepts"], book: [22, 312, 34], words: "load balancer scaling horizontal vertical stateless grow traffic basics beginner",
},
{
  id: "sql", g: "start", name: "Databases and SQL", line: "Tables, questions, and changes that happen completely or not at all.",
  notesFirst: true, lab: { k: "sql", title: "Ask a little database yourself" },
  notes: `
<h3>Why a database</h3>
<p>A program forgets everything when it stops. A database keeps data safe on disk, finds one row among millions, and lets many people change things at the same time without a mess.</p>
<h3>Tables</h3>
<p>A <b>table</b> is like a sheet: each <b>row</b> is one thing, each <b>column</b> one fact about it. The <b>primary key</b> is the column that tells rows apart, usually <code>id</code>. If an order belongs to a customer, it has the customer's id in a column. That's a <b>foreign key</b>.</p>
<h3>Four things you do</h3>
<ul><li><code>SELECT</code> reads</li><li><code>INSERT</code> adds a row</li><li><code>UPDATE</code> changes rows</li><li><code>DELETE</code> removes rows</li></ul>
<p>A <b>JOIN</b> puts two tables together: each order with the name of its customer.</p>
<h3>Transactions</h3>
<p>Moving 50 € means taking it from one account and adding it to another. If the power fails in between, the money is gone. A <b>transaction</b> puts both into one parcel: all of it happens, or nothing.</p>
<h3>SQL or NoSQL</h3>
<table><thead><tr><th></th><th>SQL (Postgres, MySQL)</th><th>NoSQL (MongoDB, DynamoDB, Redis)</th></tr></thead><tbody>
<tr><td>Data</td><td>Tables with fixed columns</td><td>Documents, or values under a key</td></tr><tr><td>Good at</td><td>Things that belong together, transactions, new questions</td><td>A few known questions at a huge scale</td></tr><tr><td>Growing</td><td>Bigger machine, copies. Splitting is work</td><td>Often made for many machines</td></tr></tbody></table>
<p>If you don't know, take Postgres. In an interview that's a good answer, as long as you say why.</p>`,
  say: "Orders and payments belong together and need transactions, so I'll use Postgres. An order row has the customer's id.",
  cards: [
    ["Table, row, column: what is what?", "A table holds things of one kind. A row is one thing. A column is one fact about it."],
    ["What is a primary key?", "The column that tells the rows apart. Every value is there only once."],
    ["What does a JOIN do?", "It puts rows of two tables together that belong together, for example each order with its customer."],
    ["What is a transaction, with an example?", "Several changes that happen completely or not at all. Taking money from one account and adding it to another."],
    ["When would you take NoSQL?", "With a few known questions and very much data, or if the data has no fixed form. Otherwise SQL is the safe choice."],
  ],
  read: ["hi-data"], book: [417, 151, 155, 63], words: "sql table row column join select insert transaction nosql postgres mysql basics beginner",
},
{
  id: "lookup", g: "start", name: "Indexes", line: "Why one question takes a second and another one a millisecond.",
  lab: { k: "dial", title: "Find one row", set: "index" },
  notes: `
<h3>The index of a book</h3>
<p>You want to find “photosynthesis” in a thick book. You can read every page, or look at the index at the end: it's sorted, so you find the word quickly, and it tells you the page. A database does the same. Without an index it reads <b>every row</b>. With one it takes a few steps.</p>
<h3>How it's built</h3>
<p>Mostly as a <b>B-tree</b>: a sorted tree in which every node has hundreds of children. With 300 children per node, three steps reach 27 million rows and four steps reach 8 billion. So it hardly gets slower as the table grows.</p>
<h3>What it costs</h3>
<p>The index is a second, sorted copy of that column. It takes space, and every new row has to be entered there too. So you don't put an index on everything, only on what you search or sort by.</p>
<h3>When it doesn't help</h3>
<ul><li>You ask for most of the rows anyway. Then reading all of them is faster.</li><li>You search in the middle of a word: <code>LIKE '%phone%'</code>. A sorted list doesn't help there. Search engines such as Elasticsearch do.</li><li>You put a function around the column: <code>WHERE lower(email) = …</code> needs an index on exactly that.</li></ul>
<p>The primary key always has an index. For all other columns you make it yourself: <code>CREATE INDEX ON users (email)</code>.</p>`,
  say: "We look up users by email all the time, so that column gets an index. It makes writing a bit slower, and that's fine here.",
  cards: [
    ["What does a database do if there's no index for your question?", "It reads every row of the table. This is called a full scan."],
    ["Why is an index so fast, even with a billion rows?", "It's a sorted tree with hundreds of children per node. Four steps are enough."],
    ["What does an index cost?", "Space, and time with every write, because it has to be changed as well."],
    ["Which columns get an index?", "The ones you search by, join by or sort by often. Not all of them."],
    ["Does an index help with LIKE '%phone%'?", "No. It's sorted by the beginning of the word. Use full-text search for that."],
  ],
  read: ["hi-index"], book: [226, 240, 46], words: "index b-tree scan slow query fast lookup basics beginner",
},
{
  id: "caching", g: "start", name: "Caches and CDNs", line: "Keep the answer close, so you don't have to work it out again.",
  lab: { k: "stages", title: "Hit, miss, and an old answer", set: "cache" }, more: { k: "dial", title: "How much does a cache save?", set: "cache" },
  notes: `
<h3>The idea</h3>
<p>You keep milk in the fridge and don't go to the shop for every cup of coffee. A <b>cache</b> is the fridge: a small, fast place for things that you need often. The shop is the database. In designs the cache is mostly <b>Redis</b>, which keeps everything in memory.</p>
<h3>Hit and miss</h3>
<ul><li><b>Hit</b>: the answer is in the cache. Done in about a millisecond.</li><li><b>Miss</b>: it isn't. Ask the database, put the answer into the cache, return it. The next one has a hit.</li></ul>
<p>The share of hits is the <b>hit rate</b>. With 95%, the database only sees one request in twenty.</p>
<h3>The hard part: old answers</h3>
<p>The price changes in the database, and the cache still has the old one. Two simple tools: give every entry an end (<b>TTL</b>, for example 60 seconds), and delete the entry when you change the data. And ask yourself how old an answer may be. A like count can be a minute old, a bank balance can't.</p>
<h3>When it's full</h3>
<p>Then something has to go. Mostly it's what nobody used for the longest time (<b>LRU</b>).</p>
<h3>CDN: a cache all over the world</h3>
<p>A <b>CDN</b> has servers in many cities that keep copies of your pictures, videos and scripts. Someone in Tokyo gets them from Tokyo, not from Virginia. That saves 150 ms per round trip, and most of the traffic never reaches you.</p>`,
  say: "Product pages are read a thousand times more than they change, so I'll put Redis in front with a TTL of a minute, and pictures on a CDN.",
  cards: [
    ["What is a cache?", "A small, fast place with copies of what is needed often, so that the slow place is asked less."],
    ["What happens on a cache miss?", "The database is asked, the answer goes into the cache, and the next request finds it there."],
    ["What is a TTL?", "The time after which an entry in the cache ends by itself. So an old answer can't stay for ever."],
    ["95% hit rate, 10,000 requests a second. How many reach the database?", "5%, so 500 a second."],
    ["What do you put on a CDN?", "Files that are the same for everybody: pictures, videos, scripts, styles."],
  ],
  read: ["hi-cache"], book: [301, 91, 246, 97], words: "cache redis cdn ttl hit miss lru fast basics beginner",
},
{
  id: "copies", g: "start", name: "Copies and shards", line: "Two ways to use many database machines, for two different problems.",
  lab: { k: "stages", title: "Copy it, break it, split it", set: "copies" },
  notes: `
<h3>Copies: replication</h3>
<p>The same data on several machines. One of them, the <b>primary</b>, takes all changes. The others, the <b>replicas</b>, get each change a moment later and answer questions. This helps with two things: many <b>reads</b>, and a machine that breaks, because a copy can take over.</p>
<h3>The price of copies</h3>
<p>The copies are a little behind, mostly some milliseconds. You change your name, reload, and see the old one. This is called <b>replication lag</b>. So right after a change, read from the primary.</p>
<h3>Parts: sharding</h3>
<p>Different data on each machine: customers A to M here, N to Z there. Now each machine has only half of the <b>writes</b> and half of the size. The value that decides where something goes is the <b>shard key</b> or partition key. Take one that spreads evenly and that you know in every question, such as the user id.</p>
<h3>The price of parts</h3>
<p>A question about all customers has to go to every machine. A transaction over two machines is hard. Changing the split later is a lot of work. So shard last, not first.</p>
<h3>Consistent or available: CAP</h3>
<p>Two copies can't talk to each other because a cable is cut. Now somebody asks. Either you say “not now” to be sure that nobody gets something wrong (<b>consistent</b>), or you answer with what you have, maybe old (<b>available</b>). You can't have both in that moment. Money: consistent. Likes: available.</p>`,
  say: "Reads are the problem here, so I'll add read replicas first. If writes outgrow one machine, I'd shard by user id.",
  cards: [
    ["Replication or sharding: which one helps with many reads?", "Replication: several machines have the same data and can all answer."],
    ["And which one helps with many writes?", "Sharding: each machine has a part of the data and takes only the writes for it."],
    ["What is replication lag?", "The copies are a moment behind the primary, so a reader can see old data."],
    ["What makes a good shard key?", "It spreads the load evenly, and it's known in almost every question. The user id often is."],
    ["What does CAP mean, in one sentence?", "If the connection between copies breaks, you either refuse to answer or risk an old answer."],
  ],
  read: ["hi-shard", "hi-cap"], book: [22, 134, 417], words: "replication replica primary sharding shard cap consistency availability lag basics beginner",
},
{
  id: "live", g: "start", name: "Live updates", line: "Normally the server only speaks when it's asked. Four ways around that.",
  lab: { k: "stages", title: "Four ways to hear the news", set: "live" }, more: { k: "dial", title: "What does asking all the time cost?", set: "poll" },
  notes: `
<h3>The problem</h3>
<p>With HTTP the client asks and the server answers. But in a chat, the news is on the server, and the client doesn't know that it should ask.</p>
<h3>Four ways</h3>
<table><thead><tr><th>Way</th><th>How</th><th>Good for</th></tr></thead><tbody>
<tr><td>Polling</td><td>Ask every few seconds: “Anything new?”</td><td>Status of an order. Simple, and a bit late is fine</td></tr>
<tr><td>Long polling</td><td>Ask once, and the server waits with the answer until there is one</td><td>When nothing else works in a network</td></tr>
<tr><td>SSE</td><td>One HTTP answer that never ends. The server keeps adding to it</td><td>Prices, live scores, notifications, answers of an AI</td></tr>
<tr><td>WebSocket</td><td>A line that stays open in both directions</td><td>Chat, games, editing together</td></tr></tbody></table>
<h3>How to choose</h3>
<p>May it be some seconds late? Polling. Does only the server have news? SSE. Do both sides talk all the time? WebSocket. Many people say “WebSocket” for everything. The simpler answer with a reason is the better one.</p>
<h3>What gets harder</h3>
<p>Open connections make a server remember something: who is connected to it. So a load balancer can't send a message just anywhere, and when a server restarts, thousands of people connect again at once. Mention that, and you're ahead of most.</p>`,
  say: "Only the server has news here, so SSE is enough. I don't need a WebSocket.",
  cards: [
    ["What is polling, and what's bad about it?", "The client asks again and again. Most answers are “nothing new”, and the news comes late, by up to one interval."],
    ["SSE or WebSocket?", "SSE: only the server talks. WebSocket: both do. Take SSE if that's enough."],
    ["Which one for a chat?", "WebSocket, because both sides send all the time."],
    ["100,000 people poll every 5 seconds. How many requests a second?", "20,000, and nearly all of them for nothing."],
    ["What is harder with open connections?", "The server has to know who is connected to it, and after a restart all come back at once."],
  ],
  read: ["hi-net"], book: [425, 334], words: "websocket sse polling long polling realtime push basics beginner",
},
{
  id: "numbers", g: "start", name: "Latency, throughput, uptime", line: "How long one takes, how many get done, and how often it works.",
  notesFirst: true, lab: { k: "dial", title: "Fill up the servers", set: "load" }, more: { k: "dial", title: "How long is it down in a year?", set: "nines" },
  notes: `
<h3>Latency: how long one takes</h3>
<p>The time from the question to the answer, in milliseconds. Under 100 ms feels immediate. Over a second people start to wonder.</p>
<h3>Throughput: how many get done</h3>
<p>Requests per second. A motorway with four lanes has more throughput than one with two, but you don't arrive faster. That's the difference. And if the motorway gets full, everybody is slow. The same happens to servers from about 80% on.</p>
<h3>Averages lie: p50, p95, p99</h3>
<p>Nine people wait 10 ms and one waits 5 seconds. The average is half a second, and that's true for nobody. So sort all times. <b>p50</b> is the one in the middle, <b>p99</b> is the time that 99 of 100 stay under. Interviewers like to hear “under 200 ms at p99”.</p>
<h3>Availability: how often it works</h3>
<table><thead><tr><th>Name</th><th>Up</th><th>Down in a year</th></tr></thead><tbody><tr><td>Two nines</td><td>99%</td><td>3.7 days</td></tr><tr><td>Three nines</td><td>99.9%</td><td>8.8 hours</td></tr><tr><td>Four nines</td><td>99.99%</td><td>53 minutes</td></tr><tr><td>Five nines</td><td>99.999%</td><td>5 minutes</td></tr></tbody></table>
<p>Parts that need each other make it worse: three with 99.9% reach 99.7% together. Parts that can replace each other make it better: two with 99% reach 99.99%.</p>
<h3>From people to requests</h3>
<p>1 million people × 10 requests a day = 10 million a day. A day has 86,400 seconds, so call it 100,000: that's 100 requests a second. At the busiest time take three times that.</p>`,
  say: "10 million people with 10 requests a day are about 1,000 requests a second, 3,000 at peak. I want under 200 ms at p99.",
  cards: [
    ["Latency or throughput: which one is “500 requests a second”?", "Throughput. Latency is how long a single one takes."],
    ["What does “p99 is 300 ms” mean?", "99 of 100 requests take at most 300 ms, and one takes longer."],
    ["How long may a system with 99.9% be down in a year?", "Almost 9 hours."],
    ["1 million people make 10 requests a day. How many a second?", "About 100. 10 million divided by 100,000 seconds. At peak about 300."],
    ["Why don't you run servers at 100%?", "From about 80% on, requests wait for each other and everything gets slow. And there's no room if one server fails."],
  ],
  read: ["concepts"], book: [358, 429, 362], words: "latency throughput availability nines p99 percentile qps estimate basics beginner",
},
{
  id: "login", g: "start", name: "Login and security", line: "Who are you, what may you do, and what must never happen.",
  lab: { k: "stages", title: "Three ways to stay logged in", set: "login" },
  notes: `
<h3>Two questions</h3>
<p><b>Who are you?</b> That's authentication: password, code, fingerprint. <b>What may you do?</b> That's authorization: you may delete your own post, but not mine. Check the second one on the server for every request, even if the button isn't visible in the app.</p>
<h3>HTTP forgets you</h3>
<p>Each request stands alone. So after the login you get something that you show every time.</p>
<ul><li><b>Session</b>: like a cloakroom ticket. You have a number, and the server has a list of what belongs to it. It can throw your number away at any time.</li><li><b>Token (JWT)</b>: like a passport. Everything is written on it and signed. Nobody has to look you up, but it's valid until its last day. So make it short.</li></ul>
<h3>Passwords</h3>
<p>Never store a password, only a <b>hash</b> of it: a fingerprint from which nobody can work out the password. Use a slow method made for this, such as bcrypt or Argon2, with some random letters (<b>salt</b>) for each user. If the table is stolen, the passwords aren't.</p>
<h3>Four sentences that are good in every interview</h3>
<ul><li>Everything goes over HTTPS.</li><li>The user id comes from the token, never from the request body.</li><li>Text from users is never put into SQL or HTML as it is.</li><li>There's a limit on how often somebody can try to log in.</li></ul>`,
  say: "The gateway checks the token and passes the user id on. The service then checks whether this user may touch this order.",
  cards: [
    ["Authentication or authorization?", "Authentication: who are you. Authorization: what may you do."],
    ["Why do you need a session or a token at all?", "HTTP doesn't remember anything. Each request has to show who it comes from."],
    ["Session or JWT: which one can you end at once?", "The session. The server deletes it. A JWT is valid until it runs out."],
    ["How do you store passwords?", "Not at all. Only a slow hash with a salt, for example with Argon2 or bcrypt."],
    ["Why shouldn't the user id be in the request body?", "Anybody could write another id there. Take it from the token, which can't be changed unnoticed."],
  ],
  read: ["hi-api"], book: [322, 36, 51, 324], words: "login session jwt token cookie password hash oauth authentication authorization security basics beginner",
},
{
  id: "blocks", g: "start", name: "The building blocks", line: "Eight boxes make nearly every drawing. Know what hurts, and you know which one to take.",
  notesFirst: true, lab: { k: "sort", title: "Which box helps?", set: "blocks" },
  notes: `
<h3>The boxes</h3>
<table><thead><tr><th>Box</th><th>What it does</th><th>You need it when</th></tr></thead><tbody>
<tr><td>Load balancer</td><td>Shares requests out over servers</td><td>One server isn't enough, or may break</td></tr>
<tr><td>App servers</td><td>Run your code, remember nothing</td><td>Always</td></tr>
<tr><td>Database</td><td>Keeps the truth</td><td>Always</td></tr>
<tr><td>Cache</td><td>Remembers frequent answers</td><td>The same thing is read again and again</td></tr>
<tr><td>Queue and workers</td><td>Does work later</td><td>Something is slow and nobody has to wait for it</td></tr>
<tr><td>Object storage (S3)</td><td>Keeps big files</td><td>Pictures, videos, documents</td></tr>
<tr><td>CDN</td><td>Copies of files near the users</td><td>Users are far away, or files are big</td></tr>
<tr><td>Search index</td><td>Finds words in text</td><td>People type into a search box</td></tr></tbody></table>
<h3>How to draw</h3>
<ol><li>Client on the left, database on the right.</li><li>Take the first thing a user can do and draw its way through the boxes. Say it aloud: “The phone sends the order to the order service, and that saves it.”</li><li>Do the same for the next thing. Use the boxes that are there, and add one only if you have to.</li><li>Then ask for each box: what if there are 100 times more? What if it breaks?</li></ol>
<h3>One example</h3>
<p>A photo app. Uploading: phone → load balancer → app server, which saves the facts in the database. The photo itself goes to S3. Making small versions is slow, so a job goes into a queue, and a worker does it. Looking: phone → CDN for the pictures, and phone → app server → cache → database for the list. You've just used seven of the eight boxes, and each one has a reason.</p>`,
  say: "I'll start with the client, one service and a database. That works. Now let me see what breaks at your scale.",
  cards: [
    ["Something takes 30 seconds, and the user shouldn't wait. Which box?", "A queue, and workers that take the jobs from it."],
    ["Where do uploaded videos go?", "Into object storage such as S3. The database only has the address and the facts."],
    ["When do you add a cache?", "When the same data is read much more often than it changes."],
    ["What is the smallest design that works for most problems?", "Client, app server, database. Everything else needs a reason."],
    ["Which two questions do you ask for each box?", "What if there are 100 times more requests? And what if it breaks?"],
  ],
  read: ["tech", "hurry"], book: [34, 248, 162], words: "building blocks boxes components architecture diagram draw basics beginner",
},
];
