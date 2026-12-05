#!/usr/bin/env python3
r"""
render.py - render a structured explain-html spec into the self-contained HTML
page format used by the `explain-html` skill (see the skill's SKILL.md
in this same directory; recipe originally from
https://gist.github.com/geoffreylitt/a29df1b5f9865506e8952488eac3d524).

Why this exists: the CSS, quiz JavaScript, and page scaffolding are identical
across every invocation of the explain-html skill - only the content (prose,
diagrams, quiz questions) actually changes per diff. Regenerating the full
~250 lines of boilerplate CSS/JS by hand every time wastes tokens. This script
takes a small JSON spec with just the content and renders the final page.

Usage:
    python render.py spec.json [-o output.html]

If -o is omitted, writes to <dir-of-spec>/YYYY-MM-DD-<slug>.html (matching the
skill's filename convention), where <slug> comes from the spec's "slug" field.

Spec format (JSON):
{
  "title": "Rewriting the retry logic: exponential backoff with jitter",
  "subtitle": "Prepared 2026-07-15 - PR #482",
  "slug": "retry-backoff-refactor",
  "sections": [
    {"id": "background", "heading": "Background", "html": "<p>...</p>"},
    {"id": "intuition", "heading": "Intuition", "html": "<p>...</p><div class=\"diagram\">...</div>"},
    {"id": "code", "heading": "Code walkthrough", "html": "<pre><code>...</code></pre>"}
  ],
  "quiz": [
    {
      "question": "Why did the first retry attempt fire immediately instead of waiting?",
      "options": [
        {"text": "The jitter calculation returned a negative delay.", "correct": false},
        {"text": "The base delay was multiplied after the first attempt, not before it.", "correct": true}
      ]
    }
  ]
}

Optional top-level keys:
  "lang": "pt"     - page language (<html lang>, and the "Contents"/"Quiz" labels); default "en".
  "math": true     - render LaTeX with KaTeX at BUILD time. Delimiters are
                     $$...$$ / \[...\] for display and \(...\) for inline.
                     A single "$" is NOT a delimiter, so prose like "50 $/MWh"
                     is safe to write literally. Math inside <pre>/<code> is
                     left alone. Requires a one-off `npm install katex` in this
                     directory; the stylesheet and its fonts are then inlined, so
                     the page needs no CDN and no client-side JS for math and
                     renders identically in a browser or an IDE preview pane.

  "language": "julia" - default language for syntax highlighting of <pre> blocks,
                     done at BUILD time with highlight.js (`npm install highlight.js`
                     in this directory). Override per block with
                     <pre class="language-python">; use <pre class="language-text">
                     for logs or plain output. <pre class="diff"> marks lines that
                     start with + or - as added/removed while still highlighting the
                     code. A <pre> with markup inside is left exactly as written.

Interactive blocks (plain HTML in the section "html"; the renderer ships the CSS/JS):
  Sliders     <div class="controls">
                <label class="control"><span>\(\alpha\)</span> <input type="range" data-var="alpha"
                  min="0" max="1" step="0.05" value="0.3"> <output data-expr="alpha"></output></label>
              </div>
              Every input[data-var] is a variable. Any element with data-expr="<JS expr>"
              shows the expression's value (Math functions in scope: sqrt, exp, ...),
              and \live{<JS expr>} inside LaTeX does the same within a rendered formula,
              e.g. $$y = \live{alpha} \cdot 2 = \live{2*alpha}$$ (needs "math": true).
              Return a string to control formatting: \live{alpha.toFixed(2)}.
  Plots       <svg class="plot" data-fn="exp(-((x-mu)**2)/(2*sigma**2))/(sigma*sqrt(2*PI))"
                data-x="-5 5" data-y="0 0.8" data-shade-from="mu-sigma" data-shade-to="mu+sigma"></svg>
              data-fn is a JS expression in x and the slider variables; the curve redraws
              as sliders move. data-shade-from/-to (optional) fill the area under it.
              Wrap controls + plot in <div class="playground"> to put them side by side.
  Stats       <div class="stats"><div class="stat"><div class="stat-label">p99</div>
              <div class="stat-value">120 ms</div><div class="stat-delta good">-35%</div></div></div>
              (.stat-delta.good / .bad colors the change; a stat-value may hold data-expr spans)
  Callouts    <div class="callout info|warn|danger|success"><span class="callout-title">Note</span>...</div>
              (plain .callout keeps the accent color)
  Folds       <details class="fold"><summary>Deep background</summary>...</details>
  Tabs        <div class="tabs"><div class="tab" data-label="Before">...</div>
              <div class="tab" data-label="After">...</div></div>
  Print shows every tab under its label and opens every fold.

Theme: the page follows the OS light/dark setting, with a switch in the top-right
corner that overrides it and is remembered per browser. Color hand-written SVG or
diagrams with the CSS tokens (var(--fg), var(--muted), var(--accent), var(--border),
var(--surface)) so they read in both themes.

Images: any <img src="..."> pointing at a local file (absolute, or relative to
the spec file) is base64-inlined at render time, so the output stays a single
self-contained .html. http/https/data: srcs are left untouched.

Option order within each quiz question is randomized by the renderer at render time -
list them in whatever order reads naturally when writing the spec; don't try to
manually vary position to "seem random", the script already guarantees it.

The "html" fields are raw HTML - write real markup (headings, <pre> blocks,
tables, ".diagram"/".callout" divs per the skill's CSS classes below), not
markdown. This keeps the script a pure template renderer; all the writing
judgment (what to explain, which diagrams to draw) still belongs to the LLM
following the explain-html recipe, same as before - this just removes
the repetitive part.
"""
import argparse
import base64
import datetime
import html
import json
import random
import re
import subprocess
import sys
from pathlib import Path

# Light and dark palettes. Every color in CSS reads one of these tokens, so a theme is one block
# of values. Dark is "warm ink": near-black, with the light theme's terracotta brightened to
# orange. Code blocks follow the page: One Light colors on light, One Dark on dark.
LIGHT = """
    --mono: 'JetBrains Mono Variable', 'JetBrains Mono', 'SF Mono', Consolas, monospace;
    --bg: #fafaf8; --fg: #1a1a1a; --accent: #b5541f; --muted: #6b6b6b; --border: #e0ddd6;
    --surface: #fff; --hover: #f5f2ec; --th-bg: #f0ede6; --callout-bg: #fff4e8; --box-bg: #fdf6ee;
    --inline-code-bg: #eee; --fail-border: #b91c1c; --fail-bg: #fef2f2;
    --ok-bg: #ecfdf3; --ok-fg: #166534; --ok-border: #16a34a;
    --bad-bg: #fef2f2; --bad-fg: #991b1b; --bad-border: #dc2626;
    --info-bg: #eef4fd; --info-border: #2563eb; --warn-bg: #fdf8e6; --warn-border: #ca8a04;
    --code-bg: #f3f1ec; --code-fg: #383a42;
    --syn-keyword: #a626a4; --syn-function: #4078f2; --syn-type: #b07a00; --syn-number: #986801;
    --syn-string: #50a14f; --syn-interp: #e45649; --syn-comment: #8a8b91; --syn-macro: #0184bc;
    --diff-add-bg: rgba(46, 160, 67, .18); --diff-del-bg: rgba(207, 34, 46, .14); --diff-add-fg: #1a7f37; --diff-del-fg: #cf222e;
"""
DARK = """
    --bg: #16181d; --fg: #e4e4e7; --accent: #e0864f; --muted: #9a9aa3; --border: #33363e;
    --surface: #1f2229; --hover: #2a2d34; --th-bg: #262a31; --callout-bg: #2a2119; --box-bg: #2a2119;
    --inline-code-bg: #2a2d34; --fail-border: #f87171; --fail-bg: #3a1515;
    --ok-bg: #12301f; --ok-fg: #86efac; --ok-border: #22c55e;
    --bad-bg: #3a1515; --bad-fg: #fca5a5; --bad-border: #ef4444;
    --info-bg: #172238; --info-border: #60a5fa; --warn-bg: #2d2611; --warn-border: #facc15;
    --code-bg: #0f1115; --code-fg: #e6e6e6;
    --syn-keyword: #c678dd; --syn-function: #61afef; --syn-type: #e5c07b; --syn-number: #d19a66;
    --syn-string: #98c379; --syn-interp: #e06c75; --syn-comment: #7f848e; --syn-macro: #56b6c2;
    --diff-add-bg: rgba(46, 160, 67, .24); --diff-del-bg: rgba(248, 81, 73, .2); --diff-add-fg: #3fb950; --diff-del-fg: #f85149;
    color-scheme: dark;
"""
# The OS setting picks the theme unless the switch (or a host such as claude.ai) sets data-theme
# on <html>. Dark applies on screen only, so printing always uses the light palette.
THEME_CSS = (
    ":root {" + LIGHT + "}\n"
    '@media screen and (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {' + DARK + "} }\n"
    '@media screen { :root[data-theme="dark"] {' + DARK + "} }\n"
)

CSS = THEME_CSS + """
  code, pre { font-variant-ligatures: contextual; font-feature-settings: "calt" 1; }
  body { font-optical-sizing: auto; font-family: 'Source Serif 4 Variable', 'Source Serif 4', Georgia, 'Times New Roman', serif; background: var(--bg); color: var(--fg);
    max-width: 820px; margin: 0 auto; padding: 2rem 1.5rem 6rem; line-height: 1.65; }
  h1 { font-size: 1.9rem; border-bottom: 3px solid var(--accent); padding-bottom: .5rem; }
  h2 { font-size: 1.4rem; margin-top: 3rem; color: var(--accent); }
  h3 { font-size: 1.1rem; margin-top: 1.8rem; }
  code { font-family: var(--mono); background: var(--inline-code-bg); padding: .1rem .3rem; border-radius: 3px; font-size: .92em; }
  /* Long lines scroll sideways instead of wrapping, so code keeps its shape. */
  pre { background: var(--code-bg); color: var(--code-fg); border: 1px solid var(--border); padding: 1rem 1.2rem; border-radius: 8px;
    overflow-x: auto; white-space: pre; font-family: var(--mono); font-size: .88rem; line-height: 1.5; }
  pre code { background: none; padding: 0; color: inherit; }
  /* Syntax colors for the highlight.js classes (highlight_render.js); .fn and .ty are its calls and types. */
  pre .hljs-keyword, pre .hljs-selector-tag { color: var(--syn-keyword); }
  pre .hljs-title, pre .hljs-section, pre .fn { color: var(--syn-function); }
  pre .hljs-built_in, pre .hljs-type, pre .ty { color: var(--syn-type); }
  pre .hljs-number, pre .hljs-literal { color: var(--syn-number); }
  pre .hljs-string, pre .hljs-regexp { color: var(--syn-string); }
  pre .hljs-subst, pre .hljs-variable, pre .hljs-template-variable { color: var(--syn-interp); }
  pre .hljs-comment, pre .hljs-quote { color: var(--syn-comment); font-style: italic; }
  pre .hljs-meta, pre .hljs-symbol, pre .hljs-attr, pre .hljs-attribute { color: var(--syn-macro); }
  /* Diff blocks: the code grows to its longest line so the line backgrounds follow a horizontal scroll. */
  pre.diff code { display: block; width: max-content; min-width: 100%; }
  pre.diff .ln { display: block; margin: 0 -1.2rem; padding: 0 1.2rem 0 .4rem; }
  pre.diff .ln::before { content: " "; display: inline-block; width: .8rem; color: var(--syn-comment); }
  pre.diff .ln.add { background: var(--diff-add-bg); box-shadow: inset 3px 0 var(--diff-add-fg); }
  pre.diff .ln.add::before { content: "+"; color: var(--diff-add-fg); font-weight: 700; }
  pre.diff .ln.del { background: var(--diff-del-bg); box-shadow: inset 3px 0 var(--diff-del-fg); }
  pre.diff .ln.del::before { content: "-"; color: var(--diff-del-fg); font-weight: 700; }
  /* The switch sits at the top-right corner of the text column and scrolls away with the title. */
  body { position: relative; }
  h1 { padding-right: 2.6rem; }
  .theme-toggle { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 1rem); right: 1rem; width: 32px; height: 32px;
    padding: 0; display: grid; place-items: center; border: 1px solid var(--border); border-radius: 50%;
    background: var(--surface); color: var(--muted); cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,.08);
    transition: color .15s, background .15s; }
  .theme-toggle svg { width: 16px; height: 16px; }
  .theme-toggle:hover { color: var(--fg); background: var(--hover); }
  .theme-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .callout { background: var(--callout-bg); border-left: 4px solid var(--accent); padding: .9rem 1.2rem;
    border-radius: 0 6px 6px 0; margin: 1.2rem 0; }
  /* Callout kinds: .callout.info / .warn / .danger / .success. */
  .callout.info { background: var(--info-bg); border-left-color: var(--info-border); }
  .callout.warn { background: var(--warn-bg); border-left-color: var(--warn-border); }
  .callout.danger { background: var(--bad-bg); border-left-color: var(--bad-border); }
  .callout.success { background: var(--ok-bg); border-left-color: var(--ok-border); }
  .callout > .callout-title { display: block; font-family: sans-serif; font-size: .78rem; font-weight: 700;
    letter-spacing: .05em; text-transform: uppercase; margin-bottom: .3rem; color: var(--muted); }
  /* Stat cards: .stats > .stat > .stat-label, .stat-value, .stat-delta(.good|.bad). */
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .8rem; margin: 1.2rem 0; }
  .stat { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: .8rem 1rem; }
  .stat-label { font-family: sans-serif; font-size: .78rem; color: var(--muted); }
  .stat-value { font-size: 1.7rem; font-weight: 600; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .stat-delta { font-family: sans-serif; font-size: .8rem; color: var(--muted); }
  .stat-delta.good { color: var(--ok-fg); }
  .stat-delta.bad { color: var(--bad-fg); }
  /* Folds: <details class="fold"><summary>..</summary>..</details>. */
  details.fold { border: 1px solid var(--border); border-radius: 8px; background: var(--surface); margin: 1.2rem 0; }
  details.fold > summary { cursor: pointer; padding: .7rem 1rem; font-weight: 600; list-style: none; }
  details.fold > summary::-webkit-details-marker { display: none; }
  details.fold > summary::before { content: "\\25B8"; display: inline-block; width: 1.1rem; color: var(--accent); transition: transform .15s; }
  details.fold[open] > summary::before { transform: rotate(90deg); }
  details.fold > summary:hover { background: var(--hover); border-radius: 8px; }
  details.fold > :not(summary) { margin-left: 1rem; margin-right: 1rem; }
  /* Tabs: .tabs > .tab[data-label]; INTERACTIVE_JS builds the buttons. Without JS they stack. */
  .tabs { margin: 1.2rem 0; }
  .tab-bar { display: flex; gap: .2rem; border-bottom: 1px solid var(--border); }
  .tab-btn { font-family: sans-serif; font-size: .85rem; padding: .45rem .9rem; border: 1px solid transparent; border-bottom: none;
    border-radius: 6px 6px 0 0; background: none; color: var(--muted); cursor: pointer; margin-bottom: -1px; }
  .tab-btn:hover { color: var(--fg); }
  .tab-btn[aria-selected="true"] { color: var(--accent); background: var(--surface); border-color: var(--border); border-bottom: 1px solid var(--surface); font-weight: 600; }
  .tabs.ready > .tab:not(.active) { display: none; }
  .tabs .tab > :first-child { margin-top: .8rem; }
  /* Sliders: .controls > label.control > <span>label</span> <input type="range" data-var="x"> <output data-expr="x">. */
  .controls { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: .6rem 1rem; margin: 1.2rem 0; }
  label.control { display: grid; grid-template-columns: minmax(3rem, max-content) 1fr 3.5rem; align-items: center; gap: .8rem; padding: .3rem 0; }
  label.control input[type=range] { width: 100%; accent-color: var(--accent); }
  label.control output, [data-expr], [data-live] { font-variant-numeric: tabular-nums; }
  label.control output { text-align: right; font-family: var(--mono); font-size: .88rem; color: var(--accent); }
  .katex [data-live] { color: var(--accent); }
  /* Live plots: <svg class="plot" data-fn=".." data-x="lo hi" data-y="lo hi">; .playground puts
     controls and plot side by side (stacked on narrow screens). */
  .playground { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 1rem; align-items: center; margin: 1.2rem 0; }
  .playground > * { margin: 0; }
  @media (max-width: 700px) { .playground { grid-template-columns: 1fr; } }
  svg.plot { display: block; width: 100%; height: auto; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; }
  svg.plot .grid { stroke: var(--border); stroke-width: .6; }
  svg.plot .axis { stroke: var(--muted); stroke-width: 1; }
  svg.plot text { fill: var(--muted); font: 11px sans-serif; }
  svg.plot .plot-line { fill: none; stroke: var(--accent); stroke-width: 2.2; stroke-linejoin: round; }
  svg.plot .plot-area { fill: var(--accent); opacity: .2; }
  .toc { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 1rem 1.5rem; margin: 1.5rem 0; }
  .toc a { color: var(--accent); text-decoration: none; }
  .toc ul { margin: .3rem 0; }
  .diagram { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 1.2rem;
    margin: 1.2rem 0; font-size: .95rem; }
  .flow { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; justify-content: center; padding: .5rem 0; }
  .box { border: 2px solid var(--accent); border-radius: 8px; padding: .6rem 1rem; background: var(--box-bg); text-align: center; min-width: 120px; }
  .box.fail { border-color: var(--fail-border); background: var(--fail-bg); }
  .arrow { font-size: 1.4rem; color: var(--muted); }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; font-size: .92rem; }
  th, td { border: 1px solid var(--border); padding: .5rem .7rem; text-align: left; }
  th { background: var(--th-bg); }
  .quiz-q { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 1.2rem 1.5rem; margin: 1.2rem 0; }
  .quiz-opt { display: block; width: 100%; text-align: left; padding: .6rem 1rem; margin: .4rem 0; color: var(--fg);
    border: 1px solid var(--border); border-radius: 6px; background: var(--surface); cursor: pointer; font-family: inherit; font-size: .95rem; }
  .quiz-opt:hover { background: var(--hover); }
  .feedback { display: none; margin-top: .6rem; padding: .6rem 1rem; border-radius: 6px; font-size: .9rem; }
  .feedback.correct { background: var(--ok-bg); color: var(--ok-fg); border-left: 3px solid var(--ok-border); }
  .feedback.incorrect { background: var(--bad-bg); color: var(--bad-fg); border-left: 3px solid var(--bad-border); }
  .badge { display: inline-block; font-size: .75rem; padding: .15rem .5rem; border-radius: 10px; font-family: sans-serif; }
  .badge.new { background: var(--ok-bg); color: var(--ok-fg); }
  img { max-width: 100%; display: block; margin: 1.2rem auto; border: 1px solid var(--border);
    border-radius: 8px; background: var(--surface); padding: .4rem; }
  figure { margin: 1.4rem 0; }
  figcaption { text-align: center; font-size: .85rem; color: var(--muted); font-style: italic; margin-top: .4rem; }
  .katex-display { overflow-x: auto; overflow-y: hidden; padding: .4rem 0; margin: 1.1rem 0; }
  .katex { font-size: 1.05em; }
  @media (max-width: 600px) { body { padding: 1rem; } .flow { flex-direction: column; } }

  @page { margin: 16mm 13mm; }
  @media print {
    /* Without this the callouts, diagrams and code blocks print as bare white boxes. */
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { max-width: none; padding: 0; font-size: 10.5pt; line-height: 1.5; }
    h1 { font-size: 18pt; }
    h2 { font-size: 14pt; margin-top: 1.6rem; break-after: avoid; }
    h3 { break-after: avoid; }
    p, li { orphans: 3; widows: 3; }
    .callout, .diagram, figure, .stat, .controls, .playground, .quiz-q, .quiz-opt, .katex-display, pre { break-inside: avoid; }
    /* Paper cannot scroll sideways, so long code lines wrap there, and the switch has nothing to do. */
    pre { white-space: pre-wrap; }
    .theme-toggle { display: none; }
    /* Paper shows every tab, each under its label. */
    .tab-bar { display: none; }
    .tabs.ready > .tab:not(.active) { display: block; }
    .tab[data-label]::before { content: attr(data-label); display: block; font-family: sans-serif; font-size: .8rem; font-weight: 700; color: var(--muted); margin-top: .8rem; }
    /* Long tables may split across pages, but never mid-row, and headers repeat. */
    thead { display: table-header-group; }
    tr, th, td { break-inside: avoid; }
    a { color: inherit; text-decoration: none; }
    /* The quiz cannot be clicked on paper, so it becomes an answer key instead. */
    .quiz-opt[data-correct="true"] { border-color: #16a34a; background: #f2fdf5; font-weight: 600; }
    .quiz-opt[data-correct="true"]::after { content: " \\2713"; color: #16a34a; font-weight: 700; }
  }
"""

QUIZ_JS = """
document.querySelectorAll('.quiz-q').forEach(q => {
  q.querySelectorAll('.quiz-opt').forEach(opt => {
    opt.addEventListener('click', () => {
      const correct = opt.dataset.correct === 'true';
      let fb = opt.nextElementSibling;
      if (!fb || !fb.classList.contains('feedback')) {
        fb = document.createElement('div');
        fb.className = 'feedback';
        opt.insertAdjacentElement('afterend', fb);
      }
      fb.textContent = (correct ? '\\u2705 ' : '\\u274c ') +
        (opt.dataset.feedback || (correct ? 'Correct.' : 'Not quite \\u2014 reread the section above.'));
      fb.className = 'feedback ' + (correct ? 'correct' : 'incorrect');
      fb.style.display = 'block';
    });
  });
});
"""

# Sliders, tabs and folds. Sliders: every <input data-var="x"> feeds a variable, and every
# [data-expr] element (or \live{expr} span inside math) shows its JS expression, Math in scope.
INTERACTIVE_JS = """
(function () {
  var inputs = [].slice.call(document.querySelectorAll('input[data-var]'));
  var outs = [].slice.call(document.querySelectorAll('[data-expr], [data-live]')).map(function (el) {
    var src = el.dataset.expr || decodeURIComponent(el.dataset.live.replace(/../g, '%$&'));
    return { el: el, fn: compile(src), ids: names(src) };
  });
  // The identifiers an expression mentions: a slider only recomputes what names its variable.
  // A stray match (a word inside a string) only costs an extra recompute, never a stale value.
  function names(src) { return src.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []; }
  function compile(src) {
    try { return new Function('v', 'x', 'with (Math) { with (v) { return (' + src + '); } }'); }
    catch (e) { console.warn('bad expression', src, e); return null; }
  }

  // svg.plot: a curve y = data-fn(x) over data-x="lo hi" / data-y="lo hi", redrawn as sliders
  // move; data-shade-from / data-shade-to (expressions) fill the area under it between them.
  var NS = 'http://www.w3.org/2000/svg', W = 400, H = 240, L = 40, R = 12, T = 12, B = 28;
  function ticks(lo, hi) {
    var s = Math.pow(10, Math.floor(Math.log10((hi - lo) / 5))), out = [];
    [1, 2, 5, 10].some(function (m) { if ((hi - lo) / (s * m) <= 6) { s *= m; return true; } });
    for (var t = Math.ceil(lo / s) * s; t <= hi + s / 1e6; t += s) out.push(+t.toFixed(10));
    return out;
  }
  var plots = [].slice.call(document.querySelectorAll('svg.plot[data-fn]')).map(function (svg) {
    var X = svg.dataset.x.trim().split(/\\s+/).map(Number), Y = svg.dataset.y.trim().split(/\\s+/).map(Number);
    var sx = function (x) { return L + (x - X[0]) / (X[1] - X[0]) * (W - L - R); };
    var sy = function (y) { return H - B - (y - Y[0]) / (Y[1] - Y[0]) * (H - T - B); };
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    function el(tag, attrs, text) {
      var e = document.createElementNS(NS, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      if (text != null) e.textContent = text;
      return svg.appendChild(e);
    }
    ticks(X[0], X[1]).forEach(function (t) {
      el('line', { class: 'grid', x1: sx(t), x2: sx(t), y1: T, y2: H - B });
      el('text', { x: sx(t), y: H - B + 16, 'text-anchor': 'middle' }, fmt(t));
    });
    ticks(Y[0], Y[1]).forEach(function (t) {
      el('line', { class: 'grid', x1: L, x2: W - R, y1: sy(t), y2: sy(t) });
      el('text', { x: L - 6, y: sy(t) + 4, 'text-anchor': 'end' }, fmt(t));
    });
    el('line', { class: 'axis', x1: L, x2: W - R, y1: H - B, y2: H - B });
    var area = el('path', { class: 'plot-area' }), line = el('path', { class: 'plot-line' });
    var f = compile(svg.dataset.fn), from = svg.dataset.shadeFrom && compile(svg.dataset.shadeFrom),
        to = svg.dataset.shadeTo && compile(svg.dataset.shadeTo);
    function path(v, a, b) {
      var d = '', n = 200;
      for (var i = 0; i <= n; i++) {
        var x = a + (b - a) * i / n, y = f(v, x);
        if (!isFinite(y)) continue;
        d += (d ? 'L' : 'M') + sx(x).toFixed(1) + ',' + Math.max(T - 4, Math.min(H - B, sy(y))).toFixed(1);
      }
      return d;
    }
    var ids = names([svg.dataset.fn, svg.dataset.shadeFrom, svg.dataset.shadeTo].join(' '));
    return { ids: ids, draw: function (v) {
      if (!f) return;
      try {
        line.setAttribute('d', path(v, X[0], X[1]));
        var a = from ? Math.max(X[0], from(v)) : NaN, b = to ? Math.min(X[1], to(v)) : NaN;
        area.setAttribute('d', a < b ? path(v, a, b) + 'L' + sx(b).toFixed(1) + ',' + (H - B) + 'L' + sx(a).toFixed(1) + ',' + (H - B) + 'Z' : '');
      } catch (e) { console.warn('plot failed', e); }
    } };
  });
  function fmt(x) {
    return String(typeof x === 'number' ? +x.toFixed(3) : x).replace(/(^|\\s)-(?=\\d)/g, '$1\u2212');
  }
  // update(name) recomputes what mentions that variable; update() recomputes everything.
  function update(name) {
    var v = {}, hit = function (o) { return !name || o.ids.indexOf(name) >= 0; };
    inputs.forEach(function (i) { v[i.dataset.var] = parseFloat(i.value); });
    outs.forEach(function (o) {
      if (!o.fn || !hit(o)) return;
      try { o.el.textContent = fmt(o.fn(v)); } catch (e) { o.el.textContent = '?'; }
    });
    plots.forEach(function (p) { if (hit(p)) p.draw(v); });
  }
  inputs.forEach(function (i) { i.addEventListener('input', function () { update(i.dataset.var); }); });
  update();

  document.querySelectorAll('.tabs').forEach(function (box, n) {
    var tabs = [].slice.call(box.children).filter(function (c) { return c.classList.contains('tab'); });
    var bar = document.createElement('div');
    bar.className = 'tab-bar'; bar.setAttribute('role', 'tablist');
    var btns = tabs.map(function (t, k) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tab-btn'; b.setAttribute('role', 'tab');
      b.textContent = t.dataset.label || ('Tab ' + (k + 1));
      t.setAttribute('role', 'tabpanel');
      b.addEventListener('click', function () { show(k); });
      bar.appendChild(b);
      return b;
    });
    function show(k) {
      tabs.forEach(function (t, j) { t.classList.toggle('active', j === k); btns[j].setAttribute('aria-selected', j === k); });
    }
    box.insertBefore(bar, box.firstChild);
    box.classList.add('ready');
    show(0);
  });

  // Closed folds would print as just their title.
  window.addEventListener('beforeprint', function () {
    document.querySelectorAll('details.fold').forEach(function (d) { d.open = true; });
  });
})();
"""

# Runs in <head>, before the page paints, so a remembered theme never flashes the other one.
THEME_JS_HEAD = """
try { var t = localStorage.getItem('explain-html-theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
"""

THEME_JS = """
(function () {
  var root = document.documentElement, btn = document.querySelector('.theme-toggle');
  var osDark = window.matchMedia('(prefers-color-scheme: dark)');
  var SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var SUN = SVG + '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>';
  var MOON = SVG + '<path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg>';
  function isDark() { return root.dataset.theme ? root.dataset.theme === 'dark' : osDark.matches; }
  function label() {
    btn.innerHTML = isDark() ? SUN : MOON;
    btn.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme');
  }
  btn.addEventListener('click', function () {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try { localStorage.setItem('explain-html-theme', root.dataset.theme); } catch (e) {}
    label();
  });
  osDark.addEventListener('change', label);
  label();
})();
"""

SKILL_DIR = Path(__file__).resolve().parent
HLJS_DIR = SKILL_DIR / "node_modules" / "highlight.js"

# A <pre> block holding plain text, optionally wrapped in one <code>. Code is highlighted at
# BUILD time by highlight_render.js, for the same reason as math: no CDN, no client-side JS.
PRE_BLOCK = re.compile(r"<pre\b([^>]*)>(?:<code\b[^>]*>)?(.*?)(?:</code>)?</pre>", re.S | re.I)
CODE_SLOT = "CODE{}"
CODE_SLOT_RE = re.compile("CODE(\\d+)")
KATEX_DIST = SKILL_DIR / "node_modules" / "katex" / "dist"
# Code font, inlined like KaTeX's so the page stays offline. Only Latin subsets: ~55 KB.
MONO_DIR = SKILL_DIR / "node_modules" / "@fontsource-variable" / "jetbrains-mono"
# Body font, inlined the same way: Latin subsets with optical sizes, ~460 KB.
SERIF_DIR = SKILL_DIR / "node_modules" / "@fontsource-variable" / "source-serif-4"

# Math is rendered by KaTeX at BUILD time (katex_render.js) and its stylesheet is inlined
# with the fonts as data URIs. The page therefore makes no network request and runs no
# client-side JS for math, so it renders identically in a browser, an IDE preview pane, or
# anything else that can display HTML. An earlier version loaded KaTeX from a CDN and
# rendered in the browser; that silently degraded to raw LaTeX source wherever the CDN was
# unreachable or blocked, which is exactly the failure a study document cannot afford.
MATH_PATTERNS = [
    (re.compile(r"\$\$(.+?)\$\$", re.S), True),
    (re.compile(r"\\\[(.+?)\\\]", re.S), True),
    (re.compile(r"\\\((.+?)\\\)", re.S), False),
]
# <pre> and <code> hold code samples: never treat their contents as math.
SPLIT_VERBATIM = re.compile(r"(<pre\b.*?</pre>|<code\b.*?</code>)", re.S | re.I)
# Private-use codepoints, so a placeholder can never collide with real page text.
MATH_SLOT = "MATH{}"
MATH_SLOT_RE = re.compile(r"MATH(\d+)")
# \live{expr} inside math: a number the page's sliders recompute (see INTERACTIVE_JS).
LIVE_RE = re.compile(r"\\live\{([^{}]*)\}")

MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
        ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp"}


def katex_css() -> str:
    """KaTeX's stylesheet with every woff2 face inlined as a data URI."""
    css_file = KATEX_DIST / "katex.min.css"
    if not css_file.is_file():
        print(f"warning: KaTeX not installed - run `npm install katex` in {SKILL_DIR}", file=sys.stderr)
        return ""
    css = css_file.read_text(encoding="utf-8")

    def embed(m):
        f = KATEX_DIST / "fonts" / f"{m.group(1)}.woff2"
        if not f.is_file():
            return m.group(0)
        b64 = base64.b64encode(f.read_bytes()).decode("ascii")
        return f'src:url(data:font/woff2;base64,{b64}) format("woff2")'

    return re.sub(r"src:url\(fonts/([\w\-]+)\.woff2\)[^;}]*", embed, css)


LABELS = {"en": {"toc": "Contents", "quiz": "Quiz"}, "pt": {"toc": "Sumário", "quiz": "Questionário"}}


def font_faces(pkg: Path, sheets: list[str], files: str) -> str:
    """The Latin @font-face rules of a Fontsource package, with the woff2 inlined."""
    if not (pkg / sheets[0]).is_file():
        print(f"warning: {pkg.name} not installed - run `npm install @fontsource-variable/{pkg.name}` in {SKILL_DIR}", file=sys.stderr)
        return ""
    faces = [f for sheet in sheets for f in re.findall(r"@font-face\s*\{[^}]*\}", (pkg / sheet).read_text(encoding="utf-8"))]

    def embed(m):
        b64 = base64.b64encode((pkg / m.group(1)).read_bytes()).decode("ascii")
        return f"url(data:font/woff2;base64,{b64})"

    keep = [f for f in faces if re.search(rf"-latin(-ext)?-{files}\.woff2", f)]
    return "\n".join(re.sub(r"url\(\./(files/[\w\-]+\.woff2)\)", embed, f) for f in keep)


def fonts_css() -> str:
    """Body text in Source Serif 4 (optical sizes, roman and italic), code in JetBrains Mono."""
    return "\n".join([
        font_faces(SERIF_DIR, ["opsz.css", "opsz-italic.css"], r"opsz-(normal|italic)"),
        font_faces(MONO_DIR, ["index.css"], "wght-normal"),
    ])


def render_math(markup: str) -> str:
    r"""Replace $$..$$, \[..\] and \(..\) with KaTeX-rendered HTML."""
    chunks = SPLIT_VERBATIM.split(markup)
    jobs = []

    for ci in range(0, len(chunks), 2):  # odd indices are the captured <pre>/<code>
        chunk = chunks[ci]
        for pattern, display in MATH_PATTERNS:
            def collect(m, display=display):
                tex = html.unescape(m.group(1)).strip()
                # Hex keeps any expression (commas, quotes) safe inside \htmlData's key=value list.
                tex = LIVE_RE.sub(lambda e: r"{\htmlData{live=%s}{0}}" % e.group(1).encode().hex(), tex)
                jobs.append({"tex": tex, "display": display})
                return MATH_SLOT.format(len(jobs) - 1)
            chunk = pattern.sub(collect, chunk)
        chunks[ci] = chunk

    if not jobs:
        return markup

    proc = subprocess.run(
        ["node", str(SKILL_DIR / "katex_render.js")], input=json.dumps(jobs),
        capture_output=True, text=True, encoding="utf-8",
    )
    if proc.returncode != 0:
        print(f"warning: KaTeX rendering failed, math left as source:\n{proc.stderr}", file=sys.stderr)
        return markup

    rendered = json.loads(proc.stdout)
    for i, r in enumerate(rendered):
        if isinstance(r, dict):
            print(f"warning: KaTeX: {r.get('error')} in {jobs[i]['tex'][:60]!r}", file=sys.stderr)
            rendered[i] = html.escape(jobs[i]["tex"])

    return MATH_SLOT_RE.sub(lambda m: rendered[int(m.group(1))], "".join(chunks))


def highlight_code(markup: str, default_lang) -> str:
    """Syntax-highlight every plain-text <pre> block. The language comes from a
    `language-xxx` class on the <pre>, else the spec's "language", else highlight.js guesses.
    A <pre class="diff"> marks its +/- lines. A block with markup inside is left as written."""
    jobs = []

    def collect(m):
        attrs, inner = m.group(1), m.group(2)
        if re.search(r"<[A-Za-z/!]", inner):
            return m.group(0)
        cls = re.search(r'class="([^"]*)"', attrs)
        classes = cls.group(1).split() if cls else []
        lang = next((c.split("-", 1)[1] for c in classes if c.startswith("language-")), default_lang)
        jobs.append({"code": html.unescape(inner), "lang": lang, "diff": "diff" in classes})
        return f"<pre{attrs}><code>{CODE_SLOT.format(len(jobs) - 1)}</code></pre>"

    slotted = PRE_BLOCK.sub(collect, markup)
    if not jobs:
        return markup
    if not HLJS_DIR.is_dir():
        print(f"warning: highlight.js not installed - run `npm install highlight.js` in {SKILL_DIR}", file=sys.stderr)
        return markup

    proc = subprocess.run(
        ["node", str(SKILL_DIR / "highlight_render.js")], input=json.dumps(jobs),
        capture_output=True, text=True, encoding="utf-8",
    )
    if proc.returncode != 0:
        print(f"warning: code highlighting failed, code left plain:\n{proc.stderr}", file=sys.stderr)
        return markup

    rendered = json.loads(proc.stdout)
    return CODE_SLOT_RE.sub(lambda m: rendered[int(m.group(1))], slotted)


def inline_images(markup: str, base: Path) -> str:
    """Replace <img src="local/path.png"> with a base64 data URI, so each page is one
    self-contained file. Non-local srcs (http, data:) are left alone."""
    def repl(m):
        src = m.group(1)
        if src.startswith(("http://", "https://", "data:")):
            return m.group(0)
        for cand in (Path(src), base / src):
            if cand.is_file():
                mime = MIME.get(cand.suffix.lower())
                if mime:
                    b64 = base64.b64encode(cand.read_bytes()).decode("ascii")
                    return f'src="data:{mime};base64,{b64}"'
        print(f"warning: image not found, left as-is: {src}", file=sys.stderr)
        return m.group(0)
    return re.sub(r'src="([^"]+)"', repl, markup)


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def render(spec: dict) -> str:
    title = spec["title"]
    subtitle = spec.get("subtitle", "")
    sections = spec.get("sections", [])
    quiz = spec.get("quiz", [])
    base = Path(spec.get("_base", "."))
    lang = spec.get("lang", "en")
    labels = LABELS.get(lang.split("-")[0], LABELS["en"])

    toc_items = "\n".join(
        f'  <li><a href="#{s["id"]}">{html.escape(s["heading"])}</a></li>' for s in sections
    )
    if quiz:
        toc_items += f'\n  <li><a href="#quiz">{labels["quiz"]}</a></li>'

    body_sections = "\n\n".join(
        f'<h2 id="{s["id"]}">{html.escape(s["heading"])}</h2>\n{inline_images(s["html"], base)}'
        for s in sections
    )
    body_sections = highlight_code(body_sections, spec.get("language"))

    quiz_html = ""
    if quiz:
        blocks = []
        for q in quiz:
            options = list(q["options"])
            random.shuffle(options)
            opts = "\n".join(
                f'<button class="quiz-opt" data-correct="{"true" if o["correct"] else "false"}"'
                + (f' data-feedback="{html.escape(o["feedback"])}"' if o.get("feedback") else "")
                + f'>{o["text"]}</button>'
                for o in options
            )
            blocks.append(f'<div class="quiz-q">\n<p><strong>{html.escape(q["question"])}</strong></p>\n{opts}\n</div>')
        quiz_html = f'<h2 id="quiz">{labels["quiz"]}</h2>\n\n' + "\n\n".join(blocks)

    math_style = ""
    if spec.get("math"):
        body_sections = render_math(body_sections)
        quiz_html = render_math(quiz_html)
        math_style = f"<style>{katex_css()}</style>"

    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{html.escape(title)}</title>
<style>{fonts_css()}</style>
<style>{CSS}</style>
{math_style}
<script>{THEME_JS_HEAD}</script>
</head>
<body>
<button class="theme-toggle" type="button"></button>

<h1>{html.escape(title)}</h1>
{f'<p style="color:var(--muted); margin-top:-.5rem;">{html.escape(subtitle)}</p>' if subtitle else ''}

<div class="toc">
<strong>{labels["toc"]}</strong>
<ul>
{toc_items}
</ul>
</div>

{body_sections}

{quiz_html}

<script>{QUIZ_JS}</script>
<script>{INTERACTIVE_JS}</script>
<script>{THEME_JS}</script>

</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec", type=Path, help="path to the JSON content spec")
    ap.add_argument("-o", "--output", type=Path, default=None, help="output HTML path")
    args = ap.parse_args()

    spec = json.loads(args.spec.read_text(encoding="utf-8"))
    spec.setdefault("_base", str(args.spec.parent))
    out_html = render(spec)

    if args.output:
        out_path = args.output
    else:
        date_prefix = datetime.date.today().strftime("%Y-%m-%d")
        slug = spec.get("slug") or slugify(spec["title"])
        out_path = Path(f"/tmp/{date_prefix}-explanation-{slug}.html")

    out_path.write_text(out_html, encoding="utf-8")
    print(str(out_path))


if __name__ == "__main__":
    main()
