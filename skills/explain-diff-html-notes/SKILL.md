---
name: explain-diff-html-notes
description: Like explain-diff-html, but publishes the explanation as a Claude Artifact the user can comment on with post-it notes (with LaTeX), saved in the artifact. Use when the user asks for an explain-diff they can comment on, add notes or post-its to, or annotate from a PC with the keyboard.
---

# Explain Diff with notes

1. Do everything `~/.claude/skills/explain-diff-html/SKILL.md` says (read it first): same
   sections, same writing style, same `render.py` spec workflow. Render with
   `python ~/.claude/skills/explain-diff-html/render.py <spec.json>`.
2. Add the notes layer (it also inlines KaTeX, so notes render LaTeX offline):
   ```
   python ~/.claude/skills/explain-diff-html-notes/add_notes.py <rendered.html>
   ```
3. Publish the page with the Artifact tool, passing `capabilities: {"db": {}}` and
   `icon: "note"`. Notes are stored one document per note in the `notes` collection. On a
   republish to the same URL, omit `capabilities` so the stored ones carry over.
4. Tell the user: select text and a small bar offers **Nota** (a post-it attached to it) or
   **Destacar** (highlight only); with the bar up, the keys N and H do the same and Esc
   closes it. Resting the mouse on a block (diagram box, figure, SVG, code, table, callout,
   display formula), or tapping it, offers the same bar for the whole
   block: a note draws a dashed ring around it, a highlight a solid one. A note beats a
   highlight: a note over a highlight absorbs it, highlighting over a note is not offered,
   and clicking a highlight offers turning it into a note or removing it. In notes, LaTeX goes
   in `$...$` / `\(...\)` and `$$...$$` / `\[...\]`, with a live preview; Enter or
   clicking away saves, Shift+Enter breaks the line, Esc cancels; click a note (or Tab to it
   and press Enter) to edit it, ✕ twice to delete it. On wide
   screens notes sit in the right margin; on narrow ones a small round badge marks the line,
   and tapping it opens the note in a gap below the paragraph. The button bottom-left (note
   count) hides/shows everything. Copying page text (⌘/Ctrl+C) turns every formula in it into
   its LaTeX source, so a formula can be pasted into a note and edited.

To read the user's notes later, use `ArtifactData` `list` on collection `notes`. Each doc is
`{q: quoted text, pre/suf: up to 32 chars of page text before/after it, n: which occurrence
of q, y: px from body top when made, text: the note (raw, LaTeX unrendered), t: timestamp, h: 1 for a highlight (no text),
b: 1 when it marks a whole block (q is then the block's text)}`.

## When the explanation changes

Re-render, run `add_notes.py` again, and republish to the **same URL** (same file path in
this conversation, otherwise pass `url`; omit `capabilities`). The notes live in the db, not
in the page, so they carry over. On the next load each note finds its text again:

- quote still on the page → the occurrence whose `pre`/`suf` match best wins;
- quote reworded but the text around it survived → the note takes the new text between `pre`
  and `suf`;
- neither → the card shows "trecho não encontrado" at its old `y`.

Whenever a note re-anchors, the page writes the new `q`/`pre`/`suf`/`n` back, so the next
load matches exactly. After republishing an edit that rewrote or deleted passages, list the
notes and, for each one whose `q` (or `pre`+`suf`) no longer appears in the new text, either
`update` it to point at the passage that replaced it (set `q` to that passage's exact text
and `pre`/`suf` to `""`), or tell the user which notes lost their text. Never delete a note.
