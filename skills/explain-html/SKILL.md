---
name: explain-html
description: Use when the user asks for a rich explanation of a code change, diff, branch, or PR, or of a concept, topic, module, or piece of code (a lesson). Produces an interactive HTML page published as a Claude Artifact the user can comment on with post-it notes (with LaTeX), saved in the artifact.
---

# Explain HTML

Please make me a rich, interactive explanation of the specified subject, published as an
artifact I can annotate with notes.

## Modes

Pick the mode from what the user points at; no keyword is needed.

- **diff**: a PR, branch, commit, diff, or "this change".
- **lesson**: a concept, topic, module, file, or piece of code to understand as it is.

When it is ambiguous (say, a file that the current branch also modifies), take **lesson**
and say so in the first line of your reply. The user overrides by saying "the diff" or "the
change".

### diff sections

- Background: Explain the existing system relevant to this change. (You should broadly explore surrounding code for this.) We don't know how much the reader already knows, so include a deep background for beginners (note that it can be skipped if the reader is already familiar), and then a more narrow background directly relevant to the change.
- Intuition: Explain the core intuition for the code change. The focus here is to explain the essence, not the full details. Use concrete examples with toy data. Use figures and diagrams liberally.
- Code: Do a high-level walkthrough of the changes to the code. Group/order the changes in an understandable way.
- Quiz: Come up with five questions that test the reader's knowledge of this PR. This should be medium difficulty, difficult enough that you actually need to understand the substance of the PR to answer them, but not gotchas. The goal is to help the reader make sure that they've actually understood. These should be presented as interactive multiple-choice questions, and when the user clicks, it tells them whether they were correct and gives feedback.

### lesson sections

- Background: The prerequisites, in the same two layers as in diff: a deep background for
  beginners (folded, skippable) and then the narrow background the subject builds on.
- Intuition: The core ideas, each entering through the question it answers. Concrete
  examples with toy data before any formula. Use figures and diagrams liberally.
- Details: The formal version (definitions, derivations, the general rule) and, when the
  subject is code or code helps, a walkthrough of the code. Either or both, as the subject
  needs.
- Quiz: Five questions, same bar as in diff: you need the substance to answer them.

When the goal is practice and not only understanding, add short exercises inside the
sections (a question with an answer the reader can reveal or check), right after the idea
they practice.

A project may define its own section structure (in its CLAUDE.md, AGENTS.md or notes); that
wins over these.

## Writing

- Please write with the clarity and flow of Martin Kleppmann, making it engaging and
  written in classic style. Transitions between sections should be smooth.
- A new subject enters through the question it answers: what the method so far cannot do,
  or the natural next question. Never through "the docs say" or "the code does".
- Explain in layers: what it does plus a numeric example, then the naive version, then the
  shortcuts, saying when something is a shortcut and not a different formulation.
- After a table or a calculation with a new step, show where each number comes from, step
  by step (substitute the parameter, substitute the data, compute), and end with the
  intuition.
- A new example gets a linking sentence to what came before and its full statement. Never
  just "the example from section X" without repeating it.
- A long formula goes on its own line (`$$...$$`, `aligned` for several), not mid-sentence.
- Annotate a formula with `\underbrace` / `\overbrace`, not with box-and-arrow diagrams.
  Flow boxes are for concepts and systems, not formulas.
- No punchy openers or closers ("This is the pattern that has a name."): the definition
  goes straight in.
- Quiz options (final quiz and inline exercises) must not give the answer away:
  1. All options have the same shape: same sentence structure, length and level of detail.
     If the right one needs a caveat, the wrong ones get a caveat of the same size.
  2. Each wrong option is a real, specific mistake, plausible to someone who half knows the
     subject, and its feedback names the mistake.
  3. Where possible, numeric options come from plausible wrong calculations.
  4. The question can be answered before reading the options.
  5. Three options are enough. No gotchas, no "all/none of the above".
- An interactive playground never gives away the answer of a nearby exercise: it goes after
  the exercise, or starts from different values.

## Format

- **Use `render.py` (in this skill's own directory, alongside this SKILL.md) instead of hand-writing HTML.**
  Repeated invocations of this skill tend to regenerate near-identical CSS/JS boilerplate
  every time, which wastes tokens and drifts in quality — factor that out once. Write a small
  JSON content spec (title, subtitle, slug, sections with raw HTML bodies, quiz questions with
  correct/incorrect options) and run:
  ```
  python render.py <spec.json>
  ```
  This handles all CSS, JavaScript, page scaffolding, table of contents, quiz-option
  randomization, and the date-prefixed global filename automatically — only write the
  content spec, not the full HTML page. Run `python render.py --help` for the exact JSON
  schema if you haven't used it recently.
- For math, set `"math": true` in the spec; then write `$$...$$` for display and
  `\(...\)` for inline LaTeX. KaTeX renders it at **build time** and its fonts are
  inlined, so the page needs no network and no client-side JS — it renders the same in
  a browser or an IDE preview pane. Needs a one-off `npm install katex` in the skill
  directory; without it the renderer warns and math stays as source. Reserve LaTeX for
  actual notation: plain arithmetic in prose (`50 &times; 60 = 3000`) reads better as
  ordinary text and never shifts font mid-sentence.
- For images, just use `<img src="path/to/local.png">` — the renderer base64-inlines
  local files so the page stays self-contained.
- Because LaTeX and JSON escaping fight each other, generate the spec from a small
  Python script using raw triple-quoted strings rather than hand-writing the JSON.
- Set the spec's top-level `"language"` to the language of the code being explained
  (e.g. `"julia"`). The renderer syntax-highlights every `<pre>` block at **build time**
  with highlight.js (one-off `npm install highlight.js` in the skill directory), so the
  page stays self-contained. Override per block with `<pre class="language-python">`, use
  `<pre class="language-text">` for logs or plain output, and `<pre class="diff">` for
  before/after snippets whose lines start with `+`/`-`. Write the code as plain escaped
  text: a `<pre>` with markup inside is left exactly as written. Long lines scroll
  sideways instead of wrapping. Text is set in Source Serif 4 (optical sizes) and code in
  JetBrains Mono with ligatures, both inlined at build time (one-off `npm install
  @fontsource-variable/source-serif-4 @fontsource-variable/jetbrains-mono` in the skill
  directory; without them the page falls back to Georgia and the system monospace).
- Set the spec's `"lang"` (e.g. `"pt"`) when the page is not in English: it sets
  `<html lang>` and the table-of-contents and quiz labels.
- The page has a light and a dark theme (it follows the OS, with a switch in the corner).
  In hand-written SVG and diagrams, take colors from the CSS tokens (`var(--fg)`,
  `var(--muted)`, `var(--accent)`, `var(--border)`, `var(--surface)`) instead of literal
  hex values, so they read in both themes.
- Section `html` fields in the spec are raw HTML you write directly — use `<pre>` for
  code blocks, `.diagram`/
  `.flow`/`.box`/`.box.fail` divs for flow diagrams, `.callout` for key definitions/
  edge cases, and plain `<table>` for comparison tables. See the renderer's docstring
  for the exact class names available.
- Interactive blocks, in the spirit of marimo's UI elements (exact markup in the
  renderer's docstring): `.controls` sliders whose values feed `data-expr` readouts and
  `\live{expr}` numbers inside formulas; `svg.plot` curves that redraw with the sliders
  (beside them in a `.playground`); `.stats` cards for before/after numbers;
  `.callout.info|warn|danger|success`; `<details class="fold">` to fold the beginner
  background; `.tabs` for before/after code. Use a slider when the reader learns something
  by moving a parameter of the toy example in Intuition, not as decoration.
- Some tips on diagrams. Ideally, pick a small number of diagram families that can be
  reused throughout the explanation to explain various cases. Some useful kinds:
  - A very simplified version of the UI the user sees in the app, to explain UI changes.
  - A system diagram showing data flow or communication between components, with
    example data included.
- Don't use ASCII diagrams — use the renderer's HTML diagram classes instead.

## Notes and publishing

1. Render with `python render.py <spec.json>` (this skill's directory).
2. Add the notes layer (it also inlines KaTeX, so notes render LaTeX offline):
   ```
   python add_notes.py <rendered.html>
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
b: 1 when it marks a whole block (q is then the block's text), re: Claude's answer (raw, same LaTeX
as the note), d: 1 when the note is closed}`.

### Answering notes in the page

A note with `text`, no `re` and no `d` has not been answered. When the user asks for the answer in the
page, write it to that note's `re` field with a merging update, and change no other field. The
page shows it under the note, labelled "Claude", without a reload. It is plain text with line breaks and
LaTeX (no Markdown), in a card about 300px wide, so keep it to a few short sentences and leave
the long version for the chat. To follow up, the user edits their own note; rewrite `re` then.

The ✓ on a card closes the note: it stays in the margin, dimmed, and its text is no longer marked
(only while the pointer is on the card). ✓ again reopens it. The user decides when a note is
closed; set `d` yourself only when they ask.

### When the explanation changes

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
