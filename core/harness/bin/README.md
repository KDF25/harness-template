# Harness scripts

Run with `node harness/bin/<file>` from the project folder. Why it is built this way: the template's `docs/system.md`.

| File | Who runs it | What it does |
|---|---|---|
| `check.mjs` | `/check`, `verify.mjs`, `finish.mjs`, the main-branch git hooks | fast or full (`--full`) check suite; changes nothing in the project |
| `verify.mjs` | the agent at the end of a task | format of the named files → `test.mjs` → `check.mjs` → `layout.mjs`; `--full` runs the full suite instead of the first two |
| `layout.mjs` | `verify.mjs`, the owner | responsive layout of the affected pages and dialogs |
| `layout-server.mjs` | `layout.mjs` | holds the project's dev server and stops it when `layout.mjs` ends or is killed |
| `test.mjs` | the agent after a task group, S1 | task tests: changed ones and those next to changed code; writes a receipt for `check.mjs` |
| `finish.mjs` | the owner from their own terminal | format, fast check, commit with the owner's message; refuses the agent |
| `stage.mjs` | `/commit`, the owner | `git add` for the harness strictly by manifest paths |
| `reindex.mjs` | after a merge | zvec-grep index with a log; if vite/vitest is running, says what to close |
| `task-start.mjs` | the agent at the start of an S2–S3 task | project, harness and template shas for `proposal.md` |
| `mcp-knowledge.mjs` | Claude Code via `.mcp.json` | MCP `knowledge`: `get_rules(files)` |
| `lib.mjs` | — | shared by `check.mjs`, `test.mjs`, `layout.mjs`, `verify.mjs`, `finish.mjs`: subprojects and `harness/check.json` settings |

## Subprojects: `harness/check.json`

The old format is the commands of a single subproject at the root. A repo of subprojects is `{ "units": [{ "name", "dir", "stack", …stack commands }] }`; paths and patterns inside are relative to the subproject folder (`dir`). The scripts split changed files by folder and run the tools from the subproject folder.

- **Node** (default): `typecheck`, `formatPattern`, `steiger`, `tests` (vitest). Binaries come from `<dir>/node_modules`; ESLint gets `-c` pointing to `harness/lint/<dir>/eslint.harness.js`.
- **`kind: "commands"`** (Python): `codePattern` (code under tests); `fast` and `full` are lists of `{ name, cmd, files }` (`cmd` is an executable and arguments, `{lint}` is the subproject's rules folder relative to its folder; `files: true` passes the subproject's changed files to the command, in the full suite the whole folder); `format` (`cmd` + `pattern`) for `finish.mjs`; `tests` (`cmd`, `near: "mirror"`, `sourceRoot`, `testRoot`, `testPattern`, `limitSeconds`).

## Checks: `check.mjs`

One definition for the whole system. On success the script writes the hash of the current diff into the flag folder itself (the agent may not write there, the script may). Two modes:

- **fast** (default: `/check`, `verify.mjs`, `finish.mjs`, a commit to main): prettier → typecheck → ESLint on changed files → steiger → `aegis check` (if rules exist). For a `commands` subproject it is its `fast` list. Only subprojects with changes are checked (no changes: all of them). It does not run tests; it reads the `test.mjs` receipt: a red last run of a changed file makes the check red until `test.mjs` is green, so a commit to main is refused too. Tests that failed in the full suite count as red as well, wherever they are: `test.mjs` with no arguments reruns them, a green run clears them; after an error outside the tests only a green full suite does. Tests that did not run, or ran before the last edit, are named and do not fail it. Warnings of ESLint and steiger do not fail it either; those about the changed files are printed (up to 20 per tool), the rest is a count. For an FSD subproject (with `steiger`) it also says when `package.json` has no `eslint-plugin-boundaries`: the import barrier between layers belongs to the project's ESLint config, and without it nobody checks it.
- **full** (`--full`: `verify.mjs --full` at the end of an S2–S3 plan, `/check full`, a push to main): ESLint on the whole project and all tests. Green on the same file contents is not repeated (the key is the contents, not the diff from HEAD), unless a later `test.mjs` run is red. Open to the agent once every group in `tasks.md` except the last is closed; at most two runs per hour and never twice on the same code.

Contents (commands come from `harness/check.json`, taken from the stack and refined at install):

1. typecheck: the **project's** command that really checks the code (verify it on a deliberate type error). Example: with an empty root `tsconfig.json` that only has references, use `tsc -b`; `tsc --noEmit` at the root checks nothing.
2. `eslint -c harness/lint/eslint.harness.js`: the harness config imports the project config and adds **only the rules of its own built-in `harness/*` plugin**, so this is project + harness in one run, and the project's rules are unchanged.
3. `prettier --check` on changed files (the project's CI usually checks format too).
4. `steiger src` (frontend) or dependency-cruiser (backend).
5. `aegis check` on changed files.
6. unit tests: only with `--full`, all of them. Failed files (up to 10) are rerun one by one with a 15 s limit: passed means green with a "flaky (Nth time)" note, failed means red.

**Not included:** e2e (Playwright is slow and needs a server on a fixed port; it has its own `/e2e` command), `build`, `format`, `codegen`. They write files (`build` may run prettier `--write`, `codegen` goes to the network and writes the generated API). Checks use only commands that change nothing: no `--fix`, no `--write`. The agent formats its own files by name before the tests, and `/commit` before the check; `npm run format` on the whole project is forbidden. The agent runs codegen once itself at the start of a task and shows the diff.

## Task tests: `test.mjs`

- With no arguments: changed files without a fresh run; with a file: only that one. Runs the changed tests and the tests next to changed code, within its slice. For a `commands` subproject with `near: "mirror"` it mirrors: for `src/app/domain/x.py` it takes `test_x.py` in the `domain` folder under `testRoot`, otherwise the tests of the nearest folder above, up to `testRoot`. Subprojects run in turn under a shared limit. Not `vitest related`: one entity pulls in 56 files and 129 s, while the tests of its slice take 44 s (measured 2026-11-24). Distant breakage is caught by the full suite at the end of the plan and by CI.
- Shared files (`sharedPattern` in `check.json`: mocks, routes, translations) are not run: the full suite and CI cover them.
- A `limitSeconds` limit (3 min) per run; the whole process tree is killed. One process per file: each loads setup again (~43 s).
- The receipt lives in the flag folder: time, passed and failed counts, a hash of every file. It protects against accidents, not forgery.
- Loop protection (agent only): the same set on the same code: green is not repeated, red is repeated once; a time limit hit or an environment error (no test collected) is not repeated. Stop clears the counter.
- Disabled tests (`.skip`, `.only`, `.todo`) among added lines are always printed.
- The script sets the path itself: from Git Bash `/d/…` has a lowercase drive letter and vitest does not start. Calling `vitest` directly is not blocked.

## The end of a task: `verify.mjs`

One command, because every request to the model reads the whole context again, whatever the command costs: before it about 10% of the token weight went into requests that only started checks (82 sessions, `docs/history/2026-12-28-verify-and-layout.md` in the template). It shows every red step at once. The layout step runs only when the rest is green. `/check` and the git hooks still call `check.mjs`: they have no layout step.

## Responsive layout: `layout.mjs`

[stretchproof](https://github.com/sabbirsami/stretchproof) from the template's `tools/` measures the DOM at about 60 widths, 320–1920 px. The rules are the tool's own; the harness chooses the pages, starts the project, signs in and shows only new breaks. Without `harness/layout.json` the step does not exist.

```json
{
	"url": "http://127.0.0.1:5175",
	"server": { "cmd": ["node_modules/vite/bin/vite.js", "--port", "5175", "--strictPort"], "env": { "VITE_ENABLE_MSW": "true" } },
	"logins": {
		"admin": { "path": "/login", "fill": { "input[type=email]": "a@example.com", "input[type=password]": "mock" }, "submit": "form button[type=submit]", "storage": { "tour": "done" } }
	},
	"targets": [
		{ "name": "users", "path": "/users", "entry": "src/pages/users/ui/users-page.tsx", "login": "admin" },
		{ "name": "edit dialog", "path": "/users", "entry": "src/features/edit-user/ui/edit-user.tsx", "login": "admin", "open": ["#menu", "text=Edit"] }
	]
}
```

- `server`: node arguments and variables, on **mocked data** and a port of its own; usually the same as in the project's e2e. `logins`: accounts of the mocked backend only; `storage` is put into localStorage (a passed onboarding tour).
- `targets`: `entry` is the file of the page or the dialog from the repo root; `open` is the clicks before measuring, for a dialog. More: `dir` (the subproject folder), `ready` (what a loaded page has, `main :is(h1, h2)`), `shared` (folders whose change concerns every target, or files every page uses: design tokens, translations, a provider, a header). The tool's rules `target-size` and `small-text` are off: those are design decisions.
- What is checked: targets whose `entry` changed or depends on a changed `.tsx`/`.css` file, by `codegraph affected`. A change in styles, the Tailwind config or `shared` concerns every target. Each changed file needs a target that shows it, otherwise "not checked"; `.module.css` counts as the component next to it. A target whose file is not in this branch is skipped with a line.
- A change that reaches many pages (a common button, global styles): the agent checks 10 of them, in the order of `targets`, and the output says how many of how many. So the most important pages go first. The rest: the owner, `--all`.
- **"Not checked" is red**: the project did not start, a page did not open or another one opened (a redirect to the login), some widths were not measured, CodeGraph did not answer, everything together took over 6 minutes (the owner has an hour), the port is taken. The tool itself prints "no layout problems found" about a page it could not open.
- Known breaks are in `harness/layout.suppressions.json`, closed to the agent. The owner: `--baseline` accepts everything there is now (once, when the step is switched on), `--accept <id> "why"` one entry of the output, `--all` checks every target. An accepted break that spreads to other widths is new again.
- The agent gets two attempts to fix a break ("not checked" does not spend them); then it stops until the owner answers.
- It needs Playwright's Chromium on the machine: `npx playwright install chromium` in the template's `tools/`.
- Not covered: a component shown only after a click, if its dialog is not a target (its page counts as showing it); Safari, a real phone, a button under a fixed bar, a menu that vanishes between breakpoints, design decisions (those are knowledge records).

## Finish without the model: `finish.mjs`

`node harness/bin/finish.mjs "<message>" <files> | --yes` from the owner's terminal: format, fast check, a commit of only those files (`--yes` is everything changed). Refuses the agent. `--force` commits even with a red check. Git hooks (harness traces, secrets, co-authorship) work as usual.
