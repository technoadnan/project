/* More problems, medium. The same shape as in problems.js. */
import { MEDIUM2 } from "./problems-medium2.js";
export const MEDIUM = [
{
  id: "ticketmaster", n: 10, level: "Medium", name: "Ticketmaster", aka: "Ticket booking, hotel booking, BookMyShow", hi: "Ticketmaster", src: "p-ticketmaster", focus: "No seat sold twice, holding a seat, big rushes", topics: ["contention", "races", "redis"], book: [246, 425, 262, 226], lab: { k: "race", title: "Sell the last ticket twice", set: "ticket" },
  prompt: "Design a site that sells tickets for concerts. People find an event, pick their seats and pay. Some events are sold out in minutes.",
  req: {
    ask: [["Someone picked a seat and is typing the card number. Can another person take it?", "No. The seat is held for them for ten minutes. If they don't pay by then, it's free again."], ["Does everything have to be exact?", "Booking, yes: no seat is ever sold twice. Looking around, no: a map that is a few seconds old is fine. Say that both parts want different things."]],
    check: [
      ["Find events", "By name, place and date.", "search|find|browse"],
      ["See an event and its free seats", "", "view|see|seat map|free seat|available seat"],
      ["Book seats", "Hold, pay, confirm.", "book|buy|reserve|hold"],
      ["No seat is sold twice", "The most important quality.", "twice|double|consisten|once"],
      ["Works when a famous event opens, with a number", "10 million people for 50,000 seats.", "\\d+\\s*(k|m|million|,000)|rush|peak|popular|spike"],
      ["Searching is fast and always there", "Under 500 ms. A little out of date is fine.", "\\d+\\s*ms|latency|availab"],
      ["A held seat becomes free again", "After 10 minutes.", "\\d+ ?min|expire|timeout|free again|release"],
    ],
    model: `<p><b>Users can</b></p><ul><li>search events by name, place and date</li><li>see an event with its free seats</li><li>book seats: hold them for 10 minutes, pay, and get the tickets</li></ul><p><b>It has to be</b></p><ul><li>exact when booking: no seat is sold twice</li><li>available and fast when searching: under 500 ms, and a few seconds old is fine</li><li>ready for a rush: 10 million people want 50,000 seats at 10 o'clock</li></ul><p><b>Left out:</b> adding events, refunds, prices that change, resale.</p>`,
  },
  ent: {
    ask: [["Is a seat the same as a ticket?", "No. The seat belongs to the hall and is there every night. The ticket is that seat for one event, and it has a status and a price."]],
    check: [["Event", "What, where, when.", "event|concert|show"], ["Ticket", "One seat at one event: status, price, who has it.", "ticket|seat"], ["Booking", "A user, some tickets, a payment, a status.", "booking|order|reservation"], ["Hall and artist", "", "venue|hall|performer|artist"]],
    model: `<ul><li><b>Event</b>: an artist, a hall and a date</li><li><b>Ticket</b>: one seat at one event, with price and status</li><li><b>Booking</b>: a user, their tickets, status and payment</li><li><b>Hall</b> (venue) with its seats</li></ul>`,
  },
  api: {
    ask: [["Why two requests for one purchase?", "Because a person is slow. The first one holds the seats at once. The second comes minutes later, after the payment."]],
    check: [
      ["Search", "GET /events?q=…&city=…&from=…", "get.{0,20}(event|search)"],
      ["One event with its seats", "", "get.{0,30}(seat|event|ticket)|/events/"],
      ["Hold seats", "POST /bookings with ticket ids. 409 if one is gone.", "post.{0,20}(book|reserv|hold)|hold"],
      ["Confirm after the payment", "", "confirm|pay|checkout|purchase|webhook"],
    ],
    model: `<pre>GET  /events?q=…&amp;city=…&amp;from=…
GET  /events/{id}/tickets          → [ { id, seat, price, status }, … ]
POST /bookings   { ticketIds }     → 201 { bookingId, holdUntil }  or 409
POST /bookings/{id}/pay  { paymentToken }  → { status: "confirmed" }</pre>`,
  },
  hld: {
    ask: [["Why is payment not inside the database transaction?", "It takes seconds and belongs to another company. A transaction that stays open so long holds locks and connections. Hold the seat first, pay outside, then confirm in a second short transaction."]],
    check: [
      ["Search is separate from booking", "Elasticsearch or full-text search for one, transactions for the other.", "search|elastic"],
      ["Tickets are in a database with transactions", "", "postgres|sql|transaction|acid|mysql"],
      ["The seat is held while the user pays", "With a status and a time, or a lock with TTL in Redis.", "hold|reserv|lock|ttl|expire"],
      ["Payment by a payment company", "It tells you by webhook how it went.", "stripe|payment|webhook"],
      ["The hold ends by itself", "Compare the time when somebody else asks.", "expire|ttl|release|until|cron"],
    ],
    model: `<p>Events are searched in an index and cached. Booking goes to Postgres. One update takes the seats if they are free, <b>or if their hold has run out</b>, and sets “held until 10:10”. If fewer rows change than were asked for, the answer is 409 and nothing is held. After the payment, the booking service confirms: the seats are sold if they are still held by this booking.</p>`,
    flow: {
      h: 340, nodes: { c: [85, 170, "Browser", "", "client"], g: [255, 170, "API gateway", "", "net"], s: [445, 60, "Event service", "", "server"], b: [445, 280, "Booking service", "", "server"], i: [668, 60, "Search, cache", "Elastic, Redis", "cache"], d: [668, 170, "Tickets", "Postgres", "db"], p: [668, 280, "Payment", "Stripe", "ext"] },
      edges: [["c", "g"], ["g", "s"], ["g", "b"], ["s", "i"], ["b", "d"], ["b", "p"]],
      steps: [
        { path: ["c", "g", "s", "i"], tag: "GET /events", note: "Most people only look. Their requests end at the search index or the cache." },
        { path: ["c", "g", "b", "d"], tag: "seat A7", note: "Ana takes seat A7. One update sets it to “held until 10:10”, <b>only if it's free</b>." },
        { path: ["d", "b", "g", "c"], tag: "409", tone: "bad", note: "Ben clicked a moment later. No row changed, so he's told to take another one." },
        { path: ["b", "p", "b"], tag: "charge", note: "Ana pays. This takes seconds, and <b>no lock in the database</b> is open meanwhile." },
        { path: ["b", "d"], tag: "sold", tone: "ok", note: "The seat is sold, if it's still held by Ana's booking." },
      ],
    },
  },
  deep: {
    ask: [["Ana pays at 10:09:59 and the answer comes at 10:10:03. Ben has the seat by now. And then?", "The confirming update finds that the seat isn't held by Ana any more. Then she gets her money back, automatically. To make it rare, hold two minutes longer than you show."], ["10 million people press reload at 10 o'clock. What do you do?", "A waiting room. Everybody gets a place in a queue, and only as many are let in as the booking part can take. It's a kinder answer than errors, and it protects the database."], ["Why not only a lock in Redis?", "It works for the hold, and it ends by itself. But if Redis loses it, two people pay for the same seat. The database has to have the last word when the seat is sold."], ["How does the map show that a seat was just taken?", "Send changes over SSE while the page is open. For a huge event it's useless: everything is gone before you click. The waiting room helps more."]],
    check: [
      ["Two people take one seat at the same moment", "One conditional update, or a unique index.", "conditional|atomic|where.{0,30}(free|status|available)|optimistic|for update|unique"],
      ["The hold ends without a job that has to run on time", "The time is part of the condition.", "expire|ttl|until|held.?until"],
      ["Paid, but the seat is gone", "Give the money back.", "refund|money back|late payment|compensat"],
      ["The payment is not charged twice", "With an idempotency key.", "idempot|twice|once"],
      ["The rush", "A waiting room in front.", "waiting room|queue|admission|rate limit|throttl"],
      ["Reading at scale", "Cache and CDN for events, which hardly change.", "cache|cdn|replica"],
      ["The seat map stays fresh", "SSE, or ask now and then.", "sse|websocket|real.?time|poll|push"],
    ],
    dives: [
      ["Holding a seat", [["A transaction that stays open", "The database does it all", "Open for minutes. Every held seat costs a connection"], ["A status and a job that cleans up", "Easy to understand", "If the job is late, seats stay blocked"], ["A status and a time, checked in the update", "Right at every moment, no job", "Every query has to think of the time"], ["A lock with TTL in Redis", "Fast, ends by itself", "A second truth beside the database"]], "Status and time in the database. Redis if the load needs it, with the database as last check."],
      ["The rush", [["Let everybody in", "Simple", "The database dies and nobody gets anything"], ["More servers", "Helps with reading", "50,000 rows are still fought over by 10 million people"], ["Waiting room", "Fair and calm", "People wait. One more thing to build"]], "Waiting room, only for big events."],
    ],
  },
},
{
  id: "news-feed", n: 11, level: "Medium", name: "News feed", aka: "Facebook feed, Twitter timeline, LinkedIn feed", hi: "FB News Feed", src: "p-newsfeed", focus: "Fan-out on write or read, famous people, paging", topics: ["partition", "queues", "redis"], book: [89, 59, 246, 310],
  prompt: "Design the news feed of a social network: people post, follow each other, and see the newest posts of everyone they follow.",
  req: {
    ask: [["Is the feed sorted by time or by taste?", "By time for today. Sorting by taste is a system of its own. Say that you leave it out, and that your design leaves room for it."], ["How many people can follow one person?", "Millions, and somebody can follow up to 5,000 others. The famous ones are what makes this problem hard, so ask."]],
    check: [
      ["Write a post", "", "post|publish|create|tweet"],
      ["Follow people", "", "follow|friend"],
      ["See the feed, newest first", "", "feed|timeline"],
      ["Scroll on without end", "Page by page.", "scroll|page|pagina|infinite|cursor"],
      ["The feed opens fast, with a number", "Under 500 ms.", "\\d+\\s*ms|latency"],
      ["How late a post may show up, with a number", "Up to a minute. That allows doing work in the background.", "minute|eventual|stale|late|fresh|\\d+ ?s"],
      ["How many people, with a number", "500 million a day.", "\\d+\\s*(k|m|b|million|billion|,000)"],
    ],
    model: `<p><b>Users can</b></p><ul><li>write a post</li><li>follow other people</li><li>see a feed of the people they follow, newest first, and scroll on without end</li></ul><p><b>It has to be</b></p><ul><li>fast: posting and opening the feed take under 500 ms</li><li>available rather than exact: a post may show up a minute late</li><li>big enough: 500 million people a day. One can follow 5,000 others and be followed by millions</li></ul><p><b>Left out:</b> likes, comments, private accounts, sorting by taste.</p>`,
  },
  ent: {
    ask: [["How do you store who follows whom?", "One row per pair: follower, followed. The key is both together. And a second index the other way round, because you need both questions: whom do I follow, and who follows me."]],
    check: [["User", "", "user"], ["Post", "Who, what, when.", "post|tweet"], ["Follow", "A pair. Both directions are asked for.", "follow|friend|edge"], ["Feed", "A list of post ids for each person, made ahead.", "feed|timeline"]],
    model: `<ul><li><b>User</b></li><li><b>Post</b>: author, text, time</li><li><b>Follow</b>: who follows whom</li><li><b>Feed</b>: for each person a list of the newest post ids</li></ul>`,
  },
  api: {
    ask: [["Why a cursor and not page=2?", "While you read, new posts come in at the top and everything moves down. Page 2 would show posts again that you just saw. A cursor says “older than this post” and stays right."]],
    check: [
      ["Post", "POST /posts", "post.{0,12}post|create"],
      ["Follow", "PUT /users/{id}/followers/me. Doing it twice changes nothing.", "follow"],
      ["Feed with a cursor", "GET /feed?cursor=…", "get.{0,12}(feed|timeline)|cursor"],
    ],
    model: `<pre>POST /posts                     { text }
PUT  /users/{id}/followers/me   follow
GET  /feed?cursor=…&amp;limit=20    → { posts: […], cursor }</pre>`,
  },
  hld: {
    ask: [["What would the simplest version be?", "Ask for everybody I follow, get their newest posts, sort them. It's right, and good as a first drawing. With 5,000 followed people it's thousands of reads each time the app opens. Say that, then improve it."]],
    check: [
      ["A place for posts and one for follows", "DynamoDB or Postgres. Follows need both directions.", "dynamo|postgres|cassandra|database|table"],
      ["The feed is made ahead of time", "A list of post ids for each person.", "precomput|ahead|fan.?out|feed (table|cache|list)"],
      ["Writing into many feeds happens in the background", "Queue and workers.", "queue|kafka|worker|async"],
      ["The feed holds ids, the posts come from a cache", "Otherwise a post is copied a million times.", "\\bids?\\b|cache|hydrat|reference"],
      ["Both ways are drawn: posting and reading", "", "read|write|open"],
    ],
    model: `<p>A new post is saved and put on a queue. Workers look up who follows the author and add the post's id to the feed of each follower. A feed is a short list in Redis, the newest 500 ids or so. Opening the app reads this list, gets the posts for the ids from a cache and is done. Whoever scrolls further than that gets the slow way.</p>`,
    flow: {
      h: 350, nodes: { c: [85, 175, "Phone", "", "client"], p: [275, 70, "Post service", "", "server"], f: [275, 280, "Feed service", "", "server"], q: [480, 70, "New posts", "queue", "queue"], w: [668, 70, "Feed workers", "×100", "server"], r: [668, 280, "Feeds", "Redis lists of ids", "cache"], d: [480, 175, "Posts, follows", "DynamoDB", "db"] },
      edges: [["c", "p"], ["c", "f"], ["p", "q"], ["p", "d"], ["q", "w"], ["w", "d"], ["w", "r"], ["f", "r"], ["f", "d"]],
      steps: [
        { path: ["c", "p", "d"], tag: "post", note: "Ana writes a post. It's saved, and she gets her answer at once." },
        { path: ["p", "q", "w"], tag: "Ana, 77", note: "The rest happens in the background." },
        { path: ["w", "d", "w"], tag: "followers?", note: "A worker asks who follows Ana: 300 people." },
        { path: ["w", "r"], tag: "+77 ×300", tone: "ok", note: "The id 77 goes to the top of 300 feeds. This is called <b>fan-out on write</b>." },
        { path: ["c", "f", "r", "f"], tag: "GET /feed", note: "Ben opens the app. His list is ready: 20 ids in one read." },
        { path: ["f", "d", "f", "c"], tag: "20 posts", tone: "ok", note: "The posts for these ids are fetched together, and most of them from a cache." },
      ],
    },
  },
  deep: {
    ask: [["Somebody with 100 million followers posts. What happens?", "100 million writes for one post, and the last ones are done many minutes later. So don't: for famous people nothing is written ahead. Their posts are fetched when a feed is opened and mixed in."], ["Isn't it a waste to keep feeds for people who never come?", "Yes. Keep feeds only for people who were here in the past 30 days. If somebody returns, make their feed the slow way once."], ["Ana deletes her post. Do you remove it from 300 feeds?", "No. The feed only has the id. When the posts are fetched, this one is missing, so leave it out."], ["One post is read by everybody at once. What breaks?", "The one cache server that has it. Keep a few copies of hot posts on several servers and pick one by chance, or keep them for some seconds in the memory of the feed servers."]],
    check: [
      ["Fan-out on write against fan-out on read", "With the price of each.", "fan.?out|on (write|read)|push.{0,20}pull|pull"],
      ["Famous people are treated differently", "Mixed in when reading.", "celebrit|famous|hybrid|million followers|mix"],
      ["Workers may run twice", "Adding an id that is there already changes nothing.", "idempot|twice|duplicate|retry"],
      ["Feeds have a limit", "The newest 500 or so.", "limit|trim|\\b(200|500|800|1,?000)\\b|newest"],
      ["Paging that stays right", "A cursor made of time and id.", "cursor|older than"],
      ["Very popular posts", "Several copies in the cache.", "hot|copies|replica|local cache"],
      ["How much memory it takes", "500 ids of 8 bytes for 500 million people are 2 TB.", "\\b(tb|gb)\\b|memory|storage|bytes"],
    ],
    dives: [
      ["When is the feed made?", [["When it's opened (on read)", "Nothing is stored, always fresh", "Thousands of reads each time the app opens"], ["When something is posted (on write)", "Opening is one read", "One post of a famous person is a hundred million writes"], ["Both: on write for most, on read for the famous", "Fast, and no storm of writes", "Two ways to build and to mix"]], "Both, with a line at about 100,000 followers."],
      ["Paging", [["OFFSET 40", "Simple", "Slow far down, and posts show up twice"], ["Cursor: older than this time and id", "Always right, always fast", "You can't jump to page 7. Nobody wants to"]], "Cursor."],
    ],
  },
},
{
  id: "whatsapp", n: 12, level: "Medium", name: "WhatsApp", aka: "Chat, Messenger, Slack, Discord", hi: "WhatsApp", src: "p-whatsapp", focus: "Open connections, delivery, people who are offline", topics: ["queues", "partition", "redis"], book: [425, 334, 310, 206], lab: { k: "shards", title: "Spread the load over eight machines" },
  prompt: "Design a chat app like WhatsApp: people write to each other and in groups, and get their messages even if their phone was off.",
  req: {
    ask: [["How big can a group be?", "Up to 100 people. Good to know: one message is at most 100 deliveries. With channels of a million people it would be another problem."], ["Do messages have to be stored for ever?", "On the server only until every device has them, at most 30 days. The phones keep the history."]],
    check: [
      ["Start a chat, alone or in a group", "", "chat|group|conversation"],
      ["Send and receive messages at once", "", "send|receive|message"],
      ["Get what came while you were offline", "", "offline|missed|later|reconnect"],
      ["Pictures and videos", "", "picture|photo|media|image|video|attachment"],
      ["Fast delivery, with a number", "Under 500 ms when both are online.", "\\d+\\s*ms|latency"],
      ["No message is lost", "A message that is confirmed will arrive.", "lost|deliver|guarantee|durab"],
      ["How many people, with a number", "1 billion users, 200 million connected at the same time.", "\\d+\\s*(k|m|b|million|billion|,000)"],
    ],
    model: `<p><b>Users can</b></p><ul><li>start chats with one person or a group of up to 100</li><li>send and receive messages, at once if both are online</li><li>get everything that came while they were offline, up to 30 days</li><li>send pictures and videos</li></ul><p><b>It has to be</b></p><ul><li>quick: under 500 ms from one phone to the other</li><li>safe: a confirmed message is never lost</li><li>big enough: 200 million phones connected at the same time, 100 billion messages a day</li><li>modest: messages stay on the server no longer than needed</li></ul><p><b>Left out:</b> calls, last seen, encryption (say that the server doesn't need to read messages).</p>`,
  },
  ent: {
    ask: [["What is the inbox for?", "It's a list of messages that one device hasn't confirmed yet. If it's empty, the device has everything. That makes the question “what did I miss” one simple read."]],
    check: [["User", "", "user"], ["Chat", "With its members.", "chat|conversation|group"], ["Message", "Chat, sender, text, time.", "message"], ["Device (client)", "Phone, tablet, laptop. Each has to get everything.", "device|client"], ["Inbox", "What a device hasn't confirmed yet.", "inbox|undelivered|unread|pending"]],
    model: `<ul><li><b>User</b> and their <b>devices</b></li><li><b>Chat</b> with its members</li><li><b>Message</b>: chat, sender, content, time</li><li><b>Inbox</b>: for each device the messages it hasn't confirmed</li></ul>`,
  },
  api: {
    ask: [["REST or WebSocket?", "WebSocket: messages go both ways, all the time. The API is then a list of commands in both directions instead of endpoints."]],
    check: [
      ["An open connection in both directions", "", "websocket|socket|tcp"],
      ["Send, with an id made by the client", "Trying again then doesn't make a second message.", "send|client.?id|message.?id"],
      ["The server pushes new messages", "", "new.?message|push|receive"],
      ["The device confirms", "ack. Only then the message leaves the inbox.", "\\back\\b|acknowledg|confirm"],
      ["Upload for pictures", "A signed address.", "upload|signed|presign|media|attachment"],
    ],
    model: `<pre>WebSocket, device → server
  createChat   { members, name }
  sendMessage  { clientId, chatId, text }   → { messageId, time }
  ack          { messageId }
  getUploadUrl { type }                     → { signedUrl }

WebSocket, server → device
  newMessage   { messageId, chatId, from, text, time }
  chatChanged  { chatId, members }</pre>`,
  },
  hld: {
    ask: [["Ana is connected to server 12, Ben to server 87. How does the message get there?", "Server 12 has to reach server 87. With pub/sub, each server subscribes to a channel for every user who is connected to it. Server 12 publishes to Ben's channel, and whoever has Ben gets it."]],
    check: [
      ["Chat servers that hold the connections", "One server can hold some 100,000 to a million.", "chat server|websocket server|connection"],
      ["A way from one chat server to another", "Redis pub/sub with a channel per user, or a table of who is where.", "pub.?sub|redis|route|registry|which server"],
      ["Messages are saved before they're confirmed", "", "save|store|persist|database|cassandra|dynamo"],
      ["An inbox for devices that are offline", "", "inbox|offline|undelivered|queue"],
      ["Pictures go to object storage", "The message only has the address.", "s3|blob|object storage"],
    ],
    model: `<p>Each phone holds a WebSocket to one of many chat servers, behind a load balancer that works on the level of TCP. When Ana sends a message, her server saves it and writes it into the inbox of every device of the others. Then it confirms to Ana. Only then it publishes the message to a Redis channel for each receiver. The server that has Ben's connection listens there and passes it on. Ben's phone confirms, and the entry leaves the inbox. If Ben is offline, it simply stays there until he connects. Pictures go straight to S3, and the message only has their address.</p>`,
    flow: {
      h: 340, nodes: { a: [85, 80, "Ana", "", "client"], b: [85, 260, "Ben", "", "client"], s: [300, 80, "Chat server 12", "WebSocket", "net"], t: [300, 260, "Chat server 87", "WebSocket", "net"], r: [510, 260, "Redis", "pub/sub", "cache"], d: [668, 80, "Messages", "+ inboxes", "db"] },
      edges: [["a", "s"], ["b", "t"], ["s", "d"], ["s", "r"], ["r", "t"], ["t", "d"]],
      steps: [
        { path: ["a", "s"], tag: "hello", note: "Ana writes. Her phone is connected to server 12." },
        { path: ["s", "d"], tag: "save", note: "The message and an entry in Ben's <b>inbox</b> are saved first." },
        { path: ["s", "a"], tag: "✓", tone: "ok", note: "Now Ana sees one tick: the message can't get lost any more." },
        { path: ["s", "r", "t", "b"], tag: "hello", note: "Server 12 doesn't know where Ben is. It publishes to his channel, and server 87 is listening." },
        { path: ["b", "t", "d"], tag: "ack", tone: "ok", note: "Ben's phone confirms, so the entry leaves the inbox. If he had been offline, it would <b>still be there</b>." },
      ],
    },
  },
  deep: {
    ask: [["Redis pub/sub loses messages if nobody listens. Isn't that bad?", "It would be, if it were the only way. But the message is in the inbox already. Pub/sub only makes it fast. The phone also asks for its inbox when it connects and now and then."], ["Ben's phone loses the network without saying goodbye. How do you notice?", "Heartbeats. If nothing comes back for 30 seconds, close the connection. Until then messages go into the void, but stay in the inbox because nobody confirmed them."], ["In which order do messages appear?", "By the time on the server, with the message id for equal ones. Two phones may show a new message a moment apart, and then sort it into the right place. Exact order over the whole world isn't needed."], ["A chat server with 500,000 connections crashes. What now?", "All of them connect again at the same moment. Let phones wait a random time first, and have room on the other servers."]],
    check: [
      ["How a message finds the right server", "Pub/sub by user, or a table with who is where.", "pub.?sub|channel|registry|consistent.?hash|which server"],
      ["Nothing is lost if the push fails", "The inbox stays until the device confirms.", "inbox|\\back\\b|confirm|at.?least.?once|retry"],
      ["The same message twice", "The phone knows its id and shows it once.", "dedup|duplicate|idempot|message.?id|twice"],
      ["Dead connections", "Heartbeats.", "heartbeat|ping|dead|timeout"],
      ["Several devices per person", "An inbox for each device.", "device|laptop|tablet|multi"],
      ["Order of the messages", "", "order|sequence|time ?stamp|sort"],
      ["How many servers you need", "200 million connections, 500,000 each: 400 servers.", "connections per|servers|\\d+\\s*(k|,000).{0,20}connection|million connection"],
    ],
    dives: [
      ["From server to server", [["A table: user → server", "Direct, one step", "Wrong for a moment after every reconnect"], ["Kafka with a topic per user", "Nothing is lost", "A billion topics. Kafka isn't made for that"], ["Redis pub/sub, a channel per user", "Light, and empty channels cost nothing", "Loses messages when nobody listens. The inbox covers that"]], "Pub/sub, because the inbox gives the guarantee."],
      ["Storing messages", [["One table by chat", "Good for reading a history", "What did this device miss? Needs a look into every chat"], ["Messages, and an inbox by device", "One read after connecting", "One more write for each device"]], "Messages and inbox, both cleaned up after 30 days."],
    ],
  },
},
{
  id: "instagram", n: 13, level: "Medium", name: "Instagram", aka: "Photo sharing, Pinterest, Flickr", hi: "Instagram", src: "p-instagram", focus: "Photos at scale, thumbnails, CDN, feed", topics: ["queues", "partition", "tech"], book: [89, 91, 106, 301],
  prompt: "Design a photo sharing app like Instagram. People upload photos and short videos, follow others, and scroll through a feed.",
  req: {
    ask: [["How is this different from a news feed with text?", "In the size. A text has 300 bytes, a photo 3 MB and a video 100. Most of the work is moving pictures: getting them in, making them small, and getting them out fast everywhere."], ["What is worse: a photo that shows up late or one that is lost?", "Lost. A photo is a memory. Late by a minute is fine."]],
    check: [
      ["Upload a photo or video with a text", "", "upload|post|photo"],
      ["Follow others", "", "follow"],
      ["Scroll through a feed", "", "feed|scroll|timeline"],
      ["The feed opens fast, with a number", "Under 500 ms, and pictures appear at once.", "\\d+\\s*ms|latency"],
      ["Photos are never lost", "", "durab|lost|never lose"],
      ["Sizes, with numbers", "3 MB a photo, up to 4 GB a video.", "\\d+\\s*(mb|gb|kb)"],
      ["How many, with numbers", "500 million people and 100 million uploads a day.", "\\d+\\s*(m|b|million|billion)"],
    ],
    model: `<p><b>Users can</b></p><ul><li>upload a photo or a video with a text</li><li>follow other people</li><li>scroll through a feed of the people they follow, newest first</li></ul><p><b>It has to be</b></p><ul><li>fast: the feed opens in under 500 ms, and pictures appear while scrolling, everywhere in the world</li><li>safe: an uploaded photo is never lost</li><li>available: a post may show up a minute late</li><li>big enough: 500 million people and 100 million uploads a day, 3 MB a photo and up to 4 GB a video</li></ul><p><b>Left out:</b> likes, comments, stories, search, sorting by taste.</p>`,
  },
  ent: {
    ask: [["Which sizes of a photo do you keep?", "The original, and three or four smaller ones for the grid, the feed and big screens. All belong to one media entry."]],
    check: [["User", "", "user"], ["Post", "Author, text, time, its media.", "post"], ["Media", "Address of the original and of the small versions, status.", "media|photo|image|video"], ["Follow", "", "follow"]],
    model: `<ul><li><b>User</b></li><li><b>Post</b>: author, text, time</li><li><b>Media</b>: photo or video, its sizes and its status</li><li><b>Follow</b>: who follows whom</li></ul>`,
  },
  api: {
    ask: [["Which comes first, the post or the photo?", "The post, with the status “uploading”. The answer has a signed address for the photo. When the photo is there and the small versions are made, the post becomes visible."]],
    check: [
      ["Create a post and get an address for the upload", "", "post.{0,12}(post|media|photo)|presign|signed"],
      ["The photo goes straight to the storage", "", "presign|signed|direct|s3|upload"],
      ["Follow", "", "follow"],
      ["Feed with a cursor", "", "feed|cursor"],
    ],
    model: `<pre>POST /posts                    { text, media: { type, size } }
  → { postId, uploadUrl }       signed, valid for some minutes
PUT  /users/{id}/followers/me
GET  /feed?cursor=…            → { posts: [ { author, text, media: { small, large } } ], cursor }</pre>`,
  },
  hld: {
    ask: [["Why don't you make the small versions when they are first asked for?", "That's possible, and it saves space for photos nobody looks at. But the first person waits. Most photos are seen within minutes, so making them ahead is better here."]],
    check: [
      ["Photos in object storage, facts in a database", "", "s3|blob|object storage"],
      ["Small versions are made in the background", "A queue and workers.", "thumbnail|resize|worker|transcod|sizes|versions"],
      ["Pictures are delivered by a CDN", "", "cdn|edge|cloudfront"],
      ["Feeds are made ahead", "Fan-out on write, famous people on read.", "fan.?out|precomput|ahead|feed"],
      ["The post is visible only when everything is ready", "A status.", "status|ready|processing|visible|pending"],
    ],
    model: `<p>The post service creates a post with the status “uploading” and gives out a signed address. The phone uploads straight to S3. S3 reports that the photo is there, a media worker makes the small versions, saves them and sets the post to “ready”. Now the feed workers add its id to the feeds of the followers. Opening the feed reads ids from Redis, posts from a cache, and the pictures come from the CDN.</p>`,
    flow: {
      h: 350, nodes: { c: [85, 175, "Phone", "", "client"], p: [290, 70, "Post service", "", "server"], s: [290, 280, "Photos", "S3", "ext"], n: [85, 300, "CDN", "near you", "net"], w: [500, 280, "Media workers", "make sizes", "server"], d: [500, 70, "Posts", "Postgres", "db"], f: [668, 175, "Feeds", "Redis lists of ids", "cache"] },
      edges: [["c", "p"], ["c", "s"], ["c", "n"], ["n", "s"], ["s", "w"], ["p", "d"], ["w", "d"], ["w", "f"]],
      steps: [
        { path: ["c", "p", "d"], tag: "new post", note: "The post is created with the status “uploading”. The phone gets a signed address." },
        { path: ["c", "s"], tag: "3 MB", note: "The photo goes straight to S3." },
        { path: ["s", "w", "s"], tag: "4 sizes", note: "S3 reports it, and a worker makes <b>small versions</b>: for the grid, the feed and big screens." },
        { path: ["w", "d"], tag: "ready", tone: "ok", note: "Now the post is visible." },
        { path: ["w", "f"], tag: "+id ×300", tone: "ok", note: "Its id goes into the feeds of the followers." },
        { path: ["c", "n", "s", "n", "c"], tag: "80 KB", tone: "ok", note: "While scrolling, the small version comes from a <b>CDN</b> nearby. S3 is asked only the first time." },
      ],
    },
  },
  deep: {
    ask: [["The phone uploads the photo and then dies. What about the post?", "It stays in “uploading”. A job deletes such posts after a day. Nobody has seen them."], ["How much storage is that in a year?", "100 million a day × 3 MB are 300 TB a day, about 110 PB a year, plus the small versions. So old photos move to cheaper storage, and nobody keeps them in a database."], ["Somebody makes their account private. The pictures are in a CDN. Then what?", "Public addresses can be opened by anyone who has them. For private accounts use signed addresses that end after some minutes."]],
    check: [
      ["Uploads that break off", "Chunks for videos, cleaning up for posts that never finish.", "chunk|multipart|resum|clean.?up|orphan"],
      ["Which sizes and formats", "WebP or AVIF, the size of the screen.", "webp|avif|format|size|resolution"],
      ["The CDN, and what it can't do", "Each address has the version in it, so nothing ever has to be deleted there.", "cdn|cache.?control|immutable|version"],
      ["The feed of famous people", "", "celebrit|famous|hybrid|fan.?out"],
      ["Storage, worked out", "300 TB a day.", "\\b(tb|pb)\\b|storage"],
      ["Old photos get cheaper", "Move them to cold storage.", "cold|glacier|archive|tier|cheaper"],
    ],
    dives: [
      ["Small versions", [["Let the phone make it small", "No work for us", "Every phone does it differently, and it can lie"], ["Make them when first asked for", "No waste", "The first person waits"], ["Make them after the upload", "Always ready", "More storage, also for photos nobody sees"]], "After the upload. Rare sizes when first asked for."],
      ["Making pictures appear at once", [["Load when visible", "Simple", "Grey boxes while scrolling"], ["Load the next ones ahead", "Looks instant", "Some are loaded for nothing"], ["A tiny blurred version inside the feed itself", "Something is there at once", "A few hundred bytes more per post"]], "The blurred version, and loading the next five ahead."],
    ],
  },
},
{
  id: "youtube", n: 14, level: "Medium", name: "YouTube", aka: "Netflix, video streaming, Twitch recordings", hi: "YouTube", src: "p-youtube", focus: "Huge uploads, transcoding, adaptive streaming", topics: ["queues", "tech", "leader"], book: [91, 106, 258, 427],
  prompt: "Design a video site like YouTube. People upload videos, and others watch them on any device, with a fast or a slow connection.",
  req: {
    ask: [["How big can a video be, and how many are uploaded?", "Up to 256 GB, a million a day. And 100 million views a day. So reading wins again, but each upload is a lot of work."], ["What does “good on a slow connection” mean?", "It starts quickly and doesn't stop in the middle, even if the picture gets worse for a while. That sentence leads straight to adaptive streaming."]],
    check: [
      ["Upload a video", "", "upload"],
      ["Watch a video", "", "watch|stream|play|view"],
      ["Starts fast, with a number", "Under a second or two.", "\\d+\\s*(ms|s\\b|sec)|latency|start"],
      ["Works with a slow connection", "The quality adapts.", "slow|bandwidth|bad connection|adapt|quality"],
      ["Big files, with a number", "Up to 256 GB.", "\\d+\\s*(gb|mb|tb)"],
      ["Uploads can go on after a break", "", "resum|go on|continue|broken"],
      ["How many, with numbers", "1 million uploads and 100 million views a day.", "\\d+\\s*(m|b|million|billion)"],
    ],
    model: `<p><b>Users can</b></p><ul><li>upload a video of up to 256 GB</li><li>watch a video on any device</li></ul><p><b>It has to be</b></p><ul><li>quick: a video starts within a second</li><li>smooth: with a slow connection the quality goes down instead of the video stopping</li><li>safe: an upload can go on after a break</li><li>available: a new video may take some minutes until it's there</li><li>big enough: 1 million uploads and 100 million views a day</li></ul><p><b>Left out:</b> live video, comments, search, recommendations, ads.</p>`,
  },
  ent: {
    ask: [["What is a manifest?", "A small text file with a list: which qualities there are, and the addresses of all pieces. The player reads it first and then picks pieces one after another."]],
    check: [["Video (metadata)", "Title, owner, status, address of the manifest.", "video|metadata"], ["Segment", "A few seconds of video in one quality.", "segment|chunk|piece"], ["Manifest", "The list of qualities and segments.", "manifest|playlist|m3u8"], ["User", "", "user|channel|uploader"]],
    model: `<ul><li><b>Video</b>: title, owner, status</li><li><b>Segment</b>: some seconds of a video in one quality</li><li><b>Manifest</b>: the list of all qualities and segments</li><li><b>User</b></li></ul>`,
  },
  api: {
    ask: [["Is there an endpoint for the video itself?", "Only for its facts and the address of the manifest. The player gets everything else from the CDN, with plain GET requests for files."]],
    check: [
      ["Start an upload", "Signed addresses for the parts.", "post.{0,12}video|presign|signed|upload"],
      ["Get a video", "The answer has the address of the manifest.", "get.{0,12}video|manifest"],
      ["Segments come from the CDN", "", "cdn|segment|chunk"],
    ],
    model: `<pre>POST /videos            { title, size }  → { videoId, partUrls: […] }
POST /videos/{id}/complete
GET  /videos/{id}       → { title, status, manifestUrl }

GET  cdn/…/manifest.m3u8
GET  cdn/…/720p/00017.m4s</pre>`,
  },
  hld: {
    ask: [["Why not send the uploaded file as it is?", "Not every device can play it, it's far too big for a phone, and the viewer would have to load it from the beginning. So it's turned into several qualities, cut into pieces of a few seconds."]],
    check: [
      ["The upload goes straight to object storage", "In parts.", "s3|multipart|presign|object storage"],
      ["Transcoding in the background", "Several qualities.", "transcod|encod|qualit|resolution|worker"],
      ["Cut into segments of some seconds", "", "segment|chunk|piece|hls|dash"],
      ["The player picks the quality", "Adaptive bitrate streaming.", "adaptive|bitrate|hls|dash|player"],
      ["Delivered by a CDN", "", "cdn|edge"],
      ["Facts about videos in a database", "", "metadata|cassandra|postgres|dynamo|database"],
    ],
    model: `<p>The browser uploads the original to S3 in parts. When it's complete, a pipeline starts: cut the video into segments, turn each segment into every quality on many machines at the same time, write the manifest, and set the video to “ready” in the database. The player loads the manifest and then segment by segment from the CDN. It measures how fast each one came and picks the quality of the next one.</p>`,
    flow: {
      h: 340, nodes: { u: [85, 75, "Uploader", "", "client"], s: [300, 75, "Originals", "S3", "ext"], w: [510, 75, "Pipeline", "cut, transcode", "server"], o: [668, 190, "Segments", "S3", "ext"], n: [430, 280, "CDN", "near the viewer", "net"], v: [85, 280, "Viewer", "", "client"], d: [255, 185, "Videos", "status, manifest", "db"] },
      edges: [["u", "s"], ["s", "w"], ["w", "o"], ["w", "d"], ["o", "n"], ["n", "v"], ["v", "d"]],
      steps: [
        { path: ["u", "s"], tag: "part 17", note: "The original goes to S3 in parts. A broken connection costs one part." },
        { path: ["s", "w"], tag: "complete", note: "The pipeline cuts it into segments of a few seconds, and 200 machines work on them <b>at the same time</b>." },
        { path: ["w", "o"], tag: "5 qualities", tone: "ok", note: "Each segment is saved in 1080p, 720p, 480p and so on." },
        { path: ["w", "d"], tag: "ready", tone: "ok", note: "The manifest is written, and the video is visible." },
        { path: ["v", "d", "v"], tag: "manifest", note: "A viewer gets the manifest: the list of all segments." },
        { path: ["v", "n", "o", "n", "v"], tag: "720p", tone: "ok", note: "The player takes segment after segment from the CDN, which asks S3 only the first time. If one came slowly, the next one is <b>480p</b>." },
      ],
    },
  },
  deep: {
    ask: [["One machine dies in the middle of transcoding. Do you start again?", "Only the segment it was working on. Each segment is a job of its own in a queue. If nobody confirms it, another machine takes it."], ["How long does it take until a two-hour video is ready?", "2 hours are 1,800 segments of 4 seconds. With 200 machines and some seconds per segment and quality, a few minutes. Publish 480p first and add the rest later."], ["A video goes viral. Which part suffers?", "Hardly any. The segments are files in a CDN. Only the facts about the video are read very often, so they go into a cache."], ["Most videos are watched by nobody. What does that change?", "Keep them out of the CDN until somebody asks, make only two or three qualities, and move them to cheap storage."]],
    check: [
      ["How adaptive streaming works", "Segments, manifest, and the player decides.", "adaptive|manifest|bitrate|segment"],
      ["Transcoding in parallel", "One job per segment.", "parallel|per segment|at the same time|fan.?out|many machines"],
      ["When a job fails", "Try again, only this segment.", "retry|fail|crash|dead|idempot|again"],
      ["The steps depend on each other", "A graph of jobs, run by a tool such as Temporal.", "dag|graph|pipeline|workflow|temporal|orchestrat|step"],
      ["Uploads go on after a break", "Which parts are there already?", "resum|multipart|parts"],
      ["Popular videos", "CDN for segments, cache for facts.", "cdn|hot|popular|viral|cache"],
      ["Cost", "Rarely watched videos get less.", "cost|cold|cheap|rare|long tail"],
    ],
    dives: [
      ["Sending the video", [["The whole file", "Simple", "Minutes of waiting, and most of it is never watched"], ["One quality in segments", "Starts fast", "Stops on slow connections"], ["Several qualities in segments", "Starts fast and never stops", "Five times the work and more storage"]], "Several qualities, with HLS or DASH."],
      ["Making the qualities", [["One machine per video", "Simple", "Hours for a long film. If it crashes, all over again"], ["One job per segment", "Minutes, and a crash costs seconds", "Something has to keep track of all jobs"]], "One job per segment."],
    ],
  },
},
...MEDIUM2,
];
