// Notes layer: select text, press "+ Nota", write a post-it (LaTeX: $..$, $$..$$, \(..\), \[..\]).
// Notes are anchored to the selected text (quote + which occurrence), so they survive reflow.
// Stored in the artifact's db (shared, durable), or in localStorage outside claude.ai.
(function () {
  const body = document.body;
  if (getComputedStyle(body).position === 'static') body.style.position = 'relative';

  const css = document.createElement('style');
  // Notes are violet (underline), highlights yellow (fill). Tokens follow the page theme (data-theme wins over the OS setting, like the page itself).
  const LIGHT = '--nt-hl: rgba(110,80,200,.07); --nt-line: rgba(110,80,200,.55); --nt-hl-on: rgba(110,80,200,.18); --nt-tint: #6e50c8; --nt-ink: #6a4fc4; --nt-sh: rgba(40,20,80,.10); --nt-mark: rgba(255,210,0,.38); --nt-mark-blk: rgba(235,185,0,.6); --nt-blend: multiply;';
  const DARK = '--nt-hl: rgba(170,150,255,.10); --nt-line: rgba(170,150,255,.6); --nt-hl-on: rgba(170,150,255,.22); --nt-tint: #aa96ff; --nt-ink: #b4a4ff; --nt-sh: rgba(0,0,0,.35); --nt-mark: rgba(240,190,60,.26); --nt-mark-blk: rgba(240,190,60,.5); --nt-blend: screen;';
  css.textContent = `
  :root { ${LIGHT} }
  @media screen and (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${DARK} } }
  :root[data-theme="dark"] { ${DARK} }
  /* Text notes/highlights: one box per line drawn over the text. No z-index on the container, so the
     boxes blend with the page (multiply on light, screen on dark) and never tint the glyphs. */
  .nt-hls { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
  .nt-hls > div { position: absolute; mix-blend-mode: var(--nt-blend); border-radius: 2px; }
  .nt-hls .nt-n { background: var(--nt-hl); box-shadow: inset 0 -1.5px var(--nt-line); }
  .nt-hls .nt-n.on { background: var(--nt-hl-on); }
  .nt-hls .nt-m { background: var(--nt-mark); }
  /* Blocks (diagram boxes, figures, code, tables): a note draws a dashed ring, a highlight a solid one. */
  .nt-b-note { outline: 1.5px dashed var(--nt-line); outline-offset: 4px; }
  .nt-b-note.on { outline-style: solid; outline-color: var(--nt-ink); }
  .nt-b-mark { outline: 3px solid var(--nt-mark-blk); outline-offset: 3px; }
  body.nt-hidden .nt-b-note, body.nt-hidden .nt-b-mark { outline: none; }
  .nt-layer { position: absolute; left: 0; top: 0; width: 0; height: 0; z-index: 60; }
  .nt-card { position: absolute; box-sizing: border-box; font: 13.5px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; color: var(--fg);
    background: color-mix(in srgb, var(--nt-tint) 7%, var(--surface)); border: 1px solid color-mix(in srgb, var(--nt-tint) 30%, var(--border));
    border-radius: 8px; padding: 9px 12px 10px; box-shadow: 0 1px 2px var(--nt-sh), 0 4px 14px var(--nt-sh); transition: top .15s, box-shadow .15s; }
  .nt-card.on { border-color: var(--nt-ink); }
  .nt-card .nt-q { font: italic 12px/1.4 Georgia, serif; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0 46px 5px 0; }
  .nt-card .nt-ok { right: 28px; }
  .nt-card .nt-x, .nt-card .nt-ok { position: absolute; top: 6px; border: 0; background: none; color: var(--muted); cursor: pointer; font: 12px system-ui; padding: 2px 6px; border-radius: 4px; }
  .nt-card .nt-x { right: 6px; }
  .nt-card .nt-x:hover, .nt-card .nt-ok:hover { color: var(--fg); background: var(--hover); }
  .nt-card .nt-x.arm { background: var(--bad-border, #d1242f); color: #fff; }
  .nt-view { cursor: text; min-height: 1.2em; overflow-wrap: anywhere; }
  .nt-view:empty::before { content: 'Clique para escrever'; color: var(--muted); }
  .nt-view .katex, .nt-prev .katex, .nt-re .katex { font-size: 1.08em; }
  .nt-view .katex-display, .nt-prev .katex-display, .nt-re .katex-display { margin: .4em 0; overflow-x: auto; overflow-y: hidden; }
  .nt-card textarea { width: 100%; box-sizing: border-box; min-height: 64px; resize: none; overflow: hidden; font: 12.5px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    background: var(--surface); color: var(--fg); border: 1px solid var(--border); border-radius: 5px; padding: 6px 8px; }
  .nt-card textarea:focus { outline: 2px solid color-mix(in srgb, var(--nt-ink) 60%, transparent); outline-offset: 0; border-color: transparent; }
  .nt-prev { margin-top: 8px; padding-top: 6px; border-top: 1px dashed var(--border); overflow-wrap: anywhere; }
  .nt-prev:empty { display: none; }
  .nt-hint { font-size: 11px; color: var(--muted); margin-top: 5px; }
  /* Claude's answer to a note, written into the note's re field from outside the page. Read-only here. */
  .nt-re { margin-top: 9px; padding: 1px 0 1px 9px; border-left: 2px solid var(--nt-ink); overflow-wrap: anywhere; cursor: auto; }
  .nt-re:empty { display: none; }
  .nt-re::before { content: 'Claude'; display: block; font: 600 11px/1.6 system-ui, sans-serif; color: var(--nt-ink); }
  .nt-badge.re::after { content: ''; position: absolute; right: -2px; top: -2px; width: 8px; height: 8px; border-radius: 50%; background: var(--nt-ink); box-shadow: 0 0 0 2px var(--bg); }
  /* A closed note keeps its card or badge, dimmed, and marks its text only while the card is active. */
  .nt-card.done:not(.on), .nt-badge.done[aria-expanded="false"] { opacity: .55; }
  .nt-card.done .nt-ok { color: var(--nt-ink); font-weight: 700; }
  .nt-gap { pointer-events: none; }
  .nt-card.lost .nt-q { text-decoration: line-through; }
  .nt-card.lost .nt-q::before { content: 'trecho não encontrado · '; font-style: normal; display: inline-block; }
  body.nt-gutter:not(.nt-hidden) { padding-right: 48px; }
  .nt-ico { width: 14px; height: 14px; display: block; }
  .nt-badge { position: absolute; width: 24px; height: 24px; border-radius: 50%; cursor: pointer; padding: 0; display: grid; place-items: center;
    border: 1px solid color-mix(in srgb, var(--nt-tint) 45%, var(--border)); background: color-mix(in srgb, var(--nt-tint) 12%, var(--surface)); color: var(--nt-ink); }
  .nt-badge[aria-expanded="true"] { background: var(--nt-ink); color: var(--surface); border-color: var(--nt-ink); }
  .nt-bar { position: fixed; z-index: 70; display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px;
    background: var(--fg); box-shadow: 0 4px 14px var(--nt-sh); animation: nt-pop .14s ease-out; }
  .nt-bar[hidden], .nt-bar button[hidden] { display: none; }
  .nt-bar button { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
    border-radius: 999px; color: var(--bg); font: 600 12.5px system-ui, sans-serif; }
  .nt-bar button:hover { background: color-mix(in srgb, var(--bg) 20%, transparent); }
  .nt-bar.blk { opacity: .85; } .nt-bar.blk:hover { opacity: 1; }
  .nt-bar.blk button { padding: 5px 7px; } .nt-bar.blk .lbl { display: none; }
  @keyframes nt-pop { from { opacity: 0; transform: translateY(4px) scale(.96); } }
  .nt-toggle { position: fixed; left: 12px; bottom: 12px; z-index: 70; font: 12.5px system-ui; padding: 6px 10px; border-radius: 999px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); background: var(--surface); color: var(--muted); box-shadow: 0 2px 8px var(--nt-sh); }
  .nt-toggle:hover { color: var(--fg); }
  .nt-view:focus-visible, .nt-badge:focus-visible, .nt-bar button:focus-visible, .nt-toggle:focus-visible, .nt-x:focus-visible, .nt-ok:focus-visible { outline: 2px solid var(--nt-ink); outline-offset: 2px; }
  body.nt-hidden .nt-layer, body.nt-hidden .nt-gap, body.nt-hidden .nt-hls { display: none; }
  @media (prefers-reduced-motion: reduce) { .nt-card { transition: none; } .nt-bar { animation: none; } }
  @media print { .nt-bar, .nt-toggle, .nt-badge, .nt-gap { display: none; } }`;
  document.head.appendChild(css);

  // Speech-bubble glyph, drawn in currentColor so it follows the theme.
  const ICON = '<svg class="nt-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M3 2.75h10a1.25 1.25 0 0 1 1.25 1.25v6A1.25 1.25 0 0 1 13 11.25H8L4.75 14v-2.75H3A1.25 1.25 0 0 1 1.75 10V4A1.25 1.25 0 0 1 3 2.75z"/><path d="M5 6h6M5 8.25h4"/></svg>';
  const hls = document.createElement('div'); hls.className = 'nt-hls'; body.appendChild(hls);
  const layer = document.createElement('div'); layer.className = 'nt-layer'; body.appendChild(layer);
  const MARK = '<svg class="nt-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9.6 2.4l4 4-6.1 6.1H3.5v-4z"/><path d="M2 14.6h7"/></svg>';
  const XICON = '<svg class="nt-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
  // One floating bar for every action: on a selection or a block (Nota / Destacar), on a highlight (Nota / Remover).
  const bar = document.createElement('div'); bar.className = 'nt-bar'; bar.hidden = true;
  bar.innerHTML = `<button type="button" data-a="note" title="Nota (N)">${ICON}<span class="lbl">Nota</span></button>`
    + `<button type="button" data-a="mark" title="Destacar (H)">${MARK}<span class="lbl">Destacar</span></button>`
    + `<button type="button" data-a="unmark" title="Remover destaque">${XICON}<span class="lbl">Remover</span></button>`;
  const [bNote, bMark, bUnmark] = bar.children;
  body.appendChild(bar);
  const toggle = document.createElement('button'); toggle.className = 'nt-toggle'; toggle.type = 'button'; body.appendChild(toggle);
  const ours = (n) => n && (n.closest ? n : n.parentElement)?.closest('.nt-hls,.nt-layer,.nt-bar,.nt-toggle,.nt-gap,script,style,.theme-toggle');

  let notes = [];             // [{id, q, n, pre, suf, y, text, t, h?: highlight only, b?: whole block, re?: Claude's answer, d?: closed}]
  const cards = new Map();    // note id -> {el, range, at, blk, ...}
  const marks = new Map();    // highlight id -> {note, range, at, blk}
  const blkEls = new Set();   // blocks currently carrying a note/highlight class
  // Blocks that take a note or highlight as a whole. Hovering one (or tapping it) offers the bar.
  const BLOCKS = '.box, .diagram, figure, svg, pre, table, .callout, .katex-display, blockquote, .check-group, .stats, .controls';
  const blockAt = (t) => { const el = t && t.closest && !ours(t) ? t.closest(BLOCKS) : null; return el && el.textContent.trim() ? el : null; };
  const blkOfRange = (r) => { const n = r.commonAncestorContainer; return (n.nodeType === 3 ? n.parentElement : n).closest(BLOCKS); };
  let store = null, active = null, wide = false;

  // --- anchoring: the page's text as one string, so a quote + occurrence index finds its range
  function textIndex() {
    const nodes = [], starts = []; let full = '';
    // Slider-driven numbers ([data-expr], \live) change under the reader, so they never enter an anchor.
    const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (ours(n) || n.parentElement?.closest('[data-expr],[data-live]') ? 2 : 1) });
    for (let n; (n = w.nextNode());) { nodes.push(n); starts.push(full.length); full += n.data; }
    return { nodes, starts, full };
  }
  function offsetOf(ix, node, off) {
    const i = ix.nodes.indexOf(node);
    return i < 0 ? -1 : ix.starts[i] + off;
  }
  // global offset -> [node, offset]; binary search. An end offset stays in the node it closes
  // (end=true), so a range never spills into the next element.
  function pos(ix, o, end) {
    let lo = 0, hi = ix.nodes.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (end ? ix.starts[m] < o : ix.starts[m] <= o) lo = m; else hi = m - 1; }
    return [ix.nodes[lo], o - ix.starts[lo]];
  }
  function spanOf(ix, range) {
    const toText = (c, o) => c.nodeType === 3 ? [c, o] : (() => { // element boundary -> nearest text node
      const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); const kid = c.childNodes[o];
      if (kid) { w.currentNode = kid; const t = kid.nodeType === 3 ? kid : w.nextNode(); return t ? [t, 0] : [null, 0]; }
      return [null, 0];
    })();
    const [sn, so] = toText(range.startContainer, range.startOffset), [en, eo] = toText(range.endContainer, range.endOffset);
    // Range ends at an element's end: close at the last indexed node it holds (skipped text, like live numbers, doesn't count).
    const last = () => { const i = ix.nodes.findLastIndex((n) => range.intersectsNode(n)); return i < 0 ? -1 : ix.starts[i] + ix.nodes[i].data.length; };
    const s = offsetOf(ix, sn, so), e = en ? offsetOf(ix, en, eo) : last();
    return s < 0 || e <= s ? null : [s, e];
  }
  // Anchor = quote + up to 32 chars of context on each side (+ occurrence index as a tie-breaker),
  // the same idea as the W3C TextQuoteSelector. Context lets a note find its text after edits.
  const CTX = 32;
  function anchorAt(full, s, e) {
    const q = full.slice(s, e);
    let n = 0; for (let i = full.indexOf(q); i >= 0 && i < s; i = full.indexOf(q, i + 1)) n++;
    return { q, n, pre: full.slice(Math.max(0, s - CTX), s), suf: full.slice(e, e + CTX) };
  }
  const tailMatch = (a, b) => { let k = 0; while (k < a.length && k < b.length && a[a.length - 1 - k] === b[b.length - 1 - k]) k++; return k; };
  const headMatch = (a, b) => { let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++; return k; };
  // -> [start, end] in the page text, or null when the note lost its text.
  function resolve(full, a) {
    const pre = a.pre || '', suf = a.suf || '';
    let best = -1, bs = -1, k = 0;
    for (let i = full.indexOf(a.q); i >= 0; i = full.indexOf(a.q, i + 1), k++) {
      const sc = tailMatch(full.slice(Math.max(0, i - CTX), i), pre) + headMatch(full.slice(i + a.q.length, i + a.q.length + CTX), suf) + (k === a.n ? 0.5 : 0);
      if (sc > bs) { bs = sc; best = i; }
    }
    if (best >= 0) return [best, best + a.q.length];
    // The quote itself was edited: take the new text between the old context, if both sides survived.
    if (pre.length >= 8 && suf.length >= 8) {
      for (let i = full.indexOf(pre); i >= 0; i = full.indexOf(pre, i + 1)) {
        const st = i + pre.length, j = full.indexOf(suf, st);
        if (j > st && j - st <= a.q.length * 2 + 200) return [st, j];
      }
    }
    return null;
  }
  function rangeAt(ix, [s, e]) {
    const r = document.createRange(); r.setStart(...pos(ix, s)); r.setEnd(...pos(ix, e, true));
    return r;
  }

  // --- LaTeX: everything outside math is escaped text
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;
  function renderText(src) {
    let out = '', last = 0;
    for (const m of src.matchAll(MATH)) {
      out += esc(src.slice(last, m.index)).replace(/\n/g, '<br>');
      const disp = m[1] != null || m[2] != null, tex = m[1] ?? m[2] ?? m[3] ?? m[4];
      out += window.katex ? katex.renderToString(tex, { displayMode: disp, throwOnError: false }) : esc(m[0]);
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last)).replace(/\n/g, '<br>');
  }

  // --- cards
  function makeCard(note) {
    const el = document.createElement('div'); el.className = 'nt-card';
    el.innerHTML = '<div class="nt-q"></div><button class="nt-ok" type="button">✓</button><button class="nt-x" type="button" title="Apagar (clique duas vezes)">✕</button><div class="nt-view" tabindex="0"></div><div class="nt-re"></div>';
    const c = { el, note, view: el.querySelector('.nt-view'), re: el.querySelector('.nt-re'), ok: el.querySelector('.nt-ok'), editing: false };
    const x = el.querySelector('.nt-x'); let armT = 0;
    x.onclick = () => {
      if (x.classList.contains('arm')) { clearTimeout(armT); remove(note.id); return; }
      x.classList.add('arm'); x.textContent = 'Apagar?'; armT = setTimeout(() => { x.classList.remove('arm'); x.textContent = '✕'; }, 3000);
    };
    c.ok.onclick = () => {
      if (String(c.note.id).startsWith('tmp')) return; // not stored yet
      const d = c.note.d ? 0 : 1; c.note.d = d; store.update(c.note.id, { d }); render();
    };
    c.view.onclick = () => edit(c);
    c.view.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); edit(c); } };
    el.onmouseenter = () => setActive(note.id);
    el.onmouseleave = () => setActive(null);
    const badge = document.createElement('button'); badge.className = 'nt-badge'; badge.type = 'button'; badge.innerHTML = ICON; badge.setAttribute('aria-label', 'Abrir nota');
    badge.onclick = () => { c.open = !c.open; layout(); };
    c.badge = badge;
    layer.append(el, badge);
    c.view.innerHTML = renderText(note.text || '');
    return c;
  }
  function edit(c) {
    if (c.editing) return;
    c.editing = true; c.open = true;
    const ta = document.createElement('textarea'), prev = document.createElement('div'), hint = document.createElement('div');
    prev.className = 'nt-prev'; hint.className = 'nt-hint'; hint.textContent = 'LaTeX: $x^2$ ou $$\\sum_i x_i$$ · Enter salva · Shift+Enter quebra linha · Esc cancela';
    ta.value = c.note.text || '';
    let raf = 0;
    ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { prev.innerHTML = ta.value.search(MATH) >= 0 ? renderText(ta.value) : ''; layout(); }); };
    const done = (save) => {
      if (!c.editing) return; c.editing = false;
      const kb = document.activeElement === ta; // saved from the keyboard: give focus back to the note
      const text = save ? ta.value.trim() : (c.note.text || '');
      ta.remove(); prev.remove(); hint.remove(); c.view.style.display = '';
      if (!text && c.fromMark) { c.fromMark = false; c.note.h = 1; store.update(c.note.id, { h: 1 }); render(); return; }
      if (!text) { remove(c.note.id); return; }
      c.fromMark = false;
      if (text !== c.note.text) { c.note.text = text; store.update(c.note.id, { text }); }
      c.view.innerHTML = renderText(text); layout();
      if (kb) c.view.focus({ preventScroll: true });
    };
    ta.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); done(true); }
      if (e.key === 'Escape') { e.preventDefault(); done(false); }
    };
    ta.onblur = () => done(true);
    c.view.style.display = 'none'; c.view.after(ta, prev, hint);
    layout(); ta.oninput(); ta.focus(); // layout first: on narrow screens the card is hidden until then, and a hidden textarea can't be sized or focused
  }

  // Reconcile cards with notes by id; a card being edited is never clobbered.
  function render() {
    const ix = textIndex(), keep = new Set();
    marks.clear();
    for (const el of blkEls) el.classList.remove('nt-b-note', 'nt-b-mark', 'on');
    blkEls.clear();
    const tag = (el, cls) => { if (el) { el.classList.add(cls); blkEls.add(el); } return el; };
    for (const note of notes) {
      const at = resolve(ix.full, note);
      if (note.h && !cards.get(note.id)?.editing) {
        if (!at) continue; // a highlight whose text is gone just disappears (its row stays)
        const m = { note, at, range: rangeAt(ix, at) };
        m.blk = note.b ? tag(blkOfRange(m.range), 'nt-b-mark') : null;
        marks.set(note.id, m);
        heal(note, anchorAt(ix.full, ...at));
        continue;
      }
      keep.add(note.id);
      let c = cards.get(note.id);
      if (!c) { c = makeCard(note); cards.set(note.id, c); }
      else if (!c.editing && c.note.text !== note.text) { c.view.innerHTML = renderText(note.text || ''); }
      if (!c.editing) c.note = note;
      const re = renderText(note.re || '');
      if (c.reHtml !== re) { c.re.innerHTML = c.reHtml = re; c.badge.classList.toggle('re', !!re); c.badge.setAttribute('aria-label', re ? 'Abrir nota com resposta' : 'Abrir nota'); }
      c.at = at;
      c.range = at && rangeAt(ix, at);
      // The quote as the reader sees it: q also holds KaTeX's hidden copies of each formula.
      c.el.querySelector('.nt-q').textContent = '“' + ((c.range && texText(c.range)) ?? c.note.q).trim().replace(/\s+/g, ' ') + '”';
      const done = !!c.note.d;
      c.el.classList.toggle('done', done); c.badge.classList.toggle('done', done);
      c.ok.title = done ? 'Reabrir' : 'Concluir'; c.ok.setAttribute('aria-label', c.ok.title + ' nota'); c.ok.setAttribute('aria-pressed', done);
      c.blk = c.note.b && c.range && !done ? tag(blkOfRange(c.range), 'nt-b-note') : null;
      c.el.classList.toggle('lost', !at);
      if (at) heal(c.note, anchorAt(ix.full, ...at), c);
    }
    for (const [id, c] of cards) if (!keep.has(id)) { c.el.remove(); c.badge.remove(); c.gap?.remove(); cards.delete(id); }
    layout();
    const hid = body.classList.contains('nt-hidden');
    toggle.innerHTML = ICON + cards.size + (hid ? ' · ocultas' : '');
    toggle.setAttribute('aria-label', hid ? 'Mostrar notas' : 'Ocultar notas');
  }
  // The page was edited and the note found its text again: store the new anchor, so the next
  // load matches exactly. Viewers who cannot write just keep healing in memory.
  function heal(note, a, c) {
    if (a.q === note.q && a.n === note.n && a.pre === note.pre && a.suf === note.suf) return;
    Object.assign(note, a);
    if (!String(note.id).startsWith('tmp')) Promise.resolve(store.update(note.id, a)).catch(() => {});
  }
  // One box per line, as tall as the line's plain text: math and code inside widen it but never
  // change its height (the CSS Highlight API painted each font's own box, so heights jumped).
  function lineBoxes(range) {
    const root = range.commonAncestorContainer, nodes = [];
    if (root.nodeType === 3) nodes.push(root);
    else for (let w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n; (n = w.nextNode());) if (range.intersectsNode(n)) nodes.push(n);
    const plain = [], other = [];
    for (const n of nodes) {
      const el = n.parentElement;
      if (!el || el.closest('.katex-mathml')) continue; // KaTeX's hidden MathML copy
      const r = document.createRange(); r.selectNodeContents(n);
      if (n === range.startContainer) r.setStart(n, range.startOffset);
      if (n === range.endContainer) r.setEnd(n, range.endOffset);
      for (const b of r.getClientRects()) if (b.width) (el.closest('.katex, code, kbd') ? other : plain).push(b);
    }
    const lines = [];
    for (const b of plain) {
      const L = lines.find((L) => b.top < L.b && b.bottom > L.t);
      if (L) Object.assign(L, { l: Math.min(L.l, b.left), r: Math.max(L.r, b.right), t: Math.min(L.t, b.top), b: Math.max(L.b, b.bottom) });
      else lines.push({ l: b.left, r: b.right, t: b.top, b: b.bottom });
    }
    for (const b of other.sort((x, y) => y.height - x.height)) { // math/code joins the line its middle sits on
      const m = (b.top + b.bottom) / 2, L = lines.find((L) => m >= L.t && m <= L.b);
      if (L) { L.l = Math.min(L.l, b.left); L.r = Math.max(L.r, b.right); } else lines.push({ l: b.left, r: b.right, t: b.top, b: b.bottom });
    }
    return lines;
  }
  // Text inside a closed <details> still reports its old boxes: treat it as off the page.
  const hiddenEl = (r) => { const n = r.startContainer, e = n.nodeType === 1 ? n : n.parentElement; return e && e.checkVisibility && !e.checkVisibility() ? e : null; };
  function paintHL() {
    hls.textContent = '';
    if (body.classList.contains('nt-hidden')) return;
    const br = body.getBoundingClientRect(), frag = document.createDocumentFragment();
    const draw = (x, cls) => {
      if (!x.range || x.note.b || hiddenEl(x.range)) return;
      for (const L of lineBoxes(x.range)) {
        const d = document.createElement('div'); d.className = cls;
        d.style.cssText = `left:${L.l - br.left}px;top:${L.t - br.top}px;width:${L.r - L.l}px;height:${L.b - L.t}px`;
        frag.append(d);
      }
    };
    for (const [id, c] of cards) if (!c.note.d || id === active) draw(c, id === active ? 'nt-n on' : 'nt-n');
    for (const m of marks.values()) draw(m, 'nt-m');
    hls.append(frag);
  }
  function setActive(id) {
    active = id;
    for (const [k, c] of cards) { c.el.classList.toggle('on', k === id); c.blk?.classList.toggle('on', k === id); }
    paintHL();
  }

  // Wide screens: cards sit in the right margin, stacked without overlap, next to their text.
  // Narrow screens: a badge at the right edge of the line; tapping it opens the card in an
  // empty gap inserted after the paragraph, so the card pushes text down instead of covering it.
  const blockOf = (r) => { let n = r.startContainer; while (n.parentNode && n.parentNode !== body) n = n.parentNode; return n.parentNode ? n : null; };
  function layout() {
    const br0 = body.getBoundingClientRect(), room = document.documentElement.clientWidth - br0.right;
    wide = room >= 240;
    body.classList.toggle('nt-gutter', !wide && cards.size > 0); // room for the badges beside the text
    const W = Math.min(320, room - 24);
    for (const c of cards.values()) { // pass 1: sizes and gaps, which move the text
      const show = wide || c.open || c.editing, blk = !wide && show && c.range && blockOf(c.range);
      c.el.style.display = show ? '' : 'none';
      c.badge.style.display = wide ? 'none' : '';
      c.badge.setAttribute('aria-expanded', !!(c.open || c.editing));
      if (blk) {
        c.el.style.left = blk.offsetLeft + 'px'; c.el.style.width = blk.offsetWidth + 'px';
        if (!c.gap) { c.gap = document.createElement('div'); c.gap.className = 'nt-gap'; }
        if (c.gapBlk !== blk || !c.gap.isConnected) { blk.after(c.gap); c.gapBlk = blk; }
        const h = c.el.offsetHeight + 20 + 'px';
        if (c.gap.style.height !== h) c.gap.style.height = h;
      } else {
        if (c.gap) { c.gap.remove(); c.gap = null; c.gapBlk = null; }
        c.el.style.width = (wide ? W : Math.min(340, br0.width - 16)) + 'px';
        c.el.style.left = (wide ? br0.width + 12 : br0.width - Math.min(340, br0.width - 16) - 8) + 'px';
      }
    }
    const br = body.getBoundingClientRect();
    const items = [...cards.values()].map((c) => {
      const h = c.range && hiddenEl(c.range), fold = h && h.closest('details:not([open])');
      const r = h ? fold && fold.querySelector('summary').getBoundingClientRect() : c.range && c.range.getClientRects()[0];
      return { c, y: r ? r.top - br.top : (c.note.y || 0) };
    }).sort((a, b) => a.y - b.y);
    // badge 12px past the text's right edge, but never past the window's edge
    const bx = Math.min(br.width - parseFloat(getComputedStyle(body).paddingRight) + 12, document.documentElement.clientWidth - br.left - 28);
    let floor = -Infinity;
    for (const { c, y } of items) { // pass 2: vertical positions
      c.badge.style.left = bx + 'px'; c.badge.style.top = (y - 1) + 'px';
      if (c.el.style.display === 'none') continue;
      const top = wide ? Math.max(y - 6, floor + 8) : c.gap ? c.gap.offsetTop + 8 : y + 26;
      c.el.style.top = top + 'px';
      if (wide) floor = top + c.el.offsetHeight;
    }
    paintHL();
  }
  new ResizeObserver(() => layout()).observe(body);
  addEventListener('resize', layout);
  document.addEventListener('toggle', layout, true); // a fold opening or closing moves text
  document.fonts && document.fonts.ready.then(layout);

  // Click: on a note's text or block -> bring its card forward; on a highlight -> bar to turn it
  // into a note or remove it; on any other block -> bar to annotate the block (touch has no hover).
  // A second click on the same note's text closes it again (on wide screens it just un-highlights).
  const openCard = (id) => {
    const c = cards.get(id);
    if (!c.editing && (wide ? active === id : c.open)) { c.open = false; setActive(null); layout(); return; }
    c.open = true; setActive(id); layout(); c.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  body.addEventListener('click', (e) => {
    if (ours(e.target) || !getSelection().isCollapsed) return;
    const p = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY)
      : document.caretPositionFromPoint && (() => { const cp = document.caretPositionFromPoint(e.clientX, e.clientY); if (!cp) return null; const r = document.createRange(); r.setStart(cp.offsetNode, cp.offset); return r; })();
    const inText = (x) => p && x.range && !x.note.b && x.range.isPointInRange(p.startContainer, p.startOffset);
    const pt = { left: e.clientX, right: e.clientX, top: e.clientY - 12, bottom: e.clientY + 12 };
    for (const [id, c] of cards) if (!c.note.d && inText(c)) return openCard(id);
    for (const [id, m] of marks) if (inText(m)) return showBar({ mode: 'mark', id }, pt);
    for (const [id, c] of cards) if (c.blk && c.blk.contains(e.target)) return openCard(id);
    for (const [id, m] of marks) if (m.blk && m.blk.contains(e.target)) return showBar({ mode: 'mark', id }, pt);
    if (active) setActive(null);
    const el = !e.target.closest('a, button, input, summary, label') && blockAt(e.target);
    if (el) showBar({ mode: 'blk', el }, el.getBoundingClientRect()); else hideBar();
  });

  // --- copy: formulas go to the clipboard as their LaTeX source ($..$ / $$..$$), like KaTeX's
  // copy-tex extension. KaTeX keeps the source in each formula's MathML <annotation>.
  document.addEventListener('copy', (e) => {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed || e.target.closest?.('textarea, input')) return;
    const t = texText(s.getRangeAt(0));
    if (t == null) return;
    e.clipboardData.setData('text/plain', t);
    e.preventDefault();
  });
  // Range -> its text with each formula as $..$ / $$..$$ (a half-covered one counts whole), or null
  // when it holds no formula.
  function texText(range) {
    const r = range.cloneRange();
    const kOf = (n) => { const el = n.nodeType === 3 ? n.parentElement : n; return el?.closest('.katex-display') || el?.closest('.katex'); };
    const a = kOf(r.startContainer), b = kOf(r.endContainer);
    if (a) r.setStartBefore(a);
    if (b) r.setEndAfter(b); // a half-selected formula copies whole
    const frag = r.cloneContents();
    const ks = [...frag.querySelectorAll('.katex')];
    if (!ks.length) return null;
    for (const k of ks) {
      const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
      if (tex == null) continue;
      const d = k.closest('.katex-display');
      (d || k).replaceWith(d ? '$$' + tex.trim() + '$$' : '$' + tex.trim() + '$');
    }
    return frag.textContent;
  }

  // --- the bar
  let ctx = null; // {mode: 'sel', range} | {mode: 'blk', el} | {mode: 'mark', id}
  // Priority: a note beats a highlight. Highlighting over a note is not offered; a note over a
  // highlight absorbs it.
  const notesIn = (span, el) => [...cards.values()].some((c) => !c.note.d && (el ? c.blk === el : !c.note.b && c.at && c.at[0] < span[1] && c.at[1] > span[0]));
  function showBar(next, r) {
    ctx = next;
    bar.className = 'nt-bar ' + next.mode;
    bMark.hidden = next.mode === 'mark' || !!next.overNote;
    bUnmark.hidden = next.mode !== 'mark';
    bar.hidden = false;
    const vw = document.documentElement.clientWidth, w = bar.offsetWidth, h = bar.offsetHeight;
    const left = next.mode === 'blk' ? r.right - w : r.right - w / 2;
    bar.style.left = Math.min(vw - w - 8, Math.max(8, left)) + 'px';
    // Above the selection or block, so it covers nothing the reader is looking at.
    bar.style.top = (r.top - h - 8 >= 8 ? r.top - h - 8 : Math.min(innerHeight - h - 8, next.mode === 'blk' ? Math.max(8, r.top + 6) : r.bottom + 10)) + 'px';
  }
  function hideBar() { bar.hidden = true; ctx = null; }

  // Bar goes above the selection's first line (at its right end), so it never covers selected text;
  // with no room above, it drops below the whole selection.
  const selRect = (r) => { const b = r.getBoundingClientRect(), f = [...r.getClientRects()].find((x) => x.width) || b; return { top: f.top, right: f.right, bottom: b.bottom }; };
  function onSel() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed || ours(s.anchorNode) || ours(s.focusNode)) { if (ctx?.mode === 'sel') hideBar(); return; }
    const range = s.getRangeAt(0).cloneRange(), span = spanOf(textIndex(), range);
    if (!span) return;
    showBar({ mode: 'sel', range, overNote: notesIn(span) }, selRect(range));
  }
  let selT = 0;
  document.addEventListener('selectionchange', () => { clearTimeout(selT); selT = setTimeout(onSel, 120); });
  addEventListener('scroll', () => { if (ctx?.mode === 'sel') showBar(ctx, selRect(ctx.range)); else if (ctx) hideBar(); }, { passive: true });
  // Mouse: resting on a block for a moment offers the bar at its corner.
  let hoverT = 0;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (ctx && ctx.mode !== 'blk') || e.buttons) return;
    clearTimeout(hoverT);
    if (bar.contains(e.target)) return;
    const el = blockAt(e.target);
    if (ctx && el === ctx.el) return;
    hoverT = setTimeout(() => {
      if (!getSelection().isCollapsed || (ctx && ctx.mode !== 'blk')) return;
      if (el) showBar({ mode: 'blk', el, overNote: notesIn(null, el) }, el.getBoundingClientRect()); else hideBar();
    }, el ? 350 : 250);
  }, { passive: true });
  bar.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the selection
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a, c = ctx;
    if (!a || !c) return;
    hideBar();
    act(a, c);
  });

  // Keyboard: while the bar is up, N = note, H = highlight, Esc = close it (and drop the selection).
  document.addEventListener('keydown', (e) => {
    if (!ctx || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('textarea, input, [contenteditable]')) return;
    if (e.key === 'Escape') { e.preventDefault(); if (ctx.mode === 'sel') getSelection().removeAllRanges(); hideBar(); return; }
    const k = e.key.toLowerCase(), a = k === 'n' ? 'note' : k === 'h' && !bMark.hidden ? 'mark' : null;
    if (!a) return;
    e.preventDefault(); const c = ctx; hideBar(); act(a, c);
  });

  function act(a, c) {
    if (c.mode === 'mark') {
      const m = marks.get(c.id);
      if (!m) return;
      if (a === 'unmark') return remove(c.id);
      m.note.h = 0; render(); // the highlight becomes a note (back to a highlight if left empty)
      const card = cards.get(c.id); card.fromMark = true; edit(card);
      return store.update(c.id, { h: 0 });
    }
    const ix = textIndex(), el = c.mode === 'blk' ? c.el : null;
    let span;
    if (el) { const r = document.createRange(); r.selectNodeContents(el); span = spanOf(ix, r); } else span = spanOf(ix, c.range);
    if (!span) return;
    getSelection().removeAllRanges();
    if (a === 'mark' && notesIn(span, el)) return;
    // Highlights overlapping the new note or highlight merge into it.
    const hits = [...marks].filter(([, m]) => (el ? m.blk === el : !m.note.b && m.at[0] < span[1] && m.at[1] > span[0]));
    for (const [id, m] of hits) {
      if (!el) span = [Math.min(span[0], m.at[0]), Math.max(span[1], m.at[1])];
      remove(id);
    }
    create(ix, span, { ...(a === 'mark' && { h: 1 }), ...(el && { b: 1 }) });
  }

  async function create(ix, span, extra) {
    const y = Math.round(rangeAt(ix, span).getBoundingClientRect().top - body.getBoundingClientRect().top);
    const rec = { ...anchorAt(ix.full, ...span), ...extra, y, text: '', t: Date.now() };
    const note = { id: 'tmp' + rec.t, ...rec };
    notes.push(note); render();
    if (!rec.h) edit(cards.get(note.id));
    const tmp = note.id, id = await store.add(rec);
    if (!id) return;
    if (!notes.includes(note)) { store.remove(id); return; } // deleted while the add was in flight
    note.id = id;
    const c = cards.get(tmp); // swap the temp id for the stored one
    if (c) { cards.delete(tmp); c.note = note; cards.set(id, c); store.update(id, { text: c.note.text || '', h: c.note.h || 0 }); }
    render(); local.save();
  }

  toggle.onclick = () => { body.classList.toggle('nt-hidden'); render(); };

  function remove(id) {
    notes = notes.filter((n) => n.id !== id);
    render();
    if (!String(id).startsWith('tmp')) store.remove(id);
  }

  // --- storage
  const KEY = 'notes:' + location.pathname + ':' + document.title;
  const local = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } },
    save() { if (store !== localStore) return; try { localStorage.setItem(KEY, JSON.stringify(notes.filter((n) => !String(n.id).startsWith('tmp') && (n.text || n.h)))); } catch (e) {} },
  };
  const localStore = {
    async add() { return 'l' + Date.now() + Math.random().toString(36).slice(2, 6); },
    async remove() { local.save(); },
    async update() { local.save(); },
  };
  store = localStore;
  notes = local.load(); render();

  if (window.claude && claude.use) {
    claude.use('db').then((db) => {
      if (!db) return;
      const col = db.collection('notes');
      store = {
        add: (rec) => col.add(rec).then((ref) => ref.id),
        remove: (id) => col.doc(id).delete(),
        update: (id, patch) => col.doc(id).update(patch),
      };
      col.onSnapshot((snap) => {
        const tmp = notes.filter((n) => String(n.id).startsWith('tmp'));
        notes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((n) => n.text || n.h || cards.get(n.id)?.editing).concat(tmp).sort((a, b) => a.t - b.t);
        render();
      });
    });
  }
})();
