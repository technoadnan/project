---
title: Backend essentials
---
Questions you should be able to answer without looking anything up to call yourself a backend
engineer. Format, built by tools/build-recall.py:

    # Topic {#topic-id}
    ## The question {#card-id}       ids are stable: review history is stored under them
    see: 05#caching                   optional: lesson id and section anchor to learn more
    The answer in Markdown. Lead with the one-line answer in bold, then the details.

# The web and networking {#net}

## What happens, step by step, when you type a URL into a browser and press Enter? {#url-to-page}
see: 03#journey

**DNS, connection, request, server work, response, render.**

1. DNS turns the domain into an IP address (browser cache, OS, resolver, then root, TLD and authoritative servers).
2. The browser opens a TCP connection to that IP on port 443, then does a TLS handshake.
3. It sends an HTTP request. A CDN, load balancer or reverse proxy may handle or forward it.
4. Your app server routes it, runs middleware and the handler, talks to databases and caches, and returns a response.
5. The browser parses the HTML, fetches CSS, JS and images (more requests), and renders the page.

## What does DNS do, and why can a DNS change take a while to reach everyone? {#dns}
see: 03#journey

**It turns names into IP addresses, and every answer is cached for the record's TTL.** Browsers, operating systems and resolvers keep the old answer until it expires, so lower the TTL well before a planned move.

Record types worth knowing: `A`/`AAAA` (IPv4/IPv6 address), `CNAME` (alias to another name), `MX` (mail), `TXT` (verification, SPF).

## TCP vs UDP: what's the difference, and when is each used? {#tcp-udp}

**TCP is a reliable, ordered byte stream; UDP is fire-and-forget datagrams.**

- TCP: connection handshake, retransmits lost packets, keeps order, flow and congestion control. Costs a round trip to set up, and one lost packet stalls everything behind it. Used by HTTP/1.1, HTTP/2 and databases.
- UDP: no connection, no delivery or order guarantee, very low overhead. Used by DNS, voice and video, games, and QUIC (HTTP/3), which builds its own reliability on top.

## What does TLS give you, and roughly what happens in the handshake? {#tls}
see: 05#tls

**Encryption, integrity and authentication of the server.**

- Encryption: nobody on the path can read the traffic.
- Integrity: nobody can change it unnoticed.
- Authentication: the server proves it owns the domain with a certificate signed by a trusted certificate authority.

Handshake: client and server agree on a cipher suite, the server sends its certificate, both derive shared session keys (for example with ECDHE), then switch to fast symmetric encryption. TLS 1.3 needs one round trip.

## Forward proxy vs reverse proxy {#reverse-proxy}
see: 22#load-balancing

**A forward proxy acts for clients; a reverse proxy acts for servers.**

- Forward proxy (corporate proxy): clients send traffic through it, and servers see the proxy instead of the client.
- Reverse proxy (Nginx, Envoy, a load balancer, a CDN): sits in front of your servers. Clients see one address while it terminates TLS, routes, load-balances, caches, compresses and rate-limits.

## L4 vs L7 load balancing {#l4-l7}
see: 22#load-balancing

**L4 forwards connections without reading them; L7 understands HTTP.**

- L4 (transport): routes TCP/UDP by IP and port. Fast and protocol-agnostic, but blind to paths and headers.
- L7 (application): reads each request, so it can route by host, path or header, terminate TLS, retry, and pin sessions by cookie. Most web stacks use L7.

## Rough latency numbers every backend engineer should know {#latency-numbers}
see: 21#latency

| Operation | Roughly |
|---|---|
| Read from main memory | 100 ns |
| Random read from an SSD | 100 µs |
| Round trip inside a datacenter | 0.5 ms |
| Disk seek on a spinning disk | 10 ms |
| Round trip across a continent | 100–150 ms |

**Takeaway: network hops and disk dominate.** One extra database round trip per item (N+1) adds up fast; memory is thousands of times faster than the network.

## What is a port, and what is a socket? {#ports-sockets}

**A port identifies a process's endpoint on a host; a socket is one end of a connection.**

Ports are 16-bit numbers: 80 for HTTP, 443 for HTTPS, 5432 for Postgres. A TCP connection is identified by four values: source IP, source port, destination IP, destination port. A server listens on one port and holds a separate socket for every connected client.

# HTTP {#http}

## What's inside an HTTP request and an HTTP response? {#http-anatomy}
see: 05#messages

**Request: method, path, version, headers, optional body. Response: version, status code, headers, optional body.**

```http
POST /orders HTTP/1.1
Host: api.example.com
Content-Type: application/json
Authorization: Bearer eyJ...

{"item": "book", "qty": 1}
```

The response starts with a status line such as `HTTP/1.1 201 Created`, then headers like `Content-Type` and `Location`, then the body.

## What does it mean that HTTP is stateless, and how do apps remember a user anyway? {#stateless-http}
see: 05#stateless

**Each request stands alone: the protocol keeps no memory between requests.** State travels with every request instead: a cookie holding a session id the server looks up, a token in the `Authorization` header, or data in the URL or body.

That's also what lets any server instance handle any request, which is how you scale out.

## Safe vs idempotent: which HTTP methods are which, and why does it matter? {#safe-idempotent}
see: 11#methods

**Safe means no state change; idempotent means doing it twice has the same effect as once.**

- Safe: `GET`, `HEAD`, `OPTIONS`.
- Idempotent: the safe ones plus `PUT` and `DELETE`.
- Neither: `POST`. `PATCH` isn't guaranteed to be idempotent.

Why it matters: browsers, proxies and retry logic may repeat idempotent requests on their own. A retried `POST` can charge a card twice.

## PUT vs PATCH vs POST {#put-patch-post}
see: 11#methods

- **POST** creates a child resource or triggers an action. The server picks the id. Not idempotent.
- **PUT** replaces the whole resource at a known URL. Fields you leave out are reset. Idempotent.
- **PATCH** updates only the fields you send.

## HTTP status code classes, and the codes you must know {#status-codes}
see: 05#status

**1xx info, 2xx success, 3xx redirect, 4xx the client's fault, 5xx the server's fault.**

- `200` OK, `201` Created (with `Location`), `204` No Content
- `301`/`308` permanent redirect, `302`/`307` temporary redirect, `304` Not Modified
- `400` bad request, `401` not authenticated, `403` not allowed, `404` not found, `409` conflict, `422` validation failed, `429` too many requests
- `500` server bug, `502` bad response from upstream, `503` unavailable or overloaded, `504` upstream timed out

## 401 vs 403 {#401-403}
see: 08#authorization

**401: "I don't know who you are." 403: "I know who you are, and you may not do this."**

A 401 means missing or invalid credentials: log in and try again. A 403 won't go away by logging in again. Some APIs return 404 instead of 403 so they don't reveal that a resource exists.

## How does HTTP caching work: Cache-Control, ETag and 304? {#http-caching}
see: 05#caching

**`Cache-Control` says how long a response may be reused; `ETag` lets a client ask "has it changed?"**

- `max-age=3600`: reuse for an hour without asking.
- `no-cache`: store it, but revalidate every time.
- `no-store`: never store it.
- `private`: the browser may cache it, shared caches such as CDNs may not.

Revalidation: the server sends an `ETag` fingerprint. Later the client sends `If-None-Match: <etag>`, and if nothing changed the server answers `304 Not Modified` with no body.

## What is CORS, and what is a preflight request? {#cors}
see: 05#cors

**Browsers block a page's JavaScript from reading responses from another origin unless that server opts in** with `Access-Control-Allow-Origin`. An origin is scheme + host + port.

For requests that aren't "simple" (a JSON body, custom headers, `PUT`/`DELETE`), the browser first sends an `OPTIONS` preflight asking which methods and headers are allowed.

CORS protects users in browsers. It is not server security: curl and other servers ignore it.

## Which cookie attributes matter for security? {#cookie-flags}
see: 20#csrf

- `HttpOnly`: JavaScript can't read the cookie, so an XSS bug can't steal it.
- `Secure`: only sent over HTTPS.
- `SameSite=Lax` or `Strict`: not sent on cross-site requests, a key CSRF defence. `SameSite=None` requires `Secure`.
- `Max-Age`/`Expires`, `Domain` and `Path`: how long the cookie lives and where it's sent.

## HTTP/1.1 vs HTTP/2 vs HTTP/3 {#http-versions}
see: 05#versions

- **HTTP/1.1**: text, one request at a time per connection (browsers open about six), keep-alive.
- **HTTP/2**: binary framing, many requests multiplexed over one TCP connection, compressed headers. But one lost TCP packet stalls every stream.
- **HTTP/3**: the same ideas over QUIC on UDP. A lost packet stalls only its own stream, and connections set up faster.

## What is content negotiation? {#content-negotiation}
see: 05#negotiation

**The client says what it can accept, and the server picks.**

`Accept: application/json`, `Accept-Encoding: gzip, br`, `Accept-Language: de`. The server answers with `Content-Type` and `Content-Encoding`, plus `Vary` so caches keep the variants apart. If nothing fits: `406 Not Acceptable`.

## Why do persistent connections (keep-alive) matter? {#keep-alive}
see: 05#keepalive

**Opening a connection costs a TCP handshake plus a TLS handshake: one to three round trips before any data.** Reusing one connection for many requests skips that cost.

The same idea applies inside your backend: connection pools to the database and to upstream services.

# Backend architecture {#arch}

## What are the typical layers of a backend, and what belongs in each? {#layers}
see: 10#layers

- **Handler (controller)**: HTTP concerns. Parse and validate input, call a service, map results and errors to responses.
- **Service**: business rules and transactions. Knows nothing about HTTP.
- **Repository (data access)**: queries and persistence.

Keeping them apart makes the rules testable on their own and lets you change transport or storage without rewriting logic.

## What is middleware, and what is it typically used for? {#middleware}
see: 10#middleware

**Code that wraps every request in a chain, before and after the handler.**

Typical uses: request ids, logging, authentication, CORS, rate limiting, compression, error handling, timing metrics. Order matters: the request id must exist before logging, and authentication must run before handlers.

## What does a router do, and how do path parameters differ from query parameters? {#routing}
see: 06#params

**It maps method + path to a handler and pulls variables out of the path.**

Path parameters identify the resource: `/users/42`. Query parameters refine the view of it: filtering, sorting and paging, as in `/users?role=admin&sort=-created&limit=20`.

## What does an API gateway do? {#api-gateway}
see: 22#microservices

**One entry point in front of many services that handles cross-cutting concerns:** routing, authentication, TLS, rate limits and quotas, API keys, request transformation, aggregation and logging.

Keep business logic out of it, or it becomes a second monolith that every team has to change.

## Monolith vs microservices: when does splitting make sense? {#monolith-microservices}
see: 22#microservices

**Start with a well-structured monolith; split when you have a concrete reason.**

A monolith gives one deploy, simple transactions and easy debugging. Good reasons to split: teams blocking each other, parts with very different scaling or reliability needs, independent release cycles.

Microservices cost network calls, partial failures, distributed data, versioned contracts and much more operations work.

# API design {#api}

## What makes a good REST URL? {#rest-urls}
see: 11#urls

**Nouns for resources, plural collections, nesting for ownership. The verb comes from the HTTP method.**

`GET /users/42/orders`, `POST /orders`, `DELETE /orders/7`. Use lowercase with hyphens, and no `/getOrders` or `/deleteUser`. Actions that don't fit CRUD can be sub-resources: `POST /orders/7/cancel`.

## Offset vs cursor pagination {#pagination}
see: 11#pagination

**Offset is simple but slow and unstable on big, changing data; cursors are fast and stable.**

- Offset (`?limit=20&offset=4000`): you can jump to page N, but the database still walks past every skipped row, and inserts shift rows between pages (duplicates or gaps).
- Cursor (`?after=<opaque token>`): `WHERE (created_at, id) < (…) ORDER BY created_at DESC, id DESC LIMIT 20` uses an index and stays stable under inserts, but you can't jump to page N.

Use cursors for feeds and large tables.

## What is an idempotency key, and how does a server implement it? {#idempotency-key}
see: 11#methods

**The client sends a unique `Idempotency-Key` with a non-idempotent request, such as a payment, so a retry can't apply it twice.**

The server stores key → response, together with a fingerprint of the request. A retry with the same key gets the stored response instead of a second charge. Same key with a different body: reject it.

A unique constraint or lock handles two copies arriving at once. Expire keys after, say, 24 hours.

## How should an API return errors? {#api-errors}
see: 16#respond

**The right status code plus a consistent, machine-readable body.** RFC 9457 "problem details" is a good standard: `type`, `title`, `status`, `detail`, plus per-field errors for validation.

Never leak stack traces, SQL or internal hostnames. Log those on the server with a request id, and return the id so support can find the log.

## How do you version an API, and what counts as a breaking change? {#versioning}
see: 06#versioning

**Version in the URL (`/v1/`) or a header, and never break a published version.**

- Breaking: removing or renaming fields, changing a type or meaning, adding required input, changing status codes or auth.
- Not breaking: adding optional fields or new endpoints. Clients must ignore unknown fields for this to hold.

Retire old versions with notice, using `Deprecation` and `Sunset` headers.

## REST vs GraphQL vs gRPC: when would you pick each? {#rest-graphql-grpc}

- **REST**: resources over HTTP + JSON. Cacheable and universally understood; the default for public APIs.
- **GraphQL**: one endpoint where the client picks the fields. Great for varied frontends, but caching, N+1 queries and rate limiting get harder.
- **gRPC**: binary Protobuf over HTTP/2 with generated clients and streaming. Great between internal services, awkward from browsers.

## What is contract-first API design with OpenAPI? {#openapi}
see: 29#approaches

**Write and review the OpenAPI spec before (or alongside) the code, and treat it as the source of truth.**

From the spec you generate docs, client SDKs, mock servers and request validation, and CI checks that the implementation matches. Code-first (generating the spec from code) also works, as long as the spec is reviewed and diffed for breaking changes.

## How do you design webhooks that receivers can trust and process safely? {#webhook-design}
see: 30#verify

- **Sign** each payload with HMAC-SHA256 over timestamp + body. Receivers verify with a constant-time compare and reject old timestamps (replays).
- **Retry** with exponential backoff on any non-2xx. Delivery is at-least-once, so include a unique event id for de-duplication.
- Receivers **answer 2xx fast** and do the real work from a queue.
- **Don't rely on order**: include a timestamp or version, or let receivers fetch the current state.

# Validation and data {#data}

## Why validate on the server when the frontend already validates? {#server-validation}
see: 09#frontend

**Frontend validation is for user experience; the server is the trust boundary.** Anyone can call your API with curl or a modified client.

Validate type, format, range and business rules on every request, and answer `400`/`422` with per-field errors.

## Where should validation happen in a layered backend? {#validation-layers}
see: 09#where

- **At the edge**: shape and syntax (types, required fields, lengths, formats) before any logic runs.
- **In the service layer**: business rules ("end date after start date", "enough balance").
- **In the database**: last-line constraints (`NOT NULL`, `UNIQUE`, foreign keys, `CHECK`), because two concurrent requests can both pass the app's checks.

## What is serialization, and what are common JSON pitfalls? {#serialization}
see: 07#json

**Serialization turns in-memory objects into bytes for the wire (JSON, Protobuf); deserialization turns them back.**

JSON pitfalls:

- No date type: use ISO 8601 with a timezone, ideally UTC.
- Integers above 2^53 lose precision in JavaScript: send big ids as strings.
- Floats for money: use integer cents or decimal strings.
- Leaking internal fields such as password hashes: always use explicit response schemas.

## Allowlist vs blocklist validation {#allowlist}

**An allowlist defines what's valid and rejects everything else; a blocklist tries to list what's bad, and is always incomplete.**

Prefer allowlists, like `^[a-z0-9_]{3,20}$` or a fixed set of sortable fields. This matters most for anything that reaches SQL identifiers, file paths, URLs or shell commands.

# Authentication and authorization {#auth}

## Authentication vs authorization {#authn-authz}
see: 08#two-questions

**Authentication: who are you? Authorization: what may you do?**

Authentication (password, token, API key, SSO) usually happens once per request at the edge. Authorization must be checked for every resource you touch: "may this user read order 7? Only if they own it."

## Server-side sessions vs JWTs: what are the trade-offs? {#sessions-vs-jwt}
see: 08#types

- **Session**: a random id in a cookie; the state lives in Redis or the database. Easy to revoke and small, but every request needs a lookup in a shared store.
- **JWT**: signed, self-contained claims, verified without a lookup, handy across services. But hard to revoke before it expires, bigger, and easy to misuse.

A common mix: a short-lived access JWT (5 to 15 minutes) plus a revocable refresh token.

## What's in a JWT, and what must you check when verifying one? {#jwt-verify}
see: 08#types

**`header.payload.signature`, each base64url-encoded. It's signed, not encrypted: anyone can read the payload.**

Verify:

- the signature, using the one algorithm you expect (never accept `alg: none`, never let the token choose)
- `exp` (and `nbf`)
- `iss` and `aud`

Never put secrets in a JWT.

## How should passwords be stored? {#password-storage}
see: 08#security

**With a slow, salted password hash: Argon2id, bcrypt or scrypt** (or PBKDF2 with a high iteration count). Never plaintext, never a fast hash like MD5 or SHA-256.

- The per-user salt makes identical passwords hash differently and defeats precomputed tables.
- The slowness makes brute-forcing a stolen database expensive.
- Compare hashes in constant time.

## Explain the OAuth 2.0 authorization code flow with PKCE {#oauth-pkce}
see: 08#types

1. The app redirects the user to the provider with `client_id`, scopes, `redirect_uri`, a random `state`, and a `code_challenge` (a hash of a secret `code_verifier`).
2. The user logs in and consents; the provider redirects back with a short-lived `code`.
3. The app exchanges `code` + `code_verifier` at the token endpoint for an access token (and refresh token).

**PKCE** means a stolen code is useless without the verifier. **`state`** stops CSRF on the callback.

## OAuth 2.0 vs OpenID Connect {#oauth-oidc}

**OAuth 2.0 is delegated authorization; OpenID Connect adds authentication on top.**

An OAuth access token lets an app call an API on the user's behalf, but doesn't say who the user is. OIDC adds an ID token (a JWT describing the user), a `userinfo` endpoint and standard scopes. "Sign in with Google" is OIDC.

## RBAC vs ABAC, and why ownership checks matter {#rbac-abac}
see: 08#authorization

- **RBAC**: permissions belong to roles (admin, editor), and users get roles. Simple but coarse.
- **ABAC (policy-based)**: decide from attributes of the user, the resource and the context ("owns the document, same tenant, during work hours").

Real apps combine roles with ownership and tenant checks. A missing ownership check is an IDOR bug: `GET /invoices/124` returns someone else's invoice.

## Where should a browser app keep its auth token? {#token-storage}

**Usually in an `HttpOnly`, `Secure`, `SameSite` cookie.** JavaScript can't read it, so an XSS bug can't steal it (add CSRF protection).

`localStorage` is readable by every script on the page, so a single XSS bug leaks the token. Either way, keep access tokens short-lived.

## Access tokens vs refresh tokens {#refresh-tokens}
see: 08#types

- **Access token**: short-lived (minutes), sent with every API call, usually checked without a database lookup.
- **Refresh token**: long-lived, sent only to the auth server to get new access tokens. Stored securely, revocable, and ideally rotated on every use. Reuse of an old one signals theft: revoke the whole family.

# Security {#sec}

## How does SQL injection happen, and how do you prevent it? {#sqli}
see: 20#injection

**It happens when user input is pasted into SQL text**, so input like `' OR 1=1 --` changes the query itself.

Prevent it with parameterized queries (the driver sends values separately from the SQL) or an ORM that does that for you. Dynamic identifiers, like a sort column, go through an allowlist. Give the app's database user only the privileges it needs.

## What is XSS, and how do you prevent it? {#xss}
see: 20#xss

**Attacker-controlled data runs as script in another user's browser**, where it can steal sessions or act as that user. It can be stored, reflected or DOM-based.

Prevent it by escaping output for its context (templates do this by default), never inserting untrusted HTML (sanitize if you must), a Content-Security-Policy, `HttpOnly` cookies, and correct `Content-Type` with `X-Content-Type-Options: nosniff`.

## What is CSRF, and how do you prevent it? {#csrf}
see: 20#csrf

**A malicious site makes the victim's browser send a request to your site, and the browser attaches the victim's cookies automatically.**

Prevent it with `SameSite` cookies, CSRF tokens on state-changing requests, `Origin` checks, and never changing state on `GET`. APIs authenticated by an `Authorization: Bearer` header aren't exposed, because browsers never add that header on their own.

## What is SSRF? {#ssrf}

**Server-Side Request Forgery: your server fetches a URL the user supplied, and the attacker points it inside your network.**

Targets: cloud metadata at `169.254.169.254` (credentials!), admin ports on localhost, internal services. Prevent it by allowlisting schemes and hosts, blocking private and link-local IP ranges after DNS resolution (and again after redirects), and running fetchers in an isolated network.

## How should an application handle secrets such as database passwords and API keys? {#secrets}
see: 17#security

**Never in source control or container images.** Inject them at runtime from the environment or a secrets manager (Vault, a cloud secrets manager, Kubernetes secrets).

Give each service only the secrets it needs, rotate them regularly and immediately after a leak, keep them out of logs and error messages, and scan repositories for leaks in CI.

## What is the principle of least privilege? Give backend examples {#least-privilege}
see: 20#layers

**Every component gets only the access it needs, which limits the damage when one is compromised.**

The app's database user can't drop tables; reports use a read-only user; API keys are scoped; each service has its own cloud role; containers don't run as root; admin endpoints live on an internal network.

## Why compare tokens and signatures with a constant-time function? {#constant-time}

**A normal `==` stops at the first differing byte, so response time leaks how much of a guess was right.** With enough attempts an attacker can recover a token or signature byte by byte.

Use `hmac.compare_digest` in Python or `crypto.timingSafeEqual` in Node.

## How do you protect a login endpoint from brute force and credential stuffing? {#brute-force}
see: 20#authn

- Rate-limit per account and per IP, with backoff.
- Offer MFA, and reject passwords found in breach lists.
- Return the same message for an unknown email and a wrong password, so attackers can't confirm accounts.
- Add a CAPTCHA after repeated failures, and alert on spikes.

Slow password hashing also caps how many guesses per second are possible.

## What does defence in depth look like around an API? {#defence-in-depth}
see: 20#layers

**Several independent layers, so one failure isn't a breach:**

TLS everywhere; WAF, CDN and rate limits at the edge; authentication and authorization on every request; input validation; parameterized queries and output encoding; least-privilege credentials and network segmentation; secure headers; dependency and image scanning; and logging and alerting to catch what gets through.

# Databases {#db}

## What does ACID stand for? {#acid}
see: 12#why

- **Atomicity**: a transaction applies completely or not at all.
- **Consistency**: it moves the database from one valid state to another; constraints hold.
- **Isolation**: concurrent transactions don't see each other's half-done work (as far as the isolation level promises).
- **Durability**: once committed, it survives a crash (thanks to the write-ahead log).

## Name the transaction isolation levels and the anomalies each allows {#isolation-levels}

- **Read uncommitted**: dirty reads (seeing data that may be rolled back).
- **Read committed** (Postgres default): no dirty reads, but a row can change between two reads, and new rows can appear (phantoms).
- **Repeatable read**: rows you read stay the same. Postgres also prevents phantoms here, but write skew is still possible.
- **Serializable**: as if transactions ran one at a time. Some will fail with serialization errors that you must retry.

Stronger isolation means fewer anomalies but more waiting and retries.

## What is a lost update, and how do you prevent it? {#lost-update}

**Two transactions read the same value, both compute a new one, and the second write silently overwrites the first.** Two withdrawals of 50 from 100 both write 50.

Fixes:

- An atomic update: `UPDATE accounts SET balance = balance - 50 WHERE id = ?`
- A pessimistic lock: `SELECT … FOR UPDATE`
- Optimistic locking: `UPDATE … WHERE id = ? AND version = ?`, retrying when zero rows change
- Serializable isolation

## Optimistic vs pessimistic locking {#optimistic-pessimistic}

- **Pessimistic**: lock the row before changing it (`SELECT … FOR UPDATE`); others wait. Good when conflicts are common.
- **Optimistic**: no lock; when writing, check the row's version hasn't changed, and retry if it has. Good when conflicts are rare. It also works across HTTP requests via `ETag` and `If-Match`.

## How does a B-tree index speed up queries, and what does it cost? {#indexes}
see: 12#indexes

**It keeps a column's values sorted in a balanced tree, so lookups take O(log n) instead of scanning the table.** That helps equality and range filters, `ORDER BY` and joins.

Costs: extra storage, and every `INSERT`, `UPDATE` and `DELETE` must update each index. Index for your real query patterns, not every column.

## With a composite index on (a, b, c), which queries can use it? {#composite-index}
see: 21#database

**Queries that filter on a leftmost prefix:** `a`, `a AND b`, `a AND b AND c`, and `a = ? ORDER BY b`. Not `b` alone or `c` alone.

Put equality columns first and the range or sort column last, then confirm with `EXPLAIN`.

## How do you find out why a query is slow? {#explain}
see: 21#database

**Run `EXPLAIN ANALYZE` and read the plan.** Look for sequential scans on big tables, estimated rows far from actual rows (stale statistics: run `ANALYZE`), sorts spilling to disk, and nested loops over many rows.

Then add or change an index, rewrite the query, or fetch less. Find candidates with the slow-query log or `pg_stat_statements`.

## What is the N+1 query problem? {#n-plus-one}
see: 21#database

**One query loads a list, then one more query runs per item** (orders, then each order's customer): 101 round trips for 100 rows.

Fix it with a `JOIN`, one batched `WHERE id IN (…)` query, or your ORM's eager loading (`selectinload`, `include`, or a DataLoader in GraphQL).

## Auto-increment ids vs UUIDs {#ids}

- **Auto-increment**: small, ordered and index-friendly. But guessable, a coordination point once you shard, and it reveals your volume.
- **UUIDv4**: generate anywhere, unguessable. But random values scatter inserts across the B-tree and bloat indexes.
- **UUIDv7**: time-ordered, so you get both.

Never rely on unguessable ids for security: still check authorization.

## Normalization vs denormalization {#normalization}
see: 12#schema

**Normalize so each fact is stored once; denormalize deliberately to make specific reads faster.**

Normalized data (related through foreign keys) has no update anomalies. Denormalized copies (a `comment_count` column, a read model) avoid joins and aggregates, but you must keep them in sync. Start normalized.

## SQL vs NoSQL: how do you choose? {#sql-vs-nosql}
see: 12#types-of-db

**Default to a relational database such as Postgres:** flexible queries, joins, transactions, constraints, mature tooling.

Add a specialized store for a clear need: key-value (Redis) for caches and counters, a document store for flexible per-item shapes, wide-column (Cassandra) for huge write volumes with known access patterns, a search engine for full text, a time-series database for metrics.

## How does primary–replica replication work, and what is replication lag? {#replication}
see: 22#replicas

**Writes go to the primary, which streams its log to replicas; replicas serve reads and can take over if the primary fails.**

With asynchronous replication, replicas trail behind (lag), so a user may not see what they just wrote if you read from a replica. Fixes: read from the primary for a short window after a write, or wait until the replica has caught up.

## Partitioning vs sharding, and what makes sharding hard {#sharding}
see: 22#sharding

**Partitioning splits a table into pieces, often inside one database (for example by month). Sharding spreads data across many database servers by a shard key** such as `user_id`.

Hard parts: a key that spreads load evenly and keeps related data together, cross-shard queries and transactions, rebalancing when you add shards, and hot keys. Shard only after indexes, caching, replicas and bigger machines run out.

## Why use a database connection pool? {#connection-pool}
see: 12#dbms

**Opening a connection is expensive** (TCP, TLS, auth, and in Postgres a whole backend process), **and the database can only handle a limited number of them.**

A pool keeps a few connections open and lends them out per query or transaction. Keep it small: tens, not thousands. With many app instances, add a pooler such as PgBouncer.

## How do you change a database schema with zero downtime? {#zero-downtime-migrations}
see: 12#migrations

**Expand, migrate, contract:**

1. Add the new column or table in a backwards-compatible way (nullable, no long locks).
2. Deploy code that writes to both and still reads the old one.
3. Backfill in small batches.
4. Switch reads to the new one.
5. Stop writing the old one, then drop it in a later release.

Avoid table-locking operations on big tables (build indexes concurrently), and keep migrations versioned in the repo.

## What is a database deadlock, and how do you avoid them? {#db-deadlock}

**Two transactions each hold a lock the other needs.** The database detects the cycle and aborts one of them.

Avoid them by taking locks in a consistent order (for example, sorted by id), keeping transactions short, and never waiting on a user or the network inside a transaction. Retry the aborted one.

## Why shouldn't a database transaction include a call to an external API? {#tx-external}

**It holds locks and a connection for as long as the slow call takes, and the external effect can't be rolled back.** If the transaction fails after the email was sent or the card was charged, the two disagree.

Commit first, then make the call. To make it reliable, use the outbox pattern.

## Full-text search: why not just use `LIKE '%term%'`? {#search}
see: 15#inverted

**A leading wildcard can't use a normal index, so it scans every row, and it has no stemming, ranking or typo tolerance** ("running" won't match "run").

Search engines (Elasticsearch, OpenSearch, or Postgres full-text search with a GIN index) build an inverted index from each term to the documents containing it, with tokenization, stemming and relevance scoring such as BM25.

# Caching {#cache}

## Where can a backend cache data? {#cache-levels}
see: 13#levels

**At every hop:** the browser (HTTP cache headers), a CDN at the edge, a reverse proxy, the app's own memory (fastest, but per instance), a shared cache such as Redis or Memcached, and the database's buffer cache.

The closer to the user, the faster, and the harder to invalidate.

## Explain cache-aside (lazy loading) {#cache-aside}
see: 13#aside

**On a read, check the cache; on a miss, read the database, store the result with a TTL, and return it. On a write, update the database, then delete the cache key.**

Simple, and only caches what's actually used. The first read is slow, and data can be stale for up to the TTL.

## Write-through vs write-behind caching {#write-through}

- **Write-through**: write to the cache and the database together. The cache is always fresh; writes are slower.
- **Write-behind (write-back)**: write to the cache and flush to the database later. Very fast writes, but data is lost if the cache dies before flushing.

## Why is cache invalidation hard, and what strategies exist? {#cache-invalidation}
see: 13#aside

**Every copy must change when the source changes, across many keys and instances, with races:** a slow read can put stale data back right after you deleted the key.

Strategies: TTLs as a safety net, delete on write, versioned keys (`user:42:v7`), events that purge keys, short TTLs for volatile data. Decide how much staleness each piece of data can tolerate.

## What is a cache stampede, and how do you prevent it? {#cache-stampede}

**A popular key expires, and hundreds of requests miss at once and all hit the database.**

Prevent it with a lock or single-flight so one request recomputes while the others wait, serving stale data while refreshing in the background, refreshing early before expiry, and adding jitter to TTLs so keys don't expire together.

## Cache eviction policies: LRU, LFU, TTL {#eviction}
see: 13#eviction

**When memory is full, something must go.** LRU (least recently used) is a good default. LFU (least frequently used) keeps long-term hot keys. TTL expiry removes old entries regardless.

In Redis, set `maxmemory` and a `maxmemory-policy` such as `allkeys-lru`; otherwise writes start failing when memory is full.

## What should you not cache, or cache very carefully? {#cache-what-not}

- Per-user or permission-dependent data in shared caches: one user may get another's data. Mind the keys and `Cache-Control: private`.
- Data where staleness hurts: balances, stock at checkout.
- Anything containing secrets.
- Things that are cheap to compute anyway.

Caching should be an optimization the system survives without.

# Background work and messaging {#async}

## Why move work to a background queue? {#why-queues}
see: 14#why

**To keep requests fast and reliable.** Sending email, resizing images, calling slow third parties and building reports can all run later.

Queues absorb traffic spikes, let workers scale on their own, and retry failures without making the user wait. Return `202 Accepted` with a job id when the client needs to check back.

## At-most-once, at-least-once and exactly-once delivery {#delivery-semantics}
see: 14#design

- **At-most-once**: acknowledge before processing. May lose messages, never duplicates.
- **At-least-once**: acknowledge after processing. Never loses, may duplicate. The usual choice.
- **Exactly-once** delivery isn't achievable end to end in general. You get exactly-once *effects* from at-least-once delivery plus idempotent processing.

## How do you make a message consumer idempotent? {#idempotent-consumer}
see: 30#duplicates

**Record each message's unique id in the same transaction as its side effect, and skip ids you've already processed** (a unique constraint does the job).

Or make the operation naturally idempotent: `SET status = 'paid'` instead of `balance = balance + 10`, or upserts keyed by a business id.

## How should retries work? {#retries-backoff}
see: 14#design

- Retry only **transient** failures (timeouts, `503`, connection resets), never validation errors.
- Use **exponential backoff with jitter** (about 1 s, 2 s, 4 s, randomized) so clients don't retry in lockstep.
- **Cap** the attempts and total time.
- Retry only idempotent operations, or ones that carry an idempotency key.

After the last attempt, move the message to a dead-letter queue.

## What is a dead-letter queue? {#dlq}
see: 14#design

**Where messages go after failing too many times, or when they can't be parsed**, so they stop blocking or looping in the main queue.

Alert on it, inspect the failures, fix the bug, then replay the messages.

## What problem does the transactional outbox pattern solve? {#outbox}

**"Save to the database and publish an event" touches two systems, and one can fail after the other:** the order is saved but the event is lost, or the event goes out and the order rolls back.

With an outbox, the same database transaction also inserts the event into an `outbox` table. A relay reads that table, publishes to the broker and marks rows as sent. Publishing becomes at-least-once, so consumers must be idempotent.

## Queue vs publish/subscribe {#queue-vs-pubsub}
see: 14#types

- **Queue** (work distribution): each message goes to one of several competing workers. For jobs.
- **Pub/sub** (fan-out): each message goes to every subscriber group. For events like `order.created`, consumed separately by email, billing and analytics.

Log-based brokers such as Kafka do both through consumer groups, and keep messages so they can be replayed.

## What is back-pressure? {#back-pressure}
see: 23#summary

**A way for a slow consumer to make producers slow down instead of drowning.**

Bounded queues that block or reject when full, `429`/`503` responses, concurrency limits, TCP flow control. Without it, buffers grow until memory runs out or latency explodes.

## If message order matters, how do you keep it with many workers? {#ordering}
see: 30#ordering

**Most brokers only keep order within a partition, so send all messages for one entity to the same partition** (key = `order_id`), where one consumer handles them in sequence.

Or include a version number and have consumers ignore anything older than what they've applied. Needing global order kills parallelism: design to avoid it.

# Concurrency {#conc}

## Concurrency vs parallelism {#concurrency-parallelism}
see: 23#concurrency-vs-parallelism

**Concurrency is juggling many tasks by interleaving them; parallelism is doing several at the same instant on multiple cores.**

One cook switching between dishes is concurrent; several cooks are parallel. Async I/O gives you concurrency on one thread; multiple processes or cores give you parallelism.

## I/O-bound vs CPU-bound work: which tool fits each? {#io-cpu-bound}
see: 23#io-vs-cpu

- **I/O-bound** (waiting on the network, disk or database), which is most web backends: async/await or many threads. The CPU sits idle while waiting.
- **CPU-bound** (image processing, hashing, heavy computation): real parallelism with multiple processes or a worker pool, or a background job. Async doesn't help here.

## What does "blocking the event loop" mean, and why is it bad? {#blocking-event-loop}
see: 23#event-loop

**In Node.js or Python's asyncio, one thread runs every request's code.** A slow synchronous call (a CPU-heavy loop, `time.sleep`, a blocking database driver) freezes every other request until it finishes.

Use async libraries, push CPU work to a thread or process pool, and keep handlers short.

## Process vs thread vs coroutine {#process-thread-coroutine}
see: 23#threads

- **Process**: its own memory, isolated, heavier; true parallelism.
- **Thread**: shares memory with its process, scheduled by the OS, lighter; shared data needs locks.
- **Coroutine (async task)**: scheduled cooperatively by an event loop inside one thread, very cheap (thousands are fine); only switches at `await`.

## What is a race condition? Give a backend example and fixes {#race-condition}
see: 23#race-conditions

**The result depends on the timing of concurrent operations.** Two requests both check "is this username free?" and both insert it; two workers read-modify-write the same counter.

Fixes: let the database enforce it (a unique constraint, an atomic `UPDATE … SET n = n + 1`), locks, transactions at the right isolation level, or a single writer.

## What conditions cause a deadlock, and how do you prevent one? {#deadlock}

**All four at once: mutual exclusion, hold-and-wait, no preemption and circular wait.**

Break one of them, usually circular wait, by always acquiring locks in the same global order. Also use lock timeouts and keep critical sections small.

## What does Python's GIL mean for a backend? {#gil}
see: 23#threads

**In standard CPython only one thread runs Python bytecode at a time.** Threads don't speed up CPU-bound Python code, but they still help I/O-bound work because the lock is released while waiting.

For CPU parallelism use several processes (multiple uvicorn or gunicorn workers, multiprocessing) or native extensions. Python 3.13+ also has an optional free-threaded build, but most deployments still use the default one.

## Why limit concurrency, even for async I/O? {#bounded-concurrency}
see: 23#async-await

**Starting 10,000 requests at once can exhaust sockets, file descriptors, database connections or the other side's rate limit, and spikes memory.**

Cap in-flight work with a semaphore or a worker pool (say 20 at a time). You get predictable throughput and natural back-pressure.

# Scaling and distributed systems {#scale}

## Vertical vs horizontal scaling {#vertical-horizontal}
see: 21#scaling

- **Vertical**: a bigger machine. Simple, no code changes, but there's a ceiling and it's a single point of failure.
- **Horizontal**: more machines behind a load balancer. Nearly unlimited and resilient, but services must be stateless, and the bottleneck moves to shared state such as the database.

## What makes a service stateless, and why does horizontal scaling need it? {#stateless-service}
see: 22#stateless

**No request depends on data held in one particular instance's memory or disk.** Sessions, uploads and caches live in shared stores (Redis, the database, object storage).

Then any instance can serve any request, and instances can be added, removed or restarted freely, with no sticky sessions.

## Common load-balancing algorithms {#lb-algorithms}
see: 22#load-balancing

- **Round robin**: simple, for identical servers.
- **Weighted round robin**: servers of different sizes.
- **Least connections / least outstanding requests**: when request costs vary.
- **Consistent hashing** on a key: keeps a key on the same server (cache affinity).
- **Power of two choices**: pick two at random, send to the less loaded one.

Pair any of them with health checks that remove bad instances.

## Why use percentiles (p95, p99) instead of average latency? {#percentiles}
see: 21#percentiles

**Averages hide the slow tail.** 99 requests at 50 ms and one at 5 s average about 100 ms, which describes nobody.

p99 means 99% of requests are at least this fast. Users who make many requests hit the tail often, and tails compound when one request fans out to many services. Set objectives and alerts on p95 and p99.

## The CAP theorem in one breath, and what PACELC adds {#cap}
see: 22#replicas

**During a network partition, a distributed system must choose between consistency (refuse or block some requests) and availability (answer, possibly with stale data).**

PACELC adds: Else, when there's no partition, you still trade latency against consistency. Partitions will happen, so the real question is how each operation behaves when they do.

## Strong vs eventual consistency, and "read your writes" {#consistency-models}

- **Strong**: every read sees the latest committed write.
- **Eventual**: replicas converge once writes stop; reads may be stale until then.
- **Read your writes**: a user always sees their own changes, even if others see them later. Usually done by reading from the primary right after a write.

## What is consistent hashing, and why use it? {#consistent-hashing}
see: 22#sharding

**Keys and nodes are placed on a hash ring, and each key belongs to the next node clockwise.** Adding or removing a node only moves the keys next to it, about 1/N of them, instead of reshuffling almost everything the way `hash(key) % N` does.

Virtual nodes even out the spread. Used by caches, sharded stores and load balancers.

## Timeouts, retries and circuit breakers: how do they work together? {#circuit-breaker}
see: 16#detect

- **Timeouts**: every remote call gets a deadline, so a slow dependency can't tie up all your workers.
- **Retries**: transient failures are retried with backoff, within a budget.
- **Circuit breaker**: after too many failures, stop calling the dependency for a while and fail fast or fall back. Then let a few trial calls through (half-open) before closing again.

Together they stop one sick service from taking down everything that depends on it.

## Name rate-limiting algorithms and their trade-offs {#rate-limit-algorithms}
see: 21#scaling

- **Fixed window counter**: simplest, but allows double bursts at window edges.
- **Sliding window**: accurate, costs more memory or computation.
- **Token bucket**: tokens refill at a steady rate up to a capacity; allows controlled bursts. The most common choice.
- **Leaky bucket**: smooths output to a constant rate.

Across many instances keep the counters in a shared store like Redis, and answer `429` with `Retry-After`.

## What is a single point of failure, and how do you remove one? {#spof}
see: 22#replicas

**Any component whose failure takes the whole system down:** one database, one load balancer, one region, one person who knows the password.

Remove it with redundancy (replicas, several instances across availability zones), health checks with automatic failover, and by actually testing that failover works.

## Why put static assets and media behind a CDN? {#cdn}
see: 22#cdn

**Edge servers near your users cache the files**, which cuts latency and takes bandwidth and load off your servers.

Use content-hashed file names (`app.3f9a1c.js`) with a long `max-age` and `immutable`: every deploy produces new URLs, so nothing ever needs purging.

# Reliability and operations {#ops}

## Expected errors vs bugs: how should each be handled? {#error-types}
see: 16#types

- **Expected errors** (not found, invalid input, payment declined, dependency timeout): handle them where they happen and turn them into the right `4xx`/`5xx` response or a fallback.
- **Bugs** (null access, a broken invariant): fail loudly. A global handler returns a generic `500`, logs the stack trace with the request id, and alerts.

Never swallow exceptions silently.

## SLI, SLO, SLA and error budgets {#slo}
see: 31#operations

- **SLI**: what you measure, such as the share of requests that succeed in under 300 ms.
- **SLO**: your target for it, such as 99.9% over 30 days.
- **SLA**: a contract with customers, with penalties; looser than the SLO.
- **Error budget**: 100% minus the SLO. 0.1% of 30 days is about 43 minutes. While budget remains, ship; once it's spent, work on reliability.

## Liveness vs readiness probes {#liveness-readiness}
see: 31#running

- **Liveness**: "is the process stuck?" If it fails, the process is restarted. Keep it cheap and don't check dependencies, or a database outage restarts every instance.
- **Readiness**: "can I take traffic right now?" It fails during startup, shutdown or when a critical dependency is down, and the load balancer stops sending traffic without restarting anything.

## What should graceful shutdown do? {#graceful-shutdown}
see: 19#timeline

**On SIGTERM:** fail readiness and stop accepting new connections, let in-flight requests and jobs finish within a deadline (shorter than the orchestrator's kill timeout), close database pools, flush logs and metrics, then exit.

Workers stop taking new jobs and finish or requeue the current one. Without this, every deploy drops requests.

## Rolling vs blue-green vs canary deployments {#deploy-strategies}
see: 31#delivery

- **Rolling**: replace instances a few at a time. No extra capacity needed; old and new versions run side by side for a while.
- **Blue-green**: run the complete new version next to the old one and switch all traffic at once. Instant rollback, double capacity.
- **Canary**: send a small share of traffic to the new version, watch the metrics, then ramp up.

All of them need changes that work with both versions running (database, APIs, messages).

## What are feature flags good for, and what are their risks? {#feature-flags}
see: 31#delivery

**They separate deploying code from releasing it.** Ship dark, turn a feature on per user or percentage, switch off a broken feature without redeploying, run experiments.

Risks: stale flags and untested combinations pile up. Remove each flag once it's fully rolled out.

## Containers vs virtual machines {#containers-vms}
see: 31#containers

- **Virtual machine**: emulates hardware and runs a full operating system with its own kernel. Strong isolation, heavier, slower to boot.
- **Container**: shares the host's kernel and isolates processes with namespaces and cgroups. The image packages the app and its dependencies: light, starts in seconds, and the same image runs everywhere. Isolation is weaker than a VM's.

## What should a CI/CD pipeline do? {#ci-cd}
see: 31#pipeline

**On every push:** build, lint and type-check, run unit and integration tests, scan dependencies, secrets and images, and build one immutable, versioned artifact.

**Delivery** promotes that same artifact through staging to production with automated checks, migrations and a rollback path.

The DORA metrics measure how well it works: deployment frequency, lead time for changes, change failure rate, and time to restore service.

## Backups: what are RPO and RTO, and what's the most common mistake? {#backups}

- **RPO** (recovery point objective): how much data you can afford to lose.
- **RTO** (recovery time objective): how long recovery may take.

**The most common mistake is never testing a restore.** An untested backup is a hope. Keep backups encrypted and in a separate account or location. Replicas aren't backups: they replicate a `DROP TABLE` too.

## What makes a good postmortem? {#postmortem}
see: 31#operations

**It's blameless: it asks how the system and process allowed the failure, not who typed the command.**

It covers the timeline, impact, root causes and contributing factors, what went well, and concrete follow-up actions with owners, so the same kind of incident becomes less likely or less harmful.

## What does the twelve-factor app say about configuration? {#twelve-factor-config}
see: 28#config

**Anything that varies between deploys** (database URLs, credentials, feature switches) **comes from the environment, not the code.** The same build runs in development, staging and production with different config.

Validate config at startup and fail fast when something required is missing.

## Name the other key twelve-factor principles {#twelve-factor}
see: 28#summary

Stateless processes (state lives in backing services), backing services as attached resources swapped by config, separate build, release and run stages, explicit dependencies, logs as an event stream to stdout, disposability (fast start, graceful stop), dev/prod parity, port binding, and scaling out by adding processes.

# Observability {#obs}

## Logs vs metrics vs traces {#three-pillars}
see: 18#pillars

- **Logs**: detailed events ("payment 7 failed: card declined"), for investigating specific cases.
- **Metrics**: numbers aggregated over time (requests per second, error rate, p99), cheap to keep, for dashboards and alerts.
- **Traces**: one request's path through every service, with timing per step, for finding where latency and errors come from.

## Why structured logs, and what should every log line carry? {#structured-logs}
see: 18#logging

**Key-value (usually JSON) logs can be searched and aggregated by field** instead of grepping strings.

Every line: a UTC timestamp, level, message, service and version, request or trace id, and relevant ids (user, tenant, order) where allowed. Never log passwords, tokens, full card numbers or personal data you don't need.

## What is a correlation (request) id, and how does it flow? {#correlation-id}
see: 10#context

**A unique id per request, created at the edge or taken from `X-Request-ID` or `traceparent`.** It lives in the request context, appears on every log line, and is passed in headers to downstream services and in job payloads.

One id then finds everything a request touched. Return it in error responses so users can quote it to support.

## The RED and USE methods {#red-use}
see: 18#instrument

- **RED**, for request-driven services: Rate (requests per second), Errors (failures), Duration (the latency distribution).
- **USE**, for resources such as CPU, memory, disks and pools: Utilization, Saturation (queueing), Errors.

RED answers "is my service healthy?"; USE answers "is it running out of something?"

## What should you alert on? {#alerting}
see: 18#instrument

**User-facing symptoms tied to your objectives:** error rate, latency, availability, and how fast the error budget is burning. Not every cause: 80% CPU may be perfectly fine.

Every page must be urgent and actionable; everything else becomes a ticket or a dashboard. Noisy alerts train people to ignore them.

## What is metric cardinality, and why does it matter? {#cardinality}

**Each unique combination of label values is a separate time series.** Labels like user id, request id or a raw URL with ids in it create millions of series, which blows up memory and cost.

Use bounded labels: the route template `/users/{id}`, the method, the status class. Keep per-user detail in logs and traces.

# Testing {#test}

## Unit vs integration vs end-to-end tests {#test-kinds}
see: 27#kinds

- **Unit**: one function or class in isolation. Fast, plentiful, and failures point straight at the problem.
- **Integration**: real pieces together, such as your code with a real database or the HTTP layer. Catches wiring, SQL and serialization bugs.
- **End-to-end**: the whole system, like a user. Highest confidence, slowest and flakiest, so keep them few.

## Mocks vs stubs vs fakes {#test-doubles}
see: 27#doubles

- **Stub**: returns canned answers.
- **Mock**: also checks it was called the expected way.
- **Fake**: a working lightweight implementation, like an in-memory repository or a fake payment gateway.

Heavy mocking tests implementation details instead of behaviour. Prefer fakes, or real dependencies for things you own, like the database.

## Should you test against a real database? {#test-real-db}
see: 27#real

**Yes, for data-access code.** Mocks can't catch SQL errors, constraint violations, transaction behaviour or migration problems.

Run the real engine (Testcontainers or a CI service container) and isolate tests by rolling back a transaction after each one, or with a fresh schema.

## What commonly makes tests flaky? {#flaky-tests}
see: 27#flaky

Shared state between tests, dependence on test order, real time and sleeps (`sleep(1)` to "wait" for async work), unseeded randomness, timezone and locale differences, calls to real external services, and races in async code.

Fix the cause. Automatic retries only hide it.

## What is contract testing? {#contract-testing}
see: 29#pipeline

**It checks that a provider and its consumers agree on an API without running both together.** Consumers record their expectations (Pact), or both sides are validated against a shared OpenAPI spec.

It catches breaking API changes in CI, before deploy.

## Is 100% test coverage a good goal? {#coverage}
see: 27#coverage

**No. Coverage shows which lines ran, not whether behaviour was checked:** tests with weak assertions can reach 100% and catch nothing.

Use coverage to find untested areas, and focus on meaningful tests of critical paths, edge cases and error handling. Mutation testing measures test quality better.

# Files and real-time {#files}

## Why upload files straight to object storage with presigned URLs? {#presigned}
see: 24#presigned

**Streaming big uploads through your app servers ties up workers, memory and bandwidth.**

Instead, the API checks permissions and returns a short-lived signed URL. The client uploads directly to S3 or GCS, then tells the API (or a storage event fires) so it can record the metadata. Limit size and type with policy conditions, and scan the file afterwards.

## How do multipart (resumable) uploads work? {#multipart}
see: 25#multipart

**Split a large file into parts, upload them in parallel, and retry only the parts that fail.** Then call "complete" with the list of parts (and their ETags), and storage assembles the object.

Clean up abandoned uploads with a lifecycle rule.

## Polling vs long polling vs SSE vs WebSockets {#realtime-options}
see: 26#choosing

- **Polling**: the client asks every few seconds. Simple, wasteful, delayed.
- **Long polling**: the server holds each request open until there's news. Near real-time over plain HTTP.
- **Server-Sent Events**: one long HTTP response streaming events from server to client, with automatic reconnect. Great for feeds and notifications.
- **WebSockets**: messages in both directions over one connection. For chat, collaboration and games.

Pick the simplest one that meets the need.

## How do you scale WebSocket or SSE servers horizontally? {#scaling-realtime}
see: 26#scaling

**Connections are long-lived and pinned to one instance, but the message for user X may be produced on another.** Add a pub/sub backplane (Redis, NATS, Kafka) that every instance subscribes to, and have each instance forward messages to its own connections.

Also plan for per-instance connection limits, heartbeats, reconnecting with resume (last event id), and draining connections during deploys.

## What are HTTP range requests for? {#range-requests}
see: 25#ranges

**`Range: bytes=0-1023` asks for part of a resource.** The server answers `206 Partial Content`, or `416` if the range is outside the file, and advertises support with `Accept-Ranges: bytes`.

Used for resuming downloads, seeking in video, and downloading in parallel chunks.
