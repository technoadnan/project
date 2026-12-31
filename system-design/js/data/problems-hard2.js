/* More problems, hard, second half. The same shape as in problems.js. */
export const HARD2 = [
{
  id: "metrics", n: 25, level: "Hard", name: "Metrics and alerts", aka: "Datadog, Prometheus, monitoring", hi: "Metrics Monitoring", src: "p-metrics", focus: "Millions of numbers a second, alerts that arrive", topics: ["queues", "partition", "concepts"], book: [351, 310, 358, 212],
  prompt: "Design a monitoring service like Datadog. Servers send numbers such as CPU and requests a second. Teams look at charts and get an alert when something goes wrong.",
  req: {
    ask: [["How many servers and numbers?", "500,000 servers, 100 numbers each, every 10 seconds. That's 5 million a second. Reading is rare compared with that. For once, writing is the problem."], ["How long are the numbers kept?", "Exact ones for two weeks, then one per minute, after three months one per hour. Nobody looks at a single second of last year."]],
    check: [
      ["Collect numbers from servers", "", "collect|ingest|send|metric"],
      ["Show charts", "By time, server, service.", "chart|dashboard|query|graph"],
      ["Set up alerts", "CPU over 90% for 5 minutes.", "alert|threshold|rule"],
      ["Tell people", "Email, Slack, phone.", "notif|slack|email|page|tell"],
      ["How many, with numbers", "5 million numbers a second.", "\\d+\\s*(k|m|million|,000)"],
      ["Alerts are quick, with a number", "Within a minute.", "\\d+\\s*(s\\b|sec|min)|within"],
      ["It works when everything else is broken", "That's when it's needed.", "availab|down|broken|reliab"],
    ],
    model: `<p><b>Teams can</b></p><ul><li>send numbers from their servers</li><li>see them in charts, by time, server and service</li><li>set up alerts, such as “CPU over 90% for 5 minutes”, and be told by email, Slack or phone</li></ul><p><b>It has to be</b></p><ul><li>big enough: 500,000 servers with 100 numbers every 10 seconds, so 5 million a second</li><li>quick: an alert within a minute, a chart in some seconds</li><li>available, above all when other things are down. A few lost numbers are no problem</li></ul><p><b>Left out:</b> logs, traces, finding strange patterns by itself.</p>`,
  },
  ent: {
    ask: [["What is a time series?", "One name with one set of labels: cpu, host=a12, region=eu. Each different set of labels is a series of its own, with a number every 10 seconds. The count of series decides how much this costs."]],
    check: [["Metric with labels (series)", "Name and labels.", "metric|series|label|tag"], ["Data point", "Time and value.", "point|value|sample|timestamp"], ["Alert rule", "What, which limit, how long.", "rule|alert"], ["Dashboard", "", "dashboard|chart"]],
    model: `<ul><li><b>Series</b>: the name of a metric with its labels</li><li><b>Data point</b>: time and value of a series</li><li><b>Alert rule</b>: a question, a limit, how long, whom to tell</li><li><b>Alert</b>: a rule that is firing right now</li><li><b>Dashboard</b></li></ul>`,
  },
  api: {
    ask: [["Do the servers send, or do you fetch?", "Both exist. Datadog's agent sends, Prometheus fetches. Sending works through every firewall. Fetching tells you at once when a server is gone. For many customers with networks of their own, sending is the better choice."]],
    check: [
      ["Send many numbers at once", "POST /metrics with a list.", "post.{0,20}metric|batch|ingest"],
      ["Ask for a chart", "Name, labels, from, to, step.", "get.{0,30}(metric|query|series)|from|step"],
      ["Create a rule", "", "alert|rule"],
    ],
    model: `<pre>POST /metrics        [ { name: "cpu", labels: { host: "a12" }, t, v }, … ]
GET  /query?q=avg(cpu) by (region)&amp;from=…&amp;to=…&amp;step=1m
POST /alerts         { query: "avg(cpu) by (host)", over: 90, for: "5m", tell: ["slack:#ops"] }</pre>`,
  },
  hld: {
    ask: [["Why not a normal database?", "5 million inserts a second, always at the end, never changed, and questions always about a range of time. Databases for time series store each series together and compress it from 16 bytes to about 1.5 a point. That's ten times less space and work."]],
    check: [
      ["An agent on each server collects and sends in packets", "", "agent|batch|collector"],
      ["A stream in front of the database", "It takes peaks, and nothing is lost if the database is down.", "kafka|queue|stream|buffer"],
      ["A database for time series", "", "time.?series|influx|prometheus|victoria|timescale|clickhouse|tsdb"],
      ["A service for questions, with a cache", "", "query service|query|cache"],
      ["Alerts are checked by something of its own", "", "alert|evaluat|rule"],
      ["Telling people is separate again", "", "notif|slack|pager|email"],
    ],
    model: `<p>An agent on each server collects numbers and sends them every 10 seconds in one packet. The intake checks them and writes them to Kafka, split by series. Writers read from there and put them into a database for time series in big blocks. Charts ask a query service with a cache. The alert service checks each rule every 30 seconds, remembers how long it has been true, and hands alerts to a queue, from where people are told.</p>`,
    flow: {
      h: 340, nodes: { a: [85, 75, "Agents", "×500,000", "client"], i: [280, 75, "Intake", "", "server"], k: [475, 75, "Numbers", "Kafka, by series", "queue"], t: [668, 75, "Time series DB", "", "db"], q: [475, 185, "Query service", "+ cache", "server"], d: [220, 185, "Charts", "", "client"], e: [668, 290, "Alert service", "every 30 s", "server"], n: [430, 290, "Alerts", "queue", "queue"], h: [180, 290, "Team", "Slack, phone", "client"] },
      edges: [["a", "i"], ["i", "k"], ["k", "t"], ["d", "q"], ["q", "t"], ["e", "t"], ["e", "n"], ["n", "h"]],
      steps: [
        { path: ["a", "i", "k"], tag: "100 numbers", note: "Each agent sends one packet every 10 seconds. Together that's 5 million numbers a second." },
        { path: ["k", "t"], tag: "10,000 at once", tone: "ok", note: "The database gets them in <b>big blocks</b>. If it's slow for a minute, they wait in Kafka." },
        { path: ["d", "q", "t", "q"], tag: "last 24 h", note: "Someone opens a chart. For 24 hours, one number per minute is enough." },
        { path: ["e", "t", "e"], tag: "CPU > 90?", note: "The alert service asks every 30 seconds. It's been true for <b>5 minutes</b>." },
        { path: ["e", "n", "h"], tag: "CPU a12", tone: "bad", note: "The team is told. If Slack doesn't answer, it's tried again, and then the phone rings." },
      ],
    },
  },
  deep: {
    ask: [["A team adds the user id as a label. What happens?", "Every user is a new series: millions instead of hundreds. Memory explodes, and it hits everybody. Limit the number of series per customer and refuse new ones above it. This is the most famous problem of such systems. It's called high cardinality."], ["A network cable breaks, and 5,000 servers are “down”. Do you send 5,000 alerts?", "No. Group them: one message “5,000 servers in rack 7”. Repeat it once an hour, not every 30 seconds. And while somebody works on it, it can be silenced."], ["Who watches the watchers?", "A second, very small system somewhere else. It expects a sign of life every minute and calls if none comes. That's a dead man's switch."], ["A chart for a year. Do you read 3 million points?", "No, the screen has some 1,000 pixels. Numbers are summed up to minutes, hours and days when they get older, and the query takes the step that fits."]],
    check: [
      ["Writing millions a second", "Packets, stream, split by series.", "batch|kafka|partition|shard|block"],
      ["Too many series", "Limit the labels.", "cardinal|label|too many series|limit"],
      ["Old numbers get coarser", "", "downsampl|roll.?up|retention|coarse|per hour"],
      ["Charts are fast", "", "cache|pre.?aggregat|roll.?up|step"],
      ["No flood of alerts", "Group, repeat rarely, silence.", "group|dedup|flood|silence|fatigue|storm"],
      ["Alerts that flicker", "Only after 5 minutes.", "for \\d|minutes|flap|flicker|state"],
      ["It watches itself", "", "itself|dead man|second system|heartbeat|watch"],
    ],
    dives: [
      ["Checking alerts", [["Ask the database every 30 seconds", "Simple, same questions as charts", "Up to 30 seconds late, and load on the database"], ["Work it out in the stream", "At once", "Every rule needs its own state. Hard to change"]], "Ask the database. The stream for the few rules that have to be faster."],
      ["Which database", [["Postgres", "Known", "Millions of inserts a second are too many"], ["Cassandra", "Takes the writes", "Sums over many series are slow"], ["VictoriaMetrics, InfluxDB, ClickHouse", "Made for it: compresses, sums, forgets old data by itself", "One more thing to learn"]], "One made for time series."],
    ],
  },
},
{
  id: "post-search", n: 26, level: "Hard", name: "Post search", aka: "Twitter search, search in Slack", hi: "FB Post Search", src: "p-postsearch", focus: "Inverted index, built by hand, hot words", topics: ["redis", "partition", "queues"], book: [240, 226, 351, 91],
  prompt: "People want to search all posts of a social network by words, newest first or most liked first. Design it, and please without Elasticsearch: we want to see how it works inside.",
  req: {
    ask: [["Do we have to search private posts?", "No, all posts are public today. Otherwise each result would have to be checked against who is asking."], ["How many posts and likes?", "A billion people. A post a day each, 10 likes a day each. That's 10,000 posts and 100,000 likes a second. The likes are the bigger problem, because they change the order."]],
    check: [
      ["Search posts by a word", "", "search|keyword|word"],
      ["Sorted by time or by likes", "", "sort|recen|newest|likes"],
      ["Write posts and like them", "", "post|like|create"],
      ["Fast, with a number", "Under 500 ms.", "\\d+\\s*ms|latency"],
      ["How soon a new post is found, with a number", "Within a minute.", "minute|second|fresh|new post"],
      ["How many, with numbers", "10,000 posts, 100,000 likes, 10,000 searches a second.", "\\d+\\s*(k|m|b|million|billion|,000)"],
      ["Old posts can be found too", "They may take longer.", "old|all posts|every post|found"],
    ],
    model: `<p><b>Users can</b></p><ul><li>write posts and like them</li><li>search posts by words, sorted by time or by likes</li></ul><p><b>It has to be</b></p><ul><li>fast: under 500 ms for most searches</li><li>fresh: a new post is found within a minute</li><li>complete: old posts are found too, even if it takes longer</li><li>big enough: a billion people, 10,000 posts, 100,000 likes and 10,000 searches a second. 3.6 trillion posts in 10 years</li></ul><p><b>Left out:</b> similar words, results for one person, private posts, pictures.</p>`,
  },
  ent: {
    ask: [["What is an inverted index?", "The index at the end of a book. Not “page 12 has these words” but “this word is on pages 12, 40 and 97”. For us: a word, and the ids of all posts that have it."]],
    check: [["Post", "", "post"], ["Like", "", "like"], ["User", "", "user"], ["Word with its list of post ids", "The inverted index.", "word|term|token|index|keyword"]],
    model: `<ul><li><b>Post</b>: author, text, time, number of likes</li><li><b>Like</b>: who, which post</li><li><b>Index entry</b>: a word with the ids of all posts that have it</li><li><b>User</b></li></ul>`,
  },
  api: {
    ask: [["Can the answer be cached?", "Yes, for a minute, even in a CDN. It's the same for everybody, and a post may be a minute late anyway. Say this early: it removes most of the load."]],
    check: [
      ["Search with order and cursor", "GET /search?q=…&sort=likes", "get.{0,20}search|q="],
      ["Write a post", "", "post.{0,10}post"],
      ["Like", "", "like"],
    ],
    model: `<pre>GET  /search?q=taylor&amp;sort=likes&amp;cursor=…    may be cached for a minute
POST /posts                { text }
PUT  /posts/{id}/likes/me</pre>`,
  },
  hld: {
    ask: [["Why two lists for each word?", "One is sorted by time, the other by likes. Sorting a million ids while somebody waits takes too long. So both orders are kept ready."]],
    check: [
      ["The text is cut into words", "Lower case, without the most common words.", "token|split|cut|words|lower"],
      ["An inverted index", "", "inverted|index"],
      ["Two orders: by time and by likes", "List and sorted set.", "sorted.?set|two|both|by likes"],
      ["New posts go through a queue", "", "queue|kafka|stream|async"],
      ["A cache for frequent searches", "", "cache|cdn"],
      ["The index has only ids", "The posts come from the post service.", "\\bids?\\b|post service|fetch"],
    ],
    model: `<p>A new post goes through a queue to the indexers. They cut the text into words and add the id of the post to the list of each word. In Redis there are two for each word: a list by time and a sorted set by likes. A search looks up the word, takes the first ids, gets the posts for them and answers. The answer stays in the CDN and in a cache for a minute.</p>`,
    flow: {
      h: 350, nodes: { c: [85, 175, "Phone", "", "client"], p: [285, 70, "Post service", "posts, likes", "server"], k: [480, 70, "Events", "Kafka", "queue"], i: [668, 70, "Indexers", "text → words", "server"], x: [668, 200, "Index", "Redis, by word", "cache"], o: [668, 310, "Rare words", "S3", "ext"], s: [430, 200, "Search service", "+ cache", "server"], n: [240, 290, "CDN", "one minute", "net"] },
      edges: [["c", "p"], ["p", "k"], ["k", "i"], ["i", "x"], ["x", "o"], ["s", "x"], ["n", "s"], ["c", "n"]],
      steps: [
        { path: ["c", "p", "k"], tag: "cats love milk", note: "Ana writes a post. The search hears of it through a queue." },
        { path: ["k", "i"], tag: "3 words", note: "An indexer cuts it into words: cats, love, milk." },
        { path: ["i", "x"], tag: "cats → +77", tone: "ok", note: "The id 77 is added to the list of <b>each word</b>. This is the inverted index." },
        { path: ["c", "n", "s", "x"], tag: "q=cats", note: "Ben searches for “cats”. If nobody asked in the last minute, the index is read." },
        { path: ["x", "s", "n", "c"], tag: "77, 41, …", tone: "ok", note: "The ids are ready and sorted. Now the posts are fetched, and the CDN keeps the answer for a minute." },
        { path: ["x", "o"], tag: "moved", note: "Words that nobody searched for in a month move to cheap storage." },
      ],
    },
  },
  deep: {
    ask: [["100,000 likes a second, and each one changes the order. Can Redis take that?", "Each like changes the list of every word in the post: a million changes a second. So don't. Change the index only when the likes reach 1, 2, 4, 8, 16 and so on. When searching, take twice as many ids, get the exact numbers and sort those."], ["Somebody searches for “taylor swift”. You have one list for each word.", "Take both lists and keep the ids that are in both. With two very long lists that's slow. For frequent pairs, index the pair as a word of its own."], ["The word “the” is in every post.", "Don't index the most common words. And limit each list to 10,000 ids or so: nobody scrolls further."], ["How much space does it take?", "3.6 trillion posts of 1 KB are 3.6 PB for the posts. The index only has ids, and with a limit per word it stays in the range of terabytes. Rare words go to S3."]],
    check: [
      ["How an inverted index works", "", "inverted|word.{0,30}(list|ids)"],
      ["Too many likes for the index", "Only at powers of two, or collected.", "batch|power|milestone|approx|two.?stage|2x|threshold"],
      ["Several words at once", "Keep what is in both lists.", "intersect|both|bigram|pair|phrase"],
      ["Lists that get too long", "A limit, and common words left out.", "limit|cap|stop.?word|common|10,?000"],
      ["Words nobody searches for", "Cheap storage.", "cold|s3|rare|archive"],
      ["Splitting the index", "By word.", "shard|partition|split|by (word|keyword|term)"],
      ["Cache and CDN", "", "cache|cdn|ttl"],
    ],
    dives: [
      ["Finding the word", [["LIKE '%cats%'", "Nothing to build", "Reads every post there is"], ["Full-text index in Postgres", "Built in", "Not for trillions of posts and this many writes"], ["Inverted index by word", "One lookup", "Each post is written once for each of its words"]], "The inverted index."],
      ["Order by likes", [["Change it with every like", "Exact", "A million changes a second"], ["Collect likes for 30 seconds", "Fewer changes", "Popular posts are liked all the time and still change"], ["Only at 1, 2, 4, 8, … and sort exactly when reading", "20 changes for a million likes", "The order may be slightly wrong far down"]], "The third. It's a nice trick to know."],
    ],
  },
},
{
  id: "online-chess", n: 27, level: "Hard", name: "Online chess", aka: "Chess.com, turn-based games", hi: "Online Chess", src: "p-chess", focus: "Finding a partner, live moves, the clock", topics: ["redis", "contention", "leader"], book: [425, 97, 334, 160], lab: { k: "match", title: "See how matching orders works" },
  prompt: "Design a site for playing chess: find a partner of the same strength, play live with a clock, and see your rank.",
  req: {
    ask: [["How fast do moves have to be?", "In a game of one minute, every tenth of a second counts. Under 200 ms from one player to the other."], ["Who decides whether a move is legal, and how much time is left?", "The server, always. Both browsers show a clock, but only the server's counts. Otherwise cheating is easy."]],
    check: [
      ["Find a partner of about the same strength", "", "match|partner|opponent|strength|rating"],
      ["Play live, move by move", "", "move|play|live|real.?time"],
      ["A clock for each player", "", "clock|time|timer"],
      ["Rating and rank", "", "rank|rating|elo|leaderboard"],
      ["Moves are fast, with a number", "Under 200 ms.", "\\d+\\s*ms|latency"],
      ["A game survives a break", "Reload, tunnel, crash of a server.", "reconnect|crash|survive|lost|resume"],
      ["How many, with numbers", "500,000 games at the same time.", "\\d+\\s*(k|m|million|,000)"],
    ],
    model: `<p><b>Players can</b></p><ul><li>find a partner of about the same strength</li><li>play live with a clock</li><li>see their rating and rank</li></ul><p><b>It has to be</b></p><ul><li>quick: a move is at the other player within 200 ms, a partner is found in some seconds</li><li>exact: both see the same board, and only legal moves count</li><li>robust: a game goes on after a reload or a crash</li><li>big enough: 500,000 games at the same time</li></ul><p><b>Left out:</b> watching games, finding cheaters, playing against a computer, tournaments.</p>`,
  },
  ent: {
    ask: [["What do you have to store of a game?", "The list of moves, each with its time. The board and the clocks can be worked out from that. It's small: 80 moves are less than a kilobyte."]],
    check: [["Player", "With a rating.", "player|user"], ["Game", "Two players, time limit, status, result.", "game|match"], ["Move", "Game, number, move, time.", "move"], ["Search for a partner", "Rating, time limit, since when.", "queue|search|request|ticket|seek"]],
    model: `<ul><li><b>Player</b> with a rating</li><li><b>Game</b>: two players, time limit, status, result</li><li><b>Move</b>: number, from, to, time left</li><li><b>Search</b>: a player who waits for a partner</li></ul>`,
  },
  api: {
    ask: [["What does the server send after a move?", "The move, its number, and the time left of both players. With the number a browser notices if it missed one."]],
    check: [
      ["Look for a partner", "", "match|find|seek|search|post.{0,20}game"],
      ["Moves over an open connection", "", "websocket|socket"],
      ["Moves have a number", "", "number|seq|version|\\bn\\b"],
      ["Get the whole game after a break", "", "get.{0,20}game|state|sync|rejoin"],
      ["Ranking", "", "leaderboard|rank"],
    ],
    model: `<pre>POST /searches     { minutes: 5 }     → when found: { gameId, color, server }

WebSocket for the game
  →  move   { n: 12, from: "e2", to: "e4" }
  ←  moved  { n: 12, from, to, whiteMs, blackMs }
  ←  over   { result: "white", why: "time" }

GET /games/{id}          whole game, for example after a reload
GET /leaderboard?limit=100</pre>`,
  },
  hld: {
    ask: [["Why do both players connect to the same server?", "Then the board and the clock live in one place in memory, and one process checks moves one after another. If they were on two servers, each move would need an agreement between them."]],
    check: [
      ["A service that finds partners", "Sorted set by rating.", "match|sorted.?set|queue"],
      ["Game servers with the game in memory", "", "game server|in memory|websocket"],
      ["Both players on the same server", "", "same server|route|sticky|hash|registry"],
      ["Moves are stored right away", "So another server can take over.", "store|persist|save|log|database|redis"],
      ["Rating and rank after the game", "", "rating|leaderboard|elo|rank"],
    ],
    model: `<p>Whoever looks for a partner goes into a sorted set in Redis, by rating. The matching service takes two who fit, removes both in one step, creates a game and picks a game server for it. Both connect to this same server by WebSocket. This server holds the board and the clocks in memory, checks each move, writes it down and sends it on. When the game is over, the ratings change, and with them the ranking.</p>`,
    flow: {
      h: 330, nodes: { a: [85, 70, "Ana", "white", "client"], b: [85, 270, "Ben", "black", "client"], m: [300, 270, "Matching", "", "server"], r: [520, 270, "Who is waiting", "Redis, by rating", "cache"], g: [470, 70, "Game server 7", "board, clocks", "server"], d: [680, 160, "Moves, results", "database", "db"] },
      edges: [["a", "m"], ["b", "m"], ["m", "r"], ["a", "g"], ["b", "g"], ["g", "d"]],
      steps: [
        { path: ["a", "m", "r"], tag: "1,510", note: "Ana looks for a partner. She waits in a set sorted by <b>rating</b>." },
        { path: ["b", "m", "r"], tag: "1,495", tone: "ok", note: "Ben comes along. The two fit, and both are taken out <b>in one step</b>, so nobody else gets either of them." },
        { path: ["a", "g"], tag: "e2 to e4", note: "Both are connected to game server 7. It checks the move and stops Ana's clock." },
        { path: ["g", "d"], tag: "move 1", note: "The move is written down before anybody hears of it." },
        { path: ["g", "b"], tag: "e2 to e4", tone: "ok", note: "Ben sees it, and his clock runs." },
      ],
    },
  },
  deep: {
    ask: [["Game server 7 crashes. What do the players notice?", "Their connection breaks and they connect again. Another server takes the game: it reads all moves, works out the board and goes on. A second or two are lost, and we give the time back to the players."], ["How do two servers never run the same game?", "A game belongs to a server by a lease in Redis or etcd, with a number that grows. The database only accepts moves with the newest number. That's a fencing token."], ["A strong player finds nobody. What do you do?", "Search wider as time goes by: first ±50 points, after 10 seconds ±100, and so on. At night, a partner who doesn't fit well is better than none."], ["Ana has a slow connection, 300 ms. Does she lose that time with every move?", "It would be unfair, so part of it is given back. Measure how long a message takes, and take it off, up to a limit, so that nobody can use it to cheat."]],
    check: [
      ["Two people are taken out in one step", "Lua script. Otherwise one player gets two games.", "atomic|lua|one step|race|twice"],
      ["Search wider and wider", "", "wider|expand|widen|range|±|\\+/-"],
      ["The server has the clock", "It writes down the time left with each move, and looks at the end by itself.", "server.{0,20}(clock|time)|clock|authoritative|timer"],
      ["A game server crashes", "Work out the game from its moves.", "crash|recover|replay|another server|fail"],
      ["One game, one server", "Lease and fencing token.", "lease|fenc|consistent.?hash|owner|registry"],
      ["A player reconnects", "The whole game, then only new moves.", "reconnect|resync|missed|number|sequence"],
      ["How many servers", "500,000 games are a million connections: ten to twenty servers.", "connections|\\d+ servers|million"],
    ],
    dives: [
      ["Where the game lives", [["In the database, each move is a request", "Simple, survives everything", "Slower, and who watches the clock?"], ["Only in memory", "Fastest", "A crash ends 50,000 games"], ["In memory, and each move is written down", "Fast and survives", "Needs taking over by another server"]], "In memory with every move written down."],
      ["Finding a partner", [["A list, first come, first served", "Fair, simple", "A beginner plays against a master"], ["Groups by rating: 1400 to 1500, …", "Easy to split", "1,499 and 1,501 never meet"], ["Sorted set by rating, searched wider with time", "Good partners, nobody waits for ever", "Two servers can take the same person, so it has to be one step"]], "The sorted set, with a Lua script."],
    ],
  },
},
{
  id: "object-storage", n: 28, level: "Hard", name: "Object storage", aka: "Design Amazon S3, blob store", hi: "S3", src: "s3-story", focus: "Never losing a file, on disks that break", topics: ["partition", "leader", "concepts"], book: [106, 59, 226, 212],
  prompt: "In every other problem you say “the files go to S3”. Now design S3: store any file under a name, get it back, and never lose it.",
  req: {
    ask: [["What can't you do with it?", "Change a part of a file. You can only write a whole new one. That makes everything easier, so ask for it."], ["What does “never lose” mean as a number?", "Eleven nines: 99.999999999% a year. With 10 million files you'd lose one every 10,000 years. Being reachable is a different promise, 99.99%. Keep the two apart."]],
    check: [
      ["Store a file under a name", "In a bucket.", "put|store|upload|bucket"],
      ["Get it back", "Also a part of it.", "get|download|read"],
      ["Delete, and list by the beginning of the name", "", "delete|list|prefix"],
      ["Never lose a file, with a number", "Eleven nines.", "nines|99\\.|durab|never lose|\\d+ ?9"],
      ["Always reachable, with a number", "99.99%.", "availab|99\\.9"],
      ["How much, with numbers", "100 PB, billions of files, from 1 KB to 5 TB.", "\\d+\\s*(pb|tb|eb|gb|billion|million)"],
      ["Read what you just wrote", "", "consisten|read.?after|at once|right after"],
      ["Cheap", "Three copies of everything are expensive.", "cheap|cost|price"],
    ],
    model: `<p><b>Users can</b></p><ul><li>make buckets, and store files (objects) in them under a name</li><li>get a file or a part of it, and delete it</li><li>list all names that start the same</li></ul><p>Files are never changed, only replaced.</p><p><b>It has to be</b></p><ul><li>safe: 99.999999999% a year, even if a whole data center burns down</li><li>available 99.99% of the time</li><li>consistent: what was just written can be read at once</li><li>big enough: 100 PB, billions of files from 1 KB to 5 TB</li><li>cheap for each gigabyte</li></ul><p><b>Left out:</b> old versions, rules for deleting by age, bills.</p>`,
  },
  ent: {
    ask: [["Are folders something you store?", "No. “photos/2026/cat.jpg” is one long name with slashes in it. What looks like a folder is a list of names that start the same."]],
    check: [["Bucket", "Name, owner, rights.", "bucket"], ["Object (metadata)", "Name, size, checksum, and where the data is.", "object|metadata|name|key"], ["Piece of data", "On which disks it is.", "chunk|piece|shard|block|data|fragment"]],
    model: `<ul><li><b>Bucket</b>: name, owner, who may do what</li><li><b>Object</b>: bucket, name, size, checksum, and the id of its data</li><li><b>Piece</b>: a part of the data, on a certain disk</li></ul>`,
  },
  api: {
    ask: [["How does a file of 5 TB get in?", "In parts, each with a number and a checksum. At the end one request puts them together: only the metadata changes, no data is copied."]],
    check: [
      ["PUT, GET, DELETE by name", "", "put|get|delete"],
      ["A part of a file", "Range header.", "range|part"],
      ["List with a beginning", "", "list|prefix"],
      ["Big files in parts", "", "multipart|parts|upload"],
    ],
    model: `<pre>PUT    /{bucket}/{name}            body: the file, with a checksum
GET    /{bucket}/{name}            Range: bytes=0-1048575
DELETE /{bucket}/{name}
GET    /{bucket}?prefix=photos/&amp;cursor=…

POST   /{bucket}/{name}?uploads    → { uploadId }
PUT    …?uploadId=…&amp;part=7
POST   …?uploadId=…                put together</pre>`,
  },
  hld: {
    ask: [["Why are names and data kept apart?", "They're opposites. Names are small, change often, and have to be found and sorted. Data is huge and never changes. A database for the one, plain disks for the other."]],
    check: [
      ["Metadata and data are separate", "", "metadata|separate"],
      ["The data comes first, then the name", "Until the name exists, nobody sees half a file.", "first|then|commit|after|only (now|from)"],
      ["Storage servers with many disks", "", "storage (node|server)|disk|data node"],
      ["Something decides which disks are used", "In different buildings.", "placement|which (disk|node)|different (rack|zone|building)|assign"],
      ["Several copies or erasure coding", "", "replica|cop(y|ies)|erasure|parity"],
    ],
    model: `<p>An API server checks the rights and streams the data to the storage. A placement service says which disks to use: always in different data centers. The file is cut and stored in pieces, with some extra pieces for safety (erasure coding). When enough disks have confirmed, the name is written into the metadata database, and only from that moment on does the file exist. Reading goes the other way: name → where → pieces.</p>`,
    flow: {
      h: 340, nodes: { c: [85, 175, "Client", "", "client"], a: [275, 175, "API server", "", "server"], m: [275, 300, "Names", "by bucket + name", "db"], p: [275, 55, "Placement", "which disks are free", "server"], x: [600, 60, "Data center 1", "3 pieces", "ext"], y: [600, 175, "Data center 2", "3 pieces", "ext"], z: [600, 290, "Data center 3", "3 pieces", "ext"] },
      edges: [["c", "a"], ["a", "p"], ["a", "m"], ["a", "x"], ["a", "y"], ["a", "z"]],
      steps: [
        { path: ["c", "a", "p", "a"], tag: "PUT cat.jpg", note: "Where is room? The placement service names nine disks in <b>three data centers</b>." },
        { path: ["a", "x"], tag: "pieces 1–3", note: "The file is cut into 6 pieces, and 3 more are worked out from them." },
        { path: ["a", "y"], tag: "pieces 4–6", note: "Any <b>6 of the 9</b> are enough to put the file together again." },
        { path: ["a", "z"], tag: "pieces 7–9", note: "So a whole data center can burn down, and nothing is lost." },
        { path: ["a", "m"], tag: "cat.jpg → 81", tone: "ok", note: "Only now the name is written. Before that, nobody could see half a file." },
        { path: ["a", "c"], tag: "200", tone: "ok", note: "Done. Whoever asks from now on gets the new file." },
      ],
    },
  },
  deep: {
    ask: [["Three copies or erasure coding?", "Three copies take 3 times the space and survive two lost disks. 6 + 3 pieces take 1.5 times the space and survive three. The price: reading needs six disks, and repairing is more work. So copies for small and hot files, pieces for everything else."], ["Disks don't only die, they also lie. What do you do?", "Bits change without anybody noticing. Every piece has a checksum, checked when reading. And a job reads everything again every few weeks and repairs what is wrong, before a second piece breaks."], ["Billions of files of 1 KB. What's the problem?", "A file system isn't made for that: each needs an entry, and the disk has to jump. So many small ones are written one after another into one big file of some gigabytes, with a small index of where each begins."], ["How do you delete?", "Take away the name, and it's gone for everybody. The bytes stay for now. A job looks later which big files are mostly garbage, copies the rest over and frees the space."]],
    check: [
      ["Copies against erasure coding, with numbers", "3 times against 1.5 times.", "erasure|parity|reed|1\\.5|3x|three cop"],
      ["Different buildings", "", "zone|rack|building|data center|datacenter"],
      ["Checksums", "", "checksum|crc|hash|corrupt|bit rot"],
      ["Repairing by itself", "Faster than the next disk dies.", "repair|rebuild|heal|scrub|recover"],
      ["Small files together in big ones", "", "small (file|object)|append|log|segment|together"],
      ["Splitting the names", "By bucket and name. Listing needs them sorted.", "shard|partition|range|sorted"],
      ["Deleting later", "", "garbage|compact|later|tombstone|mark"],
      ["Big files in parts", "", "multipart|parts"],
    ],
    dives: [
      ["Not losing anything", [["Two copies", "Twice the space", "While one is repaired, the other may break"], ["Three copies in three data centers", "Simple, fast to read", "Three times the space. At 100 PB that's a lot of money"], ["Erasure coding 6 + 3", "One and a half times the space, survives three losses", "More disks for each read, more work to repair"]], "Erasure coding, and copies for small or very hot files."],
      ["Splitting the names", [["By bucket", "Listing is easy", "One huge bucket is one hot spot"], ["By hash of the name", "Even", "Listing has to ask everybody"], ["By ranges of names, split when they grow", "Listing is easy, and it spreads", "Names that all start with today's date hit one part"]], "By ranges."],
    ],
  },
},
{
  id: "chatgpt", n: 29, level: "Hard", name: "ChatGPT", aka: "AI chat, LLM service", hi: "ChatGPT", src: "p-chatgpt", focus: "Scarce GPUs, answers word by word", topics: ["queues", "ratelimit", "concepts"], book: [276, 364, 425, 262],
  prompt: "Design a chat with a language model. People ask a question and see the answer appear word by word. The model is given: treat it as a program on machines with GPUs.",
  req: {
    ask: [["Do we train the model?", "No. It's a finished program that takes text and gives back one piece of a word (token) after another. Our work is everything around it."], ["What is scarce?", "GPUs. One machine costs as much as many normal ones and can only do some dozens of answers at the same time. The whole design is about using them well."]],
    check: [
      ["Ask and get an answer, piece by piece", "", "stream|word by word|token|answer"],
      ["Go on with a chat", "The model gets the messages from before.", "context|history|conversation|follow|go on|continue|said before"],
      ["See old chats", "", "old chat|history|list|past"],
      ["The first word comes fast, with a number", "Within a second. The whole answer may take 20.", "\\d+\\s*(ms|s\\b|sec)|first (word|token)"],
      ["How many, with numbers", "100 million people a day, 10 questions each: 12,000 a second.", "\\d+\\s*(k|m|million|,000)|per second"],
      ["When it's too full: wait, not fail", "", "queue|wait|overload|full|degrad|limit"],
      ["Old chats are never lost", "", "lost|durab|save|store"],
    ],
    model: `<p><b>Users can</b></p><ul><li>ask something and see the answer appear word by word</li><li>go on with a chat: the model knows what was said before</li><li>see their old chats</li></ul><p><b>It has to be</b></p><ul><li>quick at the start: the first word within a second</li><li>big enough: 100 million people a day, 10 questions each, so 12,000 a second</li><li>safe: old chats are never lost</li><li>economical with GPUs</li><li>friendly when full: people wait a little or get a smaller model, but no error</li></ul><p><b>Left out:</b> training, pictures, searching the web, paying.</p>`,
  },
  ent: {
    ask: [["Does the model remember the chat?", "No. It knows nothing from one request to the next. We send all earlier messages again, every time. That's why long chats get slower and more expensive."]],
    check: [["User", "With a plan: free or paid.", "user"], ["Chat", "", "chat|conversation|thread"], ["Message", "Role, text, number of tokens, status.", "message"], ["Model", "", "model"]],
    model: `<ul><li><b>User</b> with a plan</li><li><b>Chat</b>: title, owner</li><li><b>Message</b>: from the user or the model, text, number of tokens, status</li></ul>`,
  },
  api: {
    ask: [["SSE or WebSocket?", "SSE. One question goes up, many small pieces come down. The answer to the POST itself can be the stream."]],
    check: [
      ["Ask, with a stream as answer", "POST …/messages, answer as event stream.", "post.{0,30}(message|chat)|stream|sse"],
      ["Old chats and their messages", "", "get.{0,30}(chat|message|conversation)"],
      ["Stop", "Stopping saves GPU time.", "stop|cancel|delete|abort"],
    ],
    model: `<pre>POST /chats/{id}/messages     { text }
  → text/event-stream
     data: { "token": "The" }
     data: { "token": " answer" }
     data: { "done": true, "messageId": "…" }
POST /messages/{id}/stop
GET  /chats?cursor=…
GET  /chats/{id}/messages?cursor=…</pre>`,
  },
  hld: {
    ask: [["Why not call the GPU machines directly from the API?", "Both would have to have the same size, and GPUs can't be added in seconds. With a queue in between, the GPU machines take new work whenever they have room, and a peak becomes a wait instead of an error."]],
    check: [
      ["The question is stored first", "", "save|store|database|persist"],
      ["A queue in front of the GPUs", "With priorities.", "queue|kafka|redis|schedul"],
      ["GPU machines (inference)", "", "gpu|inference|model server"],
      ["The pieces come back by a side road", "Redis pub/sub or stream, to the server that has the connection.", "pub.?sub|redis|stream|channel"],
      ["SSE to the browser", "", "sse|event.?stream|websocket"],
      ["The finished answer is stored", "", "finished|complete|store|save"],
    ],
    model: `<p>The chat service stores the question, collects the earlier messages and puts a job into a queue. A GPU machine with room takes it and starts to produce tokens. It writes them into a Redis stream for this answer. The chat service reads there and passes them on to the browser as SSE. At the end the whole answer is stored. Because the tokens are in Redis for some minutes, someone whose connection broke can go on reading.</p>`,
    flow: {
      h: 340, nodes: { c: [85, 170, "Browser", "", "client"], s: [285, 170, "Chat service", "SSE", "server"], d: [285, 295, "Chats", "Postgres, by user", "db"], q: [480, 70, "Questions", "by priority", "queue"], g: [668, 170, "GPU machines", "32 answers each", "ext"], r: [480, 270, "Pieces", "Redis stream", "cache"] },
      edges: [["c", "s"], ["s", "d"], ["s", "q"], ["q", "g"], ["g", "r"], ["r", "s"]],
      steps: [
        { path: ["c", "s", "d"], tag: "question", note: "The question is stored, and the earlier messages of this chat are read." },
        { path: ["s", "q"], tag: "job 5", note: "Everything together goes into the queue. When it's full, paying users are first." },
        { path: ["q", "g"], tag: "room for 1", note: "A GPU machine has room and takes it. It works on <b>many answers at the same time</b>." },
        { path: ["g", "r", "s", "c"], tag: "The", tone: "ok", note: "The first piece is ready after half a second, and it's on the screen at once." },
        { path: ["g", "r", "s", "c"], tag: "answer is", tone: "ok", note: "More pieces follow. If the connection breaks, the browser goes on from the last one." },
        { path: ["s", "d"], tag: "all of it", note: "At the end the whole answer is stored." },
      ],
    },
  },
  deep: {
    ask: [["How does one GPU answer many people at the same time?", "It works in steps, and each step gives one token for every answer in the group. With continuous batching, a finished answer leaves the group at once and a new one takes its place. Without that, all wait for the longest."], ["Every question sends the whole chat again. Can you save work?", "Yes. The beginning is always the same, so what the GPU worked out for it (the KV cache) can be kept. For that, the next question should go to the same machine, if it has room. The same goes for the system prompt that everybody shares."], ["How do you limit people fairly?", "By tokens, not by requests. A question with a whole book costs a thousand times more than “hello”. A token bucket for each user, counted down after each answer."], ["Everybody comes at once, and you can't get more GPUs.", "Say it openly: first a wait with a place in line, then a smaller model for free users, shorter answers, and only at the end a no."], ["A chat gets longer than the model can read.", "Leave out the oldest messages, or let the model write a summary of them and send that instead."]],
    check: [
      ["Many answers on one GPU", "Continuous batching.", "batch"],
      ["What was worked out is used again", "KV cache, same machine.", "kv.?cache|prefix|prompt cach|same (machine|gpu)|affinity"],
      ["Limits by tokens", "", "token.{0,20}(limit|bucket|quota)|limit|quota"],
      ["Priorities and overload", "", "priorit|overload|smaller model|degrad|wait"],
      ["A connection that breaks", "Go on from the last piece.", "reconnect|resume|last.?event|break|offset"],
      ["Chats that get too long", "Leave out or sum up.", "context (window|length)|summar|truncat|too long"],
      ["A GPU machine dies in the middle", "The job comes back, and the answer starts again.", "dies|crash|retry|fail"],
      ["Safety checks", "Before the question and while answering.", "moderat|safety|filter"],
    ],
    dives: [
      ["Bringing the pieces to the browser", [["Wait for the whole answer", "Simple", "20 seconds of nothing"], ["The chat server holds a connection to the GPU machine", "Fast", "If one of them restarts, the answer is gone"], ["Redis stream in between", "Going on after a break, either side can restart", "One more step, a millisecond or so"]], "The Redis stream."],
      ["Using the GPUs well", [["One question at a time", "Simple", "The GPU is mostly idle"], ["Collect 32 and do them together", "Much better", "Short answers wait for the longest"], ["Continuous batching", "Always full, short ones leave early", "Hard to build, so use vLLM or something like it"]], "Continuous batching, with a tool that exists."],
    ],
  },
},
];
