# 2026-11-23 · OpenSpec and the first real task (post-tracking)

| | |
|---|---|
| Period | 23.11 17:26 – 19:44 MSK |
| Versions | before: `3c067a7` / `6443135`; after: `eaf6969` / `88ec79c` (committed 24.11 02:24); the task ran on the uncommitted state between them |
| Measured task | [post-tracking-1](runs/post-tracking-1.json): the post tracking terms screen, S2, admin `df7c6eb` → `59a3a55` |
| Status | partial: OpenSpec stayed, the process was redone on 24.11 |
| Sources | `author/c6be2273` (14:26–16:44 UTC), **`vite-admin/432030de`** (the task), probe `probes/os1-p`; the [journal](sources/journal-2026-11.md): "OpenSpec and the task entry" |

## Was

The law referred to OpenSpec, and it was not installed (P-061). Not a single live task on the harness yet.

## Decided

- [author] OpenSpec 1.16.1 (2.x is younger than two weeks), own rules in `config.yaml`, entry through the `task` skill with sizes S0–S3.
- [owner's decision] skip the review, he checked the result himself (16:30 UTC).

## Done

- The `task` skill, the pinned `openspec-*`, `task-start.mjs`; a probe on a copy: a plan for the promo code filter, code untouched.
- zvec-grep: the cause of the breakage was the vite watcher (P-070), the admin index is built.
- The task: a plan of 22 tasks, code, 1014 tests; merge through GitHub (PR #1).

## Became (task measurement)

| Phase | Active | Weight, M | Requests | Context | Checks |
|---|---|---|---|---|---|
| reading the spec | 5.1 min (window 41.7: questions to the backend) | 0.66 | 15 | 47 → 173 | none |
| plan | 4.1 | 0.67 | 12 | 179 → 300 | none |
| **code** ("go" → "task complete") | **67.9** (window 73.7) | **4.97** | 84 | 287 → 431 | **32.2** |
| until the commit | 69.1 (window 84.9) | 5.24 | 90 | 287 → 434 | 32.2 |

Diff: 72 files, +2000 (code 878, tests 599, translations 209, mocks 193, codegen 121). Per 1000 lines: 34 min, 2.48 M.

**Discrepancies with what was said before:** 84 min is the window to the commit with waits; 5.29 M is almost the same window (recount 5.24); 118 requests is for the whole session, not the code; "checks ~54 min" is a sum of overlapping intervals (P-093); 1985 lines is before formatting.

## Problems [fact]

P-001, P-002 (context and small tasks), P-010 (the letter `d:`, ~18 min), P-011 (13 min `/check`), P-012 (a format dead end), P-013, P-014, P-019, P-030 (the limit ran out, finished by hand), P-031, P-032, P-033, P-050–P-054, P-062, P-070, P-071, P-073.

## Code quality

The owner: "clean from the first time", edits: the page description removed. Found afterwards when comparing on 24.11: nested ternaries in the schema, a hook with `useMemo` in `lib`, any 400 shown as "not Telegram".

## Price of the change

The author: 22 min active, weight 6.61 M (context 827 → 892 K), 9 owner messages. Part of the weight falls in the task's own window: the author took ~34% of the limit (P-006).

## Caveats

The machine was busy: the author ran ESLint (93 s) and measurements in parallel, vite was running. Up to 26 min of the code was a broken vitest start and waiting. There were no backend answers at the start.

## Not checked

The cause of the second cache overwrite (P-005); the account switch at 18:13: the time is not reconciled.

## The author's lessons

- Do not pass a diagnosis off as fact: Cursor (P-090), load (P-091).
- Do not run heavy runs in the owner's working time and do not close someone else's vite without asking.

## Next

Analysis and speed-up → [2026-11-24-fast-finish](2026-11-24-fast-finish.md).
