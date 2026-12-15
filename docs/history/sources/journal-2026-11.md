# The system.md journal for November 2026

Moved verbatim on 2026-11-24, do not edit. The meaning and numbers are in the iteration files, [README](../README.md).

## Change journal

**2026-11-22, audit:** the harness is fully private; Claude Code is the main one; `openspec/` is in the harness (change = branch, archive after the merge); drafts in `_drafts/` outside search; the law is two files via `@`; bans in `settings.json` + a table in INVARIANTS; extra linting in `harness/lint/` (ESLint is code and imports, steiger is structure); the harness git hooks via `core.hooksPath`; `.ignore` for the visibility of `harness/`; priority knowledge > catalog; the `enforcement` check; the path knowledge → catalog; search: zvec-grep is meaning, CodeGraph is symbols, Grep is strings; Aegis stays; `harness-init` only verified facts; explicit commands; the harness is committed in `/commit`.

**2026-11-22, second and third passes:** hooks in the harness repo too; `/commit` also commits the template and updates `status.md`; the harness push on a push of any branch; "Effect evaluation" with metrics from the transcript and a record in `experiments/`; "Later" and "Accepted risks"; `.claude/skills` is a junction; reviewers on sonnet; gitleaks and the law's line limit.

**2026-11-22, an end-to-end check by scenarios:** "done" = a green `/check`; the "full suite" in one place; typecheck is the project's command (`tsc -b` in the admin); `/e2e` separately; MCP only in `.mcp.json`; install order: linking before the tools.

**2026-11-22, external review (another model) + a check against the Claude Code docs and the admin repo:**
- Commit protection moved to git hooks: `HARNESS_AGENT=1` from `settings.json → env` + a flag. `git commit` was removed from `permissions.ask`: per the docs `ask` asks even when the hook says "allow", and the promise "without a repeat question" was unfulfillable.
- The hook filter `Bash|PowerShell`: Claude Code on Windows has a separate PowerShell tool, and the bans were bypassed through it.
- Flags are outside the project (`~/.harness-state/<hash of the normalized --show-toplevel>`); set by `UserPromptExpansion`; `harness/.state/` is gone.
- `core.worktree = $P` in `$H`: a harness commit always comes from the main folder (in a worktree `--work-tree=.` committed old copies); after deleting the sandbox `$H` does not show "everything deleted".
- The leak guard in the project's `pre-commit` and `commit-msg`: manifest paths, harness markers, `eslint-disable` of harness rules (otherwise the project's CI fails with "Definition for rule not found" and reveals the harness). A single path manifest.
- Stop checks nothing any more (the agent did not see its output); ESLint of the changed file goes in PostToolUse with `additionalContext`.
- Knowledge injection by a PostToolUse (Read) hook by `paths`: a separate build step.
- `prettier --check` in the full suite (the admin's CI checks the format); `prettier --write` of the changed files in `/commit`; a block on `build`/`format`/`codegen`/`--fix`/`--write`.
- Claude Code auto-memory is off (`autoMemoryEnabled: false`).
- Harness code is only `.mjs`, passes the project's lint (the project's `eslint .` checks `harness/`); `steiger.config.mjs`.
- `merge.ff false`, `pull.ff only`, `pre-merge-commit` removed: the repo has a second author, the last line is the main `pre-push`.
- The `/commit` flag is cleared after the last commit (earlier: before the template commit); hooks on the template `$T`; the catalog has only anonymized examples.
- Effect evaluation: the harness/template/MCP sha at task start in `proposal.md`, archives by them; `--mcp-config .mcp.json` (`--strict-mcp-config` alone is not enough); `npm ci` and indexing; blind A/B; no interventions; the original task wording; 2–3 runs per condition; the main metrics are objective.
- Small ones: `cd $P` before `h checkout`; the harness `pre-push` without recursion; `$CLAUDE_PROJECT_DIR` in hook commands; the "Mechanically forbidden" table is generated.
- The full suite is one script `harness/bin/check.mjs`: it also writes the diff hash (the agent is forbidden to write to the flag folder, otherwise nobody could write the hash).
- The second external review: harness rules only in its own `harness/*` plugin (in a flat config a same-named rule replaces the project's setting entirely); `reference-transaction` against moving branches around `pre-commit` + `ask` on destructive commands; knowledge injection: accounting reset after compaction, main agent only, a filter by `harness.stack`; `eslint_d` for PostToolUse; leak markers only in added lines; `/check` saves the diff hash, `/commit` warns about changes after it; hidden tests of the solution as the main metric, a blind assessment by the exported diff; commands through `!` inherit `HARNESS_AGENT`.
- An end-to-end check after the edits: `prettier --write` is allowed with the `commit` flag (otherwise `/commit` blocked itself); the `commit` flag is under three keys (worktree, main folder, template), otherwise `/commit` from a worktree does not commit the harness; a block by npm script names and not by the word `build` (`tsc --build`); run folders come from `git archive` and not a worktree (otherwise the history with the future solution is visible); `harness.template` in the config.

**2026-11-23, foundation probe (a temporary repo, git 2.56, Claude Code 2.1.318):**
- Flags: `UserPromptExpansion` and `UserPromptSubmit` fire on `/check` (in `claude -p`), the first gives the command name and arguments; `/check` inside ordinary text does not trigger `UserPromptExpansion`; the model did not call a skill with `disable-model-invocation` itself.
- Marker: `HARNESS_AGENT` from the project `env` reached neither the hooks nor `pre-commit` in the probe; through `--settings` it did (Bash and PowerShell). `CLAUDECODE=1` is present in Bash and PowerShell by itself → the main marker is it.
- `reference-transaction`: `merge`, `reset`, `rebase`, `cherry-pick`, `revert` are rejected; `checkout`, `fetch`, `stash`, `worktree add` pass. Fixed: comparing against the real branch value (with `-f`/`-D`/`update-ref` stdin has zeros: the first version let them through and broke `stash`); a refusal does not roll back the working folder → a block in PreToolUse before the start.
- `core.hooksPath` is absolute: a relative one was silently bypassed four ways, including a commit from a worktree without a copy of the harness.
- `-c core.hooksPath=…` bypasses everything: only PreToolUse holds (the risk was accepted earlier).
- git hooks: an sh entry + `.mjs`; the owner's commit 0.33 s against 0.7 s with node on every call and 0.07 s without hooks.
- junction: `git clean -fdx` and `git worktree remove --force` remove the link, the contents are intact; with an exclude `git add -A` in a worktree is clean. `git add -f` and `add -A` without an exclude pass through the junction as through a folder → caught by the leak guard.
- ESLint 9: a same-named rule in the harness config replaced the project's setting entirely, an own plugin did not. The decision is confirmed.
- An interactive session in a trusted folder (auto mode): `UserPromptExpansion` fired on `/check`; `HARNESS_AGENT` from the project `env` reached the Claude hooks and `pre-commit` (a commit via Bash), `CLAUDECODE=1` too.
- On a silent refusal of `pre-commit` the agent began to dissect the hook and proposed `--no-verify` → the refusals of git hooks print the reason and what to do.
- With attribution not switched off the agent added `Co-Authored-By` itself → the setting is needed; `commit-msg` is the second line.
- Auto mode became the default mode. Per the docs `ask` and `deny` apply in it ("Explicit ask rules still force a prompt"): the scheme does not change; wide `allow` rules like `Bash(*)`, `PowerShell(*)` and starting package-manager scripts are reset in it.

**2026-11-23, step 1 (template, installer, search; checked on a temporary admin copy, the admin itself untouched):**
- `install.mjs` has two commands: `prepare` (copies, leaves existing files alone) and `link`. Between them the owner looks and commits `$H`. `link` refuses if the project tracks harness files, there is a foreign `core.hooksPath`, the harness commit has paths outside the manifest, or the project holds other versions of the files (edits are not lost).
- The project's `.gitignore` outranks the `$H` whitelist → `harness/bin/stage.mjs` + the path check in the harness `pre-commit`.
- `.ignore` is checked: Grep sees `harness/knowledge/`, `_drafts/` it does not; `openspec/` and `.agents/` it does not either.
- CodeGraph 1.6.2: the admin index ~20 s, 75 MB, the project's git does not see it; a new file in the answer after ~2 s; one tool `codegraph_explore`, an answer to a simple question ~23 K characters, the server instructions ~6.7 K: account for it in "Effect evaluation".
- Versions are no fresher than two weeks. `--no-telemetry` does not exist in 1.6.2 → `CODEGRAPH_TELEMETRY=0` in `.mcp.json`.
- zvec-grep did not work: it needs a postinstall, and the machine has `ignore-scripts=true`. The decision is the owner's.
- The catalog: 53 records, all `status: draft`, not injected until the owner checks. The MCP documents (17 files) are moved at step 3 together with the MCP rework, so there are no two copies. The `old-admin/.claude` rules (referred to by antipatterns v2) were not found on the machine.
- Flags over the IDE extension protocol (`stream-json`, without the window itself): `UserPromptExpansion` fired on `/check`.
- `CLAUDECODE` on the owner's machine: not in the Windows variables, not in the Cursor settings, the Claude extension puts only `CLAUDE_CODE_SSE_PORT` into terminals, Cursor is started from the explorer → the marker should not exist in Cursor terminals (a conclusion from indirect data). The owner's IDE is Cursor, not VSCode.

**2026-11-23, step 2 (guard; checked on temporary repos and an admin copy):**
- zvec-grep 0.3.0 works (the owner allowed the install script only for it). The model is downloaded once; no network connections noticed during reindexing and search (polling about every ~0.1 s: a short connection may be missed). It sees `harness/` and `openspec/`, `_drafts/` it does not (it respects `.ignore`, does not respect `info/exclude`). Updates on a query with `--refresh wait`; the MCP server updates in the background by default. The tool is `zvec_grep_search`, the `root` parameter is mandatory.
- The ESLint plugin: 8 rules, all warn. Each fires on a sample; no project findings are lost (12 of 12). In the admin: 231 warnings: `no-generated-enum-value` 177, `no-converters-reexport` 24, `no-raw-button` 22, `no-double-cast` 7, `one-inject-endpoints-per-file` 1.
- steiger: 304 warnings (`insignificant-slice` 183, `segments-by-purpose` 119); with the full rule set it took 2 min, with selected rules 11 s.
- git hooks: the scenario matrix is passed (agent, owner, flag and its expiry, leaks, Cyrillic, a partial commit, worktree, harness, template, a push that carries the harness).
- Added: `harness/check.json` (the full suite's commands: the machine needs them not from the `AGENTS.md` text), `scripts/lists.mjs`, `template/tools`, the harness `info/attributes` (`eol=lf` for hooks: with CRLF sh does not run them). The list of Aegis rule ids was replaced by the word `aegis`: short ids would give false positives.
- gitleaks 8.30.1 is mandatory for a harness and template commit; `okf` does not exist yet (step 6): the hook warns and skips. Aegis is not named in the "Build order": `check.mjs` will run it when rules appear.
- The full suite on an admin copy: catches a type, linter, format and test error (checked with deliberately introduced ones). The time depends strongly on machine load (2–4 GB free of 15.6): typecheck 154–260 s without incremental and 0–7 s with `--incremental` without changes or with one new file (87 s in a loaded run); eslint 31–189 s; steiger 11–79 s; tests 125–244 s on 4 processes. The default process count runs out of memory → `--maxWorkers=4` in `check.json`.
- The admin's tests are flaky on this machine: over three finished full runs (one through a junction) different tests failed (4, 2 and 1 of 977), some on the 5 s limit; alone they do not always pass. The code is unchanged, the harness rules do not affect tests. The decision on the limit is the owner's.
- Write `check.json` and harness code with backslashes not through a Bash heredoc: the slashes get lost.

**2026-11-23, step 5 and the install into the admin:**
- `link` installs from the `$H` index, without a commit: the owner reviews first. `update` overwrites only shared files (`githooks`, `hooks`, `bin`, skills, reviewers, `settings.json`) and the "Mechanically forbidden" table, putting the previous versions into `~/.harness-state/backup`; it does not touch project files, it shows differences.
- The Claude Code hooks, the commands `/check`, `/e2e`, `/review`, `/commit` and the reviewers work in a live session (checked on a test repo). Command parsing is a table of 98 cases.
- PowerShell bans and requests are only in the hook (the `PowerShell(...)` patterns in rules broke the start).
- The `check.mjs` failure logs go to a temporary folder: the flag folder is closed to the agent.
- The harness does not get into the Docker image: `COPY . /app` goes to an intermediate stage, only `dist` goes to the final image.
- Tests: the admin has `isolate: false`, the probable cause of failures in the common run (not proven). Batches: 4 took 286 s, 8 took 308 s against 162 s without them, no failures in these runs at all → batches are off (`batches: 1`), the restart of failed ones remains.
- Do not check the protection with a real `git commit`/`git branch -f` in a working project: if the hook does not fire, the probe itself breaks the ban. To check use `git hook run pre-commit`.
- The full suite (`--full`) on an admin copy is green for the first time: 322 s (typecheck 14, eslint 115, steiger 45, tests 148); one flaky file, `publish-bot-post.test.tsx`, passed on a separate restart.
- `update` is checked on the real admin: it updated one shared file, the project's git is clean.
- zvec-grep in the admin (disk D) does not finish the index: `move segment directory failed`, three attempts of three; on a copy in Temp it worked. Probably Cursor holds the folder: not proven.

**2026-11-23, steps 3–4 (knowledge; checked on an admin copy and in live sessions, delivered into the admin through `update`):**
- The catalog is sorted by the owner: 37 `verified` (34 fit the admin), 16 `draft`: 8 disputed, 4 for Next, 4 for backend. For form-keys, auth-readiness, pure-get-snapshot Vite was removed from `scope`: in the admin the form keys are camelCase, there are no guests, `useSyncExternalStore` is not used. A list error is an `ErrorState` with a retry, the 16 toast places in the admin are debt.
- Injection on Read: up to 3 records and 4000 characters per read, each record once per session for the main agent, again after compaction and `clear`; it is injected for a subagent but not counted (`agent_id`). The hook takes ~0.13 s. After reading a typical widget to the end the agent gets ~4.7 K characters.
- `scope` may be a list; a project record replaces a catalog one with the same file name.
- The rule `no-generated-enum-value` does not check `mock/` and `handlers/`: 177 → 3 warnings, 57 from the harness in total.

**2026-11-23, the commit format (the owner's decision):**
- Conventional Commits types without scope; the body is blocks by meaning, every bullet has its own file (rejected: a scope at the start of a bullet, blocks by FSD layer, paths in a block title: unclear what refers to what), mandatory in the project commit from the agent; the language is English, as in the admin's history. Checked by `commit-msg`.
- The `model` field of a command works for one answer (checked), while `/commit` can span several → the message is written by the subagent `commit-writer` with `model: sonnet`; outside `/commit` it is blocked.
- The message is passed through `git commit -F <file>`: bullet text in the command would falsely trigger the command rules.
- The commit format was removed from `INVARIANTS.md`: it keeps who commits and who pushes, how to write is in `commit-writer.md`, what is rejected is in `commit-msg`. The types are written twice (hook and subagent), the match is checked by the template's `pre-commit`.

**2026-11-23, the reference for the architecture reviewer:**
- A hole: the reviewer referred to an empty `harness/knowledge/`, did not get the catalog, `get_rules` was unavailable to it, and injection gave subagents the same 3 records every time. Fixed: `get_rules` in `tools`, accounting of what was given by `agent_id`, the source order (invariants → records → a `Pattern` reference), neighboring code does not count as a reference, a "No reference" section.
- Checked on a copy with real changes: the reviewer called `get_rules`, referred to records, and put 3 places into "No reference". Once it still referred to neighboring widgets as a reference.
- The admin's 8 references are confirmed by the owner (`harness/knowledge/patterns/`). They were taken from the early history (projects, orders, user-groups): fresh candidates chosen by formal features were rejected by the owner. Not all samples from the v2 documents were taken: `channel-tag` contains backend codes rewritten by hand, `entities/content` and `entities/channel` export converters, `ban-channel` and `delete-user-group` do not show the backend's error text.
- Backend enums: new code is from generated, old code is not touched (the owner's decision). In the admin, generated values are used by 11 files of 83 with `*_BACKEND`; an example of debt is `channel-status` (numbers by hand while `ChannelStatus` is in generated).
- Not decided by the owner: a load error, a toast or `DataState`; where `ErrorState` is allowed. Recorded as an open question (`decisions/load-error-open.md`), the catalog's list-error-state returned to `draft`.
- Page reset: in the filter handler or by a subscription: both ways.

**2026-11-23, structure rules (the owner's decision; `stacks/frontend-vite-fsd/structure.rules.mjs`):**
- `no-void-in-props`, `no-pass-through` (except `pages`), `file-size`, `jsx-complexity` are errors; `jsx-complexity-hint` is a warning. `shared` is excluded from size and JSX. The thresholds are from a measurement of the admin's 3317 files; the owner's references score on no feature.
- Lines alone are not enough: a second feature by file kind is needed; overloaded JSX is 3 features of 5. A condition counts if the branch draws JSX and it is not inside an object or array (a config): 309 of the admin's 567 conditions; 4 components instead of 5.
- Old violations are an ESLint built-in list (`harness/lint/suppressions.json`, ESLint ≥ 9.24): growth or a new file is an error, what was fixed is not. A remark is given for every step above the threshold, otherwise growth inside a bad file is not visible. Only the owner edits the list (a hook). Without the list file ESLint with this flag fails with code 2 → the flag is added only if the file exists.
- The meaning of an extraction is not checked by the linter: the record decompose-by-meaning and an item of the architecture reviewer.
- Checked: 57 samples, 12 commands, a run over the admin copy matched the measurement (16 / 11 / 4 / 14 / 0), the ratchet is 7 scenarios.
- The harness `pre-commit` looks for the `enforcement` rule in all `harness/lint/` files, not only in `eslint.harness.js`.

**2026-11-23, OpenSpec and the task entry:**
- There was a gap: the law referred to OpenSpec, and it was not installed (step 6). 1.16.1 is installed (the 2.x versions are younger than two weeks and pull skills from GitHub). The skills and `config.yaml` are in `core/`, `openspec init` is not needed in projects; it does not write into `AGENTS.md`/`CLAUDE.md` (checked).
- The `task` skill is the entry: size S0–S3, `get_rules`, a reference, questions as a table, a plan. Our rules are in `openspec/config.yaml` (`context`, `rules`, `operations`). `task-start.mjs` writes the state at start; the MCP sha is no longer needed: MCP is inside the harness.
- Checked on a copy by a live task, "promo code filter by status": S2, a branch, proposal + specs + design + tasks, `validate --strict` passed, the code untouched. The plan found that the API cannot filter by status and raised it as a question; the reference is `projects-list`. The agent did not call `get_rules` itself: the rules came by injection.
- `.ignore`: `!openspec/` (Grep sees the plans). The word `openspec` is a leak marker.
- zvec-grep in the admin: the guess about Cursor was not confirmed: 3600 generated files are indexed both in the workspace folder and outside it; in the admin the error is stable (5 of 5). A junction instead of `.zvec-grep` is not accepted. The cause is unknown.

**2026-11-24, changes after the first task (decisions: decisions-2026-11-24.md; checked on a copy, delivered into the admin through `update`):**
- Stages 1–5 of the "Stages" section and the stage 0 law are done. Deliberately not done: the index mirror, a ban on direct `vitest`, `/merge --force`.
- Deviation: `test.mjs` runs the tests next to the code, not `vitest related`. A measurement in the admin: `related` for an entity is 56 files, 129 s against a 120 s limit; the tests of its slice take 44 s.
- Of the 45 s run of one small test, 43 s is `setup.ts` (it loads all mocks), `related` adds 30 s. Two runs at once take 265 s.
- Merge: without a flag a refusal; after a question to the owner FF and an ordinary one pass, `reset`, `branch -f` and a commit with the same flag are rejected.
- `finish --force` does not lift ESLint in `pre-commit`: it lifts only types, format, steiger.
- The full suite at the end of the plan is run by the agent, the test run limit 120 s → 3 min (the owner's decisions): tests next to the code do not see distant breakages, and CI is too late; 120 s would have stopped a live run under load.
- `reindex.mjs` in the admin with vite closed: 7 s, 82 files.
- Not checked in a live session: how the context warning looks for the owner, the work of the new skills as a whole.

**2026-11-24, measurement: the same post-tracking task on the new harness (a branch from the same base, without hints):**
- Implementation: 74 → 21 min, weight 4.97 → 1.51 M, requests 84 → 30, context 287→431 → 48→290 K, checks ~54 → ~12 min, 37 → 9 min per 1000 lines. The whole task with the plan 6.3 → 2.5 M. The "minus a third" threshold is passed.
- Measurement bounds: one task; the machine is free; the backend answers are ready; up to 26 of the 74 min were a broken vitest start (`d:`), without them 48 against 21.
- Code: 23 files coincided; the new version is cleaner by the rules but bigger (968 lines against 792 without tests and mocks). The owner kept the new one.
- Fixed by the facts: `--full` does not run the tests with red static checks (4.5 min were wasted) and such a run does not count against the limit; heredoc text with a quoted tag that cat or tee writes into a file does not count as commands (a false refusal on `prettier --write` in the plan text); the page-description record (the owner removed the page description in both sessions).
- Not fixed: the implementation context grows to 290 K: references are read whole.
