# 2026-11-23 · Foundation, guard, install into the admin

| | |
|---|---|
| Period | 23.11 09:34 – 14:20 MSK |
| Versions | there was no git yet; the state before the first commit is in `~/.harness-state/backup/2026-11-23T10…T11` (only the overwritten shared files) |
| Measured task | none |
| Status | accepted |
| Sources | `author/c6be2273` (06:34–11:20 UTC), probes `probes/probe-cc`, `probes/s5-p`; the [journal](sources/journal-2026-11.md): "foundation probe", "step 1", "step 2", "step 5" |

## Was

A system design without code. The main risk: does the foundation hold: the agent marker, command flags, git hooks.

## Problems [fact]

- `HARNESS_AGENT` from the project settings did not reach the hooks while the folder was untrusted → the main marker is `CLAUDECODE`.
- The first version of `reference-transaction` compared against stdin: with `-f`, `-D`, `update-ref` git passes zeros → compare against the real branch value.
- A relative `core.hooksPath` was bypassed four ways → an absolute path.
- On a silent refusal the agent suggested `--no-verify` → every refusal prints the reason and what to do.
- With attribution not switched off, the agent added `Co-Authored-By`.
- `-c core.hooksPath=…` bypasses everything (P-077, risk accepted).
- The admin's tests are flaky (P-017, P-021); the full suite depends strongly on machine load: typecheck from 14 s to 154+ s.
- zvec-grep did not install with `ignore-scripts=true`; later it did not finish the index (P-070).

## Decided

- [owner's decision] `/check` runs the tests related to the edits (10:51 UTC): **cancelled on 24.11**: now tests are separate, the full suite at the end of the plan.
- [owner's decision] link into the admin but do not commit to the project: the owner reviews the edits (10:56).
- [owner's decision] the install script is allowed only for zvec-grep.
- [author's decision] build order 1 → 2 → `update` → 5 → admin → 3 → 4; test batches are off: 4 batches 286 s, 8 batches 308 s against 162 s without them.

## Done

- A probe on a temporary repo: flags, marker, git hooks, junction, ESLint.
- Step 1: `install.mjs` (`prepare`, `link`, later `update`), `manifest.json`, the law, CodeGraph, a catalog of 53 records.
- Step 2: git hooks, `check.mjs`, 8 ESLint rules (231 warnings in the admin), steiger, gitleaks.
- Step 5: Claude Code hooks, `/check`, `/e2e`, `/review`, `/commit`, reviewers. A command table of 98 cases (now `tests/shell-rules.test.mjs`).
- Install into the admin via `link`, a check of `update`.

## Became

| Check | Result |
|---|---|
| marker, flags, `/check` in a terminal and over the extension protocol | work |
| git hook matrix (agent, owner, flag, leaks, worktree, push) | passed |
| full suite on an admin copy | green for the first time: 322 s (typecheck 14, eslint 115, steiger 45, tests 148) |
| the owner's commit with hooks | 0.33 s against 0.07 without |

## Price of the change

121 min active, weight 6.14 M + subagents 0.46 M, 12 owner messages; of the active time 77 min are runs (`metrics.csv`: author / 2026-11-23-foundation).

## Quality and the owner's reaction

Not measured on a task. The owner asked to do things himself rather than send him to open folders and terminals (09:02).

## The author's lessons

- Mistakes admitted in the chat: called a flaky test steadily failing; advised an ESLint cache without checking (P-096); broke `check.json` through a heredoc (slashes get lost: write by file).
- Do not test the protection with a real `git commit` in a working project: the probe itself would break the ban; to check use `git hook run pre-commit`.

## Not checked

The Orca terminal; the agent's work on a live task.

## Next

Knowledge and structure rules → [2026-11-23-knowledge-rules](2026-11-23-knowledge-rules.md).
