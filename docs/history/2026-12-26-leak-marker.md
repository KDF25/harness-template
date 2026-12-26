# 2026-12-26 · The leak guard: the word openspec, a check on push; public template

| | |
|---|---|
| Period | 26.12 |
| Versions | template `ecca398` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done, not run on a real project |
| Sources | commits in temporary repositories while planning Part 6 of the article series |

## Was

- `openSpecialOffer` in project code was refused as a harness trace (P-148).
- SETUP.md and system.md called the catalog private, while the repository is public (P-149).
- A trace committed with `--no-verify` was pushed without a second check (P-150).

## Decided [owner's decision]

- Fix all three before writing Part 6.
- Keep a fast push without the full suite: `git pushf`.

## Done

- The manifest: `openspec` moved from `markers` (substring) to `patterns` (whole word).
- README, SETUP.md, system.md: the template is public, a project's harness is private.
- `pre-push` checks the commits no remote has yet; the search is shared with `pre-commit` (`leakedFiles`, `markedLines` in `lib.mjs`).
- `git pushf`: `link` and `update` write the alias into the project's git config.

## Checked

- `tests/leak-marker.test.mjs`: 9 cases; `tests/pre-push.test.mjs`: 14 cases with real pushes to a temporary remote, a stub instead of the full suite.

## Not checked

- A real project session; installed projects need `install.mjs update`.

## Accepted

- A word that only starts with `openspec`, such as `openspecPlan`, is no longer a trace.
- `git push --no-verify` skips the check, the suite and the backup.
- Diffs of merge commits and branch names are not checked.
