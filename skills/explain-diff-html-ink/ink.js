// Ink layer: draw over the page with a pen (S Pen, Apple Pencil) or mouse.
// Fingers keep scrolling. Strokes live in the artifact's db (shared, durable),
// or in localStorage when the page is opened outside claude.ai.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  // Strokes store a color slot (k), not a hex, so they follow the light/dark theme.
  // Each slot's light and dark shade are the CSS vars --ink0..3 defined below.
  const COLORS = [
    { light: '#d1242f', dark: '#ff7b72', w: 2.5, o: 1, label: 'Vermelho' },
    { light: '#1f5fd6', dark: '#79b8ff', w: 2.5, o: 1, label: 'Azul' },
    { light: '#1a7f37', dark: '#56d364', w: 2.5, o: 1, label: 'Verde' },
    { light: '#ffd60a', dark: '#c99a06', w: 16, o: 0.4, label: 'Marca-texto' },
  ];
  const inkColor = (s) => (s.k != null ? `var(--ink${s.k})` : s.c); // s.c: strokes saved before slots
  // Thickness multipliers for every tool, highlighter included.
  const SIZES = [{ m: 0.6, label: 'Fino' }, { m: 1, label: 'Médio' }, { m: 2, label: 'Grosso' }];
  const HOLD_MS = 500, HOLD_PX = 4, MIN_LINE_PX = 20; // hold-to-straighten
  let on = false, tool = 0, size = 1, erasing = false, lasso = false, visible = true;
  let sel = new Set();         // ids picked by the lasso
  let strokes = [];            // [{id, pts:[x,y,...], c, w, o}]
  let mine = [];               // ids this page drew, for undo
  let store = null;            // {add, remove} backend
  let live = null;             // stroke being drawn

  const body = document.body;
  if (getComputedStyle(body).position === 'static') body.style.position = 'relative';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;left:0;top:0;width:100%;pointer-events:none;z-index:50;overflow:visible';
  body.appendChild(svg);
  const sizeSvg = () => { svg.style.height = body.scrollHeight + 'px'; };
  new ResizeObserver(sizeSvg).observe(body);

  // Points are stored relative to <body>, so they follow the centered content column.
  const origin = () => { const r = body.getBoundingClientRect(); return [r.left, r.top]; };
  const pt = (e) => { const [ox, oy] = origin(); return [Math.round((e.clientX - ox) * 10) / 10, Math.round((e.clientY - oy) * 10) / 10]; };

  function pathD(p) {
    if (p.length < 4) return `M${p[0]} ${p[1]}l0.01 0`;
    let d = `M${p[0]} ${p[1]}`;
    for (let i = 2; i < p.length - 2; i += 2) {
      d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
    }
    return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
  }
  function makePath(s) {
    const el = document.createElementNS(NS, 'path');
    el.setAttribute('d', pathD(s.pts));
    el.setAttribute('fill', 'none');
    el.style.stroke = inkColor(s);
    el.setAttribute('stroke-width', s.w);
    el.setAttribute('stroke-opacity', s.o);
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('stroke-linejoin', 'round');
    return el;
  }
  // Reconcile by id: only new strokes get a <path>, only removed ones lose theirs.
  // A moved stroke keeps its id, so its first point tells that its path is stale.
  const els = new Map();
  function render() {
    const keep = new Set();
    for (const s of strokes) {
      keep.add(s.id);
      const at = s.pts[0] + ' ' + s.pts[1], old = els.get(s.id);
      if (old && old.dataset.at === at) continue;
      if (old) old.remove();
      const el = makePath(s); el.dataset.at = at; els.set(s.id, el); svg.appendChild(el);
    }
    for (const [id, el] of els) if (!keep.has(id)) { el.remove(); els.delete(id); }
    drawSel();
  }
  function bbox(p) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    return [x0, y0, x1, y1];
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  // Axis-aligned ellipse inscribed in a bounding box, as a closed polyline.
  function ellipse([x0, y0, x1, y1]) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, out = [];
    for (let i = 0; i <= 48; i++) { const a = (i / 48) * 2 * Math.PI; out.push(r1(cx + rx * Math.cos(a)), r1(cy + ry * Math.sin(a))); }
    return out;
  }
  function inPoly(x, y, P) {
    let c = false;
    for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
      const xi = P[i], yi = P[i + 1], xj = P[j], yj = P[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // --- lasso selection -----------------------------------------------------
  let selBox = null;
  const selected = () => strokes.filter((s) => sel.has(s.id));
  function selBounds() {
    const ss = selected(); if (!ss.length) return null;
    const b = bbox(ss.flatMap((s) => s.pts)), pad = 8;
    return [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
  }
  function drawSel() {
    if (selBox) { selBox.remove(); selBox = null; }
    const b = selBounds(); if (!b) return;
    selBox = document.createElementNS(NS, 'rect');
    selBox.setAttribute('x', b[0]); selBox.setAttribute('y', b[1]);
    selBox.setAttribute('width', b[2] - b[0]); selBox.setAttribute('height', b[3] - b[1]);
    selBox.setAttribute('fill', 'none'); selBox.setAttribute('stroke-dasharray', '5 4'); selBox.setAttribute('rx', 4);
    selBox.style.stroke = 'var(--fg,#222)';
    svg.appendChild(selBox);
  }
  const clearSel = () => { sel = new Set(); drawSel(); };
  function deleteSel() {
    const ids = sel; clearSel();
    strokes = strokes.filter((s) => !ids.has(s.id)); render();
    ids.forEach((id) => store.remove(id).catch(() => flash('Não apagou')));
  }
  document.addEventListener('keydown', (e) => {
    if (sel.size && (e.key === 'Delete' || e.key === 'Backspace') && !e.target.closest('input, textarea, [contenteditable]')) { e.preventDefault(); deleteSel(); }
  });

  // --- input ---------------------------------------------------------------
  const draws = (e) => on && visible && (e.pointerType === 'pen' || e.pointerType === 'mouse');
  // Browsers scroll on pen drags. Pointer events fire before the matching touch
  // events, so remember a pen is down and cancel its touches; fingers still scroll.
  let penDown = false;
  const isPen = (e) => e.pointerType === 'pen';
  // Controls are excluded so pen taps on them still become clicks.
  const CONTROLS = '.ink-bar, a, button, input, select, textarea, summary, label';
  document.addEventListener('pointerdown', (e) => { if (isPen(e) && on && visible && !e.target.closest(CONTROLS)) penDown = true; }, true);
  const penUp = (e) => { if (isPen(e)) penDown = false; };
  document.addEventListener('pointerup', penUp, true);
  document.addEventListener('pointercancel', penUp, true);
  const blockStylus = (e) => {
    if (on && visible && (penDown || [...e.changedTouches].some((t) => t.touchType === 'stylus'))) e.preventDefault();
  };
  document.addEventListener('touchstart', blockStylus, { passive: false });
  document.addEventListener('touchmove', blockStylus, { passive: false });
  // The S Pen side button can open a context menu; it means "erase" here.
  document.addEventListener('contextmenu', (e) => { if (penDown || (on && e.pointerType === 'pen')) e.preventDefault(); });
  // Pen barrel (side) button = buttons bit 2; dedicated eraser end = bit 32.
  const sideButton = (e) => (e.buttons & 34) !== 0 || e.button === 2 || e.button === 5;

  document.addEventListener('pointerdown', (e) => {
    if (!draws(e) || e.target.closest(CONTROLS)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    // S Pen side button (or the eraser tool) erases.
    if (erasing || (isPen(e) && sideButton(e))) { live = { erase: true }; eraseAt(pt(e)); return; }
    if (lasso) {
      const p = pt(e), b = selBounds();
      // Inside the current selection: drag it. Elsewhere: draw a new lasso.
      if (b && p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]) { live = { move: true, from: p, d: [0, 0] }; return; }
      clearSel();
      live = { lasso: true, pts: p, el: document.createElementNS(NS, 'path') };
      live.el.setAttribute('fill', 'none'); live.el.setAttribute('stroke-dasharray', '4 4'); live.el.style.stroke = 'var(--fg,#222)';
      svg.appendChild(live.el);
      return;
    }
    const t = COLORS[tool];
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    const w = t.w * SIZES[size].m * (t.o < 1 ? 1 : 0.6 + pressure * 0.8);
    live = { pts: pt(e), k: tool, w: Math.round(w * 10) / 10, o: t.o, pid: e.pointerId };
    live.anchor = live.pts.slice();
    live.el = makePath(live);
    svg.appendChild(live.el);
  });
  document.addEventListener('pointermove', (e) => {
    if (!live) return;
    if (live.erase) { if (e.buttons) eraseAt(pt(e)); return; }
    if (live.move) {
      const [x, y] = pt(e); live.d = [x - live.from[0], y - live.from[1]];
      const tr = `translate(${live.d[0]} ${live.d[1]})`;
      for (const id of sel) els.get(id)?.setAttribute('transform', tr);
      selBox?.setAttribute('transform', tr);
      return;
    }
    if (live.lasso) { live.pts.push(...pt(e)); live.el.setAttribute('d', 'M' + live.pts.join(' ') + 'Z'); return; }
    if (live.fixed) return; // already snapped to an ellipse
    if (e.pointerId !== live.pid) return;
    // Side button pressed mid-stroke: drop the stroke and erase instead.
    if (isPen(e) && sideButton(e)) { live.el.remove(); live = { erase: true }; eraseAt(pt(e)); return; }
    const [x, y] = pt(e);
    if (live.straight) {
      // Already a straight line: the end follows the pen until it lifts.
      live.pts = [live.pts[0], live.pts[1], x, y];
    } else {
      const co = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const ev of co.length ? co : [e]) {
        const [cx, cy] = pt(ev), p = live.pts;
        if (Math.hypot(cx - p[p.length - 2], cy - p[p.length - 1]) < 1.5) continue;
        p.push(cx, cy);
      }
      // Holding the pen still at the end of a stroke turns it into a straight line,
      // or into an ellipse when the stroke ends near where it started.
      if (Math.hypot(x - live.anchor[0], y - live.anchor[1]) > HOLD_PX) {
        live.anchor = [x, y];
        clearTimeout(live.hold);
        const s = live;
        s.hold = setTimeout(() => {
          if (live !== s) return;
          const p = s.pts, [x0, y0] = p, [x1, y1] = s.anchor, b = bbox(p);
          const span = Math.max(b[2] - b[0], b[3] - b[1]), gap = Math.hypot(x1 - x0, y1 - y0);
          if (span >= MIN_LINE_PX && gap < Math.max(12, span * 0.25)) {
            s.fixed = true;
            s.pts = ellipse(b);
          } else if (gap >= MIN_LINE_PX) {
            s.straight = true;
            s.pts = [x0, y0, x1, y1];
          } else return;
          s.el.setAttribute('d', pathD(s.pts));
        }, HOLD_MS);
      }
    }
    live.el.setAttribute('d', pathD(live.pts));
  });
  const end = () => {
    if (!live) return;
    const s = live; live = null;
    clearTimeout(s.hold);
    if (s.erase) return;
    if (s.lasso) {
      s.el.remove();
      // A stroke is picked when most of its points fall inside the lasso.
      sel = new Set(strokes.filter((t) => {
        if (String(t.id).startsWith('tmp')) return false;
        let n = 0; for (let i = 0; i < t.pts.length; i += 2) if (inPoly(t.pts[i], t.pts[i + 1], s.pts)) n++;
        return n * 4 >= t.pts.length; // n >= half the points
      }).map((t) => t.id));
      drawSel();
      return;
    }
    if (s.move) {
      const [dx, dy] = s.d;
      for (const t of selected()) {
        els.get(t.id)?.removeAttribute('transform');
        if (!dx && !dy) continue;
        t.pts = t.pts.map((v, i) => r1(v + (i % 2 ? dy : dx)));
        delete t.bb;
        store.update(t.id, t.pts).catch(() => flash('Não salvou a mudança'));
      }
      render();
      return;
    }
    s.el.remove();
    const rec = { pts: s.pts, k: s.k, w: s.w, o: s.o, t: Date.now() };
    const tmp = { id: 'tmp' + Math.random(), ...rec };
    strokes.push(tmp); render();
    store.add(rec).then((id) => { mine.push(id); }).catch(() => { flash('Não salvou esse traço'); strokes = strokes.filter((x) => x !== tmp); render(); });
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);

  function eraseAt([x, y]) {
    const r = 10;
    // Distance to each segment, so long straight lines (2 points) erase along their length.
    const segDist = (ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const u = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      return Math.hypot(ax + u * dx - x, ay + u * dy - y);
    };
    const hit = strokes.filter((s) => {
      const p = s.pts, pad = r + s.w / 2;
      // Bounding box, computed once per stroke object, rules out far strokes cheaply.
      if (!s.bb) s.bb = bbox(p);
      if (x < s.bb[0] - pad || x > s.bb[2] + pad || y < s.bb[1] - pad || y > s.bb[3] + pad) return false;
      if (p.length === 2) return Math.hypot(p[0] - x, p[1] - y) < r + s.w / 2;
      for (let i = 0; i + 3 < p.length; i += 2) if (segDist(p[i], p[i + 1], p[i + 2], p[i + 3]) < r + s.w / 2) return true;
      return false;
    });
    if (!hit.length) return;
    strokes = strokes.filter((s) => !hit.includes(s)); render();
    hit.forEach((s) => store.remove(s.id).catch(() => flash('Não apagou')));
  }

  // --- toolbar -------------------------------------------------------------
  const css = document.createElement('style');
  const vars = (mode) => COLORS.map((t, i) => `--ink${i}:${t[mode]}`).join(';');
  // Same theme selectors as the page: OS setting, overridden by data-theme.
  css.textContent = `
:root{${vars('light')}}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${vars('dark')}}}
:root[data-theme="dark"]{${vars('dark')}}
.ink-ui{position:fixed;left:12px;bottom:12px;z-index:100}
.ink-bar{display:flex;gap:2px;align-items:center;padding:3px;border-radius:999px;
 background:var(--surface,#fff);border:1px solid var(--border,#ccc);box-shadow:0 4px 16px rgba(0,0,0,.15);font:14px system-ui,sans-serif}
.ink-bar button{all:unset;cursor:pointer;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:var(--fg,#222);font-size:15px}
.ink-bar button[aria-pressed=true]{background:var(--border,#ddd)}
.ink-bar button:focus-visible{outline:2px solid var(--accent,#36f)}
.ink-bar button.armed{background:#d1242f;color:#fff}
.ink-bar .sw{width:14px;height:14px;border-radius:50%}
.ink-bar.off>:not(.ink-main){display:none}
.ink-msg{position:absolute;left:0;bottom:calc(100% + 8px);white-space:nowrap;padding:6px 10px;border-radius:8px;background:var(--fg,#222);color:var(--bg,#fff);font:13px system-ui;display:none}
@media print{.ink-ui{display:none}}`;
  document.head.appendChild(css);
  const ui = document.createElement('div');
  ui.className = 'ink-ui';
  const bar = document.createElement('div');
  bar.className = 'ink-bar';
  const msg = document.createElement('div');
  msg.className = 'ink-msg';
  let msgT;
  function flash(t) { msg.textContent = t; msg.style.display = 'block'; clearTimeout(msgT); msgT = setTimeout(() => { msg.style.display = 'none'; }, 2500); }
  const btn = (html, label, fn, cls) => {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; b.title = label; b.setAttribute('aria-label', label);
    if (cls) b.className = cls; b.onclick = fn; bar.appendChild(b); return b;
  };
  const main = btn('✎', 'Caneta ligada/desligada', () => { on = !on; sync(); }, 'ink-main');
  const swatches = COLORS.map((t, i) => btn(`<span class="sw" style="background:var(--ink${i});opacity:${t.o < 1 ? 0.7 : 1}"></span>`, t.label, () => { tool = i; erasing = lasso = false; sync(); }));
  const sizeBtns = SIZES.map((s, i) => btn(`<span class="sw" style="width:${4 + i * 4}px;height:${4 + i * 4}px;background:var(--fg,#222)"></span>`, s.label, () => { size = i; erasing = lasso = false; sync(); }));
  // With a lasso selection, ⌫ deletes it; otherwise it toggles the eraser.
  const eraser = btn('⌫', 'Borracha / apagar seleção (ou segure o botão da S Pen)', () => {
    if (sel.size) return deleteSel();
    erasing = !erasing; lasso = false; sync();
  });
  const lassoBtn = btn('⬚', 'Laço: circule traços e arraste para mover', () => { lasso = !lasso; erasing = false; sync(); });
  btn('↶', 'Desfazer', () => {
    const id = mine.pop(); if (!id) return;
    strokes = strokes.filter((s) => s.id !== id); render(); store.remove(id).catch(() => flash('Não desfez'));
  });
  const eye = btn('👁', 'Mostrar/ocultar anotações', () => { visible = !visible; svg.style.display = visible ? '' : 'none'; sync(); });
  // Erase everything (for strokes that drifted after a reflow). The first tap arms the
  // button (it turns red); a second tap within 3 s erases. No dialog.
  let armed = null;
  const disarm = () => { clearTimeout(armed); armed = null; wipe.classList.remove('armed'); };
  const wipe = btn('🗑', 'Apagar tudo (toque duas vezes)', () => {
    if (!armed) {
      armed = setTimeout(disarm, 3000);
      wipe.classList.add('armed');
      flash('Toque de novo para apagar tudo');
      return;
    }
    disarm();
    // Strokes still being saved (tmp ids) have no stored copy to remove yet.
    const gone = strokes.filter((s) => !String(s.id).startsWith('tmp'));
    strokes = strokes.filter((s) => String(s.id).startsWith('tmp'));
    mine = [];
    render();
    gone.forEach((s) => store.remove(s.id).catch(() => flash('Não apagou tudo')));
    flash('Anotações apagadas');
  });
  function sync() {
    bar.classList.toggle('off', !on);
    main.setAttribute('aria-pressed', on);
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', !erasing && !lasso && tool === i));
    sizeBtns.forEach((b, i) => b.setAttribute('aria-pressed', size === i));
    eraser.setAttribute('aria-pressed', erasing);
    lassoBtn.setAttribute('aria-pressed', lasso);
    if (!(on && lasso)) clearSel();
    eye.setAttribute('aria-pressed', !visible);
  }
  ui.append(msg, bar);
  document.body.append(ui);
  sync();

  // --- storage -------------------------------------------------------------
  const KEY = 'ink:' + location.pathname + ':' + document.title;
  const local = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } },
    save() { try { localStorage.setItem(KEY, JSON.stringify(strokes.filter((s) => !String(s.id).startsWith('tmp')).map(({ bb, ...s }) => s))); } catch (e) {} },
  };
  store = { // local until the db answers
    async add(rec) { const id = 'l' + Date.now() + Math.random().toString(36).slice(2, 6); const t = strokes.find((s) => s.pts === rec.pts); if (t) t.id = id; local.save(); return id; },
    async remove() { local.save(); },
    async update() { local.save(); },
  };
  strokes = local.load(); render();

  if (window.claude && claude.use) {
    claude.use('db').then((db) => {
      if (!db) return;
      const col = db.collection('ink');
      const timer = setTimeout(() => flash('Anotações salvas ainda não carregaram'), 10000);
      col.onSnapshot((snap) => {
        if (!snap.metadata.fromCache) clearTimeout(timer);
        strokes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.t - b.t);
        render();
      }, () => { clearTimeout(timer); flash('Não deu para carregar as anotações'); });
      store = {
        add: (rec) => col.add(rec).then((ref) => ref.id),
        remove: (id) => col.doc(id).delete(),
        update: (id, pts) => col.doc(id).update({ pts }),
      };
    });
  }
})();
