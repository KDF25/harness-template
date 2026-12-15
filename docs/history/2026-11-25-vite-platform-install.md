# 2026-11-25 · The harness in a second project (vite-platform), shared stack knowledge

| | |
|---|---|
| Period | 25.11 11:39–14:00 and 21:10–21:30 UTC (14:39–17:00, 00:10–00:30 MSK) |
| Versions | template `2bd8c31` → `4f4c8cb`; admin harness `ceb947e` → `95cdc89`; the vite-platform harness is a new repo, `afd4f18`; the vite-platform project `bdc22407` → `47ea055b` (+ branch `archive/agent-docs` = `bdc22407`) |
| Measured task | none: an install. The price is the phases `2026-11-25-vite-platform-*` in [author](runs/author.json) |
| Status | **accepted**, commits on the owner's "yes", the push is his |
| Sources | `author/c6be2273` (after the third compaction) |

## Was

The harness in one project. The knowledge shared by the stack lay as project records in the admin's harness: `decompose-by-meaning`, `file-size`, `page-description`, `vitest-drive-letter`, `load-error-open`. In vite-platform: its own documents for agents (`agent.md`, `PROJECT_KNOWLEDGE_BASE.md`, `docs/`, `.cursor/`) and the `fe*.md` specs right in git.

## Decided [owner's decision]

- Old violations of the harness rules are allowed at install (`--suppress-all`), new ones are an error. The structure rule thresholds: measure first, change only on questions (there were none).
- Everything that is neither code nor harness goes to the branch `archive/agent-docs` and is removed from `main`; the useful parts go to knowledge. The specs go to `data/` (in `.gitignore`), `.cursor/` is deleted.
- The author proposes references by early history, the owner chooses ("4a").
- Knowledge comes from the vite-platform documents, the admin's harness and next-app (without Next), **with no references to the admin** in shared records.
- Install zvec; the owner creates the harness repo on GitHub; commits after review.

## Rejected

Moving the admin's 8 references (they are its files); `.cursor/RULE.md` into knowledge (general words or already in the law); rules like "answers up to 300 words", SOLID/DRY without signs (they contradict the law).

## Done

- Project: the branch `archive/agent-docs`, one commit in `main`, `chore: remove agent docs from the repository`; `fe*.md` → `data/`.
- The vite-platform harness (90 files): the law with verified commands (`tsc -b --incremental`, `test.mjs`, `mocks:coverage`), `check.json` (`sharedPattern` for nested entities `src/entities/.+/(mock|handlers)/`), `suppressions.json`, a README with project facts.
- Project knowledge: 8 references + 2 patterns, 5 gotchas (the order of MSW handlers, MSW in a test file, two `ENUM_LANGUAGES`, the type `regenerateTourTranslations`, `sessionExpired`).
- The catalog (`scope: stack:frontend-vite-fsd`, three also next): 8 new verified records; the draft `list-error-state` was deleted (it contradicted the open `load-error-open`). 5 project copies were removed from the admin's harness: the catalog serves the same records.
- The stack's `sharedPattern` in the template, for nested entities.
- Two references replaced by spares after checking: `create-event-template` selects a type through links, it is not a form (→ `create-option`); the `commission` mocks have no store (→ `staff`, `commission` is a "read-only" sample).

## Became

| Measurement in vite-platform | Result |
|---|---|
| harness ESLint, old ones | 184 in 53 files: `file-size` 130, `jsx-complexity` 50, `no-void-in-props` 3, `no-pass-through` 1; warnings 114 |
| the project's ESLint | 0 errors, 14 `exhaustive-deps`, 5 unneeded `disable` |
| steiger | 200 warnings |
| indexes | CodeGraph 18 s; zvec 3541 files in 14 s |
| command parsing (151 cases) | no mismatches |
| fast check | green, 56 s (typecheck 48) |
| `test.mjs` after an edit | cold cache: **over 180 s**; warm: 35 s, a repeat says "nothing to run" |
| `pre-commit`: harness trace / no flag | refusal / refusal |
| `mocks:coverage` | 9 tests, 115 s |
| `--full` | green, 176 s: ESLint 30, steiger 7, 660 tests 139 |
| the admin's `get_rules` for a widget | three moved records come from the catalog |

## Price of the change

| Part | Active / window, min | Weight, M | Checks, min |
|---|---|---|---|
| reading and plan | 11.9 / 33.5 | 1.70 | 0.1 |
| install and check | 27.0 / 107.5 | 2.96 | 12.5 |
| commits and history | 16.1 / 20 | 0.35 | 0 |

Total ~55 min active, ~5.0 M; the 24.11 change cost ~12 M. The window is 2.7 h, the rest is waiting for runs and answers. The last phase is cut at 21:30: the history writing is not fully counted.

## Caveats

There was no task on the harness in vite-platform yet: the benefit is not measured. The violation count is on a project copy, one run.

## Not checked

A live agent session in vite-platform (plan → code → `--full`); `finish.mjs`, `/task --force`; zvec's behavior on real searches (P-071); okf (P-075).

## The author's lessons

- A trial call of `test.mjs` created an extra file in the project (it appended to a nonexistent one): deleted at once. Probe only on an existing file or in a copy.
- Measure the first test run in a new project with a warm cache and a cold one separately: the difference is 5 times (P-022).
- The harness hook rejects a `Co-Authored-By` line: do not write it into commit messages (P-081).
- Give the owner file links as clickable, relative to the working folder.

## Next

The first task in vite-platform as a measurement; P-022 (cold cache), P-003, P-016, P-017, P-071, P-075.
