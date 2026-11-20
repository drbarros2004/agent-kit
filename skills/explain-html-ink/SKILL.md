---
name: explain-html-ink
description: Like explain-html (post-it notes included), plus a pen layer the user can write on with a stylus (S Pen), with strokes saved in the artifact. Use when the user asks for an explanation they can write on, draw over, or annotate with a pen.
---

# Explain HTML with ink

1. Do everything `~/.claude/skills/explain-html/SKILL.md` says (read it first): same modes,
   sections, writing rules and `render.py` spec workflow, and the notes layer. Render with
   `python ~/.claude/skills/explain-html/render.py <spec.json>`, then
   `python ~/.claude/skills/explain-html/add_notes.py <rendered.html>`.
2. Add the pen layer to the rendered page:
   ```
   python ~/.claude/skills/explain-html-ink/add_ink.py <rendered.html>
   ```
3. Publish the page with the Artifact tool, passing `capabilities: {"db": {}}` and
   `icon: "note"`. Notes go to the `notes` collection and strokes to `ink`, one document
   each, so annotations survive reloads and show on every device. On a republish to the same
   URL, omit `capabilities` so the stored ones carry over; notes and strokes are kept.
4. Tell the user how notes work (step 4 of explain-html) and: the ✎ button, above the notes
   button, turns the pen on/off; with it on, the pen (or mouse)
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
the page theme. Older strokes may carry a hex `c` instead of `k`. Notes: see explain-html.

Known limit: strokes are tied to body coordinates. If the layout reflows (rotating the
tablet changes the column width, or expanding a collapsed block), they can drift off the
text they marked. Notes re-anchor to their text; strokes do not.
