# Agent Harness Template

**Rules, checks and hooks that keep an AI coding agent inside a Feature-Sliced Design codebase.**

![agent](https://img.shields.io/badge/agent-Claude%20Code-d97757)
![architecture](https://img.shields.io/badge/architecture-Feature--Sliced%20Design-3193ff)
![stacks](https://img.shields.io/badge/stacks-Next.js%20%7C%20Vite-000000)
![node](https://img.shields.io/badge/node-%E2%89%A522-339933)
![status](https://img.shields.io/badge/status-personal%20template-lightgrey)

An AI agent writes code that compiles and passes tests while it slowly erodes the architecture: a raw `<button>` next to the design system, a converter leaking out of an entity, a 400-line component doing five jobs. A longer prompt does not fix that. This template does it with machine checks, a short law, verified knowledge pulled in per task, and hooks that close the shortcuts.

This template is public. A harness installed from it is **private by design**: it holds the project's specs, knowledge and status, lives in its own git repository, is linked into the project through `.git/info/exclude`, and is built to leave no trace in the project's code, commits or CI. One exception: agent files the project already tracks have to be removed by a commit the team will see. The files lie in the project folder as plain text: private means git, not the disk.

> [!NOTE]
> This README covers the **frontend and FSD** only. Backend and clean architecture are left out on purpose: models already write them well, having seen far more of that code than of FSD. The `backend-python` stack ships in `stacks/` and works the same way.

## Contents

- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Stacks](#stacks)
- [Enforcement](#enforcement)
- [Knowledge catalog](#knowledge-catalog)
- [Task workflow](#task-workflow)
- [Commands](#commands)
- [Safety model](#safety-model)
- [Make it yours](#make-it-yours)
- [Repository layout](#repository-layout)
- [Limitations](#limitations)
- [Further reading](#further-reading)

## How it works

![Development without and with the harness, and what stays the developer's responsibility](docs/images/harness-with-without.svg)

*Without a harness the rules live in prompts. With it, each problem has a mechanism, and the bottom block lists what stays the developer's job.*

The agent may skip any skill or MCP call, so anything critical is a check or a hook, never a reminder in a prompt. Four layers, ordered by how far you can trust them:

| Layer | Lives in | Guarantee |
|---|---|---|
| **Checks** | ESLint with a private `harness/*` plugin, steiger, tsc, prettier, tests, git hooks | enforced: a red check or a refused commit |
| **Law** | `AGENTS.md` (≤ 100 lines) and `harness/INVARIANTS.md` (≤ 80), loaded every session | always read; enforced where a check backs it |
| **Knowledge** | verified records with a wrong / right example | pulled per task through MCP `get_rules`, written into the plan |
| **Process** | task sizes S0–S3, OpenSpec for features, explicit owner commands | hooks stop the shortcuts |

Every action of the agent passes two gates:

```mermaid
flowchart LR
    A[Agent action] --> B{Claude Code hooks}
    B -- refused --> R[Reason and what to do instead]
    B -- allowed --> C[Edit or shell command]
    C --> D[check.mjs<br/>prettier · tsc · ESLint + harness · steiger]
    D --> E{Git hooks}
    E -- no owner flag, harness leak, bad message --> R
    E -- ok --> F[Commit]
```

Each refusal prints its reason and the next step: after a silent refusal an agent starts hunting for a bypass.

![The six parts of the harness around the agent, and the two gates plus CI that every agent action passes](docs/images/harness-components.svg)

*The six parts of the harness around the agent. Every agent action passes two local gates, and CI on GitHub is the last line.*

## Quick start

**Prerequisites:** git ≥ 2.28, Node.js 24, gitleaks, Claude Code. The full list with versions is in [SETUP.md](SETUP.md).

```powershell
$T = "D:\projects\harness\template"          # this repository
$P = "D:\projects\main\<group>\<project>"    # your project
$H = "D:\projects\harness\<group>\<project>" # its private harness repo

# 1. Copy core and the stack into the harness repo, review, commit
node $T\scripts\install.mjs prepare --project $P --harness $H --stack frontend-next-fsd
git -C $H add -A; git -C $H commit -m "feat: harness init"

# 2. Hide the harness from the project's git and lay it into the project
node $T\scripts\install.mjs link --project $P --harness $H --stack frontend-next-fsd

# 3. Later: pull template changes into the project
node $T\scripts\install.mjs update --project $P --harness $H --stack frontend-next-fsd --dry-run
```

After `link`, check that the project does not see the harness (`git -C $P status` is clean) and that the typecheck command fails on a deliberate type error. A repo with several subprojects uses `--unit <folder>=<stack>` once per subproject instead of `--stack`.

## Stacks

| Stack | Use for | Layers | Typecheck | Texts |
|---|---|---|---|---|
| `stacks/frontend-next-fsd` | Next.js App Router, next-intl | `app → page → widgets → features → entities → shared` | `tsc --noEmit` | `messages/` |
| `stacks/frontend-vite-fsd` | Vite, react-router, react-i18next | `app → pages → widgets → features → entities → shared` | `tsc -b --incremental` | `public/locales/` |

What differs in Next.js:

- **`page`, not `pages`.** Next reserves `src/pages` for its router. Steiger knows only `pages`, so in the Next stack it does not check slices inside `src/page`, and its `typo-in-layer-name` rule is off.
- **Routes are thin.** `src/app` holds the Next route files, and a route only returns a component of the page layer. The pass-through rule skips them.
- **Server first.** Components are server components by default; `'use client'` sits only where state, effects or the browser are needed. Server code of an entity lives in `server.ts` with `import "server-only"` and never reaches a client component.

![One CRUD feature across Clean Architecture on the backend and Feature-Sliced Design on the frontend](docs/images/fullstack-crud-flow.svg)

*One CRUD feature from the database to the screen: Clean Architecture on the backend, Feature-Sliced Design on the frontend, joined by the API contract.*

A stack contributes these files:

| File | Becomes in the project | Role |
|---|---|---|
| `AGENTS.stack.md` | a section of `AGENTS.md` | stack and layer order for the agent |
| `INVARIANTS.stack.md` | a section of `harness/INVARIANTS.md` | the stack's hard rules |
| `eslint.rules.mjs` | `harness/lint/eslint.harness.js` | the project config plus the `harness/*` plugin |
| `structure.rules.mjs` | imported by the ESLint config | size, JSX complexity, wrappers, `void` in props |
| `steiger.config.mjs` | `harness/lint/steiger.config.mjs` | FSD structure |
| `check.json` | `harness/check.json` | check commands and test settings |
| `suppressions.json` | `harness/lint/suppressions.json` | legacy violations, empty at start |

## Enforcement

### Who checks what

| Concern | Owner |
|---|---|
| Import direction between layers, public API | ESLint `boundaries` in the **project's** config. The template does not ship it; the fast check warns when `eslint-plugin-boundaries` is missing |
| Slice and segment structure | steiger: `insignificant-slice`, `excessive-slicing`, `public-api`, `segments-by-purpose`, `ambiguous-slice-names` |
| Patterns the project's own rules miss | the private `harness/*` ESLint plugin |

Steiger's import rules (`fsd/forbidden-imports`, `fsd/no-public-api-sidestep`) are off: boundaries owns them.

**Why a private plugin.** In an ESLint flat config a later block replaces the whole setting of a same-named rule. Had the harness tuned `no-restricted-imports` for one folder, the project's bans for every other folder would switch off silently: green locally, red in CI. Harness rules therefore live only under the `harness/` prefix, declared inline in `harness/lint/eslint.harness.js`. Nothing to install, and one ESLint run covers project and harness.

### Pattern rules

| Rule | Catches |
|---|---|
| `harness/no-raw-button` | `<button>` outside `shared/ui` |
| `harness/no-inline-import-type` | inline `import()` in a type |
| `harness/no-double-cast` | `as unknown as` |
| `harness/no-converters-reexport` | converters re-exported from an entity's `index.ts` |
| `harness/no-generated-enum-value` | bare generated enum values (`Value1`) instead of `ENUM_*_BACKEND` |
| `harness/no-template-i18n-key` | translation keys built from template literals |
| `harness/no-match-media` | `matchMedia` where CSS should decide |
| `harness/one-inject-endpoints-per-file` | a second `injectEndpoints` in one file |

> [!IMPORTANT]
> These rules are `warn` **on purpose**, for my own convenience: old code is not rewritten, warnings stay visible in the editor and in `/check`, and none of them stops a commit. `enforcement: eslint:<rule>` in a knowledge record therefore means *a rule exists*, not *this is blocked*. To make a rule blocking, raise it to `error` and record current violations in `suppressions.json`.

### Structure rules

What a linter can measure about code getting out of hand. Thresholds come from a 3,300-file admin panel; re-measure them for your project.

| Rule | Level | Fires on |
|---|---|---|
| `harness/file-size` | error | > 100 lines with ≥ 4 functions; a function > 150 lines; converters > 200 lines with ≥ 10 functions; types > 100 lines with > 10 types |
| `harness/jsx-complexity` | error | 3 of 5 overload signs in a component (a branch counts only when it renders JSX) |
| `harness/jsx-complexity-hint` | warn | a component approaching that line |
| `harness/no-pass-through` | error | a component that only forwards props (route files and `pages` exempt) |
| `harness/no-void-in-props` | error | `void` in component props |

Tests and `shared` are exempt from size and JSX rules. One remark is reported per step over a threshold, so growth inside an already bad file is a new error.

**Ratchet.** Legacy violations go into `harness/lint/suppressions.json`, ESLint's built-in suppression list. Growth or a new file fails; a fix is free. Only the owner extends the list, from their own terminal (command in [SETUP.md](SETUP.md), section 5.2). Whether an extraction makes sense is left to a knowledge record and the architecture reviewer.

## Knowledge catalog

`catalog/` holds cross-project records, one Markdown file each:

```yaml
---
type: AntiPattern                 # Pattern | AntiPattern | Decision | Gotcha
title: "A raw <button> instead of a component"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]   # core | stack:<name> | project
paths: ["src/**/ui/**"]           # files the record applies to
enforcement: eslint:harness/no-raw-button                   # none | eslint:<rule> | aegis:<id>
status: verified                  # draft (agent) | verified (owner)
source: "next-app docs/antipatterns.md#8.5"
---
❌ how the agent wrote it   ✅ how it should be   reference: <file>
```

**How a record reaches the agent.** At planning time `get_rules(files)` returns the `verified` records whose `paths` match and whose `scope` is `core` or the file's stack. A project record outranks a catalog record of the same name. One call returns up to 12,000 characters and says how many records did not fit; the number of records is not limited. The plan writes them into `tasks.md`, so they survive `/clear`. Drafts live in `harness/knowledge/_drafts/`, invisible to search and `get_rules`. Headers are validated on every commit, so a malformed record cannot drop out silently.

| Topic | Examples |
|---|---|
| `catalog/frontend/fsd` | feature has UI, one entity per domain, no self-barrel, no pass-through wrapper, file size |
| `catalog/frontend/ui` | decompose by meaning, no raw button, list and tab configs, page description |
| `catalog/frontend/rtk-query` | one service per file, error keeps data, auth readiness, no UI data in mutation args |
| `catalog/frontend/forms-zod` | form owns its files, init once, split large forms, filters from an enum |
| `catalog/frontend/i18n` | namespace per block, file name equals namespace, enum labels as a record |
| `catalog/frontend/openapi` | no type forcing, no re-export bypass, paths outside generated code |
| `catalog/frontend/converters` | private converters, backend enum mapper, explicit flags |
| `catalog/frontend/routing` | route helpers, query schema, camelCase query, server-only entry |
| `catalog/frontend/state` | screen state in the store, pure snapshot, SSR browser API |
| `catalog/frontend/pagination`, `styles`, `error-boundary` | page size, theme tokens, load error display |
| `catalog/frontend/process` | drive letter in vitest, CRLF from scripts, the Next agent-rules block |
| `catalog/core/process` | no decisions made for the owner |

Before a new entity, table, form or dialog the agent finds a reference in the project and repeats it. No reference, or a deviation needed: it asks the owner.

## Task workflow

| Size | Example | Process |
|---|---|---|
| S0 | text, style | edit |
| S1 | a bug in a module | cause → failing test → fix |
| S2 | a feature | OpenSpec plan → `/clear` → implement by `tasks.md` |
| S3 | payments, permissions, architecture, migrations | as S2, plus the owner's approval before any code |

Every code task starts with the `task` skill. For S2–S3 the plan goes to OpenSpec: the owner's answers in `proposal.md`, 5–7 groups in `tasks.md`, each with files, a reference and its rules. A task ends with one command, `verify.mjs`: format → tests → checks → layout → *task complete*. The agent never says *done*: that is for the owner to decide, [with a commit to `main`](#when-a-task-is-done).

| Question | Tool |
|---|---|
| rules for these files | MCP `knowledge` → `get_rules` |
| where, by meaning | zvec-grep |
| where a symbol is, who calls it, what breaks | CodeGraph |
| an exact string that is not a symbol | Grep |

**Checks.** One script, `harness/bin/check.mjs`, serves `/check`, the agent and the git hooks. Only commands that change nothing run in it (no `build`, `format`, `codegen`, `--fix`).

| Mode | Runs | When |
|---|---|---|
| fast | prettier → tsc → ESLint on changed files → steiger; a red last test run (`test.mjs` or the full suite) fails it | end of S0/S1, `/check`, commit to main |
| full (`--full`) | ESLint on the whole project, all tests | S2–S3 plan closed, `/check full`, push to main |

During work `harness/bin/test.mjs` runs only the tests next to the changed code, within 3 minutes, and does not repeat a green run on unchanged code. The fast check does not run tests, it reads that result: red fails the check, "not run" is only named. ESLint and steiger warnings about the changed files are printed and fail nothing.

**One command at the end.** The agent runs `harness/bin/verify.mjs` instead of four commands: the tools spend no tokens, but every request to the model reads the whole context again.

**Responsive layout.** For interface changes `verify.mjs` starts the project on mocked data and lets [stretchproof](https://github.com/sabbirsami/stretchproof) measure the affected pages and opened dialogs from 320 to 1920 px. The agent sees only new breaks, with the widths and the file. A page that did not open counts as *not checked*, not as clean. It is off until the project has `harness/layout.json` ([settings](core/harness/bin/README.md#responsive-layout-layoutmjs)).

### When a task is done

**A task is done when it is committed to `main`**, not when the agent closes the last item of its plan. Between the two lie your corrections, and they are part of the price of the task: a run that says "task complete" sooner but needs five corrections is not the faster one.

The harness cannot tell this by itself. Green checks say that nothing known is broken, not that the feature is right: a passing test can be a false positive. So the commit is where counting stops, not a proof of quality, and a bug of the same feature fixed later is added to its price.

## Commands

Owner-only: skills with `disable-model-invocation: true`. Words in chat do not count; asked to "do a review", the agent names the command.

| Command | Does |
|---|---|
| `/check`, `/check full` | fast or full suite |
| `/e2e` | Playwright, needs a server on a fixed port |
| `/review` | behavior and architecture reviewers; findings go to drafts |
| `/commit` | drafts → `status.md` → format → check → project, harness and template commits |
| `--force` | `/task` and `/commit` without OpenSpec or stops; honored only when typed by the owner |

Fast push: `git pushf` skips the full suite on `main`, but still checks the pushed commits for harness traces and backs up the harness. `git push --no-verify` skips all three.

Without the model: `node harness/bin/finish.mjs "<message>" <files>` formats, checks and commits from your own terminal.

## Safety model

Protection rests on git hooks, because parsing a command string is bypassed with `node -e`, `npm run` or `sh -c`.

| Mechanism | What it does |
|---|---|
| **Agent marker** | `CLAUDECODE=1` or `HARNESS_AGENT=1`. Your own terminal has neither, so your commits take the normal path |
| **Command flags** | a typed `/commit`, `/check`, `/review`, `/e2e` sets a flag in `~/.harness-state/`, outside the project and closed to the agent |
| **Git hooks** | refuse an agent commit without the flag, harness paths and markers in the project, a malformed message, branch moves past `pre-commit`, any agent push |
| **Claude Code hooks** | refuse bypasses named in the command: `--no-verify`, `core.hooksPath`, the agent marker outside a pure read, a `.git` path outside a pure read (spelled, as a glob such as `.g?t`, or from `git rev-parse --git-dir`), a hook module run from a command; plus whole-project writes and full test runs out of turn. Before every command they check that `core.hooksPath` still points at the harness hooks, and while it does not, only reads go through. After every command they compare the branches: a commit or branch move without the `commit` or `merge` flag is reported, and only reads go through until you check it. A tool of an MCP server outside the harness is a question to you until you allow it; a harness server is recognized by its source, not only its name, and the agent may not edit `.mcp.json`. A guard that crashes or hangs refuses the action instead of letting it through. String parsing: see Limitations |
| **Read-only harness code** | hooks, scripts, lint, `.claude/settings*.json`, agents and skills act without a commit, so the agent may not write them; session start names any that differ from the harness commit |
| **Verified gate** | only `/commit` turns a record into `status: verified` |
| **Project settings** | `update` overwrites `.claude/settings.json`; project permissions go to `.claude/settings.local.json` |

The generated table of everything forbidden mechanically lands in `harness/INVARIANTS.md` (built by `scripts/forbidden.mjs`).

## Make it yours

> [!WARNING]
> Everything opinionated here comes from **my own projects**: the catalog, which records are `verified` and which stay `draft`, which carry `enforcement` and which `none`, which rules are `warn` and which `error`, which steiger rules are off, the structure thresholds and the examples inside the records. It describes what went wrong in my code bases, not a universal standard.

To adopt the template:

1. **Start from your own experience.** Delete `catalog/` and the stack rules you disagree with, then record what *your* agent actually got wrong, confirmed by you.
2. **Or use it as a sample.** Keep the catalog as a starting point and remove whatever does not match your projects.

The template keeps the folder as is: it shows how a record is stored and how it reaches the agent.

## Repository layout

```
template/
├── core/       # installed into every project: law, knowledge skeleton, skills, reviewers, hooks
├── stacks/     # frontend-next-fsd, frontend-vite-fsd, backend-python
├── catalog/    # cross-project knowledge records
├── scripts/    # install.mjs, check-docs.mjs, forbidden.mjs, lists.mjs, metrics.mjs, steps.mjs, collect.mjs, transcripts.mjs
├── tests/      # test tables for hooks, install, knowledge and docs
├── docs/       # system design, postponed plans, improvement history, README diagrams
└── tools/      # steiger and its FSD plugin, stretchproof
```

Template self-checks: each test runs with `node tests/<file>` (the first line of a file says how; `structure-rules` needs a project folder with `node_modules`), docs against code with `node scripts/check-docs.mjs`.

## Limitations

- **Measured once.** One admin-panel task done twice: 67.9 → 21.3 minutes of code time, 4.97 → 1.51 M conditional token weight, with better conditions on the second run. A blind with/without series is planned, not done.
- **Local only.** The project's CI never sees the harness. Merges through GitHub and other people's pushes skip the local hooks; CI stays the last line.
- **Accidents, not adversaries.** The git hooks trust the agent marker, and the Claude Code hooks parse the command string. What one command names is caught (`core.hooksPath` and the marker even with quotes or backslashes inside the word, a `.git` path outside a pure read, a hook module, `node -e` one-liners included), and a changed `core.hooksPath` stops every later command. What only exists at run time is not refused in advance: a script from a file, a string assembled in code (`'core.hooks' + 'Path'`), a path the shell computes, a child process started with a rebuilt environment. Such a command can drop the marker or switch the hooks off and commit. Nothing is rolled back, but the hook after the command reports a commit or branch move made without the `commit` or `merge` flag and lets only reads through until you check it. It keeps its snapshot in `~/.harness-state`, which a deliberate script can reach as well, so it stops one-liners, not a script written to get around it. It does not see tags and stash, a command left running in the background (Monitor included), what an MCP server you allowed does, another repository, or anything done while the `merge` flag is set; your own commit from another terminal during a long agent command raises it too. The aim is to stop mistakes.
- **OpenSpec only.** Another spec tool would need its own adapter.
- **Aegis is wired but idle.** `check.mjs` runs it once `.aegis/rules/` has rules; there are none yet.
- **Absolute paths.** `D:\projects\...` appears in places and breaks on another machine.

## Further reading

| Document | Covers |
|---|---|
| [SETUP.md](SETUP.md) | installation, step by step, with a health checklist |
| [docs/system.md](docs/system.md) | the design and the reasoning behind it |
| [docs/history/README.md](docs/history/README.md) | what changed, measured numbers |
| [docs/history/problems.md](docs/history/problems.md) | open problems and refuted diagnoses |
| [docs/plans/](docs/plans/) | postponed work |

## License

[MIT](LICENSE) © 2026 Damir Karimov. Files from other projects are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
