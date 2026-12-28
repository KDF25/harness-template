# 2026-12-28 · The price of a task: the run description is collected by a command

| | |
|---|---|
| Period | 28.12 |
| Versions | template `6087c34` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done, tried on 24 old tasks of real projects in the view mode, one of them written |
| Sources | two independent reviews by separate agents: of the plan and of the code |

## Was

- Sessions, phase boundaries and commits were written into `runs/<id>.json` by hand, so only two tasks were measured.
- A task ends at the commit to `main`, but the pause after the agent's last reply was counted as work: 10 minutes of work and a commit 3 hours later gave 190 active minutes. The same with a service entry before the owner's message (P-152).
- Of two copies of a transcript the first found was taken, even if the session was continued after copying (P-154).
- The table was always written to `docs/history`, which is public: a description with real project names would put them there.

## Decided [owner's decision]

- One command after the commit, no new hooks: the transcripts, the plan and git already have the data.
- The owner confirms the commits and counts the corrections: a script cannot tell a correction from a question.

## Done

- `scripts/collect.mjs`: without `--commits` it shows the sessions, boundaries, commits and the owner's messages and writes nothing; with them it writes `../metrics/runs/<project>-<change>.json` and the table. How to use: [README](README.md#how-to-measure).
- The end of the code is the reply "task complete": `AGENTS.md` obliges the agent to write it, so ticks in the plan are not needed. Only a statement counts, not "I do not write 'task complete'".
- One session may hold several tasks: it is cut at a typed `/task` or at a plan of another change.
- A resumed session starts with a copy of the old one; a message counts only in the first session that has it.
- `metrics.mjs`: the last pause lasts until the end of the window; a service entry ends a pause only if the agent reacts to it; the fullest transcript is taken; the table lies next to the `runs` folder; several commits are counted one by one; a phase gone from the description leaves the table. The formula stays `v1`.
- Checks in sessions before 15.12 are recognised again: the harness output was in another language (P-153).
- `scripts/transcripts.mjs`: reading transcripts, shared by the two scripts.

## Checked

- `tests/metrics.test.mjs` 30 cases, `tests/collect.test.mjs` 50 cases, Linux and Windows. Of 24 deliberate breakages of the code the tests catch 23; the last one changes nothing.
- 24 real tasks viewed: the end is found in 20; in the other 4 the agent did not write "task complete". The first version took a refusal for the end in 2 tasks and mixed neighbouring tasks in 2.
- The task of `runs/post-tracking-2.json` collected by the command: the code and rework rows have the same active time, weight, checks and lines as by hand, the plan 4.9 min against 5. The boundaries of `post-tracking-1` differ from the manual ones by up to 7 seconds.
- 21 old rows recounted: 20 are the same (without the diff columns). `author / 2026-11-26-next-app-c-commit` had been measured on an incomplete copy: 15 → 10.7 min, 0.29 → 1.08 M; the row is corrected.

## Caveats

- The search looks at the project folder and its present git worktrees. A session from a removed worktree is given by `--session`.
- A session on the task's branch is taken even if it was about something else: look at the list before writing.
- Parallel sessions add up; the command warns about them.
- The agent calls the task skill for corrections too. If it was another task, the time is counted here; the command warns.
- After an interrupted reply or a local command such as `/cost`, the wait until the owner's next message is counted as work, as before.
- The owner's own edits in the editor are not in the transcript.
- The two descriptions with `diff` in `runs/` cannot be recounted as they are: the project path in them is replaced by `<group>`.

## Not checked

- A task that was in work after this iteration: the versions from the session log appear after `install.mjs update`.
