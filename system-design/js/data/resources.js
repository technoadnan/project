/* Everything to read. why: what to take from it. */
const HI = "https://www.hellointerview.com/learn/system-design/";
export const RES = [
  { id: "hurry", by: "Hello Interview", name: "System Design in a Hurry", url: HI + "in-a-hurry/introduction", g: "start", min: 30, why: "The whole plan in short. Read this first." },
  { id: "delivery", by: "Hello Interview", name: "Delivery Framework", url: HI + "in-a-hurry/delivery", g: "start", min: 20, why: "The five steps, and how long each one takes." },
  { id: "concepts", by: "Hello Interview", name: "Core Concepts", url: HI + "in-a-hurry/core-concepts", g: "start", min: 40, why: "Scaling, caching, sharding, consistency." },
  { id: "tech", by: "Hello Interview", name: "Key Technologies", url: HI + "in-a-hurry/key-technologies", g: "start", min: 40, why: "Which tool for which need." },
  { id: "breakdowns", by: "Hello Interview", name: "Problem Breakdowns", url: HI + "problem-breakdowns/overview", g: "problem", min: 10, why: "The list of all problems. Open one only after your own try." },
  { id: "p-ratelimiter", by: "Hello Interview", name: "Design a Rate Limiter", url: HI + "problem-breakdowns/distributed-rate-limiter", g: "problem", min: 30, p: "rate-limiter", why: "Compare it with your own design for problem 0." },
  { id: "p-topk", by: "Hello Interview", name: "Design YouTube Top K", url: HI + "problem-breakdowns/top-k", g: "problem", min: 40, p: "top-articles", why: "The same idea as problem 1, with videos." },
  { id: "p-delivery", by: "Hello Interview", name: "Design a Local Delivery Service", url: HI + "problem-breakdowns/gopuff", g: "problem", min: 30, p: "fedex", why: "For problem 2: what is near me, and not selling an item twice." },
  { id: "p-robinhood", by: "Hello Interview", name: "Design Robinhood", url: HI + "problem-breakdowns/robinhood", g: "problem", min: 40, p: "robinhood", why: "Compare it with your own design for problem 3. Premium." },
  { id: "p-docs", by: "Hello Interview", name: "Design Google Docs", url: HI + "problem-breakdowns/google-docs", g: "problem", min: 40, p: "google-docs", why: "Compare it with your own design for problem 4. Premium." },
  { id: "contention", by: "Hello Interview", name: "Dealing with Contention", url: HI + "patterns/dealing-with-contention", g: "deep", min: 30, why: "From one conditional update to distributed locks, and when to stop." },
  { id: "redis", by: "Hello Interview", name: "Redis Deep Dive", url: HI + "deep-dives/redis", g: "deep", min: 30, why: "Data types, locks, and what Redis can lose." },
  { id: "stripe", by: "Stripe", name: "Scaling your API with rate limiters", url: "https://stripe.com/blog/rate-limiters", g: "deep", min: 12, why: "Four kinds of limiters in one company, and how they turned them on safely." },
  { id: "aws", by: "AWS", name: "Leader election in distributed systems", url: "https://aws.amazon.com/builders-library/leader-election-in-distributed-systems/", g: "deep", min: 20, why: "Leases in practice, and when not to have a leader." },
  { id: "kleppmann", by: "Martin Kleppmann", name: "How to do distributed locking", url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html", g: "deep", min: 20, why: "Why a lock with a time limit isn't enough: Redlock and fencing tokens." },
  { id: "mongo-unique", by: "MongoDB", name: "Unique Indexes", url: "https://www.mongodb.com/docs/manual/core/index-unique/", g: "deep", min: 10, why: "Compound keys, missing fields, sharded collections." },
  { id: "bullmq-rate", by: "BullMQ", name: "Rate limiting", url: "https://docs.bullmq.io/guide/rate-limiting", g: "deep", min: 6, why: "A limit for a whole queue, however many workers there are." },
  { id: "bullmq-stalled", by: "BullMQ", name: "Stalled jobs", url: "https://docs.bullmq.io/guide/jobs/stalled", g: "deep", min: 5, why: "Why a job can run twice when the worker is busy." },
  { id: "chess", by: "Chess.com", name: "How does matching work in Live Chess?", url: "https://support.chess.com/en/articles/8639319-how-does-matching-work-in-live-chess", g: "deep", min: 4, why: "Rating range against waiting time, in a real product." },
];
export const RGROUPS = [{ id: "start", name: "Start here" }, { id: "deep", name: "For the topics" }, { id: "problem", name: "Problem breakdowns" }];
export const resource = id => RES.find(r => r.id === id);
