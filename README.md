# agent-kit

My private skills and agent tools for Claude Code.

## Skills

| Skill | What it does |
|---|---|
| `explain-html` | Rich interactive HTML explanation, published as a Claude Artifact you can comment on with post-it notes (LaTeX supported). Two modes: **diff** (a PR, branch or change: background, intuition, code walkthrough, quiz) and **lesson** (a concept, topic or piece of code: background, intuition, details, quiz). |
| `explain-html-ink` | Same, plus a pen layer you can write on with a stylus (S Pen). Notes and strokes are saved in the artifact. Depends on `explain-html`. |
| `decisions-review` | Blind review of settled decisions against repo docs, books or references, by a fresh sub-agent that sees the decisions but not the reasoning. Run it after `/grill-me` or any decision session. |
| `mentat` | My default workflow for work that takes real thinking: locate the problem, settle decisions in a decisions file, plan steps by mental model, implement one reviewed step at a time, verify, fresh-session reviews. Leaves room for a guess of the solution before and after locating. |
| `house-style` | My patterns and anti-patterns for deliverables (slides, reports, write-ups): evidence, terms, writing, charts and layout. Project rules win over it. |

## Install

Link each skill into Claude Code's skills folder, so edits here are live:

```bash
for s in skills/*/; do ln -sfn "$PWD/$s" ~/.claude/skills/"$(basename "$s")"; done
```

`explain-html` needs its Node dependencies (syntax highlighting and math):

```bash
(cd skills/explain-html && npm install)
```
