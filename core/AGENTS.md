> Before any task, read harness/INVARIANTS.md

# How to work

Be brief. Unknown: ask, do not guess.

**Source priority:** machine checks → invariants → knowledge (project outranks stack) → code.

## Task size

Any task that changes code starts with the `task` skill: size, context, plan. S2–S3: the plan goes into OpenSpec, code only after the owner says "go".

| Size | Example | Process |
|---|---|---|
| S0 | text, style | edit |
| S1 | bug in a module | cause → test red → fix green |
| S2 | feature | OpenSpec → implement by `tasks.md` |
| S3 | payments, permission logic, architecture, migrations | full OpenSpec + owner approval before code → then as S2 |

Do not write the word "done". When finished: format → check (S2–S3: full), then "task complete". For S2–S3 "complete" means every item of `tasks.md` is closed.

After `/clear`, continue from the `tasks.md` of the active change (session start prints it): the owner's answers and the rules are there, do not ask again.

OpenSpec: change name = branch name without prefix. The output of `node harness/bin/task-start.mjs` goes at the top of `proposal.md`. Archive: owner only, after the merge into main. The OpenSpec skills mention `/opsx:*` commands: they are not installed, name the skill instead (`/openspec-apply-change <name>`).

## Search

| Question | Tool |
|---|---|
| rules for files, before editing (for S2–S3 they are already in `tasks.md`) | MCP `knowledge`: `get_rules` |
| where, by meaning ("are there pitfalls around X") | zvec-grep |
| where a symbol is, who calls it, what will break | CodeGraph (`codegraph_explore`) |
| an exact string that is not a symbol (i18n key, class, text in a config) | Grep |

Before an S1–S3 change, look at what will break through CodeGraph.

## Checks and tests

- **Tests:** `node harness/bin/test.mjs`, once per task group and once at the end, not two runs back to back. With no arguments: tests next to changed code that have no fresh run; with a file: only that one. Limit 3 min. A command timeout is 10 minutes, the same for a check.
- **Format:** changed files by name, before the tests: `npx prettier --write <files>` (Node), `uv run ruff format <files>` (Python). In a repo of subprojects use the subproject's commands from its folder (`harness/check.json` → `units`).
- **Fast check** (S0, S1, `--force`): `node harness/bin/check.mjs`, once before "task complete". Do not run types in parallel with tests.
- **Full suite** (S2–S3): `node harness/bin/check.mjs --full` in the background, once, when only the last group is left in `tasks.md`. If red: fix, rerun the failed ones alone, then the full suite one more time; red again: stop.
- **Codegen:** once at the start of a task, show the diff to the owner.
- A red run is for a bug only (S1). Otherwise the test is written before the code but not run right away.
- e2e and review: owner only. No `build`, no `npm run format`, no `--fix`. An audit fixes nothing.
- **No loops:** with no code edits, one retry; on an environment error or a time limit stop and tell the owner.

## Owner's explicit commands

`/check` (`/check full`: all tests), `/e2e`, `/review`, `/commit`, the `--force` flag. Do not run them yourself; on the words "do a review" or "commit this" name the command. Do not bypass a hook refusal: tell the owner.

## Knowledge

Findings (review, owner's corrections, pitfalls) go only to `harness/knowledge/_drafts/` with `status: draft`; show it at once in one line. A record becomes `status: verified` only in `/commit`: outside it the hook refuses, even after the owner's "yes" in chat. Harness code (`harness/hooks`, `githooks`, `bin`, `lint`, `.claude/settings*.json`, `.claude/agents`, `.agents/skills`) comes from the template: do not edit it, tell the owner what to change.

## Project commands

<!-- harness-init: only commands that you ran yourself and that worked -->
