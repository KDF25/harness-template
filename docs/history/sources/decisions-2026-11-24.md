# Decisions after the first real task (post-tracking)

Date: 2026-11-24, the edition after the second review round. **Stages 1–5 and the stage 0 law were done on 2026-11-24**, the experiment was run as a post-tracking repeat: minutes −71%, tokens −70%. Facts and deviations are in the journal in system.md. Earlier decisions: [system.md](../../system.md).

A mark on every decision:
- **[yes]**: the owner answered directly;
- **[no objection]**: proposed by the author, the owner did not argue, not confirmed separately. Check first;
- **[disputed]**: the reviewers are against or with a reservation, the owner's decision did not change.

## Why we change

The session 17:04–19:43, Opus 5.5, 118 requests. The owner was satisfied with the result, but it took long, the five-hour limit ran out, he finished by hand.

| Fact | Number |
|---|---|
| Context: start → start of code → peak | 47 → 287 → 435 K |
| Cache read | 37.1 M, 79% is implementation |
| Vitest / tsc | 35 min / up to 18 min, partly overlapping |
| Loss on the drive letter `d:` | ~18 min of runs, 12.5 of them two blind runs (5.9 and 6.6 min) |
| `/check` | 13 min (ESLint 420 s, all 1014 tests), red on format after the commit |
| Window spend since 18:07 | the task 40% (5.29 M), the harness author's session 34%, two others 26% |
| Task size | 1985 diff lines, "go" → commit 84 min |

Tokens are recounted (read ×0.1, write ×2, output ×5), the subscription limit weights are unknown. The transcript has two different `organizationUuid` (an account switch), the time is not reconciled.

## 0. Order

**The experiment before any code, then the stages: context → finish → `test.mjs` → the rest.** **[yes]**

**The experiment.** The next real task on the current harness: a plan of 5–7 groups, `/clear`, the first phrase "continue `<name>` by tasks.md", lines about `D:` and the 120 s test run limit in the law. Count from "go": minutes and tokens **per 1000 diff lines** (base: 84 min and 5.29 M for 1985 lines), the start context of implementation, the peak, how many agent questions were about things already decided. **If minutes and tokens did not fall by a third**, the main cause is not the baggage and environment, and stages 2–6 will not fix it.

Record the measurement boundary: 5.29 M is only from "go", the whole session is about 6.6 M.

## 1. Context

1. **Code after the plan goes through `/clear`**, not a new session: the window is the same. **[no objection]**
2. The plan is self-sufficient: the owner's answers go into `proposal.md`, each task in `tasks.md` carries a reference, files and **rules for these files** (see 7.1). **[yes: 3A]**
3. After `/clear` SessionStart prints: the active change, how many tasks are closed, how to continue. **[no objection]**
4. The context limit for `apply` (~150 K) is **only a warning and only at the start of `apply`**. We do not warn in the middle of work. **[yes]** `apply` is started by the agent through Skill, so check it in PreToolUse(Skill), not in UserPromptExpansion.
5. Plan tasks are **5–7 groups** instead of 22 small ones. **[yes]**

## 2. Tests

1. Tests are the **agent's** work along the way; `/check` does not run them. **[yes]**
2. Run through `harness/bin/test.mjs`; direct `vitest` is **not blocked for now**: a ban by word catches `npm ls vitest` and `grep vitest`, a bypass through a script remains. **[yes: postponed]**
3. **A simple receipt:** run time, files, passed and failed; hashes per file, not of the whole diff. `/check` shows: "tests 19:27, changed since: …". Protects from accident, not from forgery. **[yes: 4A]**
4. `it.skip` and `.only` are searched for in the diff. Empty tests and distant breakages are CI's job. **[no objection]**
5. A run per **group** and once at the end for the touched files; we do not use `related`: one entity alone pulls 56 files and 129 s (measurement 2026-11-24), instead, tests next to the code. Shared files (mocks, translations, routes) are not run. The separate item 9.2 goes away. **[no objection]**
6. **Order: format → tests → `/check`.** Otherwise prettier changes a file and the receipt always says "changed after the tests". **[no objection]**
7. The script sets the path on `D:`. **[no objection]** Checked: from `/d/…` Node sees `d:\`, a child process with cwd `D:/` sees `D:\`.

## 3. Red

1. A test is written **before** the code but is not run at once. **[yes]**
2. The exception is a bug (S1): there red is needed. **[no objection]**

## 4. Checks and format

1. A fast `/check`: format → types → ESLint on changed files → steiger. Without tests. Two states are needed: "static is green" and "tests by receipt". **[no objection]**
2. The agent runs it itself, with reason, once before "task complete". **[yes]**
3. The full suite: **the agent once, when the S2–S3 plan is closed [yes, 2026-11-24]**, `/check full` and a push to main. With a merge through GitHub the local hook does not work, in fact the full suite is CI. **[no objection]**
4. The agent **formats its task's files** before "task complete". `npm run format` over the whole project is forbidden. **[yes]**
5. **Remove** the ESLint hook on every write. **[yes]**
6. The agent runs codegen itself: once at the start, showing the diff (it brings in other people's fields too). **[yes; showing the diff: no objection]**
7. `/commit`: format before the check, so the status does not turn "not green" by itself. Remove the false refusal on `cat check.mjs`. **[no objection]**
8. Change the rules in `shell-rules.mjs`, `AGENTS.md` and `openspec/config.yaml` about codegen, `--write` and `check.mjs` **in one step**, otherwise the agent gets "Do not bypass: stop". **[no objection]**

## 5. Loop protection

1. **The time limit of one test run is 3 min** (it was 120 s at the author's proposal), after that stop and a message to the owner. **[yes, 2026-11-24]** It does not concern the full suite.
2. With no code changes, **one** restart of the same command. **[yes]** Kept although in this session it would not have helped: the commands differed in the tail and the file. The key is by files, not by the command line.
3. We do not compare error texts. An environment error gets one attempt. The sign is "zero collected tests"; "module not found" gives the same, so it is not the environment. **[no objection]**

## 6. `--force` and working without tokens

1. `--force` is the owner's word. **[yes]** The earlier wording "the agent cannot set it" is **wrong for `/task`**: the `task` skill has no ban, the agent calls it itself and may pass arguments.
2. **So `--force` in `/task` works only if the owner typed the command himself:** a flag is set, `Skill(task)` with `--force` without a flag is rejected. For this `set-flag.mjs` must read the command's arguments. **[yes: 5A]**
3. `/task --force` has no OpenSpec, no questions and no stops: a plan of up to 10 lines in chat, straight to code, one test run at the end, format, a fast check. `/commit --force` has no review of drafts, no `status.md` and no waiting for "yes"; Sonnet writes the message, then the commit at once. Merge: there is no separate `/merge` command, instead an ordinary confirmation (`ask`) for `git merge`. **[no objection: the content; yes: merge through ask]**
4. It does not switch off: harness traces, secrets, co-authorship, the ban on the agent pushing. It shows red types but does not stop the commit. A push to main deploys regardless of CI. **[no objection]**
5. `finish.mjs`: without the model it formats, runs a fast check and commits with the owner's message; an explicit file list, not `git add -A`. From an ordinary terminal; through `!` in Claude Code it will probably refuse. On main the hook will run the full suite (~13 min). **[yes, simplified; one reviewer against]**

## 7. Rules and knowledge

1. **The plan writes the rules, not a hook:** at the plan stage call `get_rules` for the groups' files and put the rules and references into `tasks.md`; they survive `/clear`. We do not fix injection on Bash, remove the existing read hook. **[yes: 3A]**
2. **Record** the lesson about `d:` (the law and `gotchas`). **[yes]** The agent shows lessons at once, the owner answers "yes" without waiting for `/commit`. **[no objection]**
3. S3 is assigned only when **permission logic** changes. **[yes]**
4. We do not forbid `git stash` to the agent. **[no objection]**

## 8. zvec

1. It stays. The only call was at 17:59, the index was built at 18:12; after that not a single call. **[no objection]**
2. `reindex` with a journal (time, commit, files). It does not kill vite, it says "close it". The place is after the merge. **[yes]** One reviewer: postpone until the first real search.
3. The mirror and the rebuild hook come **after 2–3 real searches**. **[yes]**
4. The mirror's place is `D:\projects\harness\<group>\vite-admin\mirror`. If there is no index, it is broken or the zvec version differs, the SessionStart hook rebuilds it in the background without delaying the session. The journal: time, commit, files, success. While it builds, search answers "the index is being built, use Grep". A lock, one attempt per session, silent on error. **[yes: the place and the hook; no objection: the details]**
5. Our own search tool in the `knowledge` MCP, without a server on port 7999. **[no objection]**

## 9. Process

1. CI on GitHub is the last line: look at "CI passed" before a merge. **[yes]** While 13 files in main are not formatted, the Prettier step is red for every PR, and the decision does not work.
2. While the owner runs a task, the harness author starts nothing heavy in the admin and **runs no heavy sessions on the same account**. **[yes]**

   `/clear` also **before** the plan: reading the spec brought the context to 160 K. Do not run `tsc` parallel to the tests. **[yes]**
3. **13 files in main were formatted on 2026-11-24, without a commit:** only line breaks and import order, `tsc -b` is green. The commit and push are the owner's. **[yes: 1A, done]**
4. The author's lessons: do not pass a diagnosis off as fact without checking; check a mechanism in the mode the owner works in; check the reviewers' conclusion yourself. **[acknowledged]**

## Cancels earlier decisions

| Was | Became |
|---|---|
| only the owner runs checks | a fast `/check` is also run by the agent |
| format only in `/commit` | the agent too, the task's files |
| codegen only by the owner | the agent |
| `/check` runs the related tests | it does not, it shows the receipt |
| red always | only bugs (S1) |
| rule injection by a hook | rules in `tasks.md` |
| order "finish, tests, context" | experiment, context, finish, tests |

## Rejected

- A reindex threshold of 5 K lines (the whole task was 1985).
- Automatic stopping and raising of ports.
- Removing zvec (the author's recommendation is withdrawn).
- A separate command `/merge --force`.
- Fixing injection on Bash (the decision "3A").
- 25 questions to the backend as a problem: removed by the owner.
- Dropped by the owner: binding to the harness version (item 21), the "without the harness" measurement (item 22). `openspec`, 20 calls: we keep.

## Proposed by reviewers, the owner did not decide

- Reduce the 47 K start: the skill list, MCP instructions, connectors.
- Update `status.md`: stale text was printed at the start.
- Protect `harness/bin` and `hooks` from the agent's edits.
- A "without the harness" measurement on at least one S1: otherwise the refusal criterion has nothing to compare against.
- Postpone the receipt, `/commit --force`, the mirror (both); the vitest block is postponed, the receipt is kept simple.

## Postponed

- A load error: a toast or `DataState`, where `ErrorState` is allowed.
- 8 disputed catalog records.
- The cause of the second cache rewrite (410 K, 19:13).

## Not checked

- The account switch at 18:13 (a 262 K rewrite): the time; the weekly limit.
- zvec search through the MCP server; the mirror's neighborhood with the harness's `.git`; the hook's background process after the session closes on Windows; the harness `info/exclude` begins with `/*`: will the index be empty.
- The UserPromptExpansion fields for `/task` arguments; the order of the transcript write.
- Whether CI on main is red (no network, a conclusion from `ci.yml`).
- The savings estimates are from one session.

## Stages

| Stage | Content | Risk |
|---|---|---|
| 0. Experiment | section 0, 13 files, `D:` and 120 s in the law, no code | low |
| 1. Context | section 1, 7.1 | low |
| 2. Finish | section 4, 7.2, 7.3 | low |
| 3. Tests | sections 2, 5 | medium |
| 4. `--force`, `finish.mjs` | section 6 | medium |
| 5. zvec | `reindex` | low |

Every stage: a copy → a check → the template → `update` into the admin. We do not touch the project code.

Success: minutes and tokens per 1000 lines are below the base by at least a third. If in two of three tasks the owner again bypasses the process (`--force` and `finish.mjs` count as a bypass), we give up most of the harness.

## Waiting for the owner's answer

1. The remaining reviewer proposals from the section above: the 47 K start, `status.md`, the protection of `harness/bin`, the "without the harness" measurement.
2. The disputed item 6.5 (`finish.mjs`): left simplified.
3. No: tests next to the code instead of `related` are accepted, distant breakages are caught by the full suite at the end of the plan.
