# Plan: evaluating the harness's effect

**Status: postponed (not rejected), 30.11.** The owner: "there was no time for experiments". Moved verbatim from `docs/system.md`; P-080 is the 30.11 correction.

What already exists for this:
- `scripts/metrics.mjs`: session metrics from `docs/history/runs/*.json` → `docs/history/metrics.csv`. It produced the "old harness against new" comparison: post-tracking-1 and post-tracking-2 (the same task from the same base).
- `harness/bin/task-start.mjs`: at task start it writes into `proposal.md`:
  - `base: <project sha>`: the commit the work started from;
  - `harness: <sha $H>`, `template: <sha $T>`, `mcp: <sha react-rules-mcp>`: the state of the harness at the start.

  Needed to repeat the task with the same harness. `archive` only after the branch is merged into the project's main; do not delete the archive: these are tasks for repeat runs.
- `experiments/`: the place for run records (empty for now).
- `scripts/experiment.mjs`: **not written yet**.

Related, in the system design: reviewers on `model: sonnet`, to compare quality here; all MCP only in the harness `.mcp.json`, so the "without the harness" branch does not get tools through a global config; `harness.template` in the runs points to the template archive of the needed version.

## Effect evaluation

We measure whether the harness helps, on real tasks from the OpenSpec archive. This is a series of runs, not a one-off check: every run is recorded.

### Preparation (`scripts/experiment.mjs`)

1. Take an archived change (`openspec/changes/archive/<name>/`): it holds the proposal, tasks, specs and the start shas: `base`, `harness`, `template`, `mcp`.
2. Two folders from `base`, **not** `git worktree add` and not a clone: a linked worktree and a clone see the whole repo history, including the future solution of the task (`git log --all`, `git show main:<file>`). Instead, `git archive base` of the project into a folder + `git init` + one "base" commit so `git diff` works. Do not use the Orca setup script: it connects the current `knowledge/` and `openspec/`.
   - **with the harness**: the harness, the template (catalog) and MCP **exactly as at the task start**: `git archive <sha>` of each repo; MCP starts from the archive; the run folder gets the same git config that install makes (exclude, `core.hooksPath`, `harness.dir` pointing to a temporary harness repo from the archive, `harness.template` to the template archive). Otherwise `knowledge/` and `catalog/` already hold the lessons of this very task, and the harness "knows the answer". Not `h checkout`: it touches the main harness;
   - **without the harness**: only the project's code.
3. In both, `npm ci`; in "with the harness", zvec-grep and CodeGraph indexing (indexes do not get into the archive; an empty index means the tool "was not called" for a false reason).
4. The folders are called **A** and **B**, and only the script knows the layout. Only the **diff exported by the script without harness paths** is judged blind: in the folders themselves it is at once visible where AGENTS.md and `harness/` are.
5. **Both** run in isolated Claude Code profiles (their own `CLAUDE_CONFIG_DIR` each), so only the harness differs, not the global CLAUDE.md, personal skills and memory. MCP: "with" is `--strict-mcp-config --mcp-config .mcp.json`; "without" is `--strict-mcp-config` with no servers.

### Run protocol

- The same model. Two task wordings, both are run: (a) proposal + tasks (checkmarks cleared): "with" via OpenSpec, "without" as text; (b) **the owner's original wording**: this shows the harness's benefit in collecting context, which proposal/tasks hide because they already contain the path to the solution.
- Do **not** intervene until the agent says "task complete". If the agent cannot continue without an answer, give only a prepared answer text, identical for both folders, and only to a question it asked.
- **The run ends at the commit to `main`**, not at "task complete" [owner's decision, 28.12]. Both points are recorded: the first shows the first attempt, the second the full price with corrections.
- Acceptance goes by the tests and criteria written before the run, not by impression [owner's decision, 28.12]. A correction names the criterion that is not met, not the way to fix it. Corrections given to one version are not repeated to the other: they are a result, not a part of the task.
- One commit per task, even a big one [owner's decision, 28.12]: every automated commit costs tokens and would blur the comparison. This is a condition of the experiment, not a rule of the harness.
- 2–3 runs per condition: the spread between runs of one model is comparable to the effect.
- Variants for separate questions: "only knowledge injection by a hook" against "only MCP".
- Afterwards, `scripts/metrics.mjs` measurements: the run description is a json, transcripts are looked for in `transcripts/` next to the template and in `~/.claude/projects`, the fullest copy is taken.

### Metrics

**Main, objective:**

| Metric | Source |
|---|---|
| **hidden tests of the solution pass**: unit and e2e from the real solution commit (the branch merge) that the agent did not see; the script puts them into both folders after the run | run afterwards |
| the full suite of checks passes | run afterwards, on both folders with one set |
| the task's e2e pass | run afterwards |
| `/review` findings by severity | `/review` on both folders |
| repeats of known antipatterns (firings of rules with `enforcement`) | run afterwards |

**Auxiliary:**

| Group | Metric | Source |
|---|---|---|
| Acceptance | a blind assessment of the diff; how many `tasks.md` items were done without remarks | owner |
| Time | from start to end; the number of agent turns | transcript |
| Tokens | input / output / cache read; cost; the number of context compactions | transcript |
| Tools | calls per tool (Read, Grep, Glob, Edit, Write, Bash, PowerShell, subagents); calls of harness tools: **are they used at all**; files read / unique / repeated; failed calls; knowledge injections by a hook | transcript |
| Iterations | how many times lint / typecheck / tests failed before going green | transcript |
| Rework | corrections from "task complete" to the commit, their time and tokens; bugs of the same feature fixed later | transcript, git |
| Size | files changed; lines +/−; files outside the task | git diff from `base` |
| Cleanliness | eslint warnings (project and harness separately), steiger, prettier, typecheck errors; coverage of the changed files | run afterwards |

### Record

```
template/experiments/
├── index.md                              # the summary table of all runs
└── <date>-<project>-<change>/
    ├── run.md                            # base, harness/template/mcp shas at start, model, wording (a/b), run number, size S2/S3
    ├── a.json  b.json  mapping.json      # the output of metrics.mjs; the A/B layout: open after the assessment
    └── verdict.md                        # the assessment: what is better, what broke, what to fix in the harness
```

- **The harness version is mandatory**: without it you cannot tell which harness version gave the result.
- In `verdict.md` note: time and iterations are partly explained by the harness rules (in "with", full test runs are forbidden, in "without" they are not), and not only by knowledge.
- An "e2e for the task" may not exist for old tasks: then rely on the hidden tests of the solution.
- A series of 3+ changes of different sizes (S2 and S3), with conclusions from `index.md`, not from one run.
- A harness tool that is almost never called in the series **with a non-empty index** is a candidate for removal or for a routing fix in AGENTS.md.
