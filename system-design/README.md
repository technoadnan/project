# System design practice

A static site for practicing system design interviews: 11 beginner lessons and 16 topics with something to try in each, 30 problems from easy to hard, 69 common questions, an interview room (five steps, clock, Excalidraw whiteboard, voice recording), a review against a checklist, and a redo after three days.

There is no server and no build step. Open it through any web server, for example `python3 -m http.server` in the folder above, then `/system-design/`.

## Where things are

| Path | What it is |
| --- | --- |
| `js/data/basics.js` | The eleven beginner lessons |
| `js/data/topics.js` | Topics, notes and questions |
| `js/data/problems.js` | The five problems of the plan: checklists, good answers and diagrams |
| `js/data/problems-easy.js`, `-medium.js`, `-medium2.js`, `-hard.js`, `-hard2.js` | The other 25, in the same shape |
| `js/data/common.js` | Common short questions, with pages of the PDF |
| `js/data/resources.js` | Links to articles |
| `js/data/book.js` | Titles and page numbers of the ByteByteGo PDF |
| `js/labs/` | The interactive parts |
| `js/room.js`, `js/review.js` | The interview and the comparison afterwards |
| `vendor/` | Excalidraw and PDF.js, built by `tools/` |

## What is stored

Everything stays in the browser: progress in `localStorage` (`sd:v1`), drawings, recordings and the PDF in IndexedDB (`system-design`). Clearing the site's data deletes it.

The ByteByteGo PDF isn't in this repository, because it is copyrighted and larger than GitHub allows. Open your own copy in the Library.

## Updating the vendor files

Only needed for a new version of Excalidraw or PDF.js:

    cd tools
    npm install
    npm run build
