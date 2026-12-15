# Plan: Orca worktree

**Status: postponed, 30.11.** The script `scripts/orca-setup.mjs` does not exist (step 7 of the "Build order", see [history/2026-11-30-system-cleanup.md](../history/2026-11-30-system-cleanup.md)). Moved verbatim from `docs/system.md` ("Orca worktree") and `SETUP.md` (§7). The junction and `git clean` were checked in a probe on 2026-11-23.

## Orca worktree

Orca → repository settings → Setup Script: `node D:/projects/harness/template/scripts/orca-setup.mjs` (not `orca.yaml`: it lives in the project's repo). The script takes `ORCA_ROOT_PATH`:

| What | How |
|---|---|
| `harness/knowledge/` | junction to the main folder |
| `openspec/` | junction to the main folder (each branch has its own subfolder in `changes/`) |
| AGENTS.md, CLAUDE.md, .ignore, .mcp.json, .claude (without skills), .agents, .aegis, the rest of harness | copy |
| `.claude/skills` | junction to this worktree's `.agents/skills` |
| `node_modules` | `npm ci`: the project's dependencies, checks do not work without them (this is not "installing dependencies": the set does not change) |
| code index (zvec-grep, CodeGraph) | `codegraph init` (admin: ~20 s, 75 MB); zvec-grep `zg --index` (admin: 11 s, 57 MB; the first time +30 s for the model) |

`.git/info/exclude` and the git config are shared by all worktrees. Flags are keyed by the worktree's path, not the main folder's. The harness commit always comes from the main folder (`core.worktree` of the harness repo): edit the harness, except `knowledge/` and `openspec/` (junctions: the same files), only in the main folder; the harness does not commit the copies in a worktree.

## From SETUP.md (§7)

Orca → repository settings → Setup Script (not `orca.yaml`: it lives in the project's repo):

```
node D:/projects/harness/template/scripts/orca-setup.mjs
```

What the script does: the "Orca worktree" section above (junction `knowledge/`, `openspec/`, `.claude/skills`; a copy of the rest; `npm ci`). The harness commit from a worktree still comes from the main folder (`core.worktree`).

`git clean -fdx` and `git worktree remove --force` remove the junction, not its contents (checked 2026-11-23). **Before first use**, check Orca's own worktree removal on a test folder.

Do **not** use the setup script for the runs of the "Effect evaluation": that has `scripts/experiment.mjs`.
