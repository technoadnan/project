/* npm install && npm run build: writes ../vendor/excalidraw and ../vendor/pdfjs. */
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, readdirSync, writeFileSync } from "node:fs";

const out = new URL("../vendor/", import.meta.url).pathname, mod = new URL("./node_modules/", import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });

const MIT = who => `MIT License

Copyright (c) ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;
/* Left out: 53 translations, and Mermaid import, which would add 3 MB. */
const slim = {
  name: "slim",
  setup(b) {
    b.onResolve({ filter: /@excalidraw\/mermaid-to-excalidraw/ }, () => ({ path: "mermaid", namespace: "none" }));
    b.onResolve({ filter: /\/locales\// }, a => (/\/locales\/en-/.test(a.path) ? null : { path: "locale", namespace: "none" }));
    b.onLoad({ filter: /.*/, namespace: "none" }, () => ({ contents: "export default {}; export const parseMermaidToExcalidraw = async () => { throw new Error('Not included here'); };" }));
  },
};
await build({
  entryPoints: { board: "board.jsx" }, outdir: out + "excalidraw", bundle: true, minify: true, format: "esm", splitting: true, legalComments: "none",
  target: "es2022", chunkNames: "chunk-[hash]", conditions: ["production"], external: ["*.woff2"], define: { "process.env.NODE_ENV": '"production"', "process.env.IS_PREACT": '"false"' }, plugins: [slim],
});
/* The fonts Excalidraw draws with. Xiaolai, for Chinese, is 13 MB and stays on its CDN. */
const fonts = mod + "@excalidraw/excalidraw/dist/prod/fonts/";
for (const f of readdirSync(fonts)) if (f !== "Xiaolai") cpSync(fonts + f, out + "excalidraw/fonts/" + f, { recursive: true });
writeFileSync(out + "excalidraw/LICENSE", MIT("2020 Excalidraw") + "\nReact and react-dom, bundled in the same files:\n\n" + MIT("Meta Platforms, Inc. and affiliates."));

mkdirSync(out + "pdfjs", { recursive: true });
for (const f of ["build/pdf.min.mjs", "build/pdf.worker.min.mjs", "LICENSE"]) cpSync(mod + "pdfjs-dist/" + f, out + "pdfjs/" + f.split("/").pop());
