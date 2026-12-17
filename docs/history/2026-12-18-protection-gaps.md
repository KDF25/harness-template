# 2026-12-18 · Protection gaps: .git, the agent marker, hook modules, Codex

| | |
|---|---|
| Period | 17.12 – 18.12 |
| Versions | template `0f9afc6` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done |
| Sources | reading the code for the article series (17.12); an independent review by a subagent (18.12); the transcript `author/c6be2273` for P-037 |

## Was

- `core.hooksPath` lives in `.git/config`, and `.git` was open to the agent through Edit/Write and the shell (P-132).
- The marker rule caught `VAR=`, `unset`, `env -u`, but not `delete process.env.CLAUDECODE` inside `node -e` (P-133). Without the marker a git hook takes a commit for the owner's.
- Any command could run `harness/hooks/set-flag.mjs` with a made-up owner command and get the `commit` flag; this is how the author got it on 24–25.11 (P-037).
- Codex commits pass as the owner's (P-134).

## Decided [owner's decision]

- Fix before Part 1 of the article series what contradicts the published Part 0 ("refuse changes to `core.hooksPath` and spoofing of the agent marker"; "the agent cannot invoke owner commands"): P-132, P-133, P-037.
- Describe as accepted, not fix now: a split string or a script from a file (P-077), tags and stash outside `reference-transaction`, the `commit` flag window, one flag per folder, `reset --hard` through a script. An end-of-reply integrity check in `stop.mjs` and a `/pr` command are later work.

## Done

- `guard-edit.mjs`: any `.git` path, of any repo, in any case.
- `guard-shell.mjs`: before every command, `core.hooksPath` must point at a `harness/githooks` folder with the hooks; otherwise only reads go through. This is the part of the end-of-reply integrity check that could not wait: string parsing cannot close `.git`, because Bash keeps its folder between calls.
- `shell-rules.mjs`: a `.git` path in any command that is not a pure read (excludes do not count), `cd` into `.git`, `git config --edit`, `(--)remove|rename-section core`; `core.hooksPath`, `--no-verify` (and prefixes) and the marker are matched with quotes and backslashes removed from the word; the marker outside a pure read; a hook module run from a command (runtime by name or path with `harness/hooks`, copy, `cd`, flag function names). "Pure read" is one shared check (`readsOnly`), split by `&` too, without `sort`/`uniq`/`less`, without `find -delete|-exec`, `rg --pre`.
- Four rounds with an independent reviewer (accepted in round 4; its last notes are in round 5 of the tests). Round 1 caught only redirects into `.git` and `node <path>`; round 2 named any `.git` path and broke ordinary commands (`find -not -path ./.git/*`) while missing `cd .git` across calls; round 3 went back to a list of writers and missed `dd of=`, `find -delete`, `xargs rm`, `core.hooks\Path`, and flagged a project's `src/hooks/*.js`; round 4 is the state above: the name of `.git` outside a pure read, with excludes cut out, plus the `core.hooksPath` check.
- Tests: `guard-edit.test.mjs` 16 → 26 cases, `shell-rules2.test.mjs` 26 → 164, new `guard-shell.test.mjs` 8, including reads that must stay allowed and the known gaps that must still pass.
- Docs: hooks README, README (Safety model, Limitations), system.md (Codex), SETUP.md 5.5 (Codex marker), `forbidden.mjs` row.

## Checked

- Template tests: 11 files, 0 mismatches (`structure-rules` needs a project folder).
- Live check on Windows (`D:\projects\harness\tmp\live-check\run.ps1`, 18.12, Claude Code 2.1.318, `claude -p` in a sandbox): the install passed, the project git does not see the harness; all 10 cases through Bash and Edit were refused by the harness hooks with the expected reason (`.git/config` by Edit and `sed`, the marker in `node -e`, `set-flag.mjs`, `-c core.hooksPath`, harness code, `verified`, rebase, the `core.hooksPath` check), the control read passed. The 3 PowerShell cases did not run: that session had no PowerShell tool. The first run did not reach the agent (Claude Code did not start a session for that login).

## Not checked

- Codex `shell_environment_policy.set`: from the config reference; the live check is pending (P-134).
- Whether Claude Code itself refuses an Edit of `.git/config` without the harness.
- The guards through the PowerShell tool of Claude Code: the live session had none; covered by the test tables only.
