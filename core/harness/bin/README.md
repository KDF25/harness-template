# Harness scripts

Run with `node harness/bin/<file>` from the project folder. Why it is built this way: the template's `docs/system.md`.

| File | Who runs it | What it does |
|---|---|---|
| `check.mjs` | `/check`, the agent at the end of a task, `finish.mjs`, the main-branch git hooks | fast or full (`--full`) check suite; changes nothing in the project |
| `test.mjs` | the agent after a task group, S1 | task tests: changed ones and those next to changed code; writes a receipt for `check.mjs` |
| `finish.mjs` | the owner from their own terminal | format, fast check, commit with the owner's message; refuses the agent |
| `stage.mjs` | `/commit`, the owner | `git add` for the harness strictly by manifest paths |
| `reindex.mjs` | after a merge | zvec-grep index with a log; if vite/vitest is running, says what to close |
| `task-start.mjs` | the agent at the start of an S2–S3 task | project, harness and template shas for `proposal.md` |
| `mcp-knowledge.mjs` | Claude Code via `.mcp.json` | MCP `knowledge`: `get_rules(files)` |
| `lib.mjs` | — | shared by `check.mjs`, `test.mjs`, `finish.mjs`: subprojects and `harness/check.json` settings |

## Subprojects: `harness/check.json`

The old format is the commands of a single subproject at the root. A repo of subprojects is `{ "units": [{ "name", "dir", "stack", …stack commands }] }`; paths and patterns inside are relative to the subproject folder (`dir`). The scripts split changed files by folder and run the tools from the subproject folder.

- **Node** (default): `typecheck`, `formatPattern`, `steiger`, `tests` (vitest). Binaries come from `<dir>/node_modules`; ESLint gets `-c` pointing to `harness/lint/<dir>/eslint.harness.js`.
- **`kind: "commands"`** (Python): `codePattern` (code under tests); `fast` and `full` are lists of `{ name, cmd, files }` (`cmd` is an executable and arguments, `{lint}` is the subproject's rules folder relative to its folder; `files: true` passes the subproject's changed files to the command, in the full suite the whole folder); `format` (`cmd` + `pattern`) for `finish.mjs`; `tests` (`cmd`, `near: "mirror"`, `sourceRoot`, `testRoot`, `testPattern`, `limitSeconds`).

## Checks: `check.mjs`

One definition for the whole system. On success the script writes the hash of the current diff into the flag folder itself (the agent may not write there, the script may). Two modes:

- **fast** (default: `/check`, the agent before "task done", `finish.mjs`, a commit to main): prettier → typecheck → ESLint on changed files → steiger → `aegis check` (if rules exist). For a `commands` subproject it is its `fast` list. Only subprojects with changes are checked (no changes: all of them). It does not run tests; it reads the `test.mjs` receipt: a red last run of a changed file makes the check red until `test.mjs` is green, so a commit to main is refused too. Tests that failed in the full suite count as red as well, wherever they are: `test.mjs` with no arguments reruns them, a green run clears them; after an error outside the tests only a green full suite does. Tests that did not run, or ran before the last edit, are named and do not fail it. Warnings of ESLint and steiger do not fail it either; those about the changed files are printed (up to 20 per tool), the rest is a count. For an FSD subproject (with `steiger`) it also says when `package.json` has no `eslint-plugin-boundaries`: the import barrier between layers belongs to the project's ESLint config, and without it nobody checks it.
- **full** (`--full`: the agent at the end of an S2–S3 plan, `/check full`, a push to main): ESLint on the whole project and all tests. Green on the same file contents is not repeated (the key is the contents, not the diff from HEAD), unless a later `test.mjs` run is red. Open to the agent once every group in `tasks.md` except the last is closed; at most two runs per hour and never twice on the same code.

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

## Finish without the model: `finish.mjs`

`node harness/bin/finish.mjs "<message>" <files> | --yes` from the owner's terminal: format, fast check, a commit of only those files (`--yes` is everything changed). Refuses the agent. `--force` commits even with a red check. Git hooks (harness traces, secrets, co-authorship) work as usual.
