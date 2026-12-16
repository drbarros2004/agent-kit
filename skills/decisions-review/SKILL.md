---
name: decisions-review
description: Blind review of settled decisions against sources (repo docs, books, references, research) by a fresh sub-agent that sees the decisions but not the reasoning behind them.
disable-model-invocation: true
---

Review a set of settled decisions against the sources they must agree with. The reviewer is a **cold reader**: a fresh sub-agent that gets the decisions and the sources, never the conversation that produced them. Your reasoning would anchor it toward agreement; keeping it cold is the point of this skill.

Any kind of decision fits: code, architecture, process, writing, a research plan.

## 1. Build the ledger

Write the **ledger**: every decision settled in this conversation (by the user directly, or through a grilling session), numbered, one line each, stating _what_ was decided.

- State the decision alone: no rationale, no trade-offs, no rejected alternatives, no record of who proposed it.
- Keep its content exact: names, paths, numbers, scope (`D3. The errata file lives at the repo root as PROPOSTA_ERRATAS.md.`).
- Include decisions the user accepted silently (a recommendation they let stand). Keep still-open questions off the ledger and list them for the user at the end of step 3.

Done when every settled decision in the conversation is on the ledger and no line carries a _why_ ("because", "since", "so that", or any equivalent).

### Load-bearing context

Some decisions only read correctly with a fact the sources lack or deliberately contradict: an erratum (the source is wrong here), a constraint from outside the sources, a term defined in this conversation. Attach that fact to its decision as **Context:**, stated neutrally as a fact, never as an argument for the decision. The test: would the reviewer misread the decision without it? If not, cut it.

## 2. Name the sources

List what the decisions are checked against, each with an exact handle: a repo path, a URL, or a book with chapter or section when known. Take the ones the user named, plus repo docs that clearly govern these decisions (spec, proposal, ADRs, `CONTEXT.md`). Say whether web research is allowed; it is only when the user said so.

Find sources yourself; ask the user only for the ones you cannot locate.

## 3. Show the prompt

Fill the template below, written in the user's language, and show the full prompt to the user, followed by any open questions you kept off the ledger. Wait for approval or edits, and apply edits verbatim. Skip the wait only when the user said to at invocation (for example `/decisions-review go`).

```
Check the decisions below against the listed sources. You did not take part in making them.

Decisions:
D1. <decision>
D2. <decision>
    Context: <load-bearing fact, only where step 1 kept one>

Sources:
- <path / URL / book, chapter>
Web research: <allowed | not allowed>

Give each decision one verdict:
- CONSISTENT: the sources support it.
- CONFLICT: a source says otherwise.
- UNCLEAR: the decision reads two ways; give both readings and which one each source favours.
- UNSUPPORTED: the sources say nothing either way.

Then list GAPS: anything the sources require or strongly imply that no decision covers.

For each CONFLICT, UNCLEAR and gap, cite the source (file and section or line, or book and chapter or section) and quote the passage. CONSISTENT and UNSUPPORTED need no citation. Mark claims about a source you could not open as (from memory). Report only; change no files. Answer in <the user's language>. Under 500 words.
```

## 4. Dispatch

Spawn a **fresh** sub-agent with the approved prompt and nothing else. Use a fresh agent, never a fork: a fork inherits this conversation, reasoning included. Use the model and effort the user named; otherwise the default.

## 5. Discuss

Bring the result back in the user's language. Lead with the findings that need attention (conflicts, then unclear, then gaps), each with its decision written out in full and the reviewer's citation; the user should never have to look up a number. Close with one line naming what the reviewer found consistent or unsupported.

Use the chat's markdown so each finding reads at a glance: the decision as a `>` blockquote, the verdict in bold, the source passage as its own blockquote under a linked citation (`file:line` or URL), then the reviewer's point in a sentence or two.

A link lets the user confirm what you wrote, at the source. The finding reads whole without opening it: state the point in the text, and give each finding one link to where it can be checked.

Then go through the findings with the user. For each, say whether it holds, with evidence, and keep the reviewer's claim and your view apart: the verdicts are the reviewer's and the decisions are the user's. Ask which decisions to reopen; for those, offer the `grilling` skill scoped to just them.

Done when the user has seen every finding and said what to reopen, or that nothing is.
