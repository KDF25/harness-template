# Problem register

Statuses: **open**, **fixed**, **postponed** (decided to return), **rejected** (the owner dropped it), **not confirmed** (a wrong diagnosis: do not follow it again).
A number is not reused. Evidence is a number, a file or a transcript; details are in the iteration file. Iterations: [22-audit](2026-11-22-audit.md), [23-foundation](2026-11-23-foundation.md), [23-knowledge](2026-11-23-knowledge-rules.md), [23-task](2026-11-23-openspec-first-task.md), [24-fast](2026-11-24-fast-finish.md), [25-vite-platform](2026-11-25-vite-platform-install.md), [30-cleanup](2026-11-30-system-cleanup.md), [30-units](2026-11-30-units.md), [15-audit-fixes](2026-12-15-audit-fixes.md), [18-gaps](2026-12-18-protection-gaps.md).

## Context and tokens

| P | Found | Problem | Evidence | Status | Where |
|---|---|---|---|---|---|
| P-001 | 23.11 | Code is written in the same session as the plan | post-tracking-1: code start 287 K, peak 431 | fixed: `/clear`, the plan is self-sufficient | 24-fast, `c2dc1be` |
| P-002 | 23.11 | 22 small tasks, 84 requests for the code | `metrics.csv` | fixed: 5–7 groups, 30 requests | 24-fast |
| P-003 | 24.11 | Implementation grows to 290 K in 21 min: references are read whole in batches | post-tracking-2 / 3-code: 48 → 290 | **open** | none |
| P-004 | 23.11 | Session start is 45–48 K: skills, MCP instructions, connectors | `ctx_start_k` | open, the owner did not decide | none |
| P-005 | 23.11 | The cache was rewritten twice (262 and 410 K); the first rewrite coincided with an account switch, the second is unexplained | 432030de, 18:13 and 19:13 MSK | postponed | none |
| P-006 | 23.11 | The account limit is shared by parallel sessions, the author's share is 34% of the task window | recount by the sessions of 23.11 | fixed by a rule: the author runs nothing heavy during a task | 24-fast |
| P-007 | 24.11 | The author's own session is expensive: context up to 966 K | `author` in `metrics.csv` | open | none |

## Tests and checks

| P | Found | Problem | Evidence | Status | Where |
|---|---|---|---|---|---|
| P-010 | 23.11 | From Git Bash `/d/…` vitest does not start: "failed to find the runner" (the letter `d:`) | ~18 min of runs, two blind ones of 5.9 and 6.6 min | fixed: `test.mjs` sets the path, the law, a gotcha | 24-fast |
| P-011 | 23.11 | `/check` took 13 min: ESLint of the whole project 420 s and all 1014 tests | 432030de | fixed: a fast `/check`, the full one once at the end of the plan | 24-fast |
| P-012 | 23.11 | A format dead end: `/check` requires formatting, the agent may not format; `/commit` formats and breaks the "green" | a red `/check` on 13 files | fixed: the agent formats its own files, the order is format → tests → check | 24-fast |
| P-013 | 23.11 | An ESLint hook on every write: median 17 s, 3 timeouts | 432030de | fixed: the hook is removed | 24-fast |
| P-014 | 23.11 | Blind runs and repeats without edits | 432030de | fixed: a 3 min limit, one repeat, an environment error is a stop | 24-fast |
| P-015 | 24.11 | `vitest related` for one entity pulls 56 files and 129 s | a measurement in the admin | fixed: tests next to the code (44–57 s), distant breakages go to the full suite | 24-fast |
| P-016 | 24.11 | The admin's `setup.ts` loads all mocks: 43 of 45 s for a small test (the machine was slow at that moment) | a measurement in the admin | **open**, project code, re-measure first | none |
| P-017 | 23.11 | The flaky `publish-bot-post.test.tsx`: fails in the common run, passes alone | `--full` of 23.11 and 24.11 | **open** | none |
| P-018 | 24.11 | `--full` ran the tests after red static checks: 4.5 min wasted | post-tracking-2 | fixed, **not run live** | `fa37bf5` |
| P-019 | 23.11 | A red run as a separate task for a nonexistent module checks nothing | the plan of 432030de | fixed: test before code, a red run only for a bug | 24-fast |
| P-020 | 24.11 | Two vitests at once: 45 → 265 s | a measurement | fixed by a rule | 24-fast |
| P-021 | 23.11 | `isolate: false` in the admin: a possible leak between files | a comment in `vitest.config.ts` | open, the cause is not proven | none |
| P-022 | 25.11 | The first `test.mjs` in a new project did not fit in 180 s: a cold vitest cache, one converters test imports modules for 67 s | vite-platform: cold > 180 s, warm 35 s | **open**: the first task may hit the limit | 25-vite-platform |

## Finish, commit, branches

| P | Found | Problem | Evidence | Status | Where |
|---|---|---|---|---|---|
| P-030 | 23.11 | There is no fast path: tokens ran out, the owner finished by hand | 432030de, 19:39 | fixed: `--force`, `finish.mjs` | 24-fast |
| P-031 | 23.11 | A merge through GitHub bypasses the local hooks | PR #1 | accepted: the last line is CI. **Idea 16.12** (a reader's comment under Part 0): before approving a PR the owner runs `gh pr checkout <n>` and the full check on his machine; nothing lands in the repo, Codex output passes the same rules. Not tried | 24-fast |
| P-032 | 23.11 | 13 files in main without formatting | `format:check` | fixed | admin `59a3a55`, then `d3a1f11` |
| P-033 | 23.11 | A merge at the owner's direct request is forbidden | 432030de | fixed: a question instead of a ban | 24-fast |
| P-034 | 24.11 | An agent merge into main after a "yes" does not run the full suite | `reference-transaction` | open, risk accepted | none |
| P-035 | 24.11 | The agent could pass `--force` to `task` itself | `task` has no `disable-model-invocation` | fixed: `guard-skill` | 24-fast |
| P-036 | 24.11 | `--force` does not lift ESLint in `pre-commit` | a probe of `finish.mjs` | open: decided not to widen without the owner's word | none |
| P-037 | 24.11 | The author sets the `commit` flag for himself on the owner's word in chat | commits of 24.11, 25.11 | fixed 18.12: the cause is in the transcript `author/c6be2273` (24.11 01:18, 03:06, 03:33; 25.11 12:41): the author piped a made-up `{"command_name":"commit"}` into `node harness/hooks/set-flag.mjs` and called `clearFlag` through `node -e import(lib.mjs)`. Running a hook module from a command is now refused: a runtime and a hook path in one command, a copy of a module, `cd` into the hook folders, `setFlag`/`clearFlag`/`set-flag` outside a pure read; a script from a file that imports them still passes (P-077 class) | 18-gaps |
| P-038 | 24.11 | The admin's deploy does not wait for CI | `deploy.yml` | open, project code | none |

## Knowledge, plan, law

| P | Found | Problem | Evidence | Status | Where |
|---|---|---|---|---|---|
| P-050 | 23.11 | Rule injection on Read never fired: in auto the agent reads through Bash | 0 Read calls | fixed: the hook is removed, the rules are in `tasks.md` | 24-fast |
| P-051 | 23.11 | `get_rules` was called 4 times, all before the code | 432030de | fixed: 10 calls at the plan | 24-fast |
| P-052 | 23.11 | S3 was assigned for any permission | proposal | fixed: only permission logic | 24-fast |
| P-053 | 23.11 | A lesson stays a draft if there was no `/commit` | `_drafts` | fixed: show at once, the owner's "yes" | 24-fast |
| P-054 | 24.11 | A description under the page title: the owner removed it in both sessions | 432030de, 7f42c94a | fixed: the page-description record | `ceb947e` |
| P-055 | 24.11 | The agent picked the wrong place for a menu item, the plan asked, the owner answered "all A" | 7f42c94a, 05:49 | open: a one-off | none |
| P-056 | 23.11 | A load error: a toast or `DataState`, where `ErrorState` is allowed | load-error-open | postponed by the owner; since 25.11 the decision is in the catalog, common to two projects | `4f4c8cb` |
| P-057 | 23.11 | Disputed catalog records stay in `draft` (8 on 23.11; 18 of 72 on 15.12, 54 verified) | the catalog | postponed | none |
| P-058 | 23.11 | References taken from fresh code were rejected by the owner | 23-knowledge | fixed: only early history | `3c067a7` |
| P-059 | 24.11 | `status.md` goes stale, it is printed at start | the session of 24.11 | open | none |
| P-060 | 23.11 | The architecture reviewer referred to an empty knowledge folder | 23-knowledge | fixed | `3c067a7` |
| P-061 | 23.11 | The law referred to OpenSpec, and it was not installed | 23-task | fixed | `eaf6969` |
| P-063 | 25.11 | The vite-platform code comments refer to the spec ("fe6.4 §8"), while the spec now lives only in `data/` (outside git) and in the archive branch | `47ea055b` | accepted: on another machine take the spec from `archive/agent-docs` | 25-vite-platform |
| P-064 | 25.11 | The stack's shared knowledge lay as copies in a project's harness and would have overridden the catalog for a second one | 5 admin records | fixed: moved to the catalog, copies deleted | `4f4c8cb`, `95cdc89` |
| P-062 | 23.11 | 25 questions to the backend, the agent admitted ~9 were needed | 432030de | rejected by the owner as a problem | none |

## Tools and mechanics

| P | Found | Problem | Evidence | Status | Where |
|---|---|---|---|---|---|
| P-070 | 23.11 | zvec-grep does not update the index while vite runs: the watcher holds the folders | reproduced | fixed: `reindex.mjs` asks to close vite | 24-fast |
| P-071 | 23.11 | The benefit of zvec is not proven: 1 call (it hit indexing), then 2 at the plan | transcripts | open: a mirror after 2–3 real searches; installed in vite-platform on 25.11 (3541 files, 14 s), the benefit there is not measured | none |
| P-072 | 24.11 | A false refusal: `prettier --write` in the plan text inside a heredoc | bc85a718 | fixed | `fa37bf5` |
| P-073 | 23.11 | A false refusal on `cat harness/bin/check.mjs` | review | fixed | 24-fast |
| P-074 | 23.11 | `install.mjs update` does not delete files removed from the template | deleted by hand on 24.11 | fixed 30.11: `update --prune` deletes extras in harness/bin, hooks, githooks (with a backup); in skills and agents it only names them; the test `tests/install.test.mjs` | none |
| P-075 | 23.11 | `okf` is not installed: the knowledge base is not checked on commit | `pre-commit` output, again on 25.11 in three repos | fixed 30.11 by the owner's decision: okf is removed, record headers are checked by our own `checkRecord` (`knowledge.mjs`) in the `pre-commit` of the harness and the template; 123 records of three projects and the catalog pass; the test `tests/knowledge.test.mjs` | `core/harness/hooks/knowledge.mjs` |
| P-076 | 24.11 | The context warning was not seen by eye in VS Code | none | **open**: not checked | none |
| P-077 | 23.11 | `-c core.hooksPath=…` bypasses the git hooks, only PreToolUse holds | a probe | accepted. 18.12: PreToolUse catches the word anywhere in the command, `node -e` included; a split string and a script from a file pass, recorded in `tests/shell-rules2.test.mjs` | 23-foundation, 18-gaps |
| P-078 | 24.11 | No protection of `harness/bin` and `hooks` from the agent's edits | reviewers | fixed 15.12: `guard-edit` and the shell rules refuse writes to harness code, session start names files that differ from the harness commit | 15-audit-fixes |
| P-079 | 24.11 | The knowledge test wrote and deleted files in the project folder | the run of 24.11, no traces | fixed: a temporary folder | `tests/` |
| P-080 | 22.11 | No "with / without the harness" measurement | system.md "Effect evaluation" | rejected by the owner on 23.11; blind runs are possible later. **Correction 30.11:** **postponed**, not rejected ("there was no time for experiments"): the plan is in `docs/plans/effect-evaluation.md` | 30-cleanup |
| P-081 | 25.11 | Claude Code asks to append `Co-Authored-By`, the harness hook rejects such a commit: the first attempt in three repos was wasted | 25.11 | open: do not write the line; not added to the law | 25-vite-platform |
| P-098 | 26.11 | `install.mjs link` takes files from the index staged by `prepare`: sandbox edits after `prepare` (knowledge, law, steiger) did not reach the project | diff of sandbox and project: 24 files | fixed 30.11: link picks up the sandbox edits (`git add -A`) before laying out and prints the list; the test `tests/install.test.mjs` | 26-next-app |
| P-099 | 26.11 | steiger does not know the `page` layer (Next): it does not check `src/page` slices, and a "typo" cannot be limited to a folder (`files` has no effect: the rule looks at all of `src`) | the measurement of 26.11 | accepted: the rule is off in the Next stack, imports are held by ESLint boundaries | 26-next-app |
| P-100 | 26.11 | `next dev` started by the agent writes its own block into `AGENTS.md`/`CLAUDE.md`: it would change the harness law | `generate-agent-files.js`, Next 16 | fixed: the block verbatim in the harness `AGENTS.md` (`hasCurrentAgentRules` = true); after a Next update dev will refresh the block: an edit in the harness | 26-next-app |
| P-101 | 26.11 | The auto mode classifier rejects copying into the template and the project cleanup commit, although the plan with them was approved | 2 refusals on 26.11 | open: it passed after the owner's "do it yourself"; stack files go through Write | 26-next-app |
| P-102 | 26.11 | In next-app the test `catalog-premium.test.tsx` failed even before the harness: the full suite is red, pre-push will not let `main` through | `--full` of 26.11, a separate run gives the same | fixed: the test renders the AI stub directly (the tabs are hidden in `23ffd38`), `811e15c`; the full suite 741/741 | 26-next-app |
| P-103 | 26.11 | The message hook rejected a commit after a green full suite: a repeat commit on the same code ran the full suite again (10 min), the "already green" cache did not work | 3 runs of 619 / 419 s | fixed 27.11 on the owner's "a": a commit to main is a fast check (48 s), the full suite is at the push; the key of the full one is the file contents, a green on the same code is not repeated | 26-next-app |
| P-104 | 26.11 | `catalog.test.tsx` (S7.8) and `documents.test.tsx` fail under load: the list does not keep up with the 1 s `findAllByRole` | alone 4/4 and green; in the full run once each | fixed 30.11 (project commit `6e9355b`): the first wait after render in catalog.test and cart.test is 5 s, like the neighboring catalog tests; documents.test waits for the active button (c97c836). Two runs in a row 13/13. chat-center.test (1 time) was not examined | 26-next-app |
| P-105 | 27.11 | The next-app harness index holds 177 files of the search index `harness/knowledge/.zvec-grep/`: zvec-grep started from `harness/knowledge` puts the index there, only the root `/.zvec-grep/` was excluded; the next harness commit would have carried them away. `update` did not refresh the exclude lists after a manifest edit | harness `git status` of 30.11 | fixed 30.11: `/harness/knowledge/.zvec-grep/` in `harnessExclude`; `update` rewrites the exclude lists like `link`; the files are removed from the index and from disk | `scripts/manifest.json`, `scripts/install.mjs` |
| P-106 | 22.11 | `CLAUDECODE` in the Orca terminal is not checked directly (Orca was not running). The error is safe: the owner's commit would be rejected with an explanation | system.md "Open questions" | **open**: not checked | 30-cleanup |
| P-107 | 23.11 | PowerShell rules with a pattern: with the permission `PowerShell(git commit:*)` the command in a probe failed before starting ("malformed syntax… pwsh exited with code 1"), with a permission for all of `PowerShell` it passed. Check `deny`/`ask` with a pattern; if they break, PowerShell bans and requests go through PreToolUse (`deny`/`ask`) | the probe of 23.11 | **open**: not checked | 30-cleanup |
| P-108 | 22.11 | How Orca deletes a worktree: `git worktree remove` does not touch the junction's contents (checked), Orca's own recursive deletion is not checked | journal 23.11 (junction) | **open**: see `docs/plans/orca.md` | 30-cleanup |
| P-109 | 22.11 | Which shell Orca uses to start the Setup Script on Windows; whether `ORCA_ROOT_PATH` exists | none | **open**: see `docs/plans/orca.md` | 30-cleanup |
| P-110 | 22.11 | Whether zvec-grep follows a junction (in a worktree); it does respect `.ignore` | none | **open**: not checked | 30-cleanup |
| P-111 | 22.11 | Whether zvec-grep and CodeGraph can be registered only in `.mcp.json` (without global registration by the installers) | installs of 23–26.11: both in the harness `.mcp.json` | **open**: global registrations not checked | 30-cleanup |
| P-112 | 22.11 | The zvec-grep background server stays on `127.0.0.1:7999` without a password after MCP closes: is a token needed (`ZVEC_GREP_SERVER_TOKEN`) | decisions 24.11 item 5: the `knowledge` MCP has no server on 7999 | **open** for zvec-grep itself | 30-cleanup |
| P-113 | 22.11 | The CodeGraph background process lives after MCP closes: does it get in the way of deleting a worktree | none | **open**: not checked | 30-cleanup |
| P-114 | 22.11 | How long ESLint of one file takes through `eslint_d` (a warm process) with the project's type-aware rules. If long, an own node server with ESLint loaded; do not turn off type information | journal 2026-11 | **open**: no measurement | 30-cleanup |
| P-115 | 22.11 | Does PostToolUse see that a tool was called by a subagent and not the main agent (for counting injections) | none | **postponed**: there has been no injection hook since 24.11 | 30-cleanup |
| P-116 | 22.11 | Does `openspec init` write its own blocks into AGENTS.md/CLAUDE.md | journal 2026-11: "it does not write into AGENTS.md/CLAUDE.md (checked)"; `openspec init` is not needed in projects | fixed: the answer exists | 30-cleanup |
| P-117 | 22.11 | Where the old `old-admin/.claude` and `docs/architecture` are (the old structure `D:\Projects\web\...`): sources for the catalog | system.md "Sources for filling": not found | **open** | 30-cleanup |
| P-118 | 22.11 | Recheck the Uvik SDD Benchmark source (the research finding about specs) | system.md "Main research findings" | **open** | 30-cleanup |
| P-119 | 22.11 | The absolute paths `D:\projects\...` in MCP, the Orca setup, hooks, catalog injection break on another machine or disk. Move into one variable/config | system.md "Later" | **open** | 30-cleanup |
| P-120 | 22.11 | The skills `task-triage`, `gather-context`, `learn`, `harness-init` are described in system.md and SETUP, while in the template they are empty folders | `check-docs.mjs` 30.11 | **postponed**: the folders are deleted, the idea is in `docs/plans/skills.md` | 30-cleanup |
| P-121 | 30.11 | system.md is 521 lines, loaded via `@` into every template session; the docs diverged from the code (nonexistent scripts and skills, the manual "Mechanically forbidden" table ≠ `forbidden.mjs`) | a review by two subagents on 30.11, `check-docs.mjs`: 17 mismatches | fixed 30.11: a map + the mechanics README + `check-docs.mjs` on the template commit | 30-cleanup |
| P-122 | 22.11 | A warm `eslint_d` on every edit (PostToolUse) is described in system.md and SETUP, while `settings.json` has no PostToolUse hook | a subagent review on 30.11, `settings.json` | **open**: marked in the docs as "planned, no hook" | 30-cleanup |
| P-123 | 22.11 | The `backend-node` stack is described (layers, dependency-cruiser), while `stacks/backend-node/` holds only `.gitkeep` | a subagent review on 30.11 | **open**: marked in the docs as "empty" | 30-cleanup |
| P-124 | 30.11 | The harness knows one project at the git root: a repo of subprojects of different stacks (Next + Python) cannot be installed with one harness | next-python-app: the harness landed in `frontend/` | fixed 30.11 (not checked on Windows): `check.json` with `units`, `install.mjs --unit`, the `backend-python` stack | 30-units |
| P-125 | 30.11 | In `tests/shell-rules.test.mjs` a comma is missing after `[null, 'git worktree add ../x']`: the next element is read as an index, one case is not checked | reading the file 30.11 | not confirmed 15.12: the element is the last in the array, no comma is missing | 15-audit-fixes |
| P-126 | 30.11 | Windows App Control on the owner's machine blocks unsigned compiled modules and launchers: mypyc of mypy (`librt`, `ast_serialize`), Rust of grimp, `.exe` from `.venv/Scripts`: "DLL load failed" / "Failed to spawn" | the next-python-app install 30.11 | worked around in the project: mypy 1.18 from source, import-linter 1.10 + grimp 2.5 (no Rust), tools through `python -m` (the `.exe` launchers are blocked too); the stack's `importlinter.ini` is compatible with the old version | 30-units |
| P-127 | 15.12 | The `draft → verified` gate rested on an agreement: the agent could write `status: verified` itself, and `get_rules` trusts the status | audit 15.12 | fixed 15.12: without the `commit` flag `guard-edit` and the shell rules refuse it; a git-level check adds nothing, because the agent commits only with that flag | 15-audit-fixes |
| P-128 | 15.12 | The FSD import barrier is the project's ESLint `boundaries`: the template does not ship it, and a new project without it has no import check | audit 15.12 | fixed 15.12 as a warning: the fast check names a missing `eslint-plugin-boundaries`; the config stays the project's | 15-audit-fixes |
| P-129 | 15.12 | `update` overwrites `.claude/settings.json`: project permissions are lost | audit 15.12 | fixed 15.12: project permissions and `env` go to `.claude/settings.local.json`, which `update` never touches | 15-audit-fixes |
| P-130 | 15.12 | The upstream `openspec-*` skills point to `/opsx:*` commands that are not installed | audit 15.12 | fixed 15.12: a line in `AGENTS.md` says to name the skill; the upstream texts are not edited | 15-audit-fixes |
| P-131 | 15.12 | The 8 harness ESLint rules are `warn`, while records say `enforcement: eslint:` | audit 15.12 | accepted 15.12, the owner's decision: `warn` on purpose for convenience; README and system.md say that `enforcement` means "a rule exists", not "blocks" | 15-audit-fixes |
| P-132 | 18.12 | `.git` is open to the agent: `core.hooksPath` lives in `.git/config`, and neither `guard-edit` (Edit/Write) nor the shell rules (`sed -i`, `>>`, `git config --remove-section core`) refused writing it | reading the code 17.12, an independent review 18.12 | fixed 18.12: `guard-edit` refuses any `.git` path (any repo, any case); the shell refuses a `.git` path in any command that is not a pure read (excludes like `find -not -path` do not count), `cd` into it, `git config --edit`, removing or renaming the `core` section; and `guard-shell` checks `core.hooksPath` before every command, letting only reads through while it is off. A script from a file can still change `.git` and commit in the same run; the next command is refused (P-077 class) | 18-gaps |
| P-133 | 18.12 | The agent marker could be removed inside `node -e` (`delete process.env.CLAUDECODE`, `os.environ.pop`): the rule checked the forms `VAR=`, `unset`, `env -u` | `judge()` on a copy, 17.12 | fixed 18.12 for what the command names: a mention of the marker in a command that is not a pure read is refused. A script from a file, a computed name or a child process with a rebuilt environment still drops the marker (accepted, P-077 class) | 18-gaps |
| P-134 | 18.12 | Codex has no agent marker: its commits pass as the owner's | system.md, accepted risks | **open** until a live check: `HARNESS_AGENT=1` through `shell_environment_policy.set` in `~/.codex/config.toml`, SETUP.md 5.5 | 18-gaps |
| P-135 | 18.12 | Codex has lifecycle hooks now (`features.hooks`, `hooks.json` or inline `[hooks]`): a guard like `guard-shell` for Codex may be possible | Codex config reference, 18.12 | **open**: not evaluated | none |

## Wrong diagnoses

| P | Claimed | Refuted by |
|---|---|---|
| P-090 | zvec breaks Cursor | the same error outside Cursor's working folder; the cause is the vite watcher (P-070) |
| P-091 | vitest fails because of machine load | the cause is the letter `d:` (P-010): the same test from `D:` is green |
| P-092 | the fast check is slow: ESLint on 13 files 131 s | the same night the whole project took 29 s; the machine was slow (prettier then 17 s instead of 1). The spread of the same run is from 29 to 420 s (P-011: 420 s under the author's and vite's load); why the machine was slow is not established |
| P-093 | the checks in the first task took "~54 min" | a sum of overlapping intervals; the union is 32.2 min |
| P-094 | the agent cannot set `--force` | it can, through Skill (P-035) |
| P-095 | injection works | checked by asking the agent directly to use Read |
| P-096 | the ESLint cache will speed it up | the same run 31 and 189 s, the difference is load |
| P-097 | "the 120 s limit was set by the owner" | the author proposed it, the owner agreed with the answer "6a"; later it became 3 min |
