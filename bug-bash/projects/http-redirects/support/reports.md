# Reports from users

Nobody has looked for the causes yet.

## 1. Uploads hang

> Since Monday every upload ends with `Timeout: the server waited for 5242880 more bytes`. We pass an open file. With the same content
> as `bytes` it works.

The storage team moved the uploads on Monday. The old address answers with 307.

## 2. A resumed upload hangs too

> Our tool skips what has already been uploaded with `file.seek(…)` and sends the rest. That times out even on servers that have never
> heard of redirects.

## 3. A PUT arrives twice

> We PUT an order, and the server answers `303` with the address of a status page. Then your client sends the whole order to the status
> page, with PUT. It answers 405.

## 4. The token in the wrong log

> The operators of `partner-files.example` called us. The bearer token for `files.example` is in their access log.

There was a redirect from one to the other. The two companies have nothing to do with each other.

## 5. DELETE deletes nothing

> The address has moved (301). `session.request("DELETE", …)` says 200, but the file is still there.

## 6. A letter is missing

> We send JSON as text. When a customer is called "Müller", the server complains that the JSON ends too early.

## 7. It works once

> We keep our headers in one dict and use it for all calls. The first upload is fine. The next one, a GET, hangs until the timeout.

## 8. Three aren't three

> We set `max_redirects=3`. A chain with exactly three redirects ends with `TooManyRedirects`.

## 9. Page 2

> The search answers with `Location: ?page=2`. Your client says that it can't find a host called `?page=2`.
