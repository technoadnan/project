/* More problems, medium, second half. The same shape as in problems.js. */
export const MEDIUM2 = [
{
  id: "notifications", n: 15, level: "Medium", name: "Notification system", aka: "Push, SMS and email service, Twilio", hi: "Notification System", src: "p-notifications", focus: "Several channels, priorities, no message twice", topics: ["queues", "ratelimit", "races"], book: [69, 206, 419, 186], lab: { k: "queue", title: "Crash the worker" },
  prompt: "Many teams in our company want to tell users something: a login code, a delivery, a sale. Design one service that sends all these messages by push, SMS and email.",
  req: {
    ask: [["Are all messages equally urgent?", "No. A login code has to arrive in seconds. A sale may take an hour. If both wait in the same line, a sale to 20 million people blocks every login."], ["May a user get the same message twice?", "Better not, and never for a payment. But losing a login code is worse. So: at least once, and we do what we can against doubles."]],
    check: [
      ["Send by push, SMS and email", "", "push|sms|email"],
      ["Users choose what they want", "And can say no to advertising. That's the law in many countries.", "prefer|opt|setting|unsubscribe|choose"],
      ["Send to one person or to millions", "", "bulk|campaign|million|segment|broadcast|one person"],
      ["Urgent ones first, with a number", "A login code within 5 seconds.", "urgent|priorit|critical|\\d+ ?s"],
      ["Nothing is lost", "", "lost|at.?least.?once|durab|reliab"],
      ["Not twice", "", "twice|duplicate|once|dedup"],
      ["How many, with a number", "100 million a day, and a sale to 20 million at once.", "\\d+\\s*(k|m|million|,000)"],
    ],
    model: `<p><b>Our teams can</b></p><ul><li>send a message to one user or to millions, now or later</li><li>use templates</li></ul><p><b>Users can</b></p><ul><li>choose for each kind of message whether they want push, SMS, email or nothing</li></ul><p><b>It has to be</b></p><ul><li>quick for urgent ones: a login code within 5 seconds, always, even during a sale</li><li>reliable: nothing is lost, and hardly anything is sent twice</li><li>big enough: 100 million a day, with peaks of 20 million in some minutes</li><li>easy to extend by one more channel</li></ul><p><b>Left out:</b> writing the texts, statistics, an inbox inside the app.</p>`,
  },
  ent: {
    ask: [["What's the difference between a notification and a delivery?", "The notification is the wish: tell Ana that her package is here. A delivery is one try on one channel. One wish can become a push and an email, and each has its own status."]],
    check: [["Notification", "To whom, which template, which values, how urgent.", "notification|message"], ["Delivery", "One channel, a status, how many tries.", "deliver|attempt|status"], ["Preference", "User, kind, channel, yes or no.", "prefer|setting|opt"], ["Device or address", "Push token, phone number, email.", "device|token|address|phone|contact"], ["Template", "", "template"]],
    model: `<ul><li><b>Notification</b>: to whom, which template with which values, how urgent</li><li><b>Delivery</b>: a notification on one channel, with its status and tries</li><li><b>Preference</b>: what a user wants on which channel</li><li><b>Device</b>: push tokens, phone number and address of a user</li><li><b>Template</b></li></ul>`,
  },
  api: {
    ask: [["Do you wait until the SMS is sent before you answer?", "No. 202 Accepted means: I have it safely and will take care of it. Everything after that takes time and can fail."]],
    check: [
      ["Send, with a key against doubles", "POST /notifications with an idempotency key.", "post.{0,20}notif|send|idempot"],
      ["The answer comes at once", "202 Accepted.", "202|accepted|async|at once"],
      ["Change preferences", "", "prefer|setting"],
      ["Ask for the status", "", "status|get.{0,20}notif"],
    ],
    model: `<pre>POST /notifications
  { key: "order-81-shipped", userId | segment, template, values, priority: "high" }
  → 202 { id }
GET  /notifications/{id}       → { deliveries: [ { channel, status }, … ] }
PUT  /users/me/preferences     { kind: "sale", push: false, email: true }</pre>`,
  },
  hld: {
    ask: [["Why a queue for each channel?", "Because they fail one by one. If the SMS company is down, SMS wait, and push goes on. With one queue for all, the SMS that can't be sent would block everything behind them."]],
    check: [
      ["Accepting and sending are apart", "A queue in between.", "queue|kafka|sqs|async"],
      ["Each channel has its own queue and workers", "", "(queue|worker).{0,30}(channel|each|per)|per.?channel|each channel|sms.{0,15}(queue|worker)"],
      ["Urgent ones have their own queue", "", "priorit|urgent|high|separate"],
      ["Preferences are checked before sending", "", "prefer|opt.?out|setting|wants"],
      ["Other companies do the sending", "APNs, FCM, Twilio, SES.", "apns|fcm|twilio|ses|provider|sendgrid"],
      ["Status is stored", "", "status|database|log"],
    ],
    model: `<p>The API saves the notification, puts it on a queue and answers. A router takes it, looks up what the user wants and which devices they have, fills in the template and creates one delivery for each channel. Each channel has two queues, urgent and normal, and its own workers. A worker calls the provider, such as Apple, Google or Twilio, and stores the result. If it fails, it tries again later.</p>`,
    flow: {
      h: 350, nodes: { t: [85, 175, "Our teams", "", "client"], a: [255, 175, "API", "saves, answers 202", "server"], r: [430, 175, "Router", "wishes, templates", "server"], d: [340, 300, "Users, status", "Postgres", "db"], p: [600, 60, "Push", "urgent + normal", "queue"], s: [600, 175, "SMS", "urgent + normal", "queue"], e: [600, 290, "Email", "urgent + normal", "queue"] },
      edges: [["t", "a"], ["a", "r"], ["r", "d"], ["a", "d"], ["r", "p"], ["r", "s"], ["r", "e"]],
      steps: [
        { path: ["t", "a", "d"], tag: "login code", note: "A team wants to send a login code. It's saved first." },
        { path: ["a", "t"], tag: "202", tone: "ok", note: "The answer comes at once. From here on it's our job." },
        { path: ["a", "r", "d", "r"], tag: "what does Ana want?", note: "The router looks up Ana's wishes and her phone number, and fills in the template." },
        { path: ["r", "s"], tag: "urgent", tone: "ok", note: "The code goes into the <b>urgent</b> line for SMS. The sale with 20 million messages waits in the normal one." },
        { path: ["r", "e"], tag: "new login", note: "Ana also wants an email about each new login. That's a second delivery, with a status of its own." },
        { path: ["r", "p"], tag: "sale", note: "If the SMS company is down, push and email <b>don't notice</b>." },
      ],
    },
  },
  deep: {
    ask: [["The worker sends the SMS and crashes before it can write that down. What happens?", "The job comes back and another worker sends it again. You can't rule it out completely: two systems, no common transaction. Giving the provider an idempotency key helps, if it knows such keys."], ["Twilio is down for ten minutes. What do users notice?", "Tries again after 1, 2, 4, 8 seconds with some chance in it. A circuit breaker stops calling a dead service. For login codes there's a second provider."], ["Marketing sends 20 million messages at 10 o'clock. What breaks first?", "Our own servers. Everybody opens the app at the same moment. Spread the sending over 30 minutes, and keep to the limits of the providers."], ["A user gets 30 messages a day and removes the app. Whose fault is it?", "Ours. Limit the number per user and day, and put small things together into one message. Login codes don't count."]],
    check: [
      ["Trying again, with growing pauses", "", "retry|backoff|again"],
      ["What never works goes aside", "Dead letter queue.", "dead.?letter|dlq|aside|give up"],
      ["Doubles", "The key of the caller, and the status of each delivery.", "idempot|dedup|twice|unique"],
      ["Urgent messages overtake", "Own queues and own workers.", "priorit|urgent|separate|own (queue|worker)"],
      ["A provider that is down", "Circuit breaker, second provider.", "circuit|fallback|second provider|failover|down"],
      ["Limits", "Per user, and per provider.", "rate.?limit|limit|throttl|too many"],
      ["Old push tokens", "The provider tells you. Delete them.", "token|invalid|expired|unregister"],
    ],
    dives: [
      ["Sending to 20 million", [["The caller loops over all users", "Nothing to build", "Stops in the middle, and nobody knows where"], ["One job that makes 20 million jobs", "Simple", "If it crashes, start again? From where?"], ["Split into groups of 1,000, each a job of its own", "Runs in parallel, and only a group is repeated", "Some bookkeeping"]], "Groups of 1,000, in the normal queue."],
      ["Against doubles", [["Do nothing", "Simple", "Every retry can be a double"], ["Unique key of the caller in the database", "The same wish is accepted only once", "Doesn't help if the worker crashes after sending"], ["The key, and passing an id to the provider", "As good as it gets", "Not every provider can do it"]], "Both. And say honestly that “exactly once” doesn't exist across two companies."],
    ],
  },
},
{
  id: "typeahead", n: 16, level: "Medium", name: "Search autocomplete", aka: "Typeahead, Google suggestions", hi: "Typeahead", src: "typeahead", focus: "Answers in 100 ms, tries, working ahead", topics: ["redis", "partition", "concepts"], book: [240, 301, 91, 212],
  prompt: "While people type in our search box, show the five most popular searches that start with what they typed so far. Design it.",
  req: {
    ask: [["Does it have to know what became popular a minute ago?", "No, a day old is fine to start with. That one sentence allows building everything at night. If breaking news matters, add a small fresh part later."], ["Are the suggestions different for each person?", "Not today. The same for everybody means that they can be cached very well."]],
    check: [
      ["Five suggestions for the letters typed so far", "", "suggest|prefix|complet|start.{0,10}with"],
      ["Sorted by how popular they are", "", "popular|frequen|rank|count"],
      ["Very fast, with a number", "Under 100 ms. Otherwise people type faster than we answer.", "\\d+\\s*ms|latency"],
      ["How fresh, with a number", "Once a day is enough.", "day|hour|fresh|week|stale"],
      ["How many requests, with a number", "10 million people, 10 searches each, about 6 requests per search: 7,000 a second, 15,000 at peak.", "\\d+\\s*(k|m|million|,000)"],
      ["Nothing bad is suggested", "", "filter|offensive|block|bad|unsafe"],
    ],
    model: `<p><b>Users can</b></p><ul><li>see the five most popular searches that start with what they typed</li></ul><p><b>It has to be</b></p><ul><li>very fast: under 100 ms, including the way to the user</li><li>available: if it fails, the search box still works, only without suggestions</li><li>fresh within a day</li><li>big enough: 7,000 requests a second, 15,000 at peak</li><li>clean: nothing offensive or dangerous</li></ul><p><b>Left out:</b> typing errors, suggestions for one person, the search itself.</p>`,
  },
  ent: {
    ask: [["What do you store for the letters “sy”?", "The finished answer: five searches. Not a list of all searches starting with “sy”, because then someone would have to sort them each time."]],
    check: [["Search (query) with its count", "", "query|search|term"], ["Prefix with its five best", "The finished answer.", "prefix|top.?(5|five|k)"], ["Log of searches", "Where the counts come from.", "log|event|history"]],
    model: `<ul><li><b>Query</b>: a search text and how often it was used</li><li><b>Prefix</b>: the letters typed so far, with the five best queries</li><li><b>Search log</b>: every search, where the counts come from</li></ul>`,
  },
  api: {
    ask: [["Does the browser ask after every letter?", "It waits until nobody typed for 50 to 100 ms, and remembers old answers. Someone who deletes a letter gets the answer from memory."]],
    check: [
      ["One endpoint for reading", "GET /suggestions?q=sys", "get.{0,25}(suggest|complete|prefix|q=)"],
      ["The answer may be cached", "Cache-Control: max-age=3600.", "cache|max.?age"],
      ["The browser waits a moment and drops old answers", "Debounce. An answer for “sy” that arrives after the one for “sys” is ignored.", "debounce|wait|cancel|abort"],
    ],
    model: `<pre>GET /suggestions?q=sys
  → { q: "sys", list: ["system design", "system of a down", …] }
  Cache-Control: public, max-age=3600</pre><p>The browser waits 80 ms after the last letter before it asks, and ignores answers that come too late.</p>`,
  },
  hld: {
    ask: [["Which part has to be fast, and which may be slow?", "Only the reading has to be fast. Counting can take all night. So these are two systems that share nothing but a finished file."]],
    check: [
      ["Reading and building are two separate parts", "", "offline|separate|batch|night|two (part|system)|build"],
      ["Counts come from the search log", "", "log|kafka|aggregat|count"],
      ["A trie or a table with the finished answers", "Each prefix has its five best stored with it.", "trie|precomput|top.?(5|k|five)|prefix.{0,20}(table|store)"],
      ["In memory", "", "memory|redis|cache|ram"],
      ["Browser and CDN keep answers too", "", "cdn|browser|cache"],
    ],
    model: `<p>Two halves. <b>Reading:</b> the browser asks the CDN, the CDN asks a suggestion server, and that has all prefixes with their five best answers in memory, as a trie or a plain table. One lookup, done. <b>Building:</b> all searches go into a log. Every night a job counts them, removes what we don't want to show, works out the five best for each prefix and writes a new file. The servers load it and switch over.</p>`,
    flow: {
      h: 330, nodes: { c: [85, 80, "Browser", "waits 80 ms", "client"], n: [290, 80, "CDN", "an hour", "net"], s: [500, 80, "Suggest server", "all in memory", "server"], l: [85, 260, "Search log", "Kafka", "queue"], j: [310, 260, "Nightly job", "count, filter", "server"], f: [600, 260, "Prefix file", "S3", "ext"] },
      edges: [["c", "n"], ["n", "s"], ["c", "l"], ["l", "j"], ["j", "f"], ["f", "s"]],
      steps: [
        { path: ["c", "n", "c"], tag: "sy", tone: "ok", note: "“sy” is asked for all the time, so the CDN has the answer." },
        { path: ["c", "n", "s"], tag: "system d", note: "A longer text is rarer. It goes to a suggestion server." },
        { path: ["s", "n", "c"], tag: "5 answers", tone: "ok", note: "The answer lies ready in memory. <b>Nothing is searched or sorted</b>." },
        { path: ["c", "l"], tag: "system design", note: "In the end Ana searches for something. That goes into the log." },
        { path: ["l", "j", "f"], tag: "count", note: "At night a job counts the searches of the past weeks and works out the five best for each prefix." },
        { path: ["f", "s"], tag: "new version", tone: "ok", note: "The servers load the new file and switch over at once." },
      ],
    },
  },
  deep: {
    ask: [["How big is all this?", "Say 100 million different searches with 20 letters each. Limit prefixes to 15 letters and drop searches that happened fewer than ten times. Then it's some 10 to 50 GB, and one big server can hold it. Copies are for load, not for space."], ["And if it doesn't fit?", "Split by the first letters, but not evenly: “s” has far more than “x”. Look at real counts and draw the borders so that all parts are the same size."], ["An earthquake happens, and nobody gets it as a suggestion until tomorrow. Can you do better?", "Yes, with a second small list: count the past ten minutes in a stream and mix its best into the big answer. Only for searches that suddenly rise."], ["Can someone push their own text into the suggestions?", "They can try, with a bot. Count each person once a day, and let only searches in that many different people made."]],
    check: [
      ["Trie with the best answers at each node", "Or a table by prefix. Reading is one step.", "trie|node|prefix|top"],
      ["How big it gets", "", "\\b(gb|tb|mb)\\b|memory|size"],
      ["Splitting it", "By first letters, weighted.", "shard|partition|split|first letter"],
      ["Changing to a new version", "Load beside the old one, then switch.", "version|switch|swap|replace|blue"],
      ["What is popular right now", "A small stream beside the big list.", "real.?time|trend|stream|fresh|recent"],
      ["Bad suggestions", "A filter while building, and a quick block list for emergencies.", "filter|block.?list|offensive|remove"],
      ["Old searches count less", "", "decay|weight|recent|old"],
    ],
    dives: [
      ["Finding the five best", [["LIKE 'sys%' ORDER BY count", "One line of SQL", "For “s” it sorts millions of rows"], ["A trie, collecting everything below the node", "Small", "Slow for short prefixes, which are asked for most"], ["A trie or table with the five best at each prefix", "One lookup, always", "More memory, and it has to be built ahead"]], "The finished five at each prefix."],
      ["When to update", [["With every search", "Always fresh", "15,000 changes a second for nearly the same list"], ["Every night", "Simple, and easy to check", "News are missing until tomorrow"], ["Every night, plus a stream for what rises suddenly", "Fresh where it matters", "Two ways to build"]], "Every night first. The stream if the product needs it."],
    ],
  },
},
{
  id: "kv-store", n: 17, level: "Medium", name: "Distributed cache", aka: "Key-value store, design Redis or DynamoDB", hi: "Distributed Cache", src: "p-cache", focus: "Consistent hashing, replicas, eviction", topics: ["partition", "splitbrain", "concepts"], book: [83, 59, 97, 246],
  prompt: "Design a cache that many servers share, like Redis or Memcached: get, set and delete by key. It has to hold more than one machine can.",
  req: {
    ask: [["Is this a cache or a database?", "A cache. Losing some entries is allowed, because the truth is somewhere else. That makes a lot of things easier. If the interviewer says “store”, writes have to reach several machines before you confirm."], ["What if a machine dies: errors or old data?", "Old data is better than none. So we choose to stay available."]],
    check: [
      ["get, set, delete", "", "get|set|put|delete"],
      ["Entries can have an end", "TTL.", "ttl|expire|end"],
      ["When memory is full, something goes", "Least recently used.", "evict|lru|full|least"],
      ["Very fast, with a number", "Under 10 ms, better under 1.", "\\d+\\s*ms|latency"],
      ["Grows by adding machines", "", "scal|grow|add.{0,10}(node|machine|server)"],
      ["Stays available when a machine dies", "", "availab|dies|fail|down"],
      ["How much, with numbers", "1 TB and 100,000 requests a second.", "\\d+\\s*(tb|gb|k|m|million|,000)"],
    ],
    model: `<p><b>Services can</b></p><ul><li>set, get and delete a value by its key</li><li>say how long it stays (TTL)</li></ul><p>If the memory is full, the entry that wasn't used for the longest time goes (LRU).</p><p><b>It has to be</b></p><ul><li>fast: under 1 ms on the server, under 10 ms with the network</li><li>available: if a machine dies, the rest goes on. Slightly old values are fine</li><li>able to grow: 1 TB and 100,000 requests a second, by adding machines</li></ul><p><b>Left out:</b> saving to disk, transactions, lists and sets, asking for ranges of keys.</p>`,
  },
  ent: {
    ask: [["What does one entry need besides key and value?", "The time when it ends, and its place in the list of last used entries."]],
    check: [["Entry", "Key, value, end.", "entry|key|value|item"], ["Node", "A machine with its part of the keys.", "node|machine|server"], ["Ring or map of the cluster", "Who has what.", "ring|cluster|map|partition|shard"]],
    model: `<ul><li><b>Entry</b>: key, value, and when it ends</li><li><b>Node</b>: a machine that holds a part of the keys</li><li><b>Ring</b>: which node has which keys</li></ul>`,
  },
  api: {
    ask: [["Who decides which machine is asked?", "A library in the client. It knows the ring, works out the hash of the key and asks the right node directly. A proxy in the middle would be one more stop for each request."]],
    check: [
      ["set with TTL", "", "set|put"],
      ["get", "", "get"],
      ["delete", "", "delete|del|remove"],
      ["What get says if there's nothing", "“Not here” is a normal answer, not an error.", "null|miss|404|not found|nil|nothing|none"],
    ],
    model: `<pre>set(key, value, ttl?)
get(key)     → value, or nothing
delete(key)

As HTTP:  PUT /cache/{key}   GET /cache/{key}   DELETE /cache/{key}</pre>`,
  },
  hld: {
    ask: [["Begin with one machine. How does it work inside?", "A hash map finds the entry in one step. A doubly linked list keeps the order of use: whatever is used moves to the front. If memory is full, the last one goes. Both together make every action O(1)."]],
    check: [
      ["A hash map in memory", "", "hash.?map|hash.?table|map|dictionary"],
      ["A linked list for LRU", "Every action stays O(1).", "linked.?list|lru"],
      ["Keys are spread over machines by hash", "", "hash|shard|partition"],
      ["Consistent hashing", "", "consistent|ring|virtual"],
      ["Each key has copies on other machines", "", "replica|copy|copies"],
      ["The client finds the right node", "Library or proxy.", "client|library|proxy|route"],
    ],
    model: `<p>One node is a hash map plus a linked list. For 1 TB we need several, say 16 with 64 GB each, and twice as many with one copy of everything. The keys are spread with consistent hashing: nodes and keys lie on a ring, and each key belongs to the next node on it. The client library knows the ring and asks the node directly. Every node sends its changes on to a copy, without waiting for it.</p>`,
    flow: {
      h: 340, nodes: { s: [100, 175, "Your service", "library + ring", "client"], a: [360, 60, "Node A", "0 to 33%", "cache"], b: [360, 175, "Node B", "33 to 66%", "cache"], c: [360, 290, "Node C", "66 to 100%", "cache"], x: [630, 60, "Copy of A", "", "cache"], y: [630, 175, "Copy of B", "", "cache"], z: [630, 290, "Copy of C", "", "cache"] },
      edges: [["s", "a"], ["s", "b"], ["s", "c"], ["a", "x"], ["b", "y"], ["c", "z"]],
      steps: [
        { path: ["s", "b"], tag: "set user:7", note: "The library works out the hash of the key. It falls into the part of node B." },
        { path: ["b", "s"], tag: "ok", tone: "ok", note: "B answers at once, from memory." },
        { path: ["b", "y"], tag: "copy", note: "A moment later the change goes to the copy. B <b>doesn't wait</b> for that." },
        { path: ["s", "c", "z"], tag: "set cart:3", note: "Another key, another node, and another copy. Each node has a third of the load." },
        { path: ["s", "a", "s"], tag: "get page:1", tone: "ok", note: "Reading takes one step as well: work out the hash, ask the right node." },
        { path: ["s", "b"], tag: "no answer", tone: "bad", note: "If B is down, its copy takes over its part of the ring. The last change may be missing. For a cache that's fine." },
      ],
    },
  },
  deep: {
    ask: [["Why not simply hash(key) % number of nodes?", "Because the number changes. From 16 to 17 nodes, about 94% of all keys move to another node. The cache is as good as empty, and the database gets everything. On a ring only about 6% move."], ["What are virtual nodes for?", "With few points on the ring, one node gets a big part and another a small one. So each machine gets a few hundred points. And if one dies, its load goes to all others, not only to the next one."], ["One key is asked for 100,000 times a second. The ring doesn't help. What does?", "Keep it for a second in the memory of the clients. Or make copies under several names, such as key#1 to key#8, and read one by chance."], ["And a key that is written to 100,000 times a second, such as a counter?", "Copies don't help, because each of them would need every write. Collect in the memory of each server and write the sum once a second. Or split the key into ten and add them up when reading."], ["An entry that everybody wants ends. What happens?", "A thousand requests find nothing and ask the database for the same thing. Let only one of them ask and the others wait. Or renew it shortly before it ends."]],
    check: [
      ["Consistent hashing, and why", "Few keys move when a node comes or goes.", "consistent|ring|few keys|% ?n|modulo|remap"],
      ["Virtual nodes", "", "virtual|vnode|points"],
      ["LRU in O(1)", "Hash map and doubly linked list.", "linked|o\\(1\\)|lru"],
      ["Entries that ended", "Look when reading, and now and then clean up a few by chance.", "ttl|lazy|expire|clean|sweep"],
      ["Copies, and what they cost", "Without waiting: fast, and the last changes can be lost.", "replica|async|copy|quorum"],
      ["Very popular keys", "Read a lot: copies. Written a lot: split or collect.", "hot|popular|local"],
      ["How a dead node is noticed", "Heartbeats, gossip, or somebody who watches.", "heartbeat|gossip|health|sentinel|zookeeper|etcd|detect"],
    ],
    dives: [
      ["Which node has the key?", [["hash % n", "One line", "Nearly all keys move when n changes"], ["Consistent hashing", "Only 1 of n parts moves", "Uneven without virtual nodes"], ["Fixed slots, as in Redis Cluster", "16,384 slots, moved one by one, easy to follow", "Somebody has to keep the table"]], "Consistent hashing with virtual nodes, or slots. Both are good answers."],
      ["How many copies have to say yes?", [["None (async)", "Fastest", "The last writes are lost if the node dies"], ["All", "Nothing is lost", "One slow copy stops every write"], ["Most of them (quorum), W + R > N", "Survives one dead node, and reads see the last write", "Slower. Needs three copies"]], "None for a cache. Quorum if it's a store that must not forget."],
    ],
  },
},
{
  id: "job-scheduler", n: 18, level: "Medium", name: "Job scheduler", aka: "Distributed cron, Airflow, delayed tasks", hi: "Job Scheduler", src: "p-jobs", focus: "On time, at least once, crashed workers", topics: ["queues", "leader", "contention"], book: [206, 69, 419, 160], lab: { k: "queue", title: "Crash the worker" },
  prompt: "Design a service that runs jobs for other teams: right now, at a given time, or again and again, such as every Monday at 9.",
  req: {
    ask: [["May a job run twice?", "Once is what everybody wants. At least once is what we can promise. So jobs have to be made in a way that a second run does no harm. Say this clearly, it's the heart of the problem."], ["How exact does “at 9:00” have to be?", "Within two seconds. That's a clue: looking into the database once a minute won't be enough alone."]],
    check: [
      ["Run a job now, later or repeatedly", "", "now|later|schedul|cron|recurring|repeat"],
      ["See what became of it", "Waiting, running, done, failed.", "status|monitor|see|history"],
      ["On time, with a number", "Within 2 seconds.", "\\d+\\s*(s\\b|sec|ms)|on time|delay"],
      ["At least once", "", "at.?least.?once|lost|guarantee|never miss"],
      ["Failed jobs are tried again", "", "retry|again|fail"],
      ["How many, with a number", "10,000 jobs a second.", "\\d+\\s*(k|m|million|,000)"],
      ["Goes on if a machine dies", "", "availab|dies|crash|down"],
    ],
    model: `<p><b>Our teams can</b></p><ul><li>run a job now, at a given time, or on a schedule</li><li>see its status and what happened before</li></ul><p><b>It has to be</b></p><ul><li>on time: a job starts within 2 seconds of its time</li><li>reliable: each job runs at least once, and failed ones are tried again</li><li>available: it goes on when a machine dies</li><li>big enough: 10,000 jobs a second</li></ul><p><b>Left out:</b> jobs that wait for each other, who may do what, writing the code of the jobs.</p>`,
  },
  ent: {
    ask: [["Why do you separate the job from its runs?", "“Every Monday at 9” is one job and 52 runs a year. Each run has its own time, status and tries. If you mix them, you can't say what happened last week."]],
    check: [["Task", "The code that can be run.", "task|handler|function|code"], ["Job", "Which task, which values, which schedule.", "job"], ["Run (execution)", "One start at one time, with status and tries.", "run|execution|instance|attempt"], ["Schedule", "", "schedule|cron|time"]],
    model: `<ul><li><b>Task</b>: the code, such as “send report”</li><li><b>Job</b>: a task with its values and its schedule</li><li><b>Run</b> (execution): one start at one time, with status and number of tries</li></ul>`,
  },
  api: {
    ask: [["What does the caller get back?", "An id, at once. The job hasn't run yet. They ask for its status later, or we call an address of theirs when it's done."]],
    check: [
      ["Create a job", "POST /jobs with a task, values and a schedule.", "post.{0,12}job|create"],
      ["See the runs", "", "get.{0,20}(job|run|exec)|status"],
      ["Stop a job", "", "delete|cancel|pause|stop"],
    ],
    model: `<pre>POST   /jobs        { task: "send-report", values: {…}, schedule: "0 9 * * 1" }
  → 201 { jobId }
GET    /jobs/{id}/runs?status=failed&amp;cursor=…
DELETE /jobs/{id}</pre>`,
  },
  hld: {
    ask: [["How do you find the jobs of the next five minutes among a billion?", "The runs are stored by time: the partition key is the hour, the sort key is the exact time and the id. Then it's one read of one partition."]],
    check: [
      ["Jobs and runs in a database", "Runs stored by time.", "database|dynamo|postgres|cassandra|table"],
      ["Something looks for runs that are due", "", "poll|due|scheduler|watcher|next (minute|five|5)"],
      ["A queue with a delay in between", "It makes the start exact.", "queue|sqs|delay|redis|sorted.?set"],
      ["Workers do the job", "As many as needed.", "worker|consumer|container"],
      ["After a run, the next one is entered", "For schedules.", "next (run|time|exec)|reschedul|recurring"],
    ],
    model: `<p>A job is stored, and with it its next run, in a table sorted by time. Every minute a scheduler reads the runs of the next five minutes and puts them into a queue with a delay, so that each one appears at its exact time. Jobs for right now go straight into the queue. Workers take a run, do it, and write down the result. For a schedule, the next run is entered at the same time.</p>`,
    flow: {
      h: 340, nodes: { t: [85, 75, "Team", "", "client"], a: [270, 75, "Job API", "", "server"], d: [270, 265, "Runs by time", "DynamoDB", "db"], s: [475, 265, "Scheduler", "every minute", "server"], q: [475, 75, "Queue", "with delay", "queue"], w: [668, 170, "Workers", "×50", "server"] },
      edges: [["t", "a"], ["a", "d"], ["a", "q"], ["d", "s"], ["s", "q"], ["q", "w"], ["w", "d"]],
      steps: [
        { path: ["t", "a", "d"], tag: "Mondays, 9:00", note: "A job is created. Its next run is stored under its hour." },
        { path: ["s", "d", "s"], tag: "next 5 min", note: "At 8:56 the scheduler reads the runs of the next five minutes: <b>one partition</b>, no search." },
        { path: ["s", "q"], tag: "wait 4 min", note: "It puts the run into the queue, with a delay until exactly 9:00." },
        { path: ["q", "w"], tag: "9:00:00", tone: "ok", note: "The run appears on time, and a worker takes it. For the others it's <b>invisible for 30 seconds</b>." },
        { path: ["t", "a", "q", "w"], tag: "right now", note: "A job for right now doesn't wait for the scheduler. It goes <b>straight into the queue</b>." },
        { path: ["w", "d"], tag: "done, next one", tone: "ok", note: "The worker writes down the result, and enters the run of next Monday." },
      ],
    },
  },
  deep: {
    ask: [["A worker crashes in the middle of a job. How do you notice?", "It doesn't have to tell anyone. The queue hides a message for 30 seconds, and the worker extends that while it's busy. If it's dead, nobody extends, and the message appears again for another worker."], ["Two schedulers run at the same time. Do jobs run twice?", "They could both put the same run into the queue. Mark a run as “queued” with a conditional update, so only one of them wins. Or have a leader. The first is simpler."], ["A job sends money. It runs twice. And now?", "The job gets the id of the run and uses it as a key: if this id was already paid, do nothing. The scheduler can't solve this alone."], ["At midnight a million jobs start at once. What do you do?", "The queue takes them all, and more workers start as it grows. And ask teams whether “at some time between 0 and 1” is good enough."]],
    check: [
      ["Dead workers are noticed", "Visibility timeout and heartbeat, or a lease.", "visibility|lease|heartbeat|timeout"],
      ["Running twice does no harm", "Idempotent, with the id of the run.", "idempot|twice|dedup"],
      ["Trying again, and giving up", "Growing pauses, then dead letter queue.", "retry|backoff|dead.?letter"],
      ["On the second, though the database is read each minute", "A delay queue in between.", "delay|two.?(step|phase|layer)|sorted.?set|exact"],
      ["Two schedulers", "Conditional update, or a leader.", "leader|conditional|lock|skip locked|only one"],
      ["Many at the same time", "", "peak|midnight|autoscal|spread|jitter|burst"],
      ["How runs are stored", "By time, split so that one hour isn't one hot spot.", "partition|bucket|time|shard"],
    ],
    dives: [
      ["Starting on time", [["Read the database every second", "Simple", "Heavy, and slow when many are due"], ["Read every 5 minutes", "Light", "Up to 5 minutes late"], ["Read every minute, then a queue with a delay", "Light and exact", "Jobs made for the next minutes have to go into the queue directly"]], "Both steps together."],
      ["The queue", [["Redis sorted set by time", "Exact, simple", "You build trying again and dead workers yourself"], ["RabbitMQ", "Mature", "Delays need a plugin or a detour"], ["SQS", "Delays up to 15 minutes, visibility timeout, dead letters: all there", "Only at AWS"]], "SQS, or BullMQ, which builds all of this on Redis."],
    ],
  },
},
{
  id: "live-comments", n: 19, level: "Medium", name: "Live comments", aka: "Facebook Live, Twitch chat, live scores", hi: "FB Live Comments", src: "p-live", focus: "One message to a million screens", topics: ["queues", "partition", "redis"], book: [425, 310, 334, 97],
  prompt: "Under a live video, viewers write comments, and everybody who watches sees them right away. Design the comments.",
  req: {
    ask: [["How many people watch one video, and how many write?", "Up to a million watch, and a thousand comments a second come in on the biggest. Multiply: a billion messages a second. Nobody can do that, and nobody could read it either. So ask what should happen then."], ["What does somebody see who joins late?", "The newest comments, and they can scroll up to older ones."]],
    check: [
      ["Write a comment", "", "write|post|comment"],
      ["See new comments while watching", "", "see|real.?time|live|new comment"],
      ["See older ones when joining late", "", "older|history|before|scroll|join"],
      ["Fast, with a number", "Under 200 ms from one to the other.", "\\d+\\s*ms|latency"],
      ["How many, with numbers", "Millions of videos, up to a million viewers on one.", "\\d+\\s*(k|m|million|,000)"],
      ["Available rather than exact", "If two viewers see another order, nobody minds.", "availab|eventual|consisten|order"],
    ],
    model: `<p><b>Viewers can</b></p><ul><li>write a comment under a live video</li><li>see new comments at once</li><li>see the ones from before they joined</li></ul><p><b>It has to be</b></p><ul><li>quick: a comment is on all screens within 200 ms</li><li>available rather than exact: the order may differ a little</li><li>big enough: millions of videos at the same time, a thousand comments a second on one, up to a million viewers</li></ul><p><b>Left out:</b> the video itself, answers and reactions, moderation.</p>`,
  },
  ent: {
    ask: [["Is a viewer something you store?", "No. Who watches what is only true at this moment. It lives in the memory of the server that holds the connection."]],
    check: [["Comment", "Video, author, text, time.", "comment"], ["Live video", "", "video|stream"], ["User", "", "user|viewer|author"], ["Connection", "Which viewer watches which video on which server. Only in memory.", "connection|subscri|session"]],
    model: `<ul><li><b>Comment</b>: which video, who, text, time</li><li><b>Live video</b></li><li><b>User</b> (viewer)</li><li><b>Connection</b>: who watches what, only in memory</li></ul>`,
  },
  api: {
    ask: [["SSE or WebSocket?", "SSE. Viewers read a thousand times more than they write, and writing is a normal POST. SSE is plain HTTP and connects again by itself."]],
    check: [
      ["Write", "POST /videos/{id}/comments", "post.{0,30}comment"],
      ["Older ones with a cursor", "GET /videos/{id}/comments?before=…", "get.{0,30}comment|cursor|before"],
      ["New ones are pushed", "SSE.", "sse|websocket|push|stream|event.?source"],
    ],
    model: `<pre>POST /videos/{id}/comments             { text }
GET  /videos/{id}/comments?before=…    older ones, 50 at a time
GET  /videos/{id}/comments/live        SSE: a stream of new ones</pre>`,
  },
  hld: {
    ask: [["Why not let the server that gets the comment send it to everyone?", "One server holds perhaps 100,000 connections, so a million viewers are spread over ten or more. The one that gets the comment knows only its own."]],
    check: [
      ["A comment is saved first", "DynamoDB or Cassandra by video and time.", "save|store|database|dynamo|cassandra"],
      ["Servers that hold connections", "Apart from the ones that accept comments.", "realtime server|sse server|connection|messaging server"],
      ["Pub/sub between them", "One channel per video, or per group of videos.", "pub.?sub|redis|channel|kafka"],
      ["Each server passes it on to its own viewers", "", "fan.?out|forward|subscri|own viewers|listen|pass(es)? it on"],
      ["Older comments are read from the database", "", "cursor|database|older|history"],
    ],
    model: `<p>A comment goes to the comment service, is saved, and is published to the channel of its video. Every realtime server that has at least one viewer of this video listens to the channel. It keeps in memory which of its connections watch which video, and sends the comment to those. Older comments come from the database with a cursor.</p>`,
    flow: {
      h: 340, nodes: { a: [85, 75, "Ana writes", "", "client"], c: [290, 75, "Comment API", "", "server"], d: [480, 75, "Comments", "by video, time", "db"], p: [290, 210, "Pub/sub", "channel per video", "cache"], r: [480, 190, "Realtime 1", "100,000 viewers", "net"], s: [480, 300, "Realtime 2", "100,000 viewers", "net"], v: [675, 190, "Viewers", "SSE", "client"], w: [675, 300, "Viewers", "SSE", "client"] },
      edges: [["a", "c"], ["c", "d"], ["c", "p"], ["p", "r"], ["p", "s"], ["r", "v"], ["s", "w"]],
      steps: [
        { path: ["a", "c", "d"], tag: "nice!", note: "Ana writes a comment. It's saved first." },
        { path: ["c", "p"], tag: "video 9", note: "Then it's published to the channel of video 9." },
        { path: ["p", "r", "v"], tag: "nice!", tone: "ok", note: "Each server that has viewers of video 9 gets it <b>once</b>, and sends it to all of them." },
        { path: ["p", "s", "w"], tag: "nice!", tone: "ok", note: "So one comment is ten messages between servers, not a million." },
      ],
    },
  },
  deep: {
    ask: [["A thousand comments a second on one video. Do you send all of them?", "No. Nobody reads more than some 10 a second. Send a selection: friends, people you follow, and a few by chance. Everybody still sees their own."], ["If viewers of one video are on every server, each server gets every comment of every video. Is that a problem?", "Yes, once there are many videos. Send viewers of the same video to the same servers, by the hash of the video. Then a server has to listen to few channels only."], ["The connection breaks for five seconds. What about the comments in between?", "SSE sends the id of the last comment when it connects again. The server reads what came after it from the database, or from the last few hundred that it keeps in memory."]],
    check: [
      ["Asking against pushing", "Polling every second by a million people is a million requests a second.", "poll|push|sse|websocket"],
      ["Servers listen only to the videos they need", "Same video, same servers.", "same server|consistent.?hash|co.?locat|partition|by video"],
      ["Too many comments to read", "Choose some.", "sampl|drop|throttl|select|limit|batch"],
      ["After a break nothing is missing", "The last id.", "last.?event|reconnect|resume|last id|missed"],
      ["Paging through old ones", "Cursor, not offset.", "cursor|offset|before"],
      ["How many servers", "A million viewers and 100,000 per server: ten for one video.", "100,?000|connections|servers|million"],
    ],
    dives: [
      ["New comments on the screen", [["Ask every second", "Works everywhere", "A million requests a second, most of them for nothing"], ["WebSocket", "Both directions, fast", "More than we need. Some networks block it"], ["SSE", "Simple HTTP, connects again by itself", "One direction only, and that's all we need"]], "SSE."],
      ["From service to server", [["Each server gets everything", "Simple", "Every server works through the whole world's comments"], ["A channel per video, viewers anywhere", "Less traffic", "Popular videos are on all servers anyway"], ["A channel per video, viewers of a video together", "Least traffic", "The load balancer has to know the video"]], "The third."],
    ],
  },
},
{
  id: "leetcode", n: 20, level: "Medium", name: "LeetCode", aka: "Online judge, code runner, HackerRank", hi: "LeetCode", src: "p-leetcode", focus: "Running strangers' code, queues, contests", topics: ["queues", "redis", "tech"], book: [112, 265, 206, 401],
  prompt: "Design a site like LeetCode: people solve problems in the browser, send their code, and see within seconds if it passes all tests. Contests have a live ranking.",
  req: {
    ask: [["How big is it really?", "Smaller than you think: a few thousand problems and some 100,000 people a day. The peak is a contest: 10,000 people who all send their code in the last five minutes. Don't build a system for a billion."], ["What is the most dangerous part?", "We run code from strangers on our machines. It may loop for ever, fill the disk or attack us. Name this in the requirements."]],
    check: [
      ["Find and read problems", "", "problem|list|view|browse"],
      ["Write code and send it", "", "submit|send|code|solution"],
      ["See the result fast, with a number", "Within 5 seconds.", "\\d+\\s*(s\\b|sec)|result|feedback"],
      ["Live ranking in contests", "", "rank|leaderboard|contest|competition"],
      ["Code of strangers can do no harm", "", "isolat|secur|sandbox|harm|malicious"],
      ["How many, with numbers", "100,000 a day, contests with 10,000.", "\\d+\\s*(k|m|million|,000)"],
    ],
    model: `<p><b>Users can</b></p><ul><li>see problems and read them</li><li>write code in several languages, submit it and see the result</li><li>take part in contests with a live ranking</li></ul><p><b>It has to be</b></p><ul><li>safe: code of strangers is isolated and can do no harm</li><li>quick: a result within 5 seconds</li><li>ready for contests: 10,000 people at once, most of them in the last minutes</li><li>available rather than exact</li></ul><p><b>Left out:</b> payment, accounts, discussions, finding copied code.</p>`,
  },
  ent: {
    ask: [["Where are the tests?", "With the problem, written once in a form that every language can read, such as JSON for input and expected output. Each language has a small frame that feeds them in."]],
    check: [["Problem", "Text, start code for each language, tests.", "problem|question"], ["Submission", "Who, which problem, code, language, result.", "submission|solution|attempt"], ["Test case", "", "test"], ["Contest and ranking", "", "contest|competition|leaderboard|rank"]],
    model: `<ul><li><b>Problem</b>: text, start code per language, tests</li><li><b>Submission</b>: who, which problem, the code, the result</li><li><b>Contest</b> with its ranking (leaderboard)</li><li><b>User</b></li></ul>`,
  },
  api: {
    ask: [["Does the POST wait for the result?", "No, running takes seconds. It answers with an id, and the browser asks for the result once a second. For this size that's simpler than a WebSocket and just as good."]],
    check: [
      ["List of problems, one problem", "", "get.{0,20}problem"],
      ["Submit code, get an id", "", "post.{0,40}(submi|solution)|submit"],
      ["Ask for the result", "", "get.{0,30}(submission|result)|poll|status"],
      ["Ranking of a contest", "", "leaderboard|rank|get.{0,30}contest"],
    ],
    model: `<pre>GET  /problems?cursor=…
GET  /problems/{id}?lang=python
POST /problems/{id}/submissions   { lang, code }   → 202 { submissionId }
GET  /submissions/{id}            → { status: "passed", tests: 57, ms: 84 }
GET  /contests/{id}/leaderboard?limit=100</pre>`,
  },
  hld: {
    ask: [["Why a queue, if a container could run the code directly?", "Because of the last five minutes of a contest. The queue takes 10,000 submissions in a moment, and the workers finish them one after another. Without it, requests fail exactly when it matters most."]],
    check: [
      ["Code runs apart from the API", "", "container|separate|worker|sandbox|isolat"],
      ["In containers without network", "One prepared image per language.", "container|docker|vm|firecracker|gvisor"],
      ["A queue in front of them", "", "queue|sqs|kafka"],
      ["Problems and submissions in a database", "", "database|dynamo|postgres|mongo"],
      ["The ranking is a sorted set", "", "redis|sorted.?set|leaderboard"],
    ],
    model: `<p>Submitting saves the code, puts a job into the queue and answers with an id. Workers have a group of warm containers for each language. One takes the job, runs the code against all tests with a time limit, and writes the result into the database. The browser asks once a second. In a contest the points also go into a sorted set in Redis, and the ranking is read from there.</p>`,
    flow: {
      h: 340, nodes: { c: [85, 170, "Browser", "", "client"], a: [270, 170, "API", "", "server"], d: [270, 300, "Submissions", "Postgres", "db"], q: [460, 80, "Jobs", "queue", "queue"], w: [660, 80, "Containers", "no network, 5 s", "ext"], r: [660, 260, "Ranking", "Redis sorted set", "cache"] },
      edges: [["c", "a"], ["a", "d"], ["a", "q"], ["q", "w"], ["w", "d"], ["w", "r"], ["a", "r"]],
      steps: [
        { path: ["c", "a", "d"], tag: "code", note: "Ana sends her solution. It's saved with the status “waiting”." },
        { path: ["a", "q"], tag: "job 81", note: "A job goes into the queue, and Ana gets an id. In the last minute of a contest the queue simply <b>gets longer</b>." },
        { path: ["q", "w"], tag: "run", note: "A container without network and with little memory runs the code. After 5 seconds it's stopped, whatever happens." },
        { path: ["w", "d"], tag: "passed, 84 ms", tone: "ok", note: "The result is written down. Ana's browser asks for it once a second." },
        { path: ["w", "r"], tag: "+1 solved", tone: "ok", note: "All tests passed, so the contest ranking changes too." },
        { path: ["c", "a", "r", "a"], tag: "ranking", tone: "ok", note: "Everyone sees the new ranking, read from Redis." },
      ],
    },
  },
  deep: {
    ask: [["Somebody sends while True: pass. What happens?", "The container is stopped after 5 seconds, and the answer is “too slow”. CPU and memory have limits, so the neighbors don't notice."], ["And code that tries to read your files or call the internet?", "There's nothing to read: the file system is read-only and empty, no network, no secrets, few system calls allowed. Containers share the kernel with us, so for real safety use gVisor or a small virtual machine such as Firecracker."], ["How do you get below 5 seconds if a container takes 3 to start?", "Keep some running and waiting for each language. After a run, throw the container away and start a new one in the background."], ["10,000 people look at the ranking every 5 seconds. Is that much?", "2,000 reads a second from a sorted set. Redis doesn't notice. Say so, and don't make it bigger than it is."]],
    check: [
      ["What the code may not do", "Network, files, system calls.", "network|read.?only|seccomp|system call|syscall|permission"],
      ["Limits", "Time, memory, CPU.", "timeout|time limit|memory|cpu|limit"],
      ["Container against virtual machine", "How strong the wall is, and how fast it starts.", "vm|firecracker|gvisor|kernel|lambda|serverless"],
      ["Warm containers", "", "warm|pool|cold start|pre.?start"],
      ["The peak at the end of a contest", "Queue, and more workers ahead of time.", "queue|autoscal|peak|scale"],
      ["The ranking", "Sorted set, asked every few seconds.", "sorted.?set|redis|poll"],
      ["A worker dies while running", "The job comes back.", "retry|crash|visibility|again|dies"],
    ],
    dives: [
      ["Where the code runs", [["In the API server", "Nothing to build", "One bad program and everything is gone. Never do this"], ["Virtual machine", "Strongest wall", "Slow to start, expensive"], ["Container", "Starts fast, cheap", "Shares the kernel, so it needs more locks"], ["Lambda or Firecracker", "Strong wall and fast", "Limits, and you depend on it"]], "Containers with gVisor, or Firecracker."],
      ["Getting the result to the browser", [["The request stays open", "Simple", "Seconds of waiting, and a break loses the result"], ["Ask once a second", "Simple and robust", "Up to a second late"], ["WebSocket", "At once", "A lot of machinery for one answer"]], "Ask once a second."],
    ],
  },
},
];
