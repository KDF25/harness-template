# 2026-12-26 · Red tests fail the fast check, warnings are visible

| | |
|---|---|
| Period | 26.12 |
| Versions | template `1e2f1c5` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done, not run on a real project |
| Sources | reading `check.mjs` against the published parts while planning Part 3 of the article series |

## Was

- The fast check printed a red `test.mjs` receipt and exited with 0: a commit to main passed with red tests (P-141).
- After a green check the agent's next one answered "already green" even if the tests had gone red in between (P-141).
- steiger rules are `warn`, steiger exits with 0, the step printed `ok`; of ESLint warnings only the count was shown (P-142).
- A silent failure of a rerun counted as green (P-143, found by the new test).

## Decided [owner's decision]

- Fix it before writing Part 3. The `warn` levels stay.

## Done

- `check.mjs`: a red receipt of a changed file fails the fast check; the receipt is read on every call, also when the static steps are remembered as green; `--status` says "tests are red"; `--full` is repeated on the same contents if a later `test.mjs` run is red.
- An edit after a red run no longer turns the file into "changed since the run": it stays red until `test.mjs` passes. Found while writing Part 3, after the first commit of this iteration.
- A red full suite is remembered as a list of failed tests (P-144): the fast check is red, `test.mjs` reruns them, a green run clears them.
- steiger runs with `--reporter json`. Warnings of steiger and ESLint about the changed files are printed, up to 20 per tool. Only those: `vite-platform` had 200 steiger warnings, `next-app` 133.
- `check.mjs`, `test.mjs`: the result of a rerun is decided by exit codes.
- Docs: bin README, README, system.md.

## Checked

- `tests/check.test.mjs`, 27 cases, with stub tools in a temporary repository (Linux VM and Windows, Node 22).

## Not checked

- Real vitest, ESLint and steiger of a project.

## Accepted

- A lint error in an unchanged file, found only by the full suite, is not remembered: the fast check lints changed files. The push runs the full suite again.
- Tests that did not run, or ran before the last edit, do not fail the check: they are named. The full suite before a push to main runs everything.
- On main a red check stops `finish.mjs --force` and `/commit --force` too: the git hook runs the check itself. It was so for the static steps, now also for tests.
