# 2026-11-26 · The harness in a third project (next-app), the Next stack

| | |
|---|---|
| Period | 26.11 17:57–19:15 UTC (20:57–22:15 MSK) |
| Versions | template `b043675` → this iteration's commit; the next-app harness is a new repo `<you>/next-app-harness`, `5bc662b`; the next-app project `446d033` → `9dab9e3` (+ branch `archive/agent-docs` = `446d033`) |
| Measured task | none: an install. The price is the phases `2026-11-26-next-app-*` in [author](runs/author.json) |
| Status | **accepted**, commits on the owner's "do it yourself", the push is his |
| Sources | `author/c6be2273` (after the third compaction) |

## Was

The harness in two projects on the `frontend-vite-fsd` stack. The `frontend-next-fsd` stack in the template is empty, although 54 catalog records already have the next `scope`. next-app has its own documents for agents: `AGENTS.md` (the migration from the previous app by stages, the rules of the admin reference), `CLAUDE.md`, `docs/`: 75 files, ~6000 lines (decisions D1–D55, ~35 stage audits, the migration plan, antipatterns of 897 lines).

## Decided [owner's decision]

- The same order as in vite-platform: plan → measurement → stop 1 → clean `main` → link → stop 2 → commits ("5a").
- Documents go to the branch `archive/agent-docs` ("1a"); read `docs/audit/` for knowledge ("3b", +0.5…1 M to the estimate).
- The Next stack is a difference from the Vite stack, not from scratch ("2a").
- At stop 1 everything is "a": confirm the drafts, references by early history, the Next block goes into the harness `AGENTS.md`, switch off `typo-in-layer-name`, the rule "`shared` only by the task" goes into the invariants.
- The owner created the harness repo on GitHub; "do it yourself" means commits without a separate "yes".

## Rejected

`agentRules: false` in `next.config.ts` (a project edit); moving the screen descriptions `migration/flows/*`, `_bugs` (bugs of the previous app), `stages`, `status`: outdated or about the migration; an audit finding about `ResizeObserver`/`IntersectionObserver`: the stubs are already in `setup.ts`.

## Done

- The `frontend-next-fsd` stack (7 files): the project config `eslint.config.mjs`; Next route files (`src/app/**/{page,layout,template,default,loading,error,global-error,not-found}.tsx`) do not count as wrappers; `sitemap`/`robots`/`manifest` are without `file-size`; `tsc --noEmit`; `formatPattern` + `messages/`, `config/`; `sharedPattern` for `src/app/(test|msw|__providers)`; steiger without `typo-in-layer-name`; the stack law: server components by default, `server-only`.
- The catalog: 4 new records (`server-only-entry`, `next-agent-rules-block`, `ssr-browser-api`, `crlf-from-scripts`); `file-size`, `decompose-by-meaning`, `vitest-drive-letter` also for Next.
- The next-app harness: 12 records from the documents (including `load-error-open`, decided for the project: `DataState`; `new-namespace-checklist` overrides the catalog one with Vite paths) + 8 references; the law with verified commands and a verbatim Next block; a README with facts; 30 old violations in `suppressions.json`.
- Project: the branch `archive/agent-docs`, one commit in `main`, `chore: remove agent docs from the repository` (77 files).

## Became

| Measurement in next-app | Result |
|---|---|
| harness ESLint, old ones | 30 in 15 files: `file-size` 10, `jsx-complexity` 10, `no-void-in-props` 9, `no-pass-through` 1; warnings 34 |
| the project's ESLint | 0 errors; 7 `no-img-element`, 4 `exhaustive-deps`, 3 unneeded `disable` |
| steiger | 133 warnings (`insignificant-slice` 75, `segments-by-purpose` 57); `src/app`: 0 |
| structure rules | 57 samples: 0 mismatches; Next routes are silent, `__providers` is caught |
| command parsing (151 cases) | no mismatches |
| indexes | CodeGraph 10 s; zvec 2498 files in 22 s |
| fast check | green, 20 s (typecheck 14) |
| `test.mjs` after an edit | 9 files, 31 tests, 40 s; a repeat says "nothing to run" |
| `pre-commit`: harness trace / no flag | refusal / refusal |
| the Next block | `hasCurrentAgentRules` on the harness `AGENTS.md`: true |
| `get_rules` for a Next route | project and catalog records with scope next |
| `--full` | **red**, 390 s: ESLint 39, steiger 5, tests 341. The old failure of `catalog-premium.test.tsx` (the test looks for the "AI Auto-Selection" tab after the catalog rework; it fails alone too) and the flaky `documents.test.tsx` (green alone). The first was fixed after stop 2 (`811e15c`): full suite 741/741 (P-102) |

## Price of the change

| Part | Active / window, min | Weight, M | Checks, min |
|---|---|---|---|
| reading and plan | 2.5 / 7.7 | 0.23 | 0 |
| install and check | 36.8 / 55.5 | 3.68 | 9.5 |
| commits and history | 15 / 15 | 0.29 | 0 |

Total ~54 min active, ~4.2 M against an estimate of 6.5–9 M; vite-platform was ~55 min, 5.0 M. Cheaper: the difference from a ready stack, 30 old violations instead of 184, the documents read as a digest (the audit: 269 lines of findings instead of 1543 lines of tables). The conversation about the estimate before the "make a plan" command is not in the phases. The last phase is cut at 19:15.

## Caveats

There was no task on the harness in next-app yet. `link` took what was staged at `prepare`: edits after it had to be copied (P-098). Two refusals of the auto mode classifier (P-101).

## Not checked

A live agent session in next-app; `/e2e` with `next dev` stopped; the behavior of the Next block after a Next update (P-100).

Correction 28.12: the last phase was measured on an incomplete copy of the session. On the full one it is 10.7 min and 1.08 M, the total is ~50 min and ~5.0 M: no cheaper in weight than vite-platform (P-154).
