---
name: commit
description: Review of knowledge drafts and a commit of the project, harness and template. Run by the owner only.
disable-model-invocation: true
model: sonnet
argument-hint: "[--force] [what the commit is about]"
---

May span several replies. Questions go in one table with options A/B. No pushing.

**`--force` in $ARGUMENTS**: no questions; skip steps 1 and 2, do 3 and 4, show red in one line, the message comes from `commit-writer`, commit at once without waiting for "yes", then step 6. `--force` does not lift a hook refusal (harness traces, secrets, co-authorship).

1. **Drafts.** `harness/knowledge/_drafts/`: for each one, the title, the gist in one line, the question "confirm / fix / delete" and "this project only / common to the stack". Wait for the answer.
   - Confirm: the file goes to `antipatterns|patterns|gotchas|decisions`, `status: verified`.
   - Common: to `<template>/catalog/` (`git config harness.template`), the example is **anonymized**: no names, domains or customer terms; show it to the owner before writing.
   - After the review, `zg --index` (if installed).
2. **State.** Update `harness/status.md`: task, next step, blockers. No more than 20 lines.
3. **Format**, before the check. Changed project files by name: `npx prettier --write <files>` (Node), `uv run ruff format <files>` (Python); in a repo of subprojects, from the subproject folder.
4. **Check.** `node harness/bin/check.mjs --status`. If not "green", run `node harness/bin/check.mjs`. If red or the tests did not run, warn and ask whether to commit.
5. **Project commit.**
   - Unrelated changes: propose splitting them into several commits.
   - The message is written by the `commit-writer` subagent: give it the list of files and the owner's words ($ARGUMENTS). Do not compose it yourself.
   - Show the owner the list of files and the message, wait for "yes".
   - Add files by name. Write the message to a temporary file outside the project, then `git commit -F <file>`.
   - On main the hook runs the fast check; the full suite runs on the owner's push (green on the same code is not repeated).
6. **Harness commit.** `node harness/bin/stage.mjs`, then `git --git-dir="$(git config harness.dir)/.git" commit -m "<type>: …"`. If there is nothing to commit, say so anyway.
7. **Template**, only if `catalog/` changed: `git -C "$(git config harness.template)" add catalog` and a commit.
8. Do not bypass a hook refusal: show the owner the reason.
