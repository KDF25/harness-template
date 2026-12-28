# The harness system: how it is built and why

How the system is built now and why. Mechanics per file: the README in `core/harness/hooks/`, `core/harness/githooks/`, `core/harness/bin/`. How to install: [SETUP.md](../SETUP.md). What changed: [history](history/README.md); what is open: [problems.md](history/problems.md); what is postponed: [docs/plans/](plans/). Edit this file by facts, with an entry in the history; `scripts/check-docs.mjs` checks the docs against the code on a template commit.

## Goal

`D:\projects\harness\template` is a personal library of AI agent harness templates for my own projects. The main agent is **Claude Code**; Codex gets what is left (only `AGENTS.md` and skills; it has no hooks and no commit protection). Stacks: frontend Next.js + FSD (next-app), frontend Vite + FSD (vite-admin, vite-platform), backend Python with clean architecture (next-python-app), backend Node (the stack is empty for now, P-123). A repo may consist of subprojects of different stacks (frontend and backend in folders): one agent, one harness (see "Subprojects"). A minimum of own infrastructure: ready-made tools + own routing rules + one install script.

**The template is public, a project's harness is private.** The law, knowledge, specs, extra lint rules, the knowledge graph: everything lives in a personal harness repo, and the project does not see it: no files, no traces in code and commits. What stays private is the content of a particular project: its specs, knowledge and status. The method and the shared `catalog/` are open, so catalog examples are anonymized.

## Main research findings

- Shared, LLM-generated context files lower the agent's success rate and cost 20%+ more (ETH, AGENTbench). Only concrete non-obvious instructions help. → The law is short, knowledge is pulled in per task.
- Specs pay off on medium and large tasks; on bug fixes and refactoring they are only overhead (Uvik SDD Benchmark: OpenSpec 42/50 against 36/50 without specs, drift 2.4% for OpenSpec and 12.5% for Spec Kit; the source was not rechecked, P-118). → The process depends on the task size (S0–S3).
- Many overlapping MCP tools worsen the agent's tool choice. → Every capability has one owner.
- The agent may not call any MCP/skill. Only checks and hooks give a guarantee. → The guard catches what is critical, not memory; knowledge is written into the plan instead of waiting for a call.
- Only a human makes knowledge effective (draft → verified). That is how Aegis, fuwasegu/aegis and OKF v0.2 work.

## Roles

| Role | What | Owner |
|---|---|---|
| Law | short rules that are always true | `AGENTS.md` (≤100 lines) + `harness/INVARIANTS.md` (≤80); both loaded via `@` in `CLAUDE.md` |
| Team lead | knowledge per task | MCP `knowledge` (`get_rules`) while planning: rules and references are written into `tasks.md` (see "Rules for the task"); zvec-grep over knowledge on request |
| Navigator | exact code search and relations | CodeGraph: symbols (functions, components, types), who calls, what will break |
| Guard | lets no bad code and no harness leaks through | `harness/bin/check.mjs` + the leak guard in the harness git hooks and on `/check`. Local; the project's CI does not see the harness |

Helpers: two reviewer subagents, behavior and architecture (`model: sonnet` is cheaper; compare quality in the [effect evaluation](plans/effect-evaluation.md)); `commit-writer` (Sonnet) writes the commit message.

Search: every kind has its own owner:

| Question | Tool |
|---|---|
| where, by meaning ("are there pitfalls around payment", "where is the limit logic") | zvec-grep |
| where a symbol is by name, who calls it, what will break | CodeGraph |
| an exact string that is not a symbol (i18n key, CSS class, text in a config/md) | built-in Grep |

**Checks are one script, `check.mjs`,** for `/check`, the agent and the git hooks, per subproject (each has its own commands): a fast suite (format, types, ESLint on changed files, steiger, `aegis check` when there are rules; a red last test run fails it) and a full one (`--full`: ESLint on the whole project and all tests). Only commands that change nothing: `build`, `format`, `codegen` write files, so they are not included. During work, only the task's tests (`test.mjs`): the tests of a slice instead of `vitest related` (56 files and 129 s against 44 s). Details: `core/harness/bin/README.md`.

## Tools and their place

| Tool | Role |
|---|---|
| OKF format | the format of knowledge records (`harness/knowledge/`, `catalog/`). The okf program is not needed: headers are checked by our own `checkRecord` on a harness and template commit |
| zvec-grep | search by meaning in code and in `harness/knowledge/`. Does not replace grep. MCP only in the harness `.mcp.json`, not global. Indexing at install and `reindex.mjs` after a merge; when started from `harness/knowledge` it puts the index there, and it is in the harness excludes (P-105) |
| CodeGraph | exact search of symbols and relations; `codegraph_explore` (the only MCP tool, it also shows "what will break") before S1–S3 changes. It updates the index itself while MCP runs. Telemetry is off. MCP only in the harness `.mcp.json`; remove the installer's global instruction block from `~/.claude/CLAUDE.md` (routing lives in AGENTS.md) |
| OpenSpec | the process of S2–S3 tasks (proposal → tasks → apply → archive). S0–S1 go without it. It lives in the harness; skills and `config.yaml` are in `core/`, `openspec init` is not needed in projects. The template is OpenSpec-only: another spec tool (Spec Kit) needs its own adapter |
| ESLint | code and imports: `harness/lint/eslint.harness.js` = the project config + rules from antipatterns. Harness rules live **only in its own `harness/*` plugin**, declared as an object right in `eslint.harness.js` (nothing to install). The harness **never overrides** project rules (`no-restricted-syntax`, `no-restricted-imports` and others): in a flat config a later block replaces the setting of a rule with the same name entirely, so the project's bans for particular folders would be silently switched off, `/check` would be green and CI red. The FSD import barrier (`boundaries`) belongs to the project's config: the template does not ship it, the fast check warns when it is missing. The harness rules are `warn` on purpose (old code is not rewritten): `enforcement: eslint:` means the rule exists, not that it blocks. A warm `eslint_d` on every edit is planned, but there is no hook (P-122) |
| steiger | only the FSD structure (`insignificant-slice` (warn for good), `excessive-slicing`, `public-api`, `segments-by-purpose`, `typo-in-layer-name` (off in the Next stack: the `page` layer), `ambiguous-slice-names`). The import rules `fsd/forbidden-imports`, `fsd/no-public-api-sidestep` are off: ESLint boundaries owns them. New rules are warn first, error after cleanup. steiger and the plugin live in `template/tools` (otherwise the plugin cannot be found from the config); the config is `harness/lint/steiger.config.mjs`, run from `harness/lint`: steiger has no config flag |
| stretchproof | responsive layout of the affected pages and dialogs (`harness/bin/layout.mjs`), the last step of `verify.mjs` |
| Aegis-Guardrails | only `forbid_ast`. No `aegis_scan`, no personas. Do not run `aegis init` blindly: it writes its own blocks into AGENTS.md/CLAUDE.md. Not active until the first rule in `.aegis/rules/` |
| MCP `knowledge` (`harness/bin/mcp-knowledge.mjs`) | rules for files on request: `get_rules(files)`, including for files not created yet, up to 12,000 characters per call. No dependencies and no network. `react-rules-mcp` does **not** read the catalog and is not connected: rules for files have one owner |
| gitleaks | secrets in harness and template files when they are committed. MCP tokens only through environment variables, not in `.mcp.json` |
| `scripts/metrics.mjs` | accounting of session cost and comparison of runs: tokens, time, checks from transcripts → `metrics.csv` next to the `runs` folder of the description (here `docs/history`) |
| `scripts/steps.mjs` | the token price of every check step, part of `metrics.mjs` → `steps.csv` next to `metrics.csv` |
| `scripts/collect.mjs` | the run description of a finished task from transcripts, OpenSpec and git, then `metrics.mjs`; writes next to the template |

All the harness's MCP servers are declared **only** in the harness `.mcp.json`: the harness is self-sufficient, global registrations are not needed, and a run "without the harness" in the [effect evaluation](plans/effect-evaluation.md) will not get its tools through a global config.

We do not take: fuwasegu/aegis (a second knowledge store in SQLite, a `.aegis/` conflict), Superpowers, CodeGraph memory, MCP okf, Aegis personas, **Claude Code auto-memory** (`autoMemoryEnabled: false` in the harness `.claude/settings.json`: a second knowledge store bypassing draft → verified, outside `$H`).

**Harness code** (hooks, scripts, configs in `harness/`) is only `.mjs`/`.json`/`.md` (exception: the sh entries of git hooks with no extension), names in kebab-case, no `.ts`/`.tsx`/`*.test.*` in `harness/` and `openspec/`. The reason: the project's `eslint .` does not know about the excludes and checks `harness/` too; a `.ts` outside tsconfig gives a parse error, and the project's style violations give a red local lint. Harness code passes the project's lint, which is checked on a harness commit.

## Task process

| Size | Example | Process |
|---|---|---|
| S0 | text, style | edit → end |
| S1 | bug in a module | cause → test red → fix green → end |
| S2 | feature | OpenSpec → `/clear` → implement by `tasks.md` → end |
| S3 | payments, permission logic, architecture, migrations | full OpenSpec + owner approval before code → then as S2 |

**End: one command, `verify.mjs` (S2–S3: `--full`): format → tests → checks → layout; then "task complete".** The agent does not write "done": it is done when the owner accepts. For S2–S3 "complete" means every item of `tasks.md` is closed.

Why: a plan and code in one session bloat the context (P-001), so the plan is self-sufficient and survives `/clear`; 5–7 groups instead of 22 small tasks (P-002). The steps are in `core/AGENTS.md` and the `task` skill (`core/.agents/skills/task/SKILL.md`). OpenSpec: change name = the project's branch name; at the top of `proposal.md` goes the output of `task-start.mjs` (the sha of project, harness and template at the start, to repeat the task with the same harness); `archive` only after the merge, do not delete the archive.

The cycle: plan (`get_rules` rules, references, CodeGraph impact, the owner's answers, all in `proposal.md` and `tasks.md`) → `/clear` → implementation by groups (the test before the code and not run, red only for a bug; `test.mjs` after a group) → `verify.mjs --full` → `/review` if the owner wants → findings into `_drafts/` → `/commit` → merge, archive, `reindex.mjs`.

**`--force` and working without the model.** `/task --force` has no OpenSpec, no questions and no stops; `/commit --force` has no drafts, no status and no waiting for "yes". This is the owner's word: `--force` without a flag from a typed command is rejected. It does not lift: harness traces, secrets, co-authorship, the push ban. From your own terminal: `finish.mjs`. An agent's `git merge` is a question to the owner.

### Explicit commands

"On demand" actions start only with the owner's explicit command: a skill with `disable-model-invocation: true` (the agent cannot call it itself). Words in chat ("do a review", "check this") do not count as a command: the agent answers which command to run.

| Command | What it does |
|---|---|
| `/check` | fast check; `/check full` is the full suite |
| `/e2e` | e2e tests (Playwright): slow, needs a server on a fixed port |
| `/review` | two reviewers over the current changes; reviewers only return findings, the main agent writes them to `_drafts/` |
| `/commit` | review of `_drafts/` → `status.md` → format → check → project commit → `stage.mjs` and the harness commit → the template commit if `catalog/` changed |

The steps of each command are in its `SKILL.md` (`core/.agents/skills/`).

### When checks and tests run

| When | What | Who |
|---|---|---|
| end of a task group | `test.mjs` (tests next to the changed code) | agent |
| end of S0, S1, `--force` | `verify.mjs`: format own files → `test.mjs` → `check.mjs` → `layout.mjs` | agent |
| all groups of an S2–S3 plan closed | `verify.mjs --full` in the background: format → the full suite → `layout.mjs`; if red, fix and run once more | agent |
| S1, red → green | one test per bug (`test.mjs <file>`) | agent |
| on demand | fast / full check, e2e | owner: `/check`, `/check full`, `/e2e` |
| commit to main | fast check | git hooks |
| push to main | full suite (a repeat on the same code is skipped); `git pushf`, the owner's fast push, skips it | git hooks |
| PR | the project's full suite | CI on GitHub, the last line: a merge through GitHub does not pass the local hook |

Do not run the whole test suite during work. Do not start two runs at once: 45 s turn into 265.

### Knowledge drafts

The agent writes findings (review, the owner's corrections, pitfalls) only to `harness/knowledge/_drafts/` with `status: draft`; `_drafts/` is excluded from search and `get_rules`. The review happens in `/commit`: confirm / fix / delete, project or stack. Common things go to `catalog/` **only with an anonymized example**: the catalog is injected into other projects. Only `/commit` (the owner's flag) makes a record `verified`: `guard-edit` and the shell rules refuse it elsewhere. The project's pre-commit prints "N drafts in _drafts". The `learn` skill is not built: [plan](plans/skills.md).

### Rules for the task

The Read hook was removed on 2026-11-24 (the owner's decision): in auto mode the agent reads through Bash, and the hook never fired. Instead, at the planning stage `get_rules` runs over the group's files, and the rules and references go as lines into `tasks.md`: they survive `/clear`.

- verified only; `_drafts/` never;
- from the catalog only `scope: core` and `scope: stack:<the stack of the subproject the file lives in>` (`harness/check.json` → `units`; without them `git config harness.stack`), the record's path is relative to the subproject folder;
- a project record outranks a stack record.

### Protection: flags and git hooks

Why at the git level and not by parsing the command string: parsing is bypassed through `node -e`, `npm run`, `sh -c`, git aliases. The agent marker (`CLAUDECODE=1` or `HARNESS_AGENT=1`) + a flag from a command typed by the owner → the git hooks decide whether it may commit, move branches, push. Flags live outside the project (`~/.harness-state/`), and the agent may not write there. PreToolUse remains only for what bypasses the git hooks or the flags, for commands that damage the project and for MCP tools outside the harness (a question to the owner): the first two are string parsing, the residual risk is accepted, the agent is not an enemy, and the goal is to keep a rule from being broken by accident. Every refusal prints the reason and what to do: after a silent refusal the agent in a test started looking for a bypass. Harness code in the project (hooks, git hooks, scripts, lint, `.claude/settings*.json`, agents, skills) acts without a commit, so the agent may not write it; session start names files that differ from the harness commit. Project permissions live in `.claude/settings.local.json`: `update` overwrites `settings.json`.

In detail: the Claude Code hooks are in `core/harness/hooks/README.md`; the git hooks and the "when what" table are in `core/harness/githooks/README.md`.

## Law

### Loading

```
CLAUDE.md
├── @AGENTS.md
└── @harness/INVARIANTS.md

AGENTS.md, first line:
  > Before any task, read harness/INVARIANTS.md
  (a reminder for Codex and other agents; no guarantee)
```

### Rules (already tested in next-app and analytics-service)

- Source priority: machine checks → invariants → knowledge → code. Within knowledge, the project's `harness/knowledge/` outranks the stack's `catalog/`.
- Do not install dependencies: write them as blockers.
- Commits only on the owner's command (`/commit`): `<type>: …` (feat, fix, refactor, perf, style, test, docs, build, ci, chore) without scope, in English, below it a "why" line and blocks by meaning: `Title:` and bullets `- what changed — file`; at the end `Under the hood`. For `fix`, the lines `Where`, `Cause`, `Fix`. The hook matches paths against the commit's files. No Co-Authored-By and no tool signatures. The `commit-writer` subagent writes the message.
- Checks and tests only by the table "When checks and tests run". No `build`, no `npm run format`, no `--fix`; `--write` only prettier on own files.
- Review, full check, e2e, commit only on an explicit command, not on words in chat.
- Do not write "done": format → check (S2–S3: full) → "task complete".
- Do not mention the harness in project code and commits: no paths, no rule names, no `eslint-disable` of harness rules.
- A check/audit fixes nothing. Unknown: ask, do not guess.

**Mechanically forbidden** is a table in `harness/INVARIANTS.md`, generated by `scripts/forbidden.mjs` from the hook rules and `settings.json` at install: not edited by hand, so it does not drift from the mechanism.

## Knowledge record format (OKF + own ❌/✅)

```yaml
---
type: AntiPattern            # Pattern | AntiPattern | Decision | Gotcha
title: Raw <button> instead of Button
scope: stack:frontend-next-fsd   # core | stack:<name> | [stack:<name>, …] | project
paths: ["src/**/ui/**"]      # get_rules and search use this to pick a record for the task's files
enforcement: eslint:no-raw-button   # none | eslint:<rule> | aegis:<id>
status: verified             # draft: the agent (lives in _drafts/), verified: the owner
source: next-app docs/audit/stage-03-wallet.md#5
---
❌ how the agent wrote it ... ✅ how it should be ... reference: <file>
```

The header is checked by `checkRecord` on commit: otherwise a record with an error would silently not reach the agent.

## Template structure

```
template/
├── README.md  SETUP.md  CLAUDE.md  versions.json
├── docs/system.md  docs/plans/  docs/history/
├── scripts/   # manifest.json, lists.mjs, install.mjs (prepare/link/update), forbidden.mjs, check-docs.mjs, metrics.mjs, steps.mjs, collect.mjs, transcripts.mjs
├── tests/     # tests of the harness rules, install, knowledge, docs
├── experiments/   # for the effect evaluation (postponed)
├── core/
│   ├── AGENTS.md  CLAUDE.md  .ignore  .mcp.json
│   ├── harness/{INVARIANTS.md,status.md,knowledge/,bin/,hooks/,githooks/}
│   ├── .agents/skills/   # task, check, e2e, review, commit, openspec-*; the only source of skills
│   └── .claude/{settings.json,agents/}   # reviewers, commit-writer; .claude/skills is a junction made by install
├── stacks/{frontend-next-fsd,frontend-vite-fsd,backend-python}/   # stack add-ons: AGENTS/INVARIANTS.stack.md, linter rules, check.json; backend-node is empty (P-123)
├── tools/     # steiger and the plugin, stretchproof and playwright
└── catalog/   # cross-project knowledge, anonymized examples only; scope stack:<name> where it depends on the stack
```

**The manifest** `scripts/manifest.json` is the single list of the harness's root paths and marker words for the leak guard. From it are generated the project exclude, the harness whitelist and the leak check (`scripts/lists.mjs`); the lists are not edited by hand. A false positive of a marker on legitimate code is fixed in the manifest, not by bypassing the hook. The project's CI does not touch the template: the harness works only through local hooks.

## The project after install

```
project/
├── src/ package.json eslint.config.js .github/                       # the project (unchanged)
├── AGENTS.md  CLAUDE.md  .ignore                                     # root is mandatory
├── .claude/ .agents/ .mcp.json .aegis/ openspec/                     # fixed tool paths
├── harness/{INVARIANTS.md,status.md,knowledge/,lint/,bin/,hooks/,githooks/}   # everything else from the AI
└── .codegraph/ .zvec-grep/                                           # indexes
```

The state of the hooks (flags) and the session log (`sessions.jsonl`: which versions a session ran on) are outside the project, in `~/.harness-state/`.

### Subprojects

A repo of several subprojects (`frontend/` on Next, `backend/` on Python) has one harness at the root and one agent: `install.mjs --unit <folder>=<stack>` for each. `harness/check.json` is `{ "units": [{ name, dir, stack, …stack commands }] }`, paths inside are relative to the subproject folder; the old format without `units` is a single subproject at the root, and the three earlier installs do not change. `check.mjs`, `test.mjs`, `finish.mjs` and the ESLint in pre-commit go per subproject from their folders; the fast suite covers only the touched ones. A Node subproject uses tsc, ESLint, prettier, vitest from its `node_modules`; a `commands` subproject (Python) uses its own commands from `check.json` (`{lint}` is the folder of its rules), and the task tests mirror `tests/`. A subproject's linter rules are in `harness/lint/<folder>/`. A `commands` command starts without a shell: on Windows only `.exe` (`uv`), not `.cmd`.

**Visibility for search.** ripgrep (and so Claude Code's Grep/Glob) skips everything from `.git/info/exclude`, and `harness/` is there. So the root has an `.ignore` (itself also in the exclude); in ripgrep `.ignore` outranks `info/exclude`: `!harness/`, `harness/knowledge/_drafts/`.

## The harness in a personal git, invisible to the project

- The own harness repo: `D:\projects\harness\<group>\<project>` (`$H`). It has `core.worktree = $P`: the working folder is always the project's main folder, and only `.git` is left in `$H`. The owner's command `h` = `git --git-dir=$H/.git`.
- **The project's exclude** (`$P/.git/info/exclude`, not `.gitignore`, which is committed) is written **before** the harness files appear in `$P`.
- **The harness whitelist** (`$H/.git/info/exclude`) keeps the project's code from leaking into the personal repo. **A whitelist alone is not enough:** the project's `.gitignore` outranks it (the admin's `!.env.example` ended up in a harness commit, and an ignore of `.claude` hid new harness files). So only `harness/bin/stage.mjs` adds files to the harness, strictly by manifest paths, with `-f`; the harness `pre-commit` rejects paths outside the manifest.
- **Local git config** (the team does not see it):

| Key | Where | Why |
|---|---|---|
| `core.worktree = <$P>` | `$H` | a harness commit always comes from the main folder, from a worktree too; `git -C $H status` does not show "everything deleted" |
| `core.hooksPath = <$P>/harness/githooks` | project and `$H` | one set of hooks, **an absolute path**: with a relative one the hooks silently do not run from `.git`, with `GIT_DIR=…` from outside, with `git push .` and in a worktree without a copy of the harness |
| `harness.dir = <$H>` | project | the path to the harness repo for hooks and skills |
| `harness.stack = <stack name>` | project | which catalog records to inject (`core` + `stack:<name>`); for subprojects in folders `harness.units = <folder>=<stack>,…`, the stacks are taken from `harness/check.json` |
| `harness.template = <$T>` | project | the path to the template: the catalog for knowledge and MCP, the key of the `commit` flag for the template |
| `alias.pushf` | project | the owner's push without the full suite; the leak guard and the harness backup stay |
| `harness.role = harness` | `$H` | the hook understands that the harness is being committed |
| `status.showUntrackedFiles = no` | `$H` | `h status` does not show the whole project |

The template `$T` gets the same hooks: `core.hooksPath` to `$T/core/harness/githooks`, `harness.role = template`. Commands: SETUP.md §3.3.

- Files the project already tracks (AGENTS.md, CLAUDE.md, .claude, .aegis) cannot be hidden this way: either `git rm --cached`, or connect the harness through `.claude/settings.local.json` and `AGENTS.override.md` in Codex.
- `git clean -fdx` deletes the harness → `install.mjs link` with the same parameters.
- A worktree through Orca: [plan](plans/orca.md), no script yet.

## Accepted risks

- **The vite-admin repo has a second author**, and `deploy.yml` deploys on a push to main. Merges through GitHub and other people's pushes do not pass the local hooks; the last line for them is the project's CI, which the harness does not see.
- **Harness contents in a personal GitHub:** the customer's requirements in `openspec/`, `status.md`, the project `knowledge/`, `experiments/`. The whitelist limits files, not contents. The repo is private; under an NDA consider encrypting `openspec/` (git-crypt).
- Protection against bypass through scripts is partial: the git hooks by agent marker catch commits in any form while the hooks are on and the marker is set; PreToolUse against switching them off or dropping the marker is string parsing. A command that does it anyway (a script, a computed path, a rebuilt environment) still commits; `after-shell.mjs` sees the commit or branch move without the flag after the command, tells the agent to stop and lets only reads through until the owner checks it (P-136). Its snapshot is in `~/.harness-state`, so a deliberate script can hide from it; it stops one-liners. Nothing is rolled back; tags, stash, background commands, MCP servers the owner allowed and the time the `merge` flag is set are outside it.
- `_drafts/` is shared by all worktrees: `/commit` will show the drafts of other branches. Collisions of draft names and simultaneous writes to the index with parallel agents.
- Two sessions in one folder see a shared command flag.
- There is no reminder about `openspec archive` after a merge.
- Codex: the harness gives it no hooks; without the marker its commits pass as the owner's (the leak guard still works). SETUP.md 5.5 sets `HARNESS_AGENT=1` in the user-level `~/.codex/config.toml`; if that works (not yet checked live, P-134), the git hooks treat Codex as the agent, and since only Claude Code sets the `commit` flag, the owner commits its work. Codex's own lifecycle hooks (`features.hooks`) are not evaluated (P-135).
- "Task complete" is determined by the agent: for S2–S3 it is the closed items of `tasks.md`, while "done" is set by the owner.
- Absolute paths `D:\projects\...` break on another machine (P-119).

## History

What changed, when and why, problems and metrics: [history/README.md](history/README.md). Here only how the system is built now: an edit of this file comes with an entry in the history.
