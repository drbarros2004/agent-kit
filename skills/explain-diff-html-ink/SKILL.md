---
name: explain-diff-html-ink
description: Like explain-diff-html, but publishes the explanation as a Claude Artifact the user can write on with a pen (S Pen / stylus), with annotations saved in the artifact. Use when the user asks for an explain-diff they can annotate, write on, or draw over.
---

# Explain Diff with ink

1. Do everything `~/.claude/skills/explain-diff-html/SKILL.md` says (read it first): same
   sections, same writing style, same `render.py` spec workflow. Render with
   `python ~/.claude/skills/explain-diff-html/render.py <spec.json>`.
2. Add the pen layer to the rendered page:
   ```
   python ~/.claude/skills/explain-diff-html-ink/add_ink.py <rendered.html>
   ```
3. Publish the page with the Artifact tool, passing `capabilities: {"db": {}}` and
   `icon: "code"`. The ink layer stores one document per stroke in the `ink` collection, so
   annotations survive reloads and show on every device. On a republish to the same URL,
   omit `capabilities` so the stored ones carry over; the strokes are kept.
4. Tell the user: the ✎ button turns the pen on/off; with it on, the pen (or mouse)
   draws and fingers still scroll; holding the pen still for half a second at the end of a
   stroke turns it into a straight line, or into an ellipse when the stroke ends near where
   it started (for circling a term); the toolbar sits bottom-left (out of the right margin)
   and does not follow pinch zoom (tried with visualViewport; it did not work in claude.ai);
   it has colors, highlighter,
   three thicknesses, eraser, lasso (⬚: circle strokes, then drag inside the dashed box to
   move them, or tap ⌫ / press Delete to delete them), undo, hide, and erase-all
   (🗑: tap twice within 3 s; the first tap turns it red).

To read the user's annotations later, use `ArtifactData` `list` on collection `ink`. Each
doc is `{pts: [x, y, ...], k: color slot 0-3, w: width, o: opacity, t: timestamp}`, with
points in CSS pixels relative to the page body's top-left corner. Slots are red, blue, green
and highlighter; each has a light and a dark shade (`COLORS` in `ink.js`), so strokes follow
the page theme. Older strokes may carry a hex `c` instead of `k`.

Known limit: strokes are tied to body coordinates. If the layout reflows (rotating the
tablet changes the column width, or expanding a collapsed block), they can drift off the
text they marked.
