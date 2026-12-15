---
name: review
description: Review of the current changes by two reviewers. Run by the owner only.
disable-model-invocation: true
argument-hint: "[what exactly to look at]"
---

1. Changes = `git diff $(git merge-base HEAD origin/main)` + new files from `git status --short`.
2. Run the subagents `reviewer-behavior` and `reviewer-architecture` in parallel. Give each the list of changed files, the base commit, the task (from `harness/status.md` or `openspec/changes/<branch>/`) and the owner's arguments: $ARGUMENTS
3. Verify the reviewers' findings against the code. If one does not hold up, drop it and say so in one line.
4. Reply: a table "severity — file:line — problem — reference — how to fix". Below it, separately, "No reference" from the architecture reviewer: ask the owner which file counts as the model, and after the answer write a `Pattern` into `_drafts`.
5. Write repeatable findings (a mistake the agent will make again) to `harness/knowledge/_drafts/<date>-<short>.md`, `status: draft`, in the format of the knowledge records (❌/✅).
6. Do not fix code until the owner says which items.
