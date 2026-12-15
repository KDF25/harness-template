# 2026-11-24 · Fast finish, task tests, `--force`; the post-tracking repeat

| | |
|---|---|
| Period | 23.11 21:22 UTC – 24.11 03:24 UTC (24.11 00:22 – 06:24 MSK) |
| Versions | before: `eaf6969` / `88ec79c`; build: `c2dc1be` / `fe8fcb0`; after the measurement: `fa37bf5` / `ceb947e`; admin `df7c6eb` → `d3a1f11` |
| Measured task | [post-tracking-2](runs/post-tracking-2.json) against [post-tracking-1](runs/post-tracking-1.json): the same task from the same base |
| Status | **accepted**, the owner kept the new version of the code |
| Sources | `author/c6be2273`, its `subagents` (two Opus reviewers, two rounds each), **`bc85a718`** (plan), **`7f42c94a`** (code); [decisions](sources/decisions-2026-11-24.md), [journal](sources/journal-2026-11.md) |

## Was

Checks only by the owner, red always, 22 small tasks, the rules injected by the read hook, plan and code in one session; `/check` runs the related tests and all of ESLint; only `/commit` formats.

## Problems

All from the [first task](2026-11-23-openspec-first-task.md) plus those found on the way: P-015, P-016, P-018, P-020, P-035, P-072, P-074.

## Decided [owner's decision]

- Context: `/clear` between plan and code, a plan with the answers and rules, 5–7 groups; a warning at 150 K at the start of the code.
- Tests are run by the agent as it goes; `/check` is fast, without tests; a receipt.
- Formatting own files and codegen are done by the agent; remove ESLint on every write; a red run only for a bug.
- **The agent runs the full suite itself once, when the plan is closed** (01:11–01:12 UTC); the test run limit is 3 min instead of 120 s.
- `--force` is the owner's word; `git merge` through a question; `finish.mjs` without the model.
- The plan writes the rules, remove the injection hook; S3 is only permission logic.
- Order: experiment, context, finish, tests; in fact all stages were built at once ("do all"), and the experiment ran afterwards.

## Rejected

An index mirror and a rebuild hook (after 2–3 real searches); a ban on direct `vitest`; a separate `/merge --force`; fixing injection on Bash; removing zvec; a "without the harness" measurement; port automation; a reindex threshold of 5 K lines. [rejected by the author on the facts, the owner agreed] `vitest related`: files are linked through `index.ts`, one entity pulls 56 files and 129 s; the tests of its slice with the feature take 44–57 s. The earlier argument "does not fit in 120 s" is weak: the author himself proposed 120 s (P-097).

## Done

- `harness/bin`: `test.mjs` (tests next to the code, a limit, a repeat, an environment error, `.skip`), `lib.mjs`, `finish.mjs`, `reindex.mjs`; `check.mjs` is fast and `--full` (no more than two per hour, only when all groups except the last are closed).
- Hooks: `guard-skill` (`--force`, the context warning), `plan.mjs`, command rules; `lint-edit`, `inject-knowledge` removed.
- Texts: `AGENTS.md`, `task`, `commit`, `check`, `openspec/config.yaml`.
- After the measurement: red static checks stop `--full` before the tests; heredoc text is not commands; the page-description entry.

## Became

| | Was (1) | Became (2) | |
|---|---|---|---|
| code, active | 67.9 min | **21.3** | −69% |
| code, weight | 4.97 M | **1.51** | −70% |
| requests | 84 | **30** | −64% |
| context start → peak | 287 → 431 | 48 → 290 K | |
| checks and tests | 32.2 min | 11.5 (two full suites) | −64% |
| minutes / M per 1000 lines | 34.0 / 2.48 | **9.1 / 0.65** | −73% |
| plan, active | 4.1 + reading 5.1 | 5.0 | |
| weight of the whole task with plan and rework | 6.30 | **2.49** | −60% |
| diff lines | 2000 | 2330 | +16% |

In the chat the author said 74 → 21 min (a window without subtracting waits) and "~54 → ~12" minutes of checks (P-093). The threshold "minus a third per 1000 lines" ([decisions](sources/decisions-2026-11-24.md), section 0) is passed.

## Code quality

- 23 files coincided. The new one is cleaner: the error code `NOT_TELEGRAM_FORMAT` instead of "any 400", pure functions instead of a hook in `lib`, the "⋯" menu like the neighbors', the return as a separate feature, more screen tests.
- Worse: +22% lines (968 against 792 without tests and mocks), a date without a timezone guard and a second line of the title: fixed by the author at the merge.
- The owner edited: the page description (P-054), the place in the menu (P-055). No agent opened the screen in a browser.
- The full suite on `main`: 1039 tests, 0 ESLint errors.

## Price of the change

| Part | Active | Weight, M |
|---|---|---|
| reading, two review rounds, decisions | 24 min | 6.40 + 1.46 subagents |
| build and check | 105 min (45 of them runs) | 2.47 |
| measurement and edits after | 11 min | 1.83 |

Total ~12 M: about 3 times more than the saving of one such task (3.8 M). Pays off from the fourth. The build took 1.5 hours because of a series of runs on a slow copy and two vitests at once: the owner is dissatisfied.

## Caveats

One task; the machine is free at night; the backend answers are ready; up to 26 min of the first one was a broken vitest (without them ~48 against 21). The repeat could have been easier: the owner already knew the answers. The agent did not see the old code and plan (checked in the transcript).

## Not checked

P-018 (red static checks live), P-076 (the look of the warning), `/task --force`, `/commit --force`, `finish.mjs` in the admin; `--full` with no leftover after edits.

## The author's lessons

- Do not pass one's own proposal off as the owner's decision (P-097).
- Check a slow measurement on a second machine/time before naming it a cause (P-092).
- Ask about the history of `main` before returning branches: old commits had to be rewritten.
- A start in the owner's name without the agent marker was rejected by Claude Code's protection: do not bypass it.

## Next

P-003 (290 K), P-016 (`setup.ts`), P-017, P-037, P-074, P-075; the next task is the second measurement.

Correction 2026-11-25: the history folder was assembled on 24.11 03:18–04:40 UTC, the price is `author/2026-11-24-history` in `metrics.csv` (12.8 min active, 1.91 M), commit `2bd8c31`.
