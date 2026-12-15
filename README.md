# template

A personal harness template: the set of rules, checks, hooks and knowledge that keeps an AI coding agent inside a project's architecture. The main agent is Claude Code; Codex gets only `AGENTS.md` and skills. The harness is fully private: it lives in its own repo and leaves no traces in the project's code, commits or CI.

This README covers **the frontend and FSD only**. Backend and clean architecture are deliberately not described here: the models write them well by themselves, because they have seen far more backend code than they have seen FSD. The `backend-python` stack exists in `stacks/` and works the same way, but it is not documented in this file.

- How to install into a project: [SETUP.md](SETUP.md)
- How it is built and why: [docs/system.md](docs/system.md); postponed work: [docs/plans/](docs/plans/)
- What changed and what is still open: [docs/history/README.md](docs/history/README.md)

## What problem it solves

An agent writes code that compiles and passes tests, yet quietly breaks the architecture: a raw `<button>` instead of the shared component, a converter re-exported from an entity, a 400-line component that does five things, a generated enum value used bare, a toast where the project uses a state component. Instructions in a long context file are followed unevenly, and a generated context file lowers the success rate and raises the cost (see the findings in `docs/system.md`).

The template answers with four layers, ordered by how much you can trust them:

| Layer | What it is | Guarantee |
|---|---|---|
| Machine checks | ESLint with a private plugin, steiger, typecheck, prettier, tests, git hooks | enforced: a red check or a refused commit |
| Invariants | a short list the agent reads every session (`harness/INVARIANTS.md`, at most 80 lines) | read always, enforced only where a check backs it |
| Knowledge | verified records: what the agent did wrong, what is right, a reference file | pulled in per task through MCP, written into the plan |
| Process | task size S0–S3, OpenSpec for the big ones, explicit commands | agent follows the steps; hooks stop the shortcuts |

The rule behind the design: the agent may skip any MCP call or skill, so anything critical must be a check or a hook, not a hope that the agent remembers.

## The frontend stacks

Two stacks, one idea. A project gets exactly one per frontend subproject.

| Stack | Folder | For | Layers |
|---|---|---|---|
| Next.js + FSD | `stacks/frontend-next-fsd` | Next.js App Router, next-intl | `app → page → widgets → features → entities → shared` |
| Vite + FSD | `stacks/frontend-vite-fsd` | Vite, react-router, react-i18next | `app → pages → widgets → features → entities → shared` |

Differences that matter:

- **Layer name.** Next reserves `src/pages` for its own router, so the page layer is `src/page`. Steiger knows only `pages`, so in the Next stack steiger does not check slices inside `src/page` and its `typo-in-layer-name` rule is off; an unknown layer name is still caught by the ESLint boundaries config.
- **Routes.** In the Next stack `src/app` holds route files (`page`, `layout`, `template`, `default`, `loading`, `error`, `global-error`, `not-found`) and a route only returns a component of the page layer. These files are thin wrappers by design, so the pass-through rule skips them.
- **Server code.** In Next a component is a server component by default, `'use client'` goes only at the boundary where state, effects or the browser are needed, and an entity's server code lives in `server.ts` with `import "server-only"`. A server module is never imported into a client component.
- **Texts.** Next keeps them in `messages/` (next-intl); Vite keeps them in `public/locales/` (react-i18next).
- **Typecheck.** Next runs `tsc --noEmit`; Vite runs `tsc -b --incremental` because its root `tsconfig.json` only holds references.

Each stack contributes these files to a project, copied by the installer:

| File | Becomes | Purpose |
|---|---|---|
| `AGENTS.stack.md` | appended to `AGENTS.md` | stack and layer order for the agent |
| `INVARIANTS.stack.md` | appended to `harness/INVARIANTS.md` | the stack's hard rules |
| `eslint.rules.mjs` | the base of `harness/lint/eslint.harness.js` | the private `harness/*` ESLint plugin |
| `structure.rules.mjs` | imported by the ESLint config | file size, JSX complexity, wrappers, `void` in props |
| `steiger.config.mjs` | `harness/lint/steiger.config.mjs` | FSD structure check |
| `check.json` | `harness/check.json` | typecheck, format pattern, test settings |
| `suppressions.json` | `harness/lint/suppressions.json` | the list of old violations, empty at start |

## FSD rules and who enforces them

FSD is split between two tools so nothing is checked twice and nothing is missed.

| Concern | Owner | Notes |
|---|---|---|
| Who may import whom (layer direction, public API) | ESLint `boundaries` in the **project's** config | the harness never overrides project rules |
| Structure of slices and segments | steiger | `insignificant-slice`, `excessive-slicing`, `public-api`, `segments-by-purpose`, `ambiguous-slice-names` |
| Everything the project's own rules do not cover | the private `harness/*` ESLint plugin | listed below |

Steiger's import rules (`fsd/forbidden-imports`, `fsd/no-public-api-sidestep`) are switched off because ESLint boundaries owns them. `insignificant-slice` stays a warning for good; the others start as warnings and become errors once the code is clean.

**Why a private plugin and not project rules.** In an ESLint flat config a later block replaces the whole setting of a same-named rule. If the harness tuned `no-restricted-imports` for one folder, the project's own bans for other folders would silently switch off: a green local check and a red CI. So harness rules live only under the `harness/` prefix, declared as an object inside `harness/lint/eslint.harness.js` (nothing to install), and one ESLint run gives project plus harness.

### The harness rules

Antipatterns the agent actually produced, turned into rules:

| Rule | Catches |
|---|---|
| `harness/no-raw-button` | a raw `<button>` outside `shared/ui` |
| `harness/no-inline-import-type` | an inline `import()` in a type |
| `harness/no-double-cast` | `as unknown as` |
| `harness/no-converters-reexport` | converters re-exported from an entity's `index.ts` |
| `harness/no-generated-enum-value` | a bare generated enum value (`Value1`) instead of the entity's `ENUM_*_BACKEND` |
| `harness/no-template-i18n-key` | a translation key built from a template literal |
| `harness/no-match-media` | `matchMedia` in code, where CSS should decide |
| `harness/one-inject-endpoints-per-file` | a second `injectEndpoints` in one file |

### The structure rules

They catch what a linter can measure about "this code is getting out of hand". Thresholds were taken from a measurement of a real 3300-file admin panel; re-measure them for another project.

| Rule | Level | Catches |
|---|---|---|
| `harness/file-size` | error | a file past its threshold. Lines alone are not enough, so a second feature is required: more than 100 lines and at least 4 functions, a function over 150 lines, a converters file over 200 lines with 10 or more functions, a types file over 100 lines with more than 10 types |
| `harness/jsx-complexity` | error | an overloaded component: at least 3 of 5 signs (a branch only counts when it renders JSX, not when it picks a value in a config object) |
| `harness/jsx-complexity-hint` | warning | a component approaching that line |
| `harness/no-pass-through` | error | a component that only forwards props to another one, with no data or logic of its own. Route files and the `pages` layer are exempt |
| `harness/no-void-in-props` | error | `void` in a component's props |

Tests and `shared` are excluded from the size and JSX rules. One remark is reported per step beyond the threshold, so growth inside an already bad file is a new error and cannot hide.

**The ratchet.** Old violations go into `harness/lint/suppressions.json`, ESLint's built-in suppression list. Growth or a new file is an error; fixing something is free. Only the owner extends the list (a hook stops the agent from writing it). To record or prune it, run ESLint from your own terminal with `--suppress-rule` or `--prune-suppressions` (the exact command is in SETUP.md, section 5.2).

What a linter cannot judge is the meaning of an extraction ("split by meaning, a wrapper only to save lines is forbidden"). That lives in a knowledge record and in the architecture reviewer's checklist.

## The frontend knowledge catalog

`catalog/frontend/` holds records shared across projects, as anonymized examples only. Each record is a Markdown file with a short header and a ❌ / ✅ pair:

```yaml
---
type: AntiPattern                 # Pattern | AntiPattern | Decision | Gotcha
title: "A raw <button> instead of a component"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]   # core | stack:<name> | project
paths: ["src/**/ui/**"]           # which files the record applies to
enforcement: eslint:harness/no-raw-button                   # none | eslint:<rule> | aegis:<id>
status: verified                  # draft (agent) | verified (owner)
source: "next-app docs/antipatterns.md#8.5"
---
❌ how the agent wrote it   ✅ how it should be   reference: <file>
```

Topics:

| Folder | Covers |
|---|---|
| `catalog/frontend/fsd` | where code belongs: feature has UI, one entity per domain, no self-barrel, no pass-through wrapper, helpers out of UI, file size |
| `catalog/frontend/ui` | decompose by meaning, no raw button, no `void` in props, list and menu config, tabs config, page description, empty values |
| `catalog/frontend/rtk-query` | one service per file, error keeps data, auth readiness, no UI data in mutation arguments, multi-entity widgets |
| `catalog/frontend/forms-zod` | form owns its files, init once, reset before dependent sync, split large forms, filters from an enum, custom fields |
| `catalog/frontend/i18n` | namespace per block, file name equals namespace, form keys, enum labels as a record, new-namespace checklist |
| `catalog/frontend/openapi` | no type forcing, no re-export bypass, paths outside generated code |
| `catalog/frontend/converters` | private converters, backend enum mapper, explicit flags, verified backend enum values |
| `catalog/frontend/routing` | route helpers, query schema, camelCase query, search params in an effect, server-only entry (Next) |
| `catalog/frontend/state` | screen state in the store, no hook object in deps, pure snapshot, reset by owner query, SSR browser API (Next) |
| `catalog/frontend/pagination` | allowed page size, page reset through watch |
| `catalog/frontend/styles` | theme tokens only, viewport by CSS |
| `catalog/frontend/error-boundary` | how a load error is shown |
| `catalog/frontend/process` | working conventions: no silent deviation, drive letter in vitest, CRLF from scripts, the Next agent-rules block |

A record reaches the agent only if it is `verified`, its `scope` is `core` or the stack of the subproject the file lives in, and a project record outranks a stack record with the same name. Drafts live in `harness/knowledge/_drafts/`, are invisible to search and to `get_rules`, and become verified only after the owner's "yes". The header is validated on every harness and template commit, so a malformed record cannot silently stop reaching the agent.

Before writing a new entity, table, form or dialog the agent must find a reference in the project and repeat it; if there is none, or a deviation is needed, it asks the owner. References are picked by the owner from a project's early history, never by formal features of fresh code.

## How a task runs

| Size | Example | Process |
|---|---|---|
| S0 | text, style | edit |
| S1 | a bug in a module | cause → failing test → fix |
| S2 | a feature | OpenSpec plan → `/clear` → implement by `tasks.md` |
| S3 | payments, permission logic, architecture, migrations | full OpenSpec + the owner's approval before any code |

Every code task starts with the `task` skill: size, context, plan. For S2 and S3 the plan is written to OpenSpec: `proposal.md` holds the owner's answers and `tasks.md` holds 5–7 groups, each with a reference, files and the rules from `get_rules` for those files. After `/clear` the session starts from `tasks.md`, so the plan survives the context reset. A task ends with formatting, then checks, then the words "task complete"; the agent never writes "done", because done is when the owner accepts.

Search has one owner per kind of question:

| Question | Tool |
|---|---|
| rules for these files | MCP `knowledge`, `get_rules(files)` |
| where, by meaning | zvec-grep |
| where a symbol is, who calls it, what breaks | CodeGraph |
| an exact string that is not a symbol | Grep |

## Checks and tests

One script, `harness/bin/check.mjs`, serves `/check`, the agent and the git hooks.

| Mode | Runs | When |
|---|---|---|
| fast | prettier → typecheck → ESLint on changed files → steiger → `aegis check` | end of S0/S1, `/check`, a commit to main |
| full (`--full`) | ESLint on the whole project and all tests | when the S2–S3 plan is closed, `/check full`, a push to main |

Only commands that change nothing are used: no `build`, `format`, `codegen`, `--fix`. Tests during work are `harness/bin/test.mjs`: it runs the tests next to the changed code (not `vitest related`, which pulled 56 files for one entity), within a 3 minute limit, and does not repeat a green run on the same code. Do not run two test runs at once.

## Hooks and the guard

Protection rests on git hooks, because parsing a command string is bypassed through `node -e`, `npm run`, `sh -c`.

- **Agent marker.** `CLAUDECODE=1` (set by Claude Code) or `HARNESS_AGENT=1`. Your own terminal has neither, so your commits go through the normal checks.
- **Command flags.** Typing `/commit`, `/check`, `/review` or `/e2e` sets a flag outside the project (`~/.harness-state/`). The agent cannot write there and cannot call these commands itself. Words in chat do not count: asked to "do a review", the agent names the command.
- **Git hooks** (`harness/githooks/`): an agent commit without the flag is refused; a leak guard blocks harness paths and markers from reaching the project; the commit message format is checked; moving branches in a way that skips `pre-commit` is refused; a push by the agent is refused.
- **Claude Code hooks** (`harness/hooks/`): session start prints status and the active plan; shell rules refuse bypasses, whole-project writes and full test runs outside their moment; edits to flags and to `suppressions.json` are refused.

Every refusal prints the reason and what to do instead, because after a silent refusal an agent starts looking for a way around it. The full table of what is forbidden mechanically is generated into `harness/INVARIANTS.md` by `scripts/forbidden.mjs`.

## Commands

All are explicit owner commands (`disable-model-invocation: true`).

| Command | What it does |
|---|---|
| `/check`, `/check full` | the fast or the full suite |
| `/e2e` | Playwright tests (slow, needs a server on a fixed port) |
| `/review` | two reviewers, behavior and architecture, return findings; the main agent writes them to drafts |
| `/commit` | review drafts → `status.md` → format → check → project commit → harness commit → template commit if `catalog/` changed |
| `--force` | for `/task` and `/commit`: no OpenSpec, no stops. Honored only when you typed it yourself. It never lifts harness traces, secrets, co-authorship or the push ban |

Without the model: `node harness/bin/finish.mjs "<message>" <files>` formats, runs the fast check and commits from your own terminal.

## Installing a frontend project

Full steps are in [SETUP.md](SETUP.md). In short:

```powershell
node scripts\install.mjs prepare --project $P --harness $H --stack frontend-vite-fsd   # or frontend-next-fsd
# look at $H, commit it
node scripts\install.mjs link --project $P --harness $H --stack frontend-vite-fsd
node scripts\install.mjs update --project $P --harness $H --stack frontend-vite-fsd   # later, to pick up template changes
```

- `prepare` copies `core/` and the stack into the harness repo `$H`; `link` hides the harness from the project's git and lays the files into the project; `update` refreshes shared files and rewrites the exclude lists, `update --prune` also removes files that left the template.
- A repo with a frontend and another subproject uses `--unit <folder>=<stack>` once per subproject instead of `--stack`.
- Install only the dependencies already in the project: new packages would be visible to the team.
- Before trusting the install, check the typecheck command on a deliberate type error, and re-measure the structure thresholds on the project.

## Repository layout

| Folder | What |
|---|---|
| `core/` | installed into every project: the law, knowledge skeleton, skills, reviewers, Claude Code and git hooks |
| `stacks/` | per-stack add-ons: `frontend-next-fsd`, `frontend-vite-fsd`, `backend-python` |
| `catalog/` | cross-project knowledge (OKF format): patterns and antipatterns per stack |
| `scripts/` | `install.mjs` (prepare, link, update), `check-docs.mjs` (docs against code), `forbidden.mjs`, `lists.mjs`, `metrics.mjs` (session cost accounting) |
| `docs/history/` | improvement history: what was, what became, problems, metrics. Start with its README |
| `tests/` | test tables for the harness rules, install, knowledge and docs |
| `experiments/` | runs "with / without the harness": the effect evaluation, postponed ([plan](docs/plans/effect-evaluation.md)) |

Run the template's own tests with `node --test tests/` (the structure-rules test needs a project folder with `node_modules` as an argument) and the docs check with `node scripts/check-docs.mjs`.

## Honest limits

- **The benefit is measured on one task.** The same admin-panel task done twice went from 67.9 to 21.3 minutes of code time and from 4.97 to 1.51 M tokens, but the second run had better conditions. A blind "with / without the harness" series is planned, not done.
- **Local only.** The project's CI does not see the harness. A merge through GitHub and other people's pushes skip the local hooks; CI stays the last line.
- **Bypasses exist.** `git -c core.hooksPath=…` skips every git hook; only the PreToolUse string parsing stands in the way. The goal is to stop accidents, not an adversary.
- **Absolute paths.** `D:\projects\...` appears in several places and breaks on another machine.
- **Open problems** are listed in [docs/history/problems.md](docs/history/problems.md).
