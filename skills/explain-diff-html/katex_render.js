#!/usr/bin/env node
// Batch-render LaTeX to HTML with KaTeX at build time, so published pages need no
// CDN, no client-side JavaScript, and render correctly in any viewer.
// stdin:  JSON array of {tex, display}
// stdout: JSON array of HTML strings (or {error} entries)
const katex = require("katex");

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  const items = JSON.parse(raw);
  const out = items.map(({ tex, display }) => {
    try {
      return katex.renderToString(tex, {
        displayMode: !!display,
        throwOnError: false,
        strict: false,
        // \live{expr} (render.py) becomes \htmlData{live=...}: a span the page's sliders update.
        trust: (ctx) => ctx.command === "\\htmlData",
      });
    } catch (e) {
      return { error: String(e.message || e) };
    }
  });
  process.stdout.write(JSON.stringify(out));
});
