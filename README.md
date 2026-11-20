# agent-kit

My private skills and agent tools for Claude Code.

## Skills

| Skill | What it does |
|---|---|
| `explain-diff-html` | Rich HTML explanation of a code change: background, intuition, code walkthrough, quiz. |
| `explain-diff-html-ink` | Same explanation, published as a Claude Artifact you can write on with a pen (S Pen / stylus). Annotations are saved in the artifact. Depends on `explain-diff-html`. |
| `explain-diff-html-notes` | Same explanation, published as a Claude Artifact you can comment on with post-it notes (LaTeX supported). Notes are saved in the artifact. Depends on `explain-diff-html`. |
| `decisions-review` | Blind review of settled decisions against repo docs, books or references, by a fresh sub-agent that sees the decisions but not the reasoning. Run it after `/grill-me` or any decision session. |

## Install

Link each skill into Claude Code's skills folder, so edits here are live:

```bash
for s in skills/*/; do ln -sfn "$PWD/$s" ~/.claude/skills/"$(basename "$s")"; done
```

`explain-diff-html` needs its Node dependencies (syntax highlighting and math):

```bash
(cd skills/explain-diff-html && npm install)
```
