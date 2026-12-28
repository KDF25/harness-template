# Harness improvement history

What was, what became, which problems and numbers. How the system is built **now**: [system.md](../system.md); here is how we got there and what is still unsolved.
Read: this file → the latest iteration → [problems.md](problems.md). The rest by link.

## Where we are now (2026-12-15)

- The harness stands in three projects: on the `frontend-vite-fsd` stack `vite-admin` (harness `95cdc89`) and `vite-platform` (`afd4f18`), on `frontend-next-fsd` `next-app` (`5bc662b`). The shared stack knowledge is in the catalog, not in the projects' harnesses.
- In next-app an old test is fixed (`811e15c`), the full suite is green; the flakiness of `catalog.test` and `cart.test` under load was fixed on 30.11 (P-104, project commit `6e9355b`).
- On one task in the admin, done twice: code 67.9 → 21.3 min, weight 4.97 → 1.51 M, checks 32 → 11.5 min. One measurement, the second run had better conditions.
- 30.11: the template docs are squeezed to a map, the mechanics live in a README next to the code, doc/code mismatches are caught by `check-docs.mjs` on a template commit; open questions are in problems.md (P-106…P-123). P-074, P-075, P-098, P-104, P-105 are fixed.
- 30.11 (units): a repo of subprojects of different stacks gets one harness (`check.json` with `units`, `install.mjs --unit`), the `backend-python` stack (P-124). The first project is next-python-app (`frontend/` Next + `backend/` Python).
- 15.12: an audit of the template; the text is translated to English, project names are replaced by neutral ones across the whole git history (template shas before 15.12 are gone), the README covers the frontend and FSD. Fixed: harness code is read-only for the agent, only `/commit` makes knowledge verified, a missing FSD import barrier is named by the fast check, project settings go to `settings.local.json` (P-078, P-127…P-131).
- Next step: install into next-python-app, then the first task in vite-platform as a measurement.
- Main open items (the full list is the status "open" in [problems.md](problems.md)): the cold test cache in a new project (P-022), implementation context up to 290 K (P-003), the admin's `setup.ts` (P-016), a flaky test (P-017), the author sets the commit flag for himself (P-037).

## Iterations

| Date | File | Gist | Main number | Status |
|---|---|---|---|---|
| 22.11 | [audit](2026-11-22-audit.md) | audit, system design, two external reviews | not measured | accepted as a design |
| 23.11 | [foundation](2026-11-23-foundation.md) | marker, flags, git hooks, guard, install | full suite 322 s on a copy | accepted |
| 23.11 | [knowledge-rules](2026-11-23-knowledge-rules.md) | catalog, references, commits, structure rules | 57 rule samples | accepted, injection cancelled |
| 23.11 | [openspec-first-task](2026-11-23-openspec-first-task.md) | OpenSpec and the first task | code 67.9 min, 4.97 M | redone |
| 24.11 | [fast-finish](2026-11-24-fast-finish.md) | fast finish, `test.mjs`, `--force`; task repeat | code 21.3 min, 1.51 M | **accepted** |
| 25.11 | [vite-platform-install](2026-11-25-vite-platform-install.md) | second project, shared stack knowledge in the catalog | install ~55 min, 5.0 M; `--full` 176 s | accepted |
| 26.11 | [next-app-install](2026-11-26-next-app-install.md) | third project, the Next stack in the template | install ~50 min, 5.0 M (corrected 28.12); `--full` 390 s, red (old test) | accepted |
| 30.11 | [system-cleanup](2026-11-30-system-cleanup.md) | docs: map, mechanics README, doc checks; okf removed; `.zvec-grep` of knowledge | system.md 521 → 241 lines, mismatches 17 → 0 | done |
| 30.11 | [units](2026-11-30-units.md) | subprojects in one repo, the `backend-python` stack | template tests: 9 files, 0 mismatches | done |
| 15.12 | [audit-fixes](2026-12-15-audit-fixes.md) | audit fixes, English, neutral project names, frontend README | template tests: 11 files, 0 mismatches | done |
| 18.12 | [protection-gaps](2026-12-18-protection-gaps.md) | `.git`, the agent marker, hook modules from a command, Codex marker | template tests: 11 files, 0 mismatches; 198 hook cases | done, checked live on Windows (Bash, Edit) |
| 18.12 | [after-shell](2026-12-18-after-shell.md) | a commit without the git hooks inside one command: globs and `rev-parse --git-dir` refused, branches compared after every command | template tests: 12 files, 0 mismatches; 332 hook cases; independent review: five rounds, accepted after the fifth with one change | done, checked live on Windows (Bash, Edit) |
| 22.12 | [first-gate-coverage](2026-12-22-first-gate-coverage.md) | MCP tools outside the harness are a question, harness servers trusted by source, Monitor in the shell filters, `onFailure: "block"` on the guards | template tests: 13 of 14 files run, 0 mismatches; 37 cases in the new file; 11 live cases | done, checked live on Windows |
| 26.12 | [red-tests-check](2026-12-26-red-tests-check.md) | red tests fail the fast check, warnings about the changed files are visible | 27 cases in the new test file | done, not run on a real project |
| 26.12 | [knowledge-delivery](2026-12-26-knowledge-delivery.md) | every matching record reaches the agent within the size budget, catalog `enforcement` is checked | 25 matched, 12 given → 25 given (6.6K of 12K characters) | done, not run on a real project |
| 26.12 | [leak-marker](2026-12-26-leak-marker.md) | `openspec` is matched as a whole word, the docs say what is public and what is private; the leak guard also runs on push, `git pushf` skips the full suite | 23 cases in two new test files | done, not run on a real project |
| 28.12 | [session-log](2026-12-28-session-log.md) | every session start is logged with the project, harness and template commits | 20 cases in a new test file | done, not run on a real project |
| 28.12 | [task-metrics](2026-12-28-task-metrics.md) | the run description of a task is collected by `collect.mjs`; waiting for the commit is not work; the fullest transcript | an old task collected: 21.3 min, 1.51 M, the same as by hand; 80 cases in two new test files | done |
| 28.12 | [verify-and-layout](2026-12-28-verify-and-layout.md) | one command at the end of a task, a layout check in it, the price of every check step | before: 10.4% of the weight only starts checks; a real break found in 109 s; 75 cases in a new test file | done, the token effect is not measured |

## What lies where

| | |
|---|---|
| `metrics.csv` | the numbers; written by `scripts/metrics.mjs`, do not edit by hand |
| `D:\projects\harness\metrics` | the runs and the table of tasks in private projects, outside git; written by `scripts/collect.mjs` |
| `runs/*.json` | what was measured and within what bounds, conditions, manual assessments |
| `sources/` | the journal and decisions verbatim, do not edit |
| `~/.harness-state/sessions.jsonl` | which versions a session ran on, outside git, only on this machine; written by `session-start.mjs` |
| `D:\projects\harness\transcripts` | session transcripts, outside git, only on this machine; the list is the README there |
| `D:\projects\harness\<group>\rerun-post-tracking` | git bundles of earlier admin versions, the plans of both tasks |
| the template's `tests/` | the rule test tables; the first line of a file says how to run it |
| `experiments/` | the place for blind runs "with / without the harness" ([plan](../plans/effect-evaluation.md), postponed), none yet |

## How to measure

After the last commit of a task to `main`, from the template root:

```
node scripts/collect.mjs <change> --project <folder>                                look: sessions, boundaries, commits, messages after "task complete"
node scripts/collect.mjs <change> --project <folder> --commits a1b2,c3d4 --fixes 2  write
```

The result is `metrics/runs/<project>-<change>.json` and `metrics/metrics.csv` and `metrics/steps.csv` next to the template folder, not in it: they have real project names, and this folder is public. Phases: `2-plan`, `3-code` (to "task complete"), `4-rework`, `5-commit` (from `/commit`), `6-after-commit` (a bug found later: repeat the command with both commits). A task without OpenSpec: any name and `--session <id>`. A boundary not found or wrong: `--start`, `--code`, `--complete <ISO time>`.

A description written by hand: `node scripts/metrics.mjs docs/history/runs/<id>.json` from the template root; a repeat run updates the rows. The table is written next to the `runs` folder of the description, so descriptions of private projects are kept outside the template (`<folder>/runs/<id>.json` → `<folder>/metrics.csv`): this folder is public. The counting rules are in the script header (formula `v1`: a request by `message.id`, active time without waiting for the owner or for the commit, checks as a union of intervals).
The token weight is conditional: compare only among themselves. Phase boundaries are message times in the transcript (UTC).

**Where a task ends** [owner's decision, 28.12]: at its last commit to `main`, not at the agent's "task complete". Time, tokens and corrections are counted up to that commit; write "task complete" as the end of its own phase, the difference is the price of rework (as in `runs/post-tracking-2.json`: `3-code` and `4-rework`). A bug of the same feature fixed later is added to the task.

What the `metrics.csv` columns mean: a row is a run and a phase, not a session. `min_window`, `min_active`, `min_checks` are **minutes** (`min_checks` is the union of the intervals of tsc, eslint, vitest, prettier, `test.mjs`, `check.mjs`, not a number of checks). `weight_m` is the conditional weight of formula v1 in millions, not tokens and not the subscription limit. `harness_denials` counts tool errors whose text has the `harness:` prefix.

`steps.csv` is a row per run, phase and check step (`format`, `check`, `tests`, `layout`, `verify`): `weight_run_m` is the requests that only start the step, `weight_fix_m` the work from its red result to the next green one, an upper bound.

## Writing rules

1. A number comes from `metrics.csv` or with a source. Do not carry over from chat without recounting; if they differ, write both and the reason.
2. Labels: [fact], [guess], [owner's decision], [rejected]. Do not pass off your own proposal as the owner's decision.
3. Refuted diagnoses go to `problems.md` → "Wrong diagnoses".
4. An iteration is up to 120 lines. Do not rewrite an old one: a line "Correction <date>" at the bottom.
5. No secrets, personal data or customer code; the owner's words by paraphrase.

## How to add an iteration

Written by the chat author after a measured task or a harness edit; a small edit without a measurement is a line in "Done" of the latest iteration.

1. Copy the transcripts of the task and the author (with the subagent folders) to `transcripts/<project>/`, a line to the README there.
2. Describe the run in `runs/<id>.json` after the sample `post-tracking-2.json`: phases with boundaries, base and result, conditions, the owner's edits.
3. Run `metrics.mjs`, compare with the owner's feeling.
4. A file `YYYY-MM-DD-<gist>.md` after the latest one: header, Was, Problems, Decided, Rejected, Done, Became (before/after), Code quality, Price of the change, Caveats, Not checked, Lessons, Next.
5. Update `problems.md` (new numbers, statuses) and here: "Where we are now" and the table.
6. If the mechanism itself changed, fix `system.md` or the mechanics README (`core/harness/{hooks,githooks,bin}/`) and `tests/`; `node scripts/check-docs.mjs` must give 0 errors; the copy for chat is `node scripts/check-docs.mjs --copy <knowledge folder>`. Commit on the owner's word, the push is his.
