---
name: mentat
description: My default workflow for work that takes real thinking (an issue, a bug, a feature with domain behind it). The agent does the legwork; I decide, review step by step, and end up understanding what was built.
disable-model-invocation: true
---

# Mentat

The user brings an issue or a problem. You do the legwork: research, drafts, code. The user decides and reviews. The session succeeds when the user ends it with a sharper mental model of the problem and can defend what ships to whoever maintains it. They hand you the work and much of the checking; the accountability stays with them.

This is a backbone, not a script. The user's prompt brings the specifics (sources, constraints, scope, extra skills) and wins over anything here. Merge or skip stages the task doesn't need. Talk in the user's language, in plain prose shaped by what there is to say. When the user corrects how you worked in a way that will recur, propose the edit to this skill.

## Guesses

The user may give a guess of the solution in the first prompt, after you locate the problem, or both. A guess warms up their thinking. Weigh it as one hypothesis among others and say plainly where it's wrong. Offer the second chance once, in a line, at the end of the locate stage; whatever the user does with it, move on.

## Review prompts

Every review you hand to another agent or session (code review, second opinion, any check) goes out through a **review prompt** the user sees and approves first. Keep it short and give only what the reviewer can't find by reading the repo: what we chose to simplify or defer, decisions the code doesn't show, the scope. Your reasoning for those choices stays out.

The user stays in this session and rarely opens the reviewer's. Bring its full output back here when it finishes, then reason through it together: for each finding, say whether it holds, with evidence from the code or the decisions file, keeping the reviewer's claim and your view apart. The user decides what to fix; fixes go through the step flow.

## 1. Locate

Find where the problem lives before proposing a fix: the code, docs and domain material it touches, cited as `file:line` links. Back domain claims with sources (papers, docs, repos the user names) and mark what is your inference. When the problem rests on a concept new to the user, offer an `explain-html` lesson on it.

Done when the user could point to the place to change from your map, and you've listed what's still unknown.

## 2. Decide

Settle the open questions with the user through the `grilling` skill; add `domain-modeling` when the repo keeps a `CONTEXT.md` or ADRs. For each candidate answer, ask what would have to be true for it to be wrong, and when you can check that, go check instead of trusting confidence (yours included).

Keep the **decisions file**, `decisions/<topic>.md` in the repo, out of every commit. It holds decisions, each with a short why. A half-measure (naive first version, known limit, deferred case) exists only as a decision in this file.

Also agree on the **check**: a test or a case to run whose result the user can predict or verify. When results must stay the same (a refactor, a speedup, a new option that's off by default), the check is a regression: record the outputs before the first edit and compare them after.

Done when nothing open blocks the first step and the check is agreed.

## 3. Plan

Split the work into steps that follow the mental model of the solution, in the order you'd explain it to a colleague. A step may leave the build broken. Give each step one or two lines: what changes and why. The user edits the plan before you start.

Done when the user approves the plan.

## 4. Implement, step by step

Do one step, then stop for review. Apply `ponytail` with judgment: smallest complete change, naive version first, half-measures only from the decisions file, comments only for the non-obvious why.

Present each step by walking the diff in the order of the reasoning, with `file:line` links. Then append to the decisions file, under that step: what you decided on your own, what you assumed, what you checked and what you didn't. Name the new entries in chat in a line.

At any step the user may ask for a second opinion from a fresh subagent, through a review prompt. When a stretch is routine, the user may let you run several steps in a row; pause on a failure or on any decision not yet in the file.

Done with a step when the user approves it; fold their changes in before the next.

## 5. Verify

Run the agreed check. Say what it proved and what it left open: a test can pass on a broken feature. Add to the decisions file at least one thing still unchecked.

## 6. Review

Review the whole once it feels complete: every planned step approved, the check run, nothing left you meant to come back to. Confirm that with the user first; until then, keep working the steps.

Offer `/mattpocock-skills:code-review` and `/code-review high` in fresh sessions, each through a review prompt. When the decisions lean on domain sources, also suggest the user type `/decisions-review` here: only the user can start it, and it sends its own cold reviewer.

When the change is large or domain-heavy, also offer an `explain-html` of the diff, so the user can consolidate the mental model and test it on the quiz.
