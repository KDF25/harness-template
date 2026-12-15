# 2026-11-30 · Template docs: a map instead of 521 lines, doc checks; okf removed; `.zvec-grep` in knowledge

| | |
|---|---|
| Period | 30.11 |
| Versions | template `9cf90cd` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | **done, not committed**: commit on the owner's word |
| Sources | `author/c6be2273`; two reviewer subagents (the plan and a critique of the plan) |

## Was

- `docs/system.md` was 521 lines, loaded via `@` into every template session. Design and plan/history were mixed. It diverged from the code: the skills `task-triage`, `gather-context`, `learn`, `harness-init` were empty folders; `scripts/orca-setup.mjs`, `scripts/experiment.mjs` did not exist; the manual "Mechanically forbidden" table ≠ `scripts/forbidden.mjs`; duplicates with SETUP. `check-docs.mjs` at the start: 17 mismatches.
- okf has not been installed since 23.11: knowledge records were not checked on commit (P-075).
- The index of the next-app harness held 177 files of `harness/knowledge/.zvec-grep/` (P-105).

## Decided [owner's decision]

- Remove okf, keep our own record header check: yes ("1a").
- Remove `.zvec-grep` from knowledge ("if it should not be found").
- Docs: a map + the mechanics README next to the code + a check on the template commit; no generator (the reviewers' critique); first a test, then the move ("all fine").
- "Effect evaluation" is **postponed, not rejected** ("there was no time for experiments"): a correction to P-080.
- A copy for chat is needed, as a separate command with the path as an argument.
- No loss of context: what leaves system.md is moved.

## Rejected

A generator of `reference.md` from headers (extra code for one owner, any header edit blocks the commit until a rebuild); doc checks in the shared `pre-commit` without a separate script (they would spread to all projects).

## Where it was moved from system.md

| Section | To |
|---|---|
| Effect evaluation, the sha in `proposal.md` "why", `experiments/` | `docs/plans/effect-evaluation.md` |
| Orca worktree (+ SETUP §7) | `docs/plans/orca.md` |
| harness-init, knowledge drafts, empty skills | `docs/plans/skills.md`, P-120 |
| Open questions, "Later" | `problems.md` P-106…P-119 |
| The full suite of checks, task tests, flags, Claude Code hooks, the git hook table | `core/harness/{bin,hooks,githooks}/README.md` |
| Build order, sources for filling, the manual "Mechanically forbidden" table | below, verbatim |

### Build order (verbatim from system.md)

**Freeze (since 2026-11-23):** this file changes only by facts from installs; every fact goes to the [history](history/README.md).

0. A foundation probe on a temporary repo: command flags, the agent marker, `reference-transaction`, junction, ESLint flat config. **Done 2026-11-23**, results in the journal; the remainder is in "Open questions".
1. core + catalog from next-app, analytics and MCP; `scripts/manifest.json` + `scripts/install.mjs`; zvec-grep and CodeGraph right away, indexing at install (search is needed from the first task).
2. Guard: `harness/lint/` (eslint.harness + steiger) for antipatterns the machine can catch; the harness git hooks (project, `$H`, `$T`) with commit protection by the agent marker and the leak guard.
3. MCP serves the catalog by `paths`.
4. Knowledge injection by a PostToolUse hook (Read).
5. The remaining Claude Code hooks + `settings.json` (permissions, env, autoMemory off) + skills `/check`, `/e2e`, `/review`, `/commit` + reviewers.
6. OpenSpec; knowledge record checking is our own `checkRecord` (okf cancelled 30.11).
   **Order since 2026-11-23 (owner's decision):** 1 → 2 → `update` → 5 → link into the admin → 3 → 4 → the rest. MCP and injection are built on the live admin.
7. `scripts/orca-setup.mjs` (junction + `git clean` checked in a probe).
8. `scripts/experiment.mjs` + `scripts/metrics.mjs` → a series of runs per "Effect evaluation". Only after steps 1–6: without them there is nothing to compare.

At each step, a couple of real tasks in vite-admin, so the step does not break work; the effect is measured at step 8.

### Sources for filling (verbatim from system.md)

- `D:\projects\main\<group>\next-app\docs\antipatterns.md` (≈60 items, ❌/✅ format), `engineering.md` (a table of patterns with samples), `decisions.md` (D1–D55), `audit/`: the main source of catalog/frontend (anonymize for the catalog).
- `D:\projects\main\<group>\analytics-service`: the constitution, hierarchical AGENTS.md, dependency-cruiser, red→green, two reviewers → core and backend.
- `D:\projects\main\self-project\react-rules-mcp\src\entities\rules\config\`: 5 domains, 12 JSON patterns, 17 md (move into the catalog; discrepancies with the projects are decided by the owner, for example the error toast in `rtk-query-pattern.md` against antipatterns §6.15). i18n depends on the stack: next-intl for Next (next-app), react-i18next for Vite (vite-admin); this is not a discrepancy but `scope: stack:<name>`.
- Not found: `../old-admin/.claude/CLAUDE.md` (the reference's antipatterns) and `../old-admin/docs/architecture/` (the index of references).

Do not use the draft `templatez.zip` from the start of the chat: it is outdated.

Location: the template is `D:\projects\harness\template`; the projects' harness repos are `D:\projects\harness\<group>\<project>` (the first: `<group>\vite-admin` for `D:\projects\main\<group>\vite-admin`).

### The manual "Mechanically forbidden" table (verbatim; the current one is generated by `scripts/forbidden.mjs` into `harness/INVARIANTS.md`)

| Action | Mechanism | Where to lift |
|---|---|---|
| npm/pnpm install, add | `permissions.deny` | `settings.json` → permissions |
| a commit outside `/commit` (any form) | git `pre-commit`: agent marker without a flag | `harness/githooks/` |
| moving branches outside `/commit` (`rebase`, `reset`, `cherry-pick`, `branch -f`…) | PreToolUse before the start + git `reference-transaction`: agent marker without a flag | `harness/hooks/`, `harness/githooks/` |
| `reset --hard`, `checkout -- <paths>`, `restore`, `clean`, `stash drop/clear` | `permissions.ask` | `settings.json` → permissions |
| a push (any form) | `permissions.deny` + git `pre-push`: agent marker | `settings.json` + `harness/githooks/` |
| bypassing git hooks (`--no-verify`, `core.hooksPath`, `CLAUDECODE`, `HARNESS_AGENT`) | PreToolUse hook | `harness/hooks/` |
| `build`, `format`, `--fix`, `--write` of other people's files | PreToolUse hook | `harness/hooks/` |
| `git merge` | PreToolUse hook: a question to the owner | `harness/hooks/`, `harness/githooks/` |
| a `--force` the owner did not type | PreToolUse hook (Skill) | `harness/hooks/` |
| a full test run before the plan is closed and outside `/check full`, e2e outside `/e2e` | PreToolUse hook | `harness/hooks/` |
| `reviewer-*` subagents outside `/review` | PreToolUse hook | `harness/hooks/` |
| forging flags (`.harness-state`) | PreToolUse hook | `harness/hooks/` |
| harness traces in the project's code and commits | git `pre-commit` + the project's `commit-msg` | `harness/githooks/` |
| Co-Authored-By in a commit | attribution off + the `commit-msg` hook | `settings.json` / `harness/githooks/` |
| Edit/Write for reviewers | `tools` in the agent's frontmatter | `.claude/agents/reviewer-*.md` |
| the agent calls `/check`, `/e2e`, `/review`, `/commit` itself | `disable-model-invocation: true` | `.agents/skills/<name>/SKILL.md` |
| Claude Code auto-memory | `autoMemoryEnabled: false` | `settings.json` |


SETUP §3.1–3.2 (the exclude lists) and §5.2 (the git hook implementation) were removed: the lists are one to one `scripts/manifest.json` via `scripts/lists.mjs`; the implementation is verbatim in `core/harness/githooks/README.md`. SETUP §7 went to `docs/plans/orca.md`.

## Done

- `scripts/check-docs.mjs` + `tests/docs.test.mjs`: paths in docs, the section references of the form system.md → a section name, the header and a README row for every mechanics file, `SKILL.md` in every skill folder, `[…](path)` links, the system.md limit of 250. On a template commit it runs from `pre-commit`, over the index (what goes into the commit). `--copy <folder>` is a copy for chat.
- The mechanics README: `core/harness/{hooks,githooks,bin}/README.md`; headers in 6 files.
- Empty skill folders (4) and `integrations/` (8) deleted.
- A second review round by subagents: in the mechanics README, duplicates and a contradiction from the verbatim move were collapsed into one table, project names removed; inaccuracies from the old text: `eslint_d` (P-122), the empty `backend-node` (P-123), `forbidden.mjs` instead of `install.mjs`; the check read the working folder, now the index; the gaps narrowed (the stack file map `STACK_FILES` is in `scripts/lists.mjs`).
- okf → `checkRecord` (P-075); the knowledge `.zvec-grep` goes into `harnessExclude`, `update` writes the lists (P-105).

## Became

| | Before | After |
|---|---|---|
| `docs/system.md` | 521 lines | 241 |
| `SETUP.md` | 440 | 391 |
| Doc/code mismatches (`check-docs.mjs`) | 17 | 0 |
| Open items | in system.md "Open questions" | `problems.md` P-106…P-123 |
