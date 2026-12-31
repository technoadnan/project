/* More problems, hard. The same shape as in problems.js. */
import { HARD2 } from "./problems-hard2.js";
export const HARD = [
{
  id: "uber", n: 21, level: "Hard", name: "Uber", aka: "Lyft, ride sharing, food delivery", hi: "Uber", src: "p-uber", focus: "Moving positions, one driver per ride", topics: ["contention", "redis", "queues"], book: [59, 425, 160, 262],
  prompt: "Design Uber: a rider says where they want to go, sees the price, and gets a driver who is close by.",
  req: {
    ask: [["How often do drivers send their position?", "Every 5 seconds. With 3 million drivers that's 600,000 writes a second. Work this out loud: it decides which database is possible for positions."], ["Can one ride be offered to several drivers at once?", "One after the other, 10 seconds each. And a driver never gets two offers at the same time."]],
    check: [
      ["See the price for a trip", "", "price|fare|estimat"],
      ["Order a ride", "", "request|order|book|ride"],
      ["Get a driver close by", "", "match|near|close|driver"],
      ["Drivers say yes or no", "", "accept|decline|yes or no|deny"],
      ["Matching is fast, with a number", "Within a minute, or say that nobody is free.", "\\d+\\s*(s\\b|sec|min)|latency"],
      ["One driver has one ride at a time", "This part has to be exact.", "one (ride|driver)|two (rides|drivers|offers)|twice|double|consisten|same time"],
      ["How many, with numbers", "3 million drivers who send their position every 5 seconds: 600,000 a second.", "\\d+\\s*(k|m|million|,000)"],
    ],
    model: `<p><b>Riders can</b></p><ul><li>type in a start and an end and see the price</li><li>order the ride and get a driver close by</li></ul><p><b>Drivers can</b></p><ul><li>say yes or no to a ride, and see where to go</li></ul><p><b>It has to be</b></p><ul><li>quick: a driver within a minute, or an honest “nobody is free”</li><li>exact when matching: a driver never has two rides, a ride never has two drivers</li><li>big enough: 3 million drivers send their position every 5 seconds, so 600,000 writes a second. 100,000 orders at once after a concert</li></ul><p><b>Left out:</b> ratings, orders for tomorrow, kinds of cars, paying.</p>`,
  },
  ent: {
    ask: [["Is the position a column of the driver?", "No. The driver changes once a month, the position every 5 seconds. It lives somewhere else, in memory, and only the newest one counts."]],
    check: [["Rider", "", "rider|user|passenger"], ["Driver", "With a status: free, offered, driving, off.", "driver"], ["Fare", "Start, end, price, valid for some minutes.", "fare|price|quote|estimate"], ["Ride", "Rider, driver, fare, status.", "ride|trip"], ["Position", "Driver and coordinates, in memory.", "position|location"]],
    model: `<ul><li><b>Rider</b></li><li><b>Driver</b> with a status</li><li><b>Fare</b>: start, end and price, valid for some minutes</li><li><b>Ride</b>: rider, driver, fare, status</li><li><b>Location</b>: the newest position of each driver</li></ul>`,
  },
  api: {
    ask: [["Why does ordering use the fare id and not the price?", "Never believe a price that comes from the phone. The server made the fare and knows what it said."]],
    check: [
      ["Get a price", "POST /fares with start and end.", "fare|price|estimate"],
      ["Order with the id of the fare", "", "post.{0,12}ride|order|request"],
      ["Send the position", "PUT /drivers/me/location", "location|position"],
      ["Yes or no", "PATCH /rides/{id}", "patch|accept|deny|decline"],
    ],
    model: `<pre>POST  /fares                { from, to }          → { fareId, price, minutes }
POST  /rides                { fareId }            → { rideId, status: "searching" }
PUT   /drivers/me/location  { lat, lng }          every 5 seconds
PATCH /rides/{id}           { accept: true }      → { pickup, destination }</pre>`,
  },
  hld: {
    ask: [["Why Redis for the positions?", "600,000 writes a second are too many for a normal database with an index for places. Losing them doesn't matter, because the next ones come in 5 seconds. Redis has GEOADD and GEOSEARCH for exactly this."]],
    check: [
      ["Price by a map service", "", "map|route|fare service|google"],
      ["Positions in memory with an index for places", "", "redis|geo|geohash|h3|quad"],
      ["A matching service", "", "match"],
      ["Rides and drivers in a database", "", "database|postgres|dynamo"],
      ["Drivers get offers by push or open connection", "", "push|notif|websocket|sse|apns|fcm"],
      ["Orders wait in a queue", "None gets lost if a server crashes.", "queue|kafka|workflow|temporal"],
    ],
    model: `<p>The ride service asks a map service for distance and time and stores the fare. An order becomes a ride with the status “searching” and goes into a queue. The matching service takes it, asks Redis for the free drivers within a few kilometers, and offers the ride to the best one. It holds this driver for 10 seconds, and the offer reaches the phone over the open connection or as a push message. A yes makes the match final in the database, a no or silence moves on to the next driver. Positions go straight to Redis through a service of their own.</p>`,
    flow: {
      h: 350, nodes: { r: [85, 75, "Rider", "", "client"], v: [85, 290, "Driver", "", "client"], a: [280, 75, "Ride service", "", "server"], q: [480, 75, "Orders", "queue by area", "queue"], m: [668, 175, "Matching", "", "server"], d: [440, 185, "Rides, drivers", "Postgres", "db"], l: [280, 290, "Location API", "600,000 a second", "server"], g: [520, 290, "Positions, holds", "Redis geo", "cache"] },
      edges: [["r", "a"], ["a", "q"], ["a", "d"], ["q", "m"], ["m", "d"], ["m", "g"], ["v", "l"], ["l", "g"]],
      steps: [
        { path: ["v", "l", "g"], tag: "every 5 s", note: "Three million drivers send their position. Only the newest one is kept, <b>in memory</b>." },
        { path: ["r", "a", "d"], tag: "fare 91", note: "The rider saw a price and orders with the id of the fare. The ride is stored as “searching”." },
        { path: ["a", "q", "m"], tag: "ride 7", note: "The order waits in a queue. If a matching server crashes, another one takes it." },
        { path: ["m", "g", "m"], tag: "within 3 km", note: "Redis knows who is near. The best one is <b>held for 10 seconds</b>, so nobody else can offer them a ride." },
        { path: ["m", "g", "l", "v"], tag: "take it?", note: "The driver gets the offer over the open connection." },
        { path: ["m", "d"], tag: "matched", tone: "ok", note: "A yes. The match is written only if the ride still has no driver." },
      ],
    },
  },
  deep: {
    ask: [["Two matching servers want the same driver at the same moment. What happens?", "Both try to set a lock for this driver in Redis: set it only if it isn't there, with an end after 10 seconds. One wins, the other takes the next driver. The database checks once more when the match is made final."], ["The driver's phone is off. How long does the rider wait?", "10 seconds. Then the hold ends by itself, and the next one gets the offer. The rider only sees “searching”."], ["Can you send fewer positions?", "Yes. A car that stands still needs no update every 5 seconds. The phone can decide by speed and direction. That can halve the writes."], ["How do you split the positions over several Redis?", "By area, for example by city. Searches near a border ask both sides. It also keeps the data close to the people."]],
    check: [
      ["Finding who is near", "Geohash, quadtree or hexagons (H3).", "geohash|quad|h3|geo"],
      ["The number of position writes, and what it means", "", "600|per second|writes|adaptive|less often"],
      ["A driver gets one offer at a time", "A lock with an end.", "lock|ttl|hold|lease"],
      ["A driver who doesn't answer", "The hold ends, the next one is asked.", "timeout|next driver|\\d+ ?s|expire|no answer"],
      ["Orders aren't lost at the peak", "", "queue|kafka|durable|retry"],
      ["Splitting by area", "", "region|area|city|shard|partition"],
      ["The final word is in the database", "", "conditional|transaction|status|database|where"],
    ],
    dives: [
      ["Where the positions live", [["Postgres with PostGIS", "Everything in one place", "600,000 changes a second to an index are too many"], ["Collect them and write every 10 seconds", "Fewer writes", "Drivers are shown where they were"], ["Redis geo", "Fast, only the newest counts", "Lost after a crash, and back 5 seconds later"]], "Redis."],
      ["Holding a driver", [["A lock in the memory of the matching server", "Simple", "The other servers don't know about it"], ["A status in the database, and a job that frees them", "One truth", "If the job is late, drivers are blocked"], ["A lock in Redis that ends after 10 seconds", "Ends by itself", "Needs a last check in the database"]], "The lock in Redis, with the check."],
    ],
  },
},
{
  id: "web-crawler", n: 22, level: "Hard", name: "Web crawler", aka: "Googlebot, collecting text for AI training", hi: "Web Crawler", src: "p-crawler", focus: "Billions of pages, being polite, never twice", topics: ["queues", "ratelimit", "partition"], book: [59, 212, 206, 256],
  prompt: "Design a program that walks through the web, follows links from page to page, and stores the text of every page it finds.",
  req: {
    ask: [["What is it for?", "To collect text for training a language model. So we need the text, not the pictures, and we do it once, not for ever."], ["How much, and by when?", "10 billion pages of about 2 MB, in 5 days. That's 23,000 pages a second. Now you know that one machine won't do."]],
    check: [
      ["Start with some addresses and follow links", "", "seed|start|follow|link"],
      ["Take the text out and store it", "", "text|extract|store"],
      ["Polite: robots.txt, and not too fast for any site", "", "robots|polite|rate|too fast"],
      ["Goes on after a crash", "", "crash|resume|fault|lost|robust"],
      ["How many pages and how long, with numbers", "10 billion in 5 days are 23,000 a second.", "\\d+\\s*(m|b|million|billion)|days|per second"],
      ["No page twice", "", "twice|duplicate|dedup|again"],
    ],
    model: `<p><b>It has to</b></p><ul><li>start with a list of addresses and follow all links from there</li><li>take the text out of each page and store it</li></ul><p><b>It has to be</b></p><ul><li>polite: keep to robots.txt, and never ask one site more than once a second</li><li>robust: go on after a crash without losing what it has</li><li>fast enough: 10 billion pages in 5 days, so 23,000 a second</li><li>economical: no page twice</li></ul><p><b>Left out:</b> pictures and videos, pages behind a login, pages that only appear with JavaScript, keeping them up to date.</p>`,
  },
  ent: {
    ask: [["There are no users and no API. What do you write here?", "What goes in and out, and the steps in between. For a system like this, the path of the data says more than a list of tables."]],
    check: [["Address (URL)", "With status, tries, and when it was fetched.", "url|address|link"], ["Page or text", "Address, hash of the content, where it's stored.", "page|text|html|content"], ["Site (domain)", "Rules from robots.txt, and when it was asked last.", "domain|site|host|robots"]],
    model: `<ul><li><b>URL</b>: its status and how often we tried</li><li><b>Page</b>: hash of the content, where HTML and text are stored</li><li><b>Domain</b>: its robots.txt rules, and when we asked last</li></ul>`,
  },
  api: {
    ask: [["Describe the way of the data in one breath.", "Take an address from the queue, look up the IP, fetch the page, store it, take out text and links, put new links into the queue."]],
    check: [
      ["In: a list of addresses. Out: text files", "", "seed|input|in:|output|out:"],
      ["Fetch", "", "fetch|download|get"],
      ["Take out text and links", "", "extract|parse|take out"],
      ["New links go back into the queue", "", "queue|frontier|back"],
    ],
    model: `<pre>In:   a list of addresses to begin with
Out:  text files in S3

1  take an address from the queue
2  is it allowed? is it this site's turn?
3  look up the IP address (DNS), fetch the page
4  store the HTML
5  take out the text, and store it
6  take out the links, and put the new ones into the queue</pre>`,
  },
  hld: {
    ask: [["Why are fetching and reading two separate steps?", "They fail for different reasons. Fetching fails because of the network and has to be tried again. Reading fails because of odd HTML, and then the page is already stored. And each needs a different number of machines."]],
    check: [
      ["A queue of addresses (the frontier)", "", "frontier|queue|sqs|kafka"],
      ["Fetchers, many of them", "", "fetch|crawler|worker"],
      ["The HTML is stored before it's read", "", "s3|blob|store|storage"],
      ["Parsers of their own", "", "pars|extract"],
      ["What is known about addresses and sites", "", "metadata|dynamo|database|table"],
      ["DNS answers are remembered", "", "dns"],
    ],
    model: `<p>A queue holds the addresses to visit. Fetchers take one, check the rules of the site and whether it's its turn, load the page and put the HTML into S3. Then a second queue tells the parsers. They take out text and links, store the text, and add the links that nobody has seen to the first queue. A table knows for each address what happened to it, and for each site its rules, its IP address (so DNS isn't asked every time) and when it was asked last.</p>`,
    flow: {
      h: 350, nodes: { q: [85, 75, "Addresses", "queue", "queue"], f: [290, 75, "Fetchers", "×30", "server"], w: [500, 75, "The web", "", "ext"], s: [290, 280, "HTML and text", "S3", "ext"], d: [85, 280, "URLs, sites", "DynamoDB", "db"], k: [500, 280, "To read", "queue", "queue"], p: [668, 215, "Parsers", "×50", "server"] },
      edges: [["q", "f"], ["f", "w"], ["f", "s"], ["f", "d"], ["s", "k"], ["k", "p"], ["p", "q"]],
      steps: [
        { path: ["q", "f"], tag: "a.org/cats", note: "A fetcher takes an address. For all others it's invisible for a while." },
        { path: ["f", "d", "f"], tag: "allowed?", note: "What does robots.txt of a.org say, and when did we ask there last? If it's <b>too early</b>, the address goes back with a delay." },
        { path: ["f", "w", "f"], tag: "GET", note: "The page is loaded. This is slow and often fails, so it's a step of its own." },
        { path: ["f", "s"], tag: "HTML", tone: "ok", note: "The HTML is saved at once. Whatever happens later, nobody has to load it again." },
        { path: ["s", "k", "p"], tag: "read it", note: "A parser takes out the text and the links." },
        { path: ["p", "q"], tag: "12 new", tone: "ok", note: "Of 80 links, 12 were never seen before. They go into the queue, and it starts again." },
      ],
    },
  },
  deep: {
    ask: [["How many machines do you need for fetching?", "23,000 pages a second × 2 MB are 46 GB a second, or 370 gigabits. A machine with 25 usable gigabits does about 1,500 pages. So 15 to 30 machines. It's the network that counts, not the CPU."], ["How do you know that you've seen an address?", "Look it up in the table of addresses: with an index that's quick enough. A bloom filter in memory answers most questions without the table. If it says “no”, that's sure. If it says “yes”, it's wrong in rare cases, and one page is missed. That's fine here."], ["A calendar page has a link to the next month, for ever. What happens?", "A trap. Limit the depth: each address remembers how many links it is away from the start, and after 20 we stop. Also limit the pages per site."], ["1,000 fetchers want to ask Wikipedia at the same time. Who stops them?", "A shared limiter in Redis for each site: one request a second. Add a bit of chance, so that they don't all come back at the same moment."]],
    check: [
      ["One request a second per site, over all machines", "", "rate.?limit|domain|per site|last (crawl|fetch|ask)|redis"],
      ["Trying again, with growing pauses", "", "retry|backoff|dead.?letter"],
      ["Seen addresses", "Table or bloom filter.", "bloom|seen|visited|dedup"],
      ["Same content under other addresses", "A hash of the content.", "hash|content|same (text|content)"],
      ["Traps", "Limit the depth.", "trap|depth|infinite|endless"],
      ["The number of machines, worked out", "The network decides.", "bandwidth|gbps|gbit|gigabit|machines|\\d+ (server|machine|fetcher)"],
      ["DNS", "Remember answers, use several providers.", "dns"],
    ],
    dives: [
      ["Seen it before?", [["Ask the table each time", "Exact", "A lookup for each of billions of links"], ["Bloom filter in Redis", "Some 10 to 20 GB for all, very fast", "Sometimes says yes by mistake"], ["Hash of the content", "Finds copies under other addresses too", "Only after loading the page"]], "Table or bloom filter for addresses, and the hash for content."],
      ["Being polite", [["Each fetcher waits a second", "Simple", "With 30 machines a site still gets 30 a second"], ["Limiter for each site in Redis", "Right over all machines", "Addresses go back into the queue again and again"], ["A queue for each site", "Exactly one request at a time", "Millions of queues"]], "Limiter in Redis, and a delay in the queue."],
    ],
  },
},
{
  id: "ad-clicks", n: 23, level: "Hard", name: "Ad click counter", aka: "Click aggregator, real-time analytics", hi: "Ad Click Aggregator", src: "p-adclick", focus: "Streams, counting once, exact numbers for bills", topics: ["queues", "partition", "races"], book: [351, 114, 310, 218],
  prompt: "People click on ads. Advertisers want to see how many clicks each ad got, minute by minute, and they pay for each click. Design it.",
  req: {
    ask: [["How fresh and how exact?", "On the screen within a minute, and small mistakes are fine there. For the bill at the end of the day it has to be exact. Two questions, and maybe two ways to answer them."], ["How many clicks?", "10,000 a second at peak, for 10 million ads. One ad during a big match can get a large part of that."]],
    check: [
      ["A click leads to the advertiser's page", "", "redirect|lead|page"],
      ["Clicks per ad over time", "By minute, hour and day.", "per minute|minute|over time|metric|query"],
      ["How many, with a number", "10,000 a second at peak.", "\\d+\\s*(k|m|million|,000)|per second"],
      ["Fresh, with a number", "Within a minute.", "real.?time|minute|second|fresh"],
      ["Looking at it is fast, with a number", "Under a second, also for a year.", "\\d+\\s*(ms|s\\b|sec)|fast|quick|under a second"],
      ["Exact, no click lost", "It's about money.", "exact|accura|lost|durab|correct"],
      ["A click counts once", "", "twice|once|idempot|duplicate"],
    ],
    model: `<p><b>Users can</b></p><ul><li>click on an ad and get to the advertiser's page</li></ul><p><b>Advertisers can</b></p><ul><li>see clicks over time, down to one minute</li></ul><p><b>It has to be</b></p><ul><li>big enough: 10,000 clicks a second at peak, 10 million ads</li><li>fresh: on the screen within a minute</li><li>quick to look at: under a second, also for a whole year</li><li>exact: no click is lost, none counts twice</li></ul><p><b>Left out:</b> which ad is shown to whom, fraud, who saw an ad without clicking.</p>`,
  },
  ent: {
    ask: [["What do you store: clicks or counts?", "Both. The raw clicks are the truth and go to cheap storage. The counts by minute are what people look at. From the raw clicks we can count again whenever something was wrong."]],
    check: [["Ad", "With the address of the advertiser.", "\\bad\\b|ads"], ["Click", "Ad, user, time, id of the impression.", "click|event"], ["Count per minute", "Ad, minute, number.", "minute|aggregat|count|metric"], ["Impression", "One time that an ad was shown. It gives each click an id.", "impression"]],
    model: `<ul><li><b>Ad</b> with the address it leads to</li><li><b>Click</b>: ad, user, time, and the id of the impression</li><li><b>Count</b>: ad, minute, number of clicks</li></ul>`,
  },
  api: {
    ask: [["Why does the click go to our server first?", "If the browser went straight to the advertiser and told us in the background, people could skip us, and we'd lose clicks. A redirect from our server can't be avoided."]],
    check: [
      ["Click", "GET /click with the id of the impression, answers with a 302.", "click|302|redirect"],
      ["Counts for an ad", "From, to, and how fine.", "get.{0,40}(metric|count|clicks|stat)|from|granular|interval"],
    ],
    model: `<pre>GET /click?ad=81&amp;imp=7f3c&amp;sig=…
  → 302 to the advertiser

GET /ads/{id}/clicks?from=…&amp;to=…&amp;step=minute
  → [ { t: "2026-05-04T10:00Z", n: 412 }, … ]</pre>`,
  },
  hld: {
    ask: [["Why not count in the database with n = n + 1?", "For a normal ad that works. For the ad in the break of a final, thousands of clicks a second want to change the same row, and wait for each other. A stream counts in memory and writes one number per minute."]],
    check: [
      ["Clicks go into a stream", "Kafka or Kinesis.", "kafka|kinesis|stream"],
      ["Something counts per minute", "Flink, or a service of your own.", "flink|spark|aggregat|window"],
      ["A database made for sums", "ClickHouse, Druid, Redshift.", "olap|clickhouse|druid|redshift|pinot|warehouse|column"],
      ["Raw clicks are kept", "S3.", "raw|s3|lake"],
      ["The redirect doesn't wait for the counting", "", "async|302|redirect|at once|wait"],
    ],
    model: `<p>The click service checks the click, writes it to a stream and answers with a redirect. A stream processor such as Flink counts by ad and minute in memory and writes the finished minutes into a column database such as ClickHouse. That's what advertisers look at. All raw clicks also go to S3. Every night a batch job counts them again, and if a number differs, it's corrected.</p>`,
    flow: {
      h: 340, nodes: { u: [85, 75, "Browser", "", "client"], c: [285, 75, "Click service", "", "server"], k: [480, 75, "Clicks", "Kafka, by ad", "queue"], f: [668, 75, "Flink", "count per minute", "server"], o: [668, 265, "Counts", "ClickHouse", "db"], s: [480, 185, "Raw clicks", "S3", "ext"], q: [285, 265, "Query service", "", "server"], a: [85, 265, "Advertiser", "", "client"] },
      edges: [["u", "c"], ["c", "k"], ["k", "f"], ["f", "o"], ["k", "s"], ["s", "o"], ["a", "q"], ["q", "o"]],
      steps: [
        { path: ["u", "c", "k"], tag: "click", note: "A click is checked and written into the stream. That's quick and safe: Kafka keeps it for seven days." },
        { path: ["c", "u"], tag: "302", tone: "ok", note: "The person is on the way to the advertiser. They <b>don't wait for our counting</b>." },
        { path: ["k", "f"], tag: "ad 81", note: "Flink counts in memory: ad 81, minute 10:04, click number 412." },
        { path: ["f", "o"], tag: "10:04 → 412", tone: "ok", note: "The minute is over. <b>One row</b> is written instead of 412 changes." },
        { path: ["a", "q", "o", "q"], tag: "last week?", note: "The advertiser looks at a week. That's 10,000 small rows, not millions of clicks." },
        { path: ["k", "s", "o"], tag: "check", tone: "ok", note: "The raw clicks are kept as well. At night they are counted again, and wrong numbers are corrected." },
      ],
    },
  },
  deep: {
    ask: [["One ad gets half of all clicks. What happens in Kafka?", "All its clicks go to one partition, because the ad is the key, and that one falls behind. For such ads add a number to the key, such as 81-0 to 81-9, and sum up the ten parts later."], ["Flink crashes. Are clicks lost?", "No. They're in the stream. Flink starts from its last checkpoint, or simply reads the current minute again. With windows of one minute even that is hardly necessary. Say so."], ["Somebody clicks 50 times on the same ad.", "Each time the ad is shown it gets an id, signed by us. A click brings the id with it. If we've seen it, it doesn't count. The seen ids are in Redis for a day."], ["A click from 10:04 arrives at 10:06, because a phone had no network. Where does it count?", "By the time of the click, in 10:04. Flink waits a little for late ones (watermark). What comes even later is found by the nightly count."]],
    check: [
      ["Very popular ads", "Split the key.", "hot|celebrit|split|suffix|salt|skew"],
      ["Counting once", "The id of the impression.", "impression|idempot|dedup|twice"],
      ["Crash of the counting", "Read the stream again.", "checkpoint|replay|offset|again|crash"],
      ["Late clicks", "Time of the click, not of the arrival.", "late|watermark|event time"],
      ["Exact numbers for the bill", "Count again from the raw clicks.", "reconcil|batch|raw|recount|nightly"],
      ["Fast for long periods", "Hours and days are summed up ahead.", "roll.?up|pre.?aggregat|day|hour|columnar"],
      ["Splitting the stream", "", "partition|shard"],
    ],
    dives: [
      ["How to count", [["Raw clicks in a database, count when asked", "Simple, exact", "Millions of rows for each look"], ["A batch job every 5 minutes", "Robust, easy to repeat", "Up to 5 minutes old"], ["A stream", "Seconds old", "More to run and to understand"]], "The stream for the screen, and a batch job at night to check."],
      ["The same click twice", [["By user and ad", "Simple", "A second, real click doesn't count. Not everybody is logged in"], ["Id for each impression", "Works without login", "Somebody can invent ids"], ["Id for each impression, signed", "Can't be invented", "A little more work"]], "Signed ids."],
    ],
  },
},
{
  id: "payments", n: 24, level: "Hard", name: "Payment system", aka: "Stripe, PayPal, wallet", hi: "Payment System", src: "p-payment", focus: "Never charge twice, unclear answers, ledger", topics: ["races", "contention", "queues"], book: [186, 262, 206, 65],
  prompt: "Design a payment service like Stripe. Shops use it to take money by card from their customers. It must never charge anybody twice.",
  req: {
    ask: [["Do we talk to the banks ourselves?", "To card networks such as Visa, yes, over their own connections. They can take seconds, and sometimes no answer comes at all. That's the hard part of this problem."], ["May card numbers reach the shop's servers?", "No. The card form comes from us and sends the number straight to us. The shop only gets a token. Otherwise every shop would have to meet the strict rules of the card industry (PCI DSS)."]],
    check: [
      ["Shops can start a payment", "", "payment|charge|shop|merchant"],
      ["Customers can pay by card", "", "card|customer|pay"],
      ["Shops can see the status", "", "status|webhook|notif"],
      ["Nobody is charged twice", "", "twice|once|double|idempot"],
      ["Everything can be proven later", "Who, what, when. Nothing is ever deleted.", "audit|history|log|prove|trace|lost"],
      ["Card data is safe", "", "secur|encrypt|pci|safe|token"],
      ["How many, with a number", "10,000 a second at peak.", "\\d+\\s*(k|m|million|,000)|per second"],
    ],
    model: `<p><b>Shops can</b></p><ul><li>start a payment for an amount</li><li>see its status, and are told when it changes</li></ul><p><b>Customers can</b></p><ul><li>pay with a card</li></ul><p><b>It has to be</b></p><ul><li>exact: nobody is charged twice, no payment gets lost, even if a card network doesn't answer</li><li>safe: card numbers never reach the shop</li><li>provable: every change is kept for ever</li><li>big enough: 10,000 payments a second at peak</li></ul><p><b>Left out:</b> subscriptions, paying the shops out, fraud, several currencies.</p>`,
  },
  ent: {
    ask: [["Why a payment and separate attempts?", "The customer wants to pay 50 euros once. The first card is refused, the second works. That's one payment with two attempts. It also makes the rule clear: one payment can succeed once at most."]],
    check: [["Shop (merchant)", "", "shop|merchant"], ["Payment (intent)", "Amount, currency, status.", "payment|intent"], ["Attempt (transaction)", "One try at a card network.", "transaction|attempt|charge"], ["Ledger entry", "Money from here to there. Only added, never changed.", "ledger|entry|book|balance"]],
    model: `<ul><li><b>Merchant</b>: a shop and its keys</li><li><b>Payment</b> (intent): amount, currency, status from “created” to “succeeded” or “failed”</li><li><b>Transaction</b>: one try to charge a card, with the answer of the network</li><li><b>Ledger entry</b>: money moved from one account to another. Never changed</li></ul>`,
  },
  api: {
    ask: [["What does the shop do if our answer doesn't arrive?", "It sends the same request again with the same idempotency key. We find the key and give back the first result instead of charging again."]],
    check: [
      ["Create a payment", "With amount, currency and an idempotency key.", "post.{0,20}payment|create"],
      ["Idempotency key", "", "idempot"],
      ["Pay (confirm) with a token", "", "confirm|charge|pay|transaction"],
      ["Status", "GET, and a webhook.", "get.{0,20}payment|webhook|status"],
      ["Amounts in cents", "Whole numbers, never decimals.", "cent|integer|whole|minor"],
    ],
    model: `<pre>POST /payments                  Idempotency-Key: order-81
  { amount: 5000, currency: "eur" }     cents, never 50.00
  → { id, status: "created", clientSecret }
POST /payments/{id}/confirm     from the customer's browser
  { cardToken }  → { status: "processing" }
GET  /payments/{id}

Webhook to the shop, signed:  payment.succeeded | payment.failed</pre>`,
  },
  hld: {
    ask: [["Why do you store the attempt before you call the bank?", "If we crash during the call, we'd otherwise not know that there was one. The entry “asked Visa at 10:04, answer open” is what lets us find out later."]],
    check: [
      ["Card form by us, shop only sees a token", "", "token|iframe|form|sdk"],
      ["Payments in a database with transactions", "", "postgres|sql|transaction|acid"],
      ["The attempt is stored before the call", "", "before|first|pending|intent|record"],
      ["A gateway to the card networks", "", "gateway|network|visa|bank|provider"],
      ["Webhooks from a queue", "They are tried again until the shop answers.", "webhook|queue"],
      ["A ledger", "Double entry.", "ledger|double.?entry|append"],
    ],
    model: `<p>The shop creates a payment. The customer types the card into our form, which sends it straight to us and turns it into a token. The payment service writes down an attempt with the status “pending”, and only then asks the card network. The answer changes the attempt and the payment, and adds two entries to the ledger, all in one transaction. From the change log of the database, an event goes to a queue, and the shop is told by webhook until it confirms.</p>`,
    flow: {
      h: 350, nodes: { b: [85, 75, "Customer", "our card form", "client"], m: [85, 280, "Shop", "", "client"], p: [300, 175, "Payment service", "", "server"], d: [510, 280, "Payments", "+ ledger, Postgres", "db"], n: [668, 75, "Card network", "Visa, …", "ext"], w: [300, 310, "Webhooks", "tries again", "queue"], r: [668, 185, "Clearing up", "asks what happened", "server"] },
      edges: [["b", "p"], ["m", "p"], ["p", "d"], ["p", "n"], ["d", "w"], ["w", "m"], ["r", "n"], ["r", "d"]],
      steps: [
        { path: ["m", "p", "d"], tag: "50 €", note: "The shop creates a payment. The key “order-81” makes sure that it exists <b>once</b>." },
        { path: ["b", "p", "d"], tag: "attempt 1", note: "The customer pays. First we write down: attempt 1, <b>pending</b>." },
        { path: ["p", "n"], tag: "charge", tone: "bad", note: "Only now the network is asked. Seconds pass, and no answer comes. Was the card charged? <b>We don't know</b>." },
        { path: ["r", "n", "r"], tag: "attempt 1?", note: "So we don't try again blindly. A second service asks the network what became of attempt 1." },
        { path: ["r", "d"], tag: "it worked", tone: "ok", note: "The money was taken. Payment and ledger are changed in one transaction." },
        { path: ["d", "w", "m"], tag: "succeeded", tone: "ok", note: "The shop is told, again and again until it confirms." },
      ],
    },
  },
  deep: {
    ask: [["The card network doesn't answer. Success or failure?", "Neither. The status is “unknown”. Trying again could charge twice, and giving up could lose the money. Ask the network about this attempt, and compare with the file of all payments that it sends each day."], ["Two requests with the same key arrive at the same moment. What stops the second?", "A unique index on shop and key. The second insert fails, and we answer with the state of the first."], ["Why a ledger if there's a status?", "The status says how it is now. The ledger says how it came about, and it can be checked: every entry has a counterpart, and the sum is always zero. If it isn't, something is broken, and you know it at once."], ["The shop never answers your webhook.", "Try again with growing pauses for three days. The shop can also ask with GET. Webhooks can come twice, so they have an id, and they are signed, so that nobody can fake them."]],
    check: [
      ["Idempotency, down to the index", "", "idempot|unique"],
      ["No answer from the bank", "Unknown, then ask. Never charge again blindly.", "timeout|unknown|no answer|ask|query"],
      ["Comparing with the bank's files", "Reconciliation, each day.", "reconcil|compare|settlement|daily"],
      ["Allowed changes of the status", "A payment that succeeded can't fail later.", "state machine|status|transition"],
      ["Ledger", "", "ledger|double.?entry|append|immutable"],
      ["Webhooks that arrive", "Try again, sign, id.", "webhook|sign|hmac|retry"],
      ["Database and queue don't drift apart", "Outbox or change data capture.", "outbox|cdc|change data"],
    ],
    dives: [
      ["No answer from the network", [["Mark it as failed", "Simple", "The customer may have paid, and pays again"], ["Try again at once", "Usually works", "May charge twice"], ["“Pending”, then ask what happened", "Right in every case", "The customer waits a bit"]], "Pending and ask, plus a daily comparison."],
      ["Telling others about a change", [["Write to the database, then to the queue", "Simple", "A crash in between, and nobody hears of it"], ["Outbox: the event is a row in the same transaction", "Both or none", "A job has to read the table"], ["Change data capture", "Nothing to forget in the code", "One more system to run"]], "Outbox or change data capture. Never write to two places and hope."],
    ],
  },
},
...HARD2,
];
