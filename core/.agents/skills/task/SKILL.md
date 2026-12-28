---
name: task
description: "Task entry: size S0–S3, context, plan. Use at the start of any task that changes project code."
argument-hint: "[--force] <what to do>"
---

Task: $ARGUMENTS

**`--force` in a task** (typed only by the owner): no OpenSpec, no questions, no stops. A plan of up to 10 lines in chat → straight to code → one `node harness/bin/verify.mjs <changed files>` → "task complete". Red after one fix: show it and stop. Skip the other steps; the law still applies.

**0. Context.** If the session is already long (another task, a big investigation), ask the owner to `/clear` before the plan.

**1. Size.** If torn between two, take the larger. State the size in one line with the reason.

| Size | Sign | Process |
|---|---|---|
| S0 | text, style, no logic change | edit |
| S1 | bug in one module, behavior already described | cause → test red → fix green |
| S2 | new behavior, screen, action, endpoint; several slices | OpenSpec |
| S3 | payments, permission logic, architecture, shared code, migrations | OpenSpec + `design.md` + approval before code |

Permissions: S3 only when their logic changes. A new screen on an existing permission scheme is S2.

**2. Context.** Rules for the expected files: `get_rules`; the reference: a `Pattern` record; what will break: CodeGraph. Read only what is needed. A similar task may already exist: `openspec list`, `openspec/changes/archive/`.

**3. Ask about anything unclear now.** Questions in one table with options A/B and a recommendation, at most five. If the API contract, permissions or texts are missing, do not invent them.

**4. Then by size.**
- **S0, S1:** a plan of up to five lines (files, reference, how you will verify) and start working at once.
- **S2, S3:** change name = branch name without prefix (`feat/promo-codes` → `promo-codes`). If the owner is on `main`, propose a branch name and create it after agreement. Run the `openspec-propose` skill. When the artifacts exist, run `openspec validate <name> --strict`, fix the findings and **stop**: show the owner the scope, the questions and the list of groups. Do not touch code.
- Write the owner's answers into `proposal.md` and adjust `tasks.md`: after `/clear` there is no other memory. The rules and references from `get_rules` go into `tasks.md`, under the group.
- End with the phrase: "Plan recorded. Next `/clear`, then `/openspec-apply-change <name>`". If the owner said "go" without `/clear`, use the `openspec-apply-change` skill.

**5. Finish.** One command for format, tests, checks and layout. S0, S1: `node harness/bin/verify.mjs <changed files>`. S2, S3: `node harness/bin/verify.mjs --full <changed files>` in the background (all tests inside); if red, fix, run the failed tests through `test.mjs <file>`, the command once more, and if red again stop and show it. Only the layout is red: after the fix the command without `--full`. Then "task complete" and a one-line summary. After that the owner: `/review` (optional) → `/commit` → merge → `/openspec-archive-change`, `node harness/bin/reindex.mjs`.

If the task grew along the way (an S1 turned out to be S2), stop and say so.
