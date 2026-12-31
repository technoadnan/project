/* The five problems. check: what a good answer has, k finds it in your notes. ask: what an interviewer would ask, with an answer for afterwards. */
import { EASY } from "./problems-easy.js";
import { MEDIUM } from "./problems-medium.js";
import { HARD } from "./problems-hard.js";

const PLANNED = [
{
  id: "rate-limiter", n: 0, name: "Rate limiter", hi: "Rate Limiter", src: "p-ratelimiter", focus: "Redis, atomic updates", topics: ["ratelimit", "redis", "races"], book: [59, 134, 262, 312],
  prompt: "A few clients send so many requests to our public API that everyone else gets slow. Design a rate limiter that all our API gateways share.",
  req: {
    ask: [["Do all clients get the same limit?", "No. Rules differ by plan and by endpoint: 100 a minute for free users, 1,000 for paying ones, 5 a minute for login."], ["May a client ever get a few requests more than the limit?", "Yes, a few percent too many is fine. That answer allows fast solutions that aren't perfectly exact. Ask it yourself next time."]],
    check: [
      ["Says who is limited: API key, user or IP address", "Behind one company address sit many people, so take the key or the user when you have it and the IP only for strangers.", "api.?key|user.?id|\\bip\\b|client.?id"],
      ["Rules differ by plan or endpoint, and can change", "Otherwise each new limit needs a deployment.", "plan|tier|(per|each|by|different) .{0,12}(endpoint|route|limit)|config|rules? .{0,20}(change|differ|per|for)"],
      ["A refused request gets a clear answer (429)", "The client has to know that it should wait, and how long.", "429|too many|retry.?after|refus|reject"],
      ["Adds very little time, with a number", "It runs in front of every request. Under 10 ms, and better under 5.", "\\d+\\s*ms|latency|millisecond"],
      ["The load, with a number", "For example 100,000 requests a second and 10 million clients. It decides whether one Redis is enough.", "\\d+\\s*(k|m|million|,000).{0,20}(rps|req|user|client|/s|second)|\\brps\\b|\\bqps\\b"],
      ["The API stays up when the limiter is down", "This sets up the fail-open question later.", "availab|fail.?open|stay up|limiter (is )?down|limiter fails"],
      ["How exact it has to be", "Slightly over the limit is fine. Without this you design something too strict and slow.", "exact|accura|approx|overshoot|eventual|consisten"],
    ],
    model: `<p><b>Users can</b></p><ul><li>send requests up to a limit for their API key. It depends on their plan and the endpoint</li><li>get a clear refusal, with the time when they may try again</li></ul><p>Our own team can change the rules without a deployment.</p><p><b>It has to be</b></p><ul><li>fast: under 10 ms on top of each request</li><li>big enough: 100,000 requests a second at peak, 10 million clients, 20 gateways</li><li>there: if the limiter fails, the API goes on</li><li>nearly exact: a few percent over the limit is fine</li></ul><p><b>Left out:</b> billing, and attacks that fill the network itself. Those belong at the edge, before our gateways.</p>`,
  },
  ent: {
    ask: [["What exactly do you store for each client?", "For a token bucket two numbers: how many tokens are left, and when you last looked. That's all."]],
    check: [["Client", "Who is counted: a key, a user or an address.", "client|user|api.?key"], ["Rule", "How much, in which time, for whom and which endpoint.", "\\brule|limit|policy|config"], ["Bucket or counter", "The state per client and rule. Two numbers.", "bucket|counter|token|window"]],
    model: `<ul><li><b>Client</b>: an API key, a user or an IP address</li><li><b>Rule</b>: for whom, which endpoint, how many tokens, how fast they come back</li><li><b>Bucket</b>: the tokens left and the last time, one for each client and rule</li></ul>`,
  },
  api: {
    ask: [["Who calls your API?", "Not the client. The gateway asks the limiter before it passes the request on, so the interface is a function inside our system."]],
    check: [
      ["An internal check: is this request allowed?", "allow(client, endpoint) gives yes or no, how much is left, and when to try again.", "allow|check|is_?allowed|consume|acquire"],
      ["429 with Retry-After", "Plus headers for the limit and what remains, so that good clients slow down before they are refused.", "429|retry.?after|x-?ratelimit|remaining"],
      ["A way to change rules", "PUT /rules/{id}, for our own staff only.", "/rules|put |admin|update rule|config"],
    ],
    model: `<pre>allow(clientId, endpoint)
  → { allowed: true, limit: 100, remaining: 42, retryAfter: 0 }

HTTP/1.1 429 Too Many Requests
Retry-After: 12
RateLimit-Limit: 100
RateLimit-Remaining: 0

PUT /admin/rules/{ruleId}      { plan, endpoint, capacity, refillPerSecond }</pre>`,
  },
  hld: {
    ask: [["Why not keep the counts in each gateway's memory?", "With 20 gateways a client gets up to 20 times the limit, depending on where the load balancer sends them. It's fine as a rough second line, not as the main count."], ["Where do the rules live, and how does a gateway get them?", "In Postgres, and each gateway keeps a copy in memory that it refreshes every few seconds or when told. Reading them from the database on every request would cost more than the check itself."]],
    check: [
      ["The limiter sits in the gateway, before the services", "Refused requests then cost almost nothing.", "gateway|middleware|edge|in front|proxy"],
      ["One shared store for the counts: Redis", "All gateways have to see the same number.", "redis|shared|central"],
      ["Names an algorithm and why", "Token bucket: two numbers per client, and it allows short bursts.", "token.?bucket|sliding|fixed.?window|leaky"],
      ["Rules are kept in memory at the gateway", "Loaded from a database and refreshed, not read on each request.", "rule.{0,40}(cache|memory|refresh|poll|push)|(cache|memory).{0,40}rule"],
      ["Both ways are drawn: allowed and refused", "Allowed goes on to the service, refused goes back with 429.", "429|allowed|refus|reject|denied"],
    ],
    model: `<p>The gateway knows the client from the API key and finds the rule in its memory. It then runs one script in Redis that refills the token bucket, takes a token if there is one, and answers. With a token the request goes on. Without one, the gateway answers 429 itself and the service never hears of it.</p>`,
    flow: {
      h: 330, nodes: { c: [90, 120, "Client", "API key", "client"], g: [300, 120, "API gateway ×20", "limiter inside", "net"], s: [620, 120, "Services", "your API", "server"], r: [420, 265, "Redis", "tokens, last time", "cache"], d: [170, 265, "Rules", "Postgres", "db"] },
      edges: [["c", "g"], ["g", "s"], ["g", "r"], ["d", "g"]],
      steps: [
        { path: ["d", "g"], note: "Every few seconds the gateways load the <b>rules</b> into memory: 100 tokens for free users, 2 more each second." },
        { path: ["c", "g"], tag: "GET /search", note: "A request comes in. The gateway knows the client from the API key." },
        { path: ["g", "r", "g"], tag: "Lua script", note: "One script refills the bucket and takes a token, <b>as a single step</b>. Nothing can come in between." },
        { path: ["g", "s", "g"], tag: "ok", tone: "ok", note: "There was a token, so the request goes on to the service." },
        { path: ["g", "c"], tag: "429", tone: "bad", note: "No token left: the gateway answers <b>429</b> with <code>Retry-After</code>, and the service doesn't notice." },
      ],
    },
  },
  deep: {
    ask: [["Two gateways check the same client at the same moment, with one token left. What happens?", "With GET and then SET both see 1 and both allow. With a Lua script Redis runs one after the other, so the second one sees 0."], ["Redis goes down. What do users notice?", "We fail open: requests pass, with a rough limit in each gateway's memory, and an alarm goes off. For login we fail closed. Use a short timeout, so a slow Redis doesn't make every request slow."], ["Is one Redis enough for 100,000 requests a second?", "Just about, with nothing to spare. Split by client id over a few shards. A bucket lives in one shard, so the script still sees everything it needs."], ["One client alone sends 50,000 requests a second. Does sharding help?", "No, their bucket is in one shard. Let the gateway remember “refused until 12:00:05” and answer 429 from memory, without asking Redis."]],
    check: [
      ["Read and write are one step (Lua script)", "Otherwise two gateways both see the last token.", "lua|atomic|script|race"],
      ["Fail open or closed, with a reason", "Open for a normal API, closed for login. And a short timeout to Redis.", "fail.?(open|closed)"],
      ["Shard by client id when one Redis isn't enough", "About 100,000 operations a second per node.", "shard|cluster|partition|consistent.?hash"],
      ["A very active client doesn't overload one shard", "The gateway remembers refusals for a moment and answers by itself.", "hot|local.?(cache|memory)|remember|block.?list"],
      ["Old buckets go away by themselves", "EXPIRE after the time a bucket needs to fill up. 10 million buckets of 100 bytes are 1 GB.", "expire|ttl|evict|memory|\\bgb\\b"],
      ["Whose clock counts", "Gateways' clocks differ a little. Take the time from Redis, or accept the small error and say so.", "clock|redis time|time ?stamp|drift|skew"],
      ["Keeps latency low", "Redis in the same region, connections kept open, one round trip per check.", "pool|same region|round.?trip|persistent|colocat"],
    ],
    dives: [
      ["Making the check atomic", [["GET, then SET", "Simple", "Two gateways can both take the last token"], ["MULTI/EXEC", "No other command in between", "You can't decide inside it: the reads come back at the end"], ["Lua script", "Read, decide and write in one step and one round trip", "The script blocks Redis while it runs, so keep it short"]], "Lua script."],
      ["When Redis is down", [["Fail closed", "The services stay protected", "Your limiter takes the whole API down"], ["Fail open", "The API goes on", "No protection just when things are going wrong"], ["Fail open, with a rough limit in memory", "Goes on, and nobody can go wild", "A bit more code. The limit is only roughly right"]], "Fail open with a rough limit in memory, and fail closed for login."],
      ["Several regions", [["One Redis for the world", "Exact", "Adds 100 ms for far away users"], ["One Redis per region", "Fast, and a region can fail alone", "A client who uses two regions gets twice the limit"]], "One per region. Split the limit between them if that matters."],
    ],
  },
},
{
  id: "top-articles", n: 1, name: "Top articles in the past 8 hours", hi: "YouTube Top K", src: "p-topk", focus: "Sliding windows, high-volume counting, precomputation", topics: ["partition", "queues", "redis"], book: [114, 190, 212, 351, 310], lab: { k: "window", title: "Slide the window" },
  prompt: "The front page of our news site shows the ten most read articles of the past eight hours. Design the system behind it.",
  req: {
    ask: [["Does “past eight hours” move all the time, or does it start new at certain hours?", "It moves. At 14:05 it means 06:05 to 14:05. A window that starts new at 8 and 16 o'clock is much easier and not what the page promises."], ["How old may the list be?", "One minute is fine. This is the most useful question here: it lets you work the list out once a minute, instead of on every visit."]],
    check: [
      ["Count views of articles", "The write side. It has far more traffic than anything else.", "view|read|click|event"],
      ["Get the top K for the past 8 hours", "Say how big K can be. Up to 100 is a good limit.", "top.?(k|10|ten|n)|most (read|viewed)"],
      ["The window slides", "The past eight hours, not “since eight o'clock”.", "slid|rolling|past 8|last 8|moving"],
      ["How fresh the list has to be, with a number", "Within a minute. That allows working it out ahead of time.", "fresh|minute|stale|delay|\\bold\\b|lag"],
      ["Reading is fast, with a number", "Under 100 ms, because it's the front page.", "\\d+\\s*ms|latency"],
      ["Views a second, with a number", "For example 100 million a day: about 1,000 a second, 10,000 at peak.", "\\d+\\s*(k|m|b|million|billion|,000).{0,25}(view|event|/s|sec|day)"],
      ["Exact or roughly right", "Ask. If roughly right is fine, simpler and smaller structures are possible.", "exact|approx|accura|estimate"],
    ],
    model: `<p><b>Users can</b></p><ul><li>see the 10 most read articles of the past 8 hours, and up to 100 on a longer page</li></ul><p>And each time someone opens an article, that view is counted.</p><p><b>It has to be</b></p><ul><li>able to count 100 million views a day: about 1,000 a second, 10,000 at peak</li><li>fast to read: under 100 ms, for every visitor of the front page</li><li>fresh: at most one minute behind</li><li>close to exact: losing or doubling a few views is fine, losing an hour of them isn't</li></ul><p><b>Left out:</b> lists by country or topic, lists made for one person, finding bots.</p>`,
  },
  ent: {
    ask: [["Do you keep every single view?", "Not in the database. Views go through a log that is kept for a day or two. What stays is a count per article and per minute."]],
    check: [["Article", "Exists already, in the news system.", "article|post"], ["View event", "Which article, when, and an id of its own to spot doubles.", "view|event|click"], ["Count per article and time bucket", "The heart of the solution.", "bucket|count|window|per (minute|hour)"], ["The finished list", "Worked out ahead of time, read by everyone.", "top.?(k|list|10)|list|rank|result"]],
    model: `<ul><li><b>Article</b>: exists already</li><li><b>View</b>: article id, time, and an id of its own</li><li><b>Bucket</b>: how often one article was read in one minute</li><li><b>Top list</b>: the finished ranking, made once a minute</li></ul>`,
  },
  api: {
    ask: [["Should the page wait until a view is counted?", "No. The server puts it on the log and answers 202 at once. Nobody needs the result."]],
    check: [["Send a view", "POST /views, answered at once with 202 Accepted. Or taken from the server's own logs.", "post.{0,20}(view|event)|/views|202|beacon"], ["Get the top list", "GET /articles/top?window=8h&limit=10. Set a maximum for limit.", "get.{0,20}(top|article)|/top|limit"], ["The answer says how old it is", "asOf: 14:05. The client can show it, and you can check it.", "as.?of|updated|generated|timestamp"]],
    model: `<pre>POST /views                          { viewId, articleId }
  → 202 Accepted

GET /articles/top?window=8h&amp;limit=10
  → { asOf: "14:05", articles: [ { id, title, views }, … ] }</pre>`,
  },
  hld: {
    ask: [["Why not simply ask the database: GROUP BY article for the past 8 hours, ORDER BY count?", "At 100 million views a day, that reads 33 million rows for each visitor. Even once a minute it's a lot of work done again and again, although only one minute has changed."], ["Why is there a log such as Kafka in the middle?", "It takes the peaks, the counters can be restarted without losing views, and you can count again from the log if something was wrong."]],
    check: [
      ["Views go to a log or queue first", "Kafka, with the article id as key, so that one article is counted in one place.", "kafka|queue|stream|kinesis|log"],
      ["Counters add up views per article and per minute", "In memory, saved every few seconds.", "aggregat|counter|consumer|flink|count"],
      ["The 8 hours are made of small buckets", "480 buckets of a minute, or 96 of five minutes. Add the new one, subtract the one that falls out.", "bucket|per.?minute|480|96|subtract|slid"],
      ["The list is worked out ahead of time", "By a job once a minute, not when a visitor asks.", "precomput|ahead|every minute|cron|job|materiali|sorted.?set|heap"],
      ["The list is read from a cache", "One small value that is the same for all visitors. A CDN can hold it as well.", "cache|redis|cdn"],
    ],
    model: `<p>Each view goes to Kafka, with the article id as its key. Counters read it and keep one number per article and minute. Once a minute every counter adds its newest bucket to a running total, subtracts the bucket that is now older than eight hours, and hands over its own top 100. A small job merges those lists and stores the result in a cache, where the front page reads it.</p>`,
    flow: {
      h: 340, nodes: { u: [80, 90, "Reader", "opens an article", "client"], v: [255, 90, "View service", "answers 202", "server"], k: [440, 90, "Kafka", "key: article id", "queue"], a: [640, 90, "Counters", "one per partition", "server"], b: [640, 270, "Minute buckets", "article, minute, n", "db"], j: [440, 270, "Ranking job", "once a minute", "server"], c: [255, 270, "Cache", "the top 100", "cache"], f: [80, 270, "Front page", "GET /articles/top", "client"] },
      edges: [["u", "v"], ["v", "k"], ["k", "a"], ["a", "b"], ["b", "j"], ["j", "c"], ["c", "f"]],
      steps: [
        { path: ["u", "v", "u"], tag: "view", note: "Somebody opens an article. The view service answers <b>202</b> at once, and nobody waits for the count." },
        { path: ["v", "k"], tag: "A-17", note: "The view goes to Kafka with the <b>article id as key</b>. All views of one article end up in the same partition." },
        { path: ["k", "a"], tag: "+1", note: "A counter reads its partition and adds up in memory: article 17, minute 14:05, 312 views." },
        { path: ["a", "b"], tag: "312", note: "Every few seconds it saves the buckets, together with <b>how far it has read</b>." },
        { path: ["b", "j"], tag: "+ new − old", note: "Once a minute: <b>add</b> the newest bucket to the total and <b>subtract</b> the one from eight hours ago." },
        { path: ["j", "c", "f"], tag: "top 100", tone: "ok", note: "The finished list goes to the cache. A million visitors read one small value." },
      ],
    },
  },
  deep: {
    ask: [["One article goes viral and gets half of all views. What breaks?", "Its Kafka partition and the counter behind it. Let the view service add up for a second and send “article 17: +4,000” instead of 4,000 messages. That's 1 message a second per server, however popular the article is."], ["A counter crashes and restarts. Are views lost or counted twice?", "It saves its buckets and its position in Kafka together, in one transaction. After a restart it reads on from that position, and both fit."], ["Each counter gives you its top 100. Can you just merge them?", "Yes, because all views of one article are in one partition, so its total is complete there. If you had spread an article over several, you'd have to add up its parts first."], ["When would you use a count-min sketch?", "When there are far more different things than fit in memory, such as search words, and roughly right is enough. A million articles are only some megabytes, so here exact is fine."]],
    check: [
      ["Slides cheaply: add the new bucket, subtract the old one", "Two small steps a minute instead of adding up eight hours again.", "subtract|minus|expire|evict|drop.{0,15}bucket|add.{0,30}(new|old)"],
      ["One very popular article doesn't overload a partition", "Add up in the view service first, or spread the key and merge.", "hot|viral|pre.?aggregat|batch|salt|suffix|spread"],
      ["Crashes neither lose nor double views", "Position and counts are saved together. Or views have ids and are counted once.", "offset|checkpoint|idempot|exactly|dedup|duplicate|twice"],
      ["Late views", "Count by the time of the event, and leave a bucket open for a minute or two.", "late|event.?time|watermark|grace"],
      ["Merging the lists of several counters", "Right only if each article is counted in one place.", "merge|combine|shard|partition"],
      ["How much memory it takes", "1 million articles × 480 minutes × 8 bytes is 4 GB at the very most. Most buckets are empty.", "\\bgb\\b|\\bmb\\b|memory|bytes"],
      ["What readers see if the pipeline stops", "The last list, with its time. An old list is better than none.", "stale|last list|as.?of|fallback|old list|pipeline.{0,20}(down|stop)"],
    ],
    dives: [
      ["Keeping the window", [["Count again from raw views", "Exact and simple", "33 million rows each time"], ["Buckets, add all of them each minute", "Simple, nothing to go wrong", "480 numbers per article, every minute"], ["Running total: add new, subtract old", "Two steps a minute", "A mistake stays in the total. Work it out fresh once an hour"]], "The running total, with a fresh sum once an hour."],
      ["Exact or roughly", [["A number per article", "Exact", "Grows with the number of articles"], ["Count-min sketch and a heap", "Small, always the same size", "Can count too high, never too low. Taking the old bucket away needs one sketch per bucket"]], "A number per article. A million of them fit in memory easily."],
      ["A viral article", [["Do nothing", "No work", "One partition falls behind, and exactly the top article is wrong"], ["Add a random suffix to the key", "Spreads the load", "Parts have to be added up before ranking"], ["Add up in the view service for one second", "Fewer messages for everything", "Up to a second of views is lost if that server dies"]], "Add up in the view service."],
    ],
  },
},
{
  id: "fedex", n: 2, name: "FedEx", hi: "Local Delivery Service", src: "p-delivery", focus: "Package tracking, state changes, location queries", topics: ["composite", "queues", "partition"], book: [310, 186, 330, 417], lab: { k: "scans", title: "Scans that arrive late" },
  differs: "Hello Interview's problem is a bit different: a shop that delivers within an hour. Read it for “which places are near me” and for not selling the last item twice. This breakdown is about following a package.",
  prompt: "Design the system that follows packages for a delivery company such as FedEx. Drivers and sorting centers scan packages, and customers want to know where theirs is.",
  req: {
    ask: [["Does the scanner always have a connection?", "No. A driver in a basement scans now and sends later. So events arrive late and in the wrong order, and that shapes the whole design."], ["Should customers see the truck moving on a map?", "Only on the day of delivery, for packages that are in the truck. That keeps the live part small."]],
    check: [
      ["Scanners report what happens to a package", "Picked up, arrived, left, out for delivery, delivered.", "scan|event|status update"],
      ["Customers see the state and history by tracking number", "The most common request by far, and it needs no login.", "track|status|history|where"],
      ["Find places nearby", "Drop-off points around me, or the truck on the delivery day.", "near|location|drop.?off|map|geo|radius"],
      ["Customers are told about changes", "Mail, text or push when it's out for delivery or delivered.", "notif|email|sms|push|alert|message|told"],
      ["Scans a second, with a number", "15 million packages a day × 15 scans is about 2,600 a second, 10,000 at peak.", "\\d+\\s*(k|m|million|,000).{0,30}(scan|package|event|/s|sec|day)"],
      ["No scan is ever lost", "It proves who had the package. Tracking may be some seconds behind, but nothing may be missing.", "lost|durab|never lose|loss"],
      ["Works with late, doubled and mixed-up scans", "Scanners are offline now and then.", "offline|late|out.?of.?order|duplicate|twice"],
    ],
    model: `<p><b>Users can</b></p><ul><li>scan a package (drivers and staff)</li><li>see where a package is and where it has been, by tracking number</li><li>find drop-off points nearby, and follow the truck on the delivery day</li><li>get a message when something important happens</li></ul><p><b>It has to be</b></p><ul><li>big enough: 15 million packages a day with 15 scans each, about 2,600 scans a second and 10,000 at peak</li><li>safe: a scan is never lost, even if the scanner was offline for hours</li><li>fresh: a scan shows up within 5 seconds</li><li>fast and there: tracking answers under 200 ms, and old data is better than an error</li></ul><p><b>Left out:</b> prices, payment, planning the routes.</p>`,
  },
  ent: {
    ask: [["Is the status a property of the package, or something else?", "The truth is the list of scans. The status is worked out from it and saved with the package only to make reading fast."]],
    check: [["Package", "Tracking number, from, to, service.", "package|shipment|parcel"], ["Scan (event)", "What happened, when and where. Only ever added, never changed.", "scan|event"], ["Place", "Sorting center or drop-off point, with coordinates.", "facilit|center|location|place|hub|depot|drop"], ["Truck or driver", "With the newest position.", "truck|vehicle|driver|courier"]],
    model: `<ul><li><b>Package</b>: tracking number, from, to, and the current status</li><li><b>Scan</b>: what happened to which package, when and where. Only added, never changed</li><li><b>Place</b>: a sorting center or drop-off point, with coordinates</li><li><b>Truck</b>: its newest position, and the packages in it</li></ul>`,
  },
  api: {
    ask: [["The scanner sends 40 scans, and the connection breaks before your answer. What does it do?", "It sends all 40 again. Each has an id that the scanner made, so the server saves each one only once."]],
    check: [
      ["Scanners send scans in groups, each with its own id", "POST /scans with a list. The id comes from the scanner, so sending again does no harm.", "post.{0,20}scan|/scans|batch|event.?id|idempot"],
      ["Scans carry the time of the scan", "Not only the time of arrival, which can be hours later.", "scanned.?at|event.?time|device.?time|occurred|timestamp"],
      ["Track by number", "GET /packages/{trackingNumber} gives the status and the history.", "get.{0,25}(package|track)|/track"],
      ["Search nearby", "GET /places?lat=&lng=&radius=", "lat|lng|radius|nearby|/places|/locations"],
      ["Create a shipment", "POST /packages gives back the tracking number.", "post.{0,20}(package|shipment)|create"],
    ],
    model: `<pre>POST /packages                        { from, to, service } → { trackingNumber }

POST /scans                           (scanner login)
  [ { scanId, trackingNumber, type: "ARRIVED", placeId, scannedAt }, … ]

GET  /packages/{trackingNumber}       → { status, expected, history: [ … ] }
GET  /places?lat=40.7&amp;lng=-74.0&amp;radius=5km&amp;type=dropoff
PUT  /trucks/{truckId}/position       { lat, lng, at }        every 10 seconds</pre>`,
  },
  hld: {
    ask: [["Which key does the scan table have, and why?", "The tracking number as partition key and the scan time as sort key. The main question is “everything about this package, in order”, and that's one read on one machine."], ["Why not update the status directly when a scan comes in?", "You'd lose the history, and a late scan could overwrite a newer one. Save the scan first, then work out the status from it."]],
    check: [
      ["Scans go to a log first", "Kafka, with the tracking number as key: nothing gets lost at a peak, and the scans of one package stay together.", "kafka|queue|stream|log"],
      ["Scans are stored by tracking number and time", "Partition key and sort key. Cassandra or DynamoDB fit well.", "partition|sort.?key|cassandra|dynamo|tracking.?number.{0,30}(key|time|index)"],
      ["The current status is kept ready", "Worked out from the scans, saved with the package, cached for reading.", "current|status|materiali|cache|read model"],
      ["Notifications are a reader of their own on the log", "If the mail service is slow, tracking doesn't notice.", "notif|consumer|email|sms"],
      ["Places are searched by position", "PostGIS or geohash. A few thousand places also fit in memory.", "geohash|postgis|geo|quad|h3|spatial"],
      ["Truck positions live apart from the scans", "Only the newest one counts, so Redis and not the main database.", "redis|position|truck|vehicle|driver"],
    ],
    model: `<p>Scanners send groups of scans to the scan service, which puts them on Kafka with the tracking number as key and only then says OK. The tracking worker saves each scan under (tracking number, time) and updates the status, if the scan is newer than what it knows. A second reader sends the messages to customers. The tracking page reads from a cache, and behind it from the table. Drop-off points are in Postgres with an index for positions (PostGIS), and the newest position of each truck is in Redis.</p>`,
    flow: {
      h: 350, nodes: { s: [80, 80, "Scanner", "may be offline", "client"], i: [260, 80, "Scan service", "checks, says OK", "server"], k: [450, 80, "Kafka", "key: tracking no.", "queue"], w: [650, 80, "Tracking worker", "works out status", "server"], d: [650, 270, "Scans and status", "tracking no., time", "db"], n: [450, 180, "Notifier", "mail, text, push", "ext"], a: [260, 270, "Tracking API", "", "server"], h: [450, 285, "Cache", "by tracking no.", "cache"], c: [80, 270, "Customer", "where is it?", "client"] },
      edges: [["s", "i"], ["i", "k"], ["k", "w"], ["w", "d"], ["k", "n"], ["c", "a"], ["a", "h"], ["h", "d"]],
      steps: [
        { path: ["s", "i"], tag: "40 scans", note: "The scanner is online again and sends 40 scans, each with <b>its own id</b> and the time it was made." },
        { path: ["i", "k", "i", "s"], tag: "saved", tone: "ok", note: "The service says OK only <b>after</b> Kafka has them. If the answer gets lost, the scanner sends them again." },
        { path: ["k", "w"], tag: "1Z-88", note: "The key is the tracking number, so all scans of one package go to <b>the same worker</b>." },
        { path: ["w", "d"], tag: "insert", note: "It saves the scan and changes the status <b>only if this scan is newer</b> than the last one." },
        { path: ["k", "n"], tag: "delivered", note: "A second reader sends messages. If it falls behind, tracking isn't affected." },
        { path: ["c", "a", "h", "a", "c"], tag: "1Z-88", tone: "ok", note: "The customer asks. Most answers come from the cache, others from one partition of the table." },
      ],
    },
  },
  deep: {
    ask: [["“Delivered” arrives before “out for delivery”. What does the customer see?", "Delivered. The status comes from the scan with the newest scan time, not from the one that arrived last. The late scan is put in its place in the history and the status stays."], ["100,000 trucks send their position every 10 seconds. Where does that go?", "10,000 writes a second, and only the newest one matters. Redis with GEOADD, and a copy for the record goes from Kafka to cheap storage. Never into the scan table."], ["How do you find the drop-off points within 5 km?", "Geohash: nearby places share the beginning of their code. Look in the cell and its eight neighbours, then check the real distance. For a few thousand places, all of them in memory work as well."], ["Can a stranger try out tracking numbers and find other people's packages?", "Make numbers long and random with a check digit, limit tries per address, and show only the city and status without a login. The full address needs one."]],
    check: [
      ["Late scans don't turn the status back", "Compare scan times: update only WHERE last_scan_at < the new one.", "out.?of.?order|late|newer|last.?(scan|event)|event.?time"],
      ["The same scan twice counts once", "The scan id is unique. Saving it again changes nothing.", "duplicate|dedup|idempot|twice|unique"],
      ["The allowed steps between states", "Created, picked up, in transit, out for delivery, delivered, and also returned or failed. Skipping is allowed because scans can be missing.", "state|transition|machine|in.?transit"],
      ["How the search by position works", "Geohash, PostGIS or a tree, and the check of the neighbour cells.", "geohash|postgis|quad|h3|spatial|neighbo"],
      ["Truck positions: only the newest, in memory", "10,000 writes a second in Redis.", "redis|geoadd|newest|latest|in.?memory"],
      ["A customer gets each message once", "Save (package, status) as sent under a unique key before sending.", "once|outbox|dedup|unique|already sent"],
      ["What happens to old packages", "After 90 days to cheap storage. Hot data stays small.", "archive|cold|retention|ttl|old|90 days|s3"],
    ],
    dives: [
      ["Scans in the wrong order", [["Last to arrive wins", "Simple", "A late scan turns “delivered” back to “in transit”"], ["Only allowed steps between states", "Catches nonsense", "Refuses real scans when one before it is missing"], ["Newest scan time wins, all are kept", "Right at the end, whatever the order", "Trusts the scanner's clock. Correct it when it connects"]], "Keep all, and the newest scan time decides."],
      ["Places near me", [["Compare the distance to every place", "No index needed", "Fine for thousands, too slow for millions"], ["Geohash in a normal index", "Works in every database", "Cells have edges, so you also ask the neighbours"], ["PostGIS", "Exact shapes and distances", "One more thing in your database"]], "PostGIS for places, Redis GEO for trucks, which move all the time."],
      ["The status", [["Work it out on each read", "Always right", "Reads the whole history each time"], ["Save it with each scan", "One quick read", "Two things that must fit: save both in one transaction, or make it again from the scans"]], "Save it. The scans remain the truth."],
    ],
  },
},
{
  id: "robinhood", n: 3, name: "Robinhood", hi: "Robinhood", src: "p-robinhood", premium: true, focus: "Real-time price updates, order consistency", topics: ["races", "contention", "queues"], book: [425, 186, 218, 63], lab: { k: "order", title: "The connection breaks" },
  prompt: "Design a trading app such as Robinhood. Users see live stock prices and place orders. We aren't an exchange ourselves: orders go to one through its API, and it tells us what happened.",
  req: {
    ask: [["What is worse: a price that's a second old, or an order that is placed twice?", "The order. Prices may be a moment late, money may not be wrong. So the two halves of the system get different designs."], ["May we open one connection to the exchange for each user?", "No, connections are few and expensive. We take the feed once and spread it ourselves."]],
    check: [
      ["See live prices", "For the stocks a user is looking at.", "price|quote|live|real.?time"],
      ["Place an order: market and limit", "Buy or sell, how many, and at which price at most.", "order|buy|sell|limit|market"],
      ["Cancel an order and see its status", "Orders can wait for hours or be filled in parts.", "cancel|status|history|list"],
      ["Prices are fast, with a number", "Under 200 ms from the exchange to the screen.", "\\d+\\s*ms|latency"],
      ["Orders are consistent", "Never placed twice, never lost, always the same as at the exchange.", "consisten|exactly|never|twice|lost|correct"],
      ["The load, with a number", "20 million users a day, thousands of stocks, and a big peak when the market opens.", "\\d+\\s*(k|m|million|,000)|peak|open"],
      ["Few connections to the exchange", "They cost money and are limited.", "few|limit.{0,20}connection|one connection|exchange"],
    ],
    model: `<p><b>Users can</b></p><ul><li>see live prices of the stocks on their screen</li><li>place and cancel market and limit orders</li><li>see their orders and what became of them</li></ul><p><b>It has to be</b></p><ul><li>correct with orders: never twice, never lost, the same as at the exchange. Here we'd rather refuse than be wrong</li><li>quick with prices: under 200 ms to the screen. A moment late is fine</li><li>big enough: 20 million users a day, 5 million at the same time when the market opens, 10,000 orders a second at peak</li><li>modest: few connections to the exchange</li></ul><p><b>Left out:</b> matching buyers and sellers (the exchange does that), deposits, options, news.</p>`,
  },
  ent: {
    ask: [["Is one order always one trade?", "No. An order for 100 can be filled with 60 now and 40 later, at different prices. So a trade is an entity of its own."]],
    check: [["Stock (symbol)", "AAPL, with its newest price.", "symbol|stock|ticker"], ["Order", "Who, what, how many, status, and the number it has at the exchange.", "order"], ["Trade (fill)", "A part of an order that was carried out, with its price.", "trade|fill|execution"], ["User and account", "How much money is there, and how much of it is reserved.", "user|account|balance|position|portfolio"]],
    model: `<ul><li><b>Stock</b>: symbol and newest price</li><li><b>Order</b>: who, what, how many, limit, status, our id and the exchange's id</li><li><b>Trade</b>: a part of an order that was filled, with amount and price</li><li><b>Account</b>: money that is free, money that is reserved, and the stocks held</li></ul>`,
  },
  api: {
    ask: [["The user taps “Buy” and the train enters a tunnel. The app sends the order again. How do you keep it at one order?", "The app makes an order id before the first try and sends the same one again. It's unique in our table, so the second request gets the first order back."]],
    check: [
      ["Prices are pushed: SSE or WebSocket", "SSE is enough, since prices only go from the server to the client.", "sse|websocket|stream|push|event.?source"],
      ["Place an order with an id made by the client", "POST /orders with clientOrderId. Sending it again gives back the same order.", "client.?order.?id|idempot|post.{0,15}order"],
      ["Cancel", "DELETE /orders/{id}. It's only a wish: the exchange may have filled it already.", "delete|cancel"],
      ["List orders, page by page", "GET /orders with a cursor.", "get.{0,15}order|cursor|page|pagina"],
      ["Prices are whole cents or decimals, never floats", "0.1 + 0.2 isn't 0.3 in floating point.", "cent|decimal|integer|float"],
    ],
    model: `<pre>GET    /prices?symbols=AAPL,TSLA        (SSE stays open)
  ← { symbol: "AAPL", price: "187.42", at }

POST   /orders
  { clientOrderId, symbol, side: "buy", type: "limit", quantity: 10, limitPrice: "187.00" }
  → 201 { orderId, status: "pending" }

DELETE /orders/{orderId}                 → 202 { status: "cancel_pending" }
GET    /orders?cursor=…</pre><p>Prices are decimals, sent as text and never as floats.</p>`,
  },
  hld: {
    ask: [["5 million phones are connected. How does a new AAPL price get to those that show it?", "One processor reads the feed and publishes on a Redis channel per stock. Each connection server subscribes only to stocks that its own phones look at, and passes the price on to them."], ["When do you save the order: before or after you call the exchange?", "Before, as “pending”. If we call first and then crash, the exchange has an order that we know nothing about."]],
    check: [
      ["One reader takes the exchange's feed", "And publishes to our own servers.", "feed|processor|one connection|ingest"],
      ["Prices are spread by pub/sub to the connection servers", "A channel per stock. Servers subscribe only to what their users look at.", "pub.?sub|channel|subscri|fan.?out"],
      ["Orders are in a database with transactions", "Postgres, split by user when it gets too big.", "postgres|sql|transaction|acid|mysql"],
      ["The order is saved before the exchange is called", "Pending first, then the call, then the exchange's id.", "pending|before|first.{0,20}(save|write|store)"],
      ["Trades come back on a second path", "The exchange tells us later what was filled, and a worker updates the order.", "trade|fill|execution|webhook|worker|come back"],
    ],
    model: `<p>There are two halves. <b>Prices:</b> one processor holds the connection to the exchange, keeps the newest price per stock in Redis and publishes changes. Connection servers pass them to phones by SSE. <b>Orders:</b> the order service saves the order as pending and reserves the money in the same transaction, then sends it to the exchange. What happens after that arrives on a trade feed, and a worker updates the order.</p>`,
    flow: {
      h: 370, nodes: { p: [80, 190, "Phone", "", "client"], c: [250, 70, "Price servers", "SSE", "server"], r: [430, 70, "Redis", "price, pub/sub", "cache"], f: [600, 70, "Price processor", "", "server"], x: [685, 200, "Exchange", "its API and feeds", "ext"], o: [260, 200, "Order service", "", "server"], d: [420, 325, "Orders", "Postgres", "db"], t: [610, 325, "Trade worker", "", "server"] },
      edges: [["p", "c"], ["c", "r"], ["r", "f"], ["f", "x"], ["p", "o"], ["o", "d"], ["o", "x"], ["x", "t"], ["t", "d"]],
      steps: [
        { path: ["x", "f", "r"], tag: "AAPL 187.42", note: "The processor holds <b>one</b> connection to the exchange. It saves the newest price and publishes it." },
        { path: ["r", "c", "p"], tag: "187.42", tone: "ok", note: "Only servers with phones that show AAPL get the message, and pass it on by <b>SSE</b>." },
        { path: ["p", "o"], tag: "buy 10", note: "The user taps Buy. The app sends a <b>clientOrderId</b> that it keeps for every retry." },
        { path: ["o", "d"], tag: "pending", note: "One transaction: <b>reserve the money</b> and save the order as pending. Only then do we go outside." },
        { path: ["o", "x"], tag: "order", note: "Now the order goes to the exchange, with the same id. If the answer is lost, we can <b>ask for it by that id</b>." },
        { path: ["x", "t", "d"], tag: "filled 10", tone: "ok", note: "Later the exchange reports the trade. The worker sets the order to filled and turns reserved money into stocks." },
      ],
    },
  },
  deep: {
    ask: [["You send the order to the exchange and the call times out. Was it placed?", "You don't know, and both guesses can be wrong. Leave it pending, and ask the exchange for the order with our clientOrderId. A worker does this for every order that is pending for more than a few seconds."], ["A user with $100 places two orders for $80 at the same moment. What happens?", "One conditional update: SET free = free − 80, reserved = reserved + 80 WHERE free >= 80. The second one changes no row, so that order is refused."], ["The user cancels, and at that moment the order is filled. Who wins?", "The exchange. We show “cancel pending”, send the wish and wait. If the trade was faster, the order is filled and we say so."], ["AAPL changes 500 times a second. Do you send all of that to the phone?", "No. Nobody can read it. Each connection server sends only the newest price, at most a few times a second."]],
    check: [
      ["A timeout means “unknown”", "Neither placed nor failed. Ask the exchange with the same id.", "timeout|time.?out|unknown|reconcil|ask the exchange"],
      ["A worker compares pending orders with the exchange", "It repairs what a crash left behind.", "reconcil|sweep|pending.{0,40}(check|worker|job)|cleanup"],
      ["The same money can't be spent twice", "Reserve it with a conditional update, in the transaction that saves the order.", "reserv|balance|buying.?power|where.{0,20}>=|hold"],
      ["Cancel and fill at the same time", "The exchange decides. Until then the status is “cancel pending”.", "cancel.{0,40}(race|fill|pending)|pending.?cancel"],
      ["Subscribes only to stocks somebody looks at", "And stops when the last one leaves.", "only.{0,30}(symbol|stock|subscri)|subscri|unsubscri"],
      ["Sends only the newest price, some times a second", "Slow phones skip prices and don't fall behind.", "throttl|conflat|batch|newest|latest|debounce|sample|times a second"],
      ["The peak when the market opens", "Extra servers before it, not after. A queue in front of the exchange keeps its limits.", "peak|open|scale|queue|spike|burst"],
    ],
    dives: [
      ["The call to the exchange times out", [["Try again with a new id", "Simple", "May buy twice"], ["Mark it as failed", "Clear for the user", "The exchange may have it, and we don't"], ["Leave it pending, ask by clientOrderId", "Always ends up right", "The user sees “pending” for some seconds"]], "Leave it pending and ask."],
      ["Getting prices to phones", [["Phones ask every second", "Simple", "5 million requests a second, mostly for nothing"], ["WebSocket", "Both ways", "We only need one way"], ["SSE", "Plain HTTP, reconnects by itself", "Only from server to client"]], "SSE, with the newest price sent right after connecting."],
      ["Knowing which order a trade belongs to", [["Search by the exchange's id", "Fits their feed", "A trade can arrive before we saved that id"], ["Search by our clientOrderId", "We know it from the start", "The exchange has to send it back, and most do"]], "Our own id. If the order isn't found, put the trade back and try again soon."],
    ],
  },
},
{
  id: "google-docs", n: 4, name: "Google Docs", hi: "Google Docs", src: "p-docs", premium: true, focus: "Concurrent editing, conflict resolution", topics: ["splitbrain", "partition", "leader"], book: [425, 59, 186], lab: { k: "ot", title: "Two people type at once" },
  prompt: "Design an editor like Google Docs. Several people open the same document, type at the same time, and see each other's changes and cursors.",
  req: {
    ask: [["How many people edit the same document at once?", "At most 100. Others can read. This small number is what allows one server per document."], ["Two people type in the same place at once. What should happen?", "Both texts stay, and everyone ends up with the same document. Which one comes first doesn't matter much, only that it's the same for all."]],
    check: [
      ["Create and open documents", "Opening one gives you the newest version.", "create|open"],
      ["Several people edit at the same time", "And see each other's changes at once.", "edit|concurrent|same time|collab|simultan"],
      ["See others' cursors", "Who is here and where.", "cursor|presence|who is|where (the )?others"],
      ["Everyone ends up with the same text", "Convergence. For a moment screens may differ, in the end they don't.", "same (text|doc|state|for all)|converge|eventual|consisten"],
      ["Changes show up fast, with a number", "Under 100 ms feels live.", "\\d+\\s*ms|latency"],
      ["A limit of editors per document", "100. It makes the hard part much smaller.", "\\d+.{0,20}(editor|people|user).{0,20}(doc|same)|100|limit"],
      ["Saved text is never lost", "Even if a server dies while people type.", "durab|lost|never lose|persist"],
    ],
    model: `<p><b>Users can</b></p><ul><li>create and open a document</li><li>edit it together with others, at the same time</li><li>see where the others are</li></ul><p><b>It has to be</b></p><ul><li>the same for all in the end, whatever order the changes arrive in</li><li>live: under 100 ms until others see a change</li><li>safe: what we have confirmed is never lost</li><li>big enough: millions of open documents, but at most 100 editors in one</li></ul><p><b>Left out:</b> formatting, comments, rights in detail, the version history page.</p>`,
  },
  ent: {
    ask: [["Do you store the text, or the changes?", "Both. The changes are the truth and are only ever added. A snapshot of the text now and then makes opening fast."]],
    check: [["Document", "Title, owner, rights. The text is somewhere else.", "document|\\bdoc"], ["Operation (edit)", "Insert or delete, at which place, based on which version.", "operation|\\bop|edit|change"], ["Snapshot", "The full text at one version.", "snapshot|version"], ["Cursor", "Only in memory. Nobody needs it tomorrow.", "cursor|presence|editor"]],
    model: `<ul><li><b>Document</b>: title, owner, rights</li><li><b>Operation</b>: “insert ‘x’ at 5”, who did it, and on which version</li><li><b>Snapshot</b>: the whole text at one version</li><li><b>Cursor</b>: who is where. Never saved</li></ul>`,
  },
  api: {
    ask: [["Why WebSocket here, when SSE was enough for prices?", "Because the client sends all the time, too: every few letters and every move of the cursor. One connection for both ways fits better."]],
    check: [
      ["Normal requests to create and open", "POST /docs and GET /docs/{id}.", "post.{0,10}/?doc|get.{0,10}/?doc|/docs"],
      ["A WebSocket for editing", "Both sides send often.", "websocket|ws:|wss|socket"],
      ["Operations say which version they're based on", "Without it the server can't know what the author had on screen.", "version|revision|base"],
      ["Operations have an id, and the server confirms them", "After a reconnect the client sends again what wasn't confirmed.", "\\back\\b|confirm|op.?id|acknowledg"],
    ],
    model: `<pre>POST /docs                 → { docId }
GET  /docs/{docId}         → { version: 812, text, socketUrl }

WS   /docs/{docId}
  → { type: "op", opId, base: 812, insert: "x", at: 5 }
  ← { type: "ack", opId, version: 813 }
  ← { type: "op", version: 814, delete: 3, at: 40, by: "Ben" }
  ↔ { type: "cursor", at: 6 }</pre>`,
  },
  hld: {
    ask: [["Why not send the whole text and save the last one?", "Two people save within a second and the first one's work is gone. And you'd send a whole book for each letter."], ["Ana and Ben are connected to different servers. How do they see each other's changes?", "They aren't. All editors of a document go to the same server, chosen from the document id. It puts the changes in one order."]],
    check: [
      ["Only changes are sent, not the text", "Insert and delete with a position.", "operation|\\bop|insert|delta|change|diff"],
      ["All editors of a document meet on one server", "It decides the order. Chosen by consistent hashing of the document id.", "same server|one server|consistent.?hash|sticky|owner|route"],
      ["The server adapts operations to each other", "Operational transformation. Or CRDTs, which need no order.", "transform|\\bot\\b|crdt|adapt"],
      ["Operations are saved before they're confirmed", "Added to a log under (document, version).", "log|append|save|persist|cassandra|before"],
      ["Changes go to all other editors", "And cursors too, without saving them.", "broadcast|push|send.{0,20}(other|all)|fan"],
      ["Snapshots for opening a document", "The last snapshot plus the operations since then.", "snapshot|compact|checkpoint"],
    ],
    model: `<p>The client gets the text and then connects by WebSocket to the server that owns this document. Each change is an operation with the version it's based on. The server adapts it to what has happened since, gives it the next version, adds it to the log, confirms it, and sends it to the others. Now and then a job writes a snapshot, so that opening doesn't have to start from the first letter.</p>`,
    flow: {
      h: 340, nodes: { a: [80, 80, "Ana", "", "client"], b: [80, 260, "Ben", "", "client"], g: [255, 170, "Gateway", "by document id", "net"], s: [440, 170, "Document server", "one per document", "server"], l: [650, 80, "Operation log", "doc, version", "db"], n: [650, 260, "Snapshots", "S3", "ext"] },
      edges: [["a", "g"], ["b", "g"], ["g", "s"], ["s", "l"], ["s", "n"], ["l", "n"]],
      steps: [
        { path: ["n", "s", "g", "a"], tag: "v812", note: "Ana opens the document: the last <b>snapshot</b> plus the few operations since then." },
        { path: ["a", "g", "s"], tag: "insert x at 5", note: "She types. Her screen changes at once, and the operation goes to the <b>one server</b> that owns this document." },
        { path: ["s", "l"], tag: "v813", note: "The server adapts it to what Ben just did, gives it <b>version 813</b> and saves it." },
        { path: ["s", "g", "a"], tag: "ack", tone: "ok", note: "Now it's safe, so Ana gets the confirmation." },
        { path: ["s", "g", "b"], tag: "insert x at 5", tone: "ok", note: "Ben gets the operation. If he has typed something meanwhile, <b>his app adapts it</b>, too." },
        { path: ["l", "n"], tag: "snapshot", note: "Every few hundred operations a job writes a new snapshot. The log can then be cut." },
      ],
    },
  },
  deep: {
    ask: [["The text is “cat”. Ana inserts “s” at 3, Ben deletes the “c” at 0, at the same time. What goes wrong without care?", "On Ben's screen the text is “at”. Ana's “insert at 3” points past the end there. It has to become “insert at 2”, because one letter before it is gone. Then both have “ats”."], ["OT or CRDT?", "OT: small operations and a simple text, but it needs one server to set the order. CRDT: each letter has its own id, works without a server and offline, but takes more memory. We have a server per document, so OT. For an offline-first editor I'd take a CRDT."], ["The document server dies while 50 people type. What happens?", "The clients reconnect and the gateway sends them to the next server on the ring. It loads the snapshot and the log. The clients send again what wasn't confirmed, and the ids keep anything from being added twice."], ["For a moment, two servers both think that they own the document. Now what?", "Both want to write version 814. The log has (document, version) as a unique key, so only one succeeds. The other one learns that it isn't the owner any more. That's fencing."]],
    check: [
      ["Explains with an example why positions have to be adapted", "Someone deletes a letter before yours, so your 3 becomes a 2.", "position|index|shift|offset|adjust|transform"],
      ["OT or CRDT, with a reason", "OT needs one place that sets the order. CRDT doesn't, and takes more memory.", "\\bot\\b.{0,80}crdt|crdt.{0,80}\\bot\\b|operational|crdt"],
      ["What happens when the document server dies", "Reconnect, load, send again what wasn't confirmed.", "reconnect|crash|dies|fail.?over|resend|unack"],
      ["Two owners at the same time do no harm", "The unique key (document, version) lets only one write.", "split|fenc|unique|two owner|two server|conditional"],
      ["Opening stays fast after a million changes", "Snapshot plus the newest operations, and cutting the log.", "snapshot|compact|trim"],
      ["Many open connections", "Millions of WebSockets over many servers. Each document needs little.", "connection|websocket|millions|scale|consistent.?hash"],
      ["Cursors take another way", "Not saved, sent a few times a second, and it's fine to lose one.", "cursor|presence|ephemeral|not saved|in.?memory"],
    ],
    dives: [
      ["Two people change the same place", [["Lock the paragraph", "No conflicts", "People wait for each other, and that isn't “together”"], ["Last one wins", "Simple", "Someone's text disappears"], ["Operational transformation", "Small messages, text stays simple", "Needs one server that sets the order. Hard to write correctly"], ["CRDT", "Any order, offline, no center", "An id per letter: more memory, and deleted letters stay as marks"]], "OT, because each document has its server anyway."],
      ["Finding the document's server", [["Any server, linked by pub/sub", "Easy to spread", "Nobody sets the order"], ["Consistent hashing by document id", "Everyone finds it without asking", "When servers come and go, documents move and clients reconnect"]], "Consistent hashing, with the member list in etcd or ZooKeeper."],
      ["Opening a long document", [["Replay all operations", "Nothing else to store", "Gets slower for ever"], ["Snapshot plus the newest operations", "Always fast", "A job to write them, and a version so both fit together"]], "Snapshots every few hundred operations, and when the last editor leaves."],
    ],
  },
},
];
/** The five of the study plan first, then more of them by level. */
export const PROBLEMS = [...PLANNED, ...EASY, ...MEDIUM, ...HARD];
export const problem = id => PROBLEMS.find(p => p.id === id);
