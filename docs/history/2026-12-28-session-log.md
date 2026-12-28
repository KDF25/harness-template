# 2026-12-28 · The session log: which versions a session ran on

| | |
|---|---|
| Period | 28.12 |
| Versions | template `6087c34` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done, not run on a real project |
| Sources | planning observability after the article series |

## Was

- The commits of the project, harness and template were written only into `proposal.md` by `task-start.mjs`, that is, for S2–S3 (P-151). For any other session the version had to be guessed from dates.
- The catalog is read straight from the template folder, so an old harness commit with a newer template is already another version.

## Decided [owner's decision]

- Log the versions at session start, before connecting trace tools: this data cannot be restored later.
- `metrics.mjs` stays as it is; the version is taken from the log by the session id.
- No names in the log: no folder, branch or repo name, so that it gives nothing away even if it ends up in a public repository by mistake.

## Done

- `session-start.mjs` appends a line to `~/.harness-state/sessions.jsonl`: session, source, time, three commits, and which of the three (`project`, `harness`, `template`) has uncommitted changes.
- One file for all projects, outside git. The agent does not see it and cannot write to it by the existing rules for `.harness-state`.
- SETUP.md 5.8: how to turn on Claude Code traces for the machine, for one project, and how to switch them off in one project.
- When a task is done [owner's decision]: at the commit to `main`. Written in README, in "How to measure" and in the experiment plan.

## Checked

- `tests/session-log.test.mjs`: 20 cases in temporary repositories and a temporary home, including empty and broken input and a failed write.
- SETUP.md 5.8 on Claude Code 2.1.318, Windows: a session sends its trace with the variables in the user settings; `none` in the project's `settings.local.json` stops it; without a receiver the session ends normally.

## Not checked

- A real project session; installed projects need `install.mjs update`.

## Accepted

- To learn the project or the branch of a line, open the transcript by the session id.
- Untracked files do not count as uncommitted changes.
- Three `git status` calls at every session start.
- The file is not trimmed: a line is about 300 bytes.
