# Git hooks

Wired through `core.hooksPath` (an absolute path) in the project, in the harness repo and in the template; with it `.git/hooks/` is ignored. The entry is an sh file with no extension (2–3 lines), the logic is in `.mjs`. A repo's role is `git config harness.role` (`harness`, `template`, empty means project); the path to the harness is `git config harness.dir`.

| File | When | What it does |
|---|---|---|
| `pre-commit.mjs` | commit | agent without the `commit` flag → refuse; then by role (table below) |
| `commit-msg.mjs` | commit message | co-authorship and signatures → refuse; harness markers → refuse; format: agent only |
| `pre-push.mjs` | push | agent → refuse; project: harness traces in the pushed commits → refuse, on main the full suite, harness backup |
| `reference-transaction.mjs` | branch moves | an agent without the `commit` flag does not move or delete existing branches |
| `lib.mjs` | — | shared by the git hooks, `check.mjs` and the Claude Code hooks: git, flags, agent marker, manifest, `runCheck` |

## Agent marker and refusals

- **The agent marker** is `CLAUDECODE=1` **or** `HARNESS_AGENT=1`. Claude Code sets `CLAUDECODE` itself in Bash and PowerShell, independent of project settings. `HARNESS_AGENT` (`.claude/settings.json` → `env`) is a fallback: it only arrives in a trusted folder (tested). Below, "agent" means the marker is present.
- The owner has no such variable in their own terminal, so their commits and pushes go through the usual checks. **But** commands typed with `!` in the Claude Code prompt inherit the marker: make your own commits from your own terminal.
- Every refusal prints the reason and what to do ("commit only through `/commit`; ask the owner, do not bypass"): after a silent refusal the agent started taking the hook apart in a test and suggested `--no-verify` to the owner.
- Commands destructive to the working folder (`reset --hard`, `checkout -- <paths>`, `restore`, `clean`, `stash drop/clear`) are `permissions.ask` in `settings.json`, not a hook.

## By role and event

| When | Hook | What it does |
|---|---|---|
| a **project** commit to any branch | `pre-commit` | agent without the `commit` flag → refuse. **Leak guard:** staged paths from the manifest or unknown root service folders (`.codex/`, `.cursor/`, `.vscode/mcp.json`…) → refuse; in **added** lines (`git diff --cached -U0`, only `+` lines, otherwise old code containing the word `harness` would block any edit of a file) manifest markers, harness rules `harness/…`, `.aegis/rules/` rule ids, `eslint-disable … harness/` → refuse. A legitimate `eslint-disable` of a project rule is not touched: harness rules have their own prefix. Markers come from the manifest; a false positive is fixed in the manifest. Plus the harness ESLint on changed files (per Node subproject, from their folders) and "N drafts in _drafts" |
| a project commit **to main** | `pre-commit` | + the fast check (`runCheck`, not the full suite) |
| a commit message | `commit-msg` | Co-Authored-By and tool signatures → refuse (all repos); harness markers → refuse (project); format `<type>: …`, blocks `Title:` + `- what — path`, for `fix` the `Where`/`Cause`/`Fix` lines; paths are matched to the commit's files (from `src/`; for a subproject with its folder: `frontend/features/x`). Agent only: the owner writes as they like |
| a **harness** commit (`harness.role = harness`) | `pre-commit` | agent without the flag → refuse; paths outside the manifest → refuse; knowledge record headers (`checkRecord`) + `enforcement` (the rule named in a record exists in `harness/lint/` / `.aegis/rules/`) + `gitleaks` + line limits (`AGENTS.md` ≤ 100, `INVARIANTS.md` ≤ 80) + exclude lists match the manifest + the harness code passes the project's lint |
| a **template** commit (`harness.role = template`) | `pre-commit` | agent without the flag → refuse; commit types in the hook and in `commit-writer` match; `gitleaks`; `catalog/` record headers + `enforcement` (the rule named in a verified record exists in `stacks/`); docs against code (`scripts/check-docs.mjs`) |
| a push of **any** project branch | `pre-push` | agent → refuse. **Leak guard again**, over the commits no remote has yet: files, added lines, messages. It catches what got past `pre-commit` (`--no-verify`, a commit made while the harness was missing). Diffs of merge commits and branch names are not checked. Then a harness push to `origin main` (backup); a failure does not block the project push but prints a visible warning |
| a push of the project's **main** | `pre-push` | + the full suite (the last line of defense). `git pushf` skips it and says so; the leak guard and the backup stay. The alias is `-c harness.fast=true push`, the value counts only from the command line. `git push --no-verify` skips everything, the backup included |
| a harness / template push (`harness.role` set) | `pre-push` | agent → refuse; otherwise nothing (no recursion, no repeated full suite) |

## `reference-transaction`

- git ≥ 2.28, state `prepared`: an agent without the `commit` flag is refused any change or deletion of existing `refs/heads/*`. `pre-commit` catches only `git commit`, but branches are also moved by `merge`, `rebase`, `cherry-pick`, `revert`, `reset`, `branch -f`, `update-ref`. Creating a new branch is allowed. An agent's `pack-refs` is rejected and the branches stay intact, which is acceptable. `git merge` with the owner's confirmation: the Claude hook sets the `merge` flag until the end of the reply, and here only an operation named merge (`GIT_REFLOG_ACTION`) is let through; on main this does not start the full suite.
- The sh entry exits at once if there is no marker or the state is not `prepared`: git calls the hook many times per commit (0.7 s with node on each call, 0.33 s with the sh entry).
- Take the current value through `git rev-parse`, not from stdin: with `-f`, `-D`, `update-ref` git passes zeros. If the new value equals the current one, skip, otherwise `git stash` breaks. If `--show-toplevel` cannot be determined, treat the flag as absent.
- A refusal does **not roll back the working folder**: after `merge`/`cherry-pick` the changes and the unfinished operation remain, after `rebase` HEAD is detached, and `reset --hard <commit>` manages to rewrite files. So `merge`, `rebase`, `cherry-pick`, `revert`, `pull`, `am` by an agent without the `commit` flag are also blocked by PreToolUse, before they start; the git hook is the second line.

## Other

- A hook that calls the harness's git from inside a project hook first clears `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`: git sets them in the hook environment, and a nested call would otherwise hit the wrong repo/index.
- If the project takes `core.hooksPath` itself (for example husky) there is a conflict, to be solved separately.
- A merge into main is not intercepted separately: the last line is the `pre-push` on main. `merge.ff` and `pull.ff` are left alone: the project repo may have other authors, and the shape of history is visible to the team.
