# Claude Code hooks

Wired in `.claude/settings.json` with commands `"$CLAUDE_PROJECT_DIR"/harness/hooks/...`: the agent may have run `cd`, and a relative path would not be found. The filter for commands is `Bash|PowerShell`: on Windows Claude Code has a separate PowerShell tool that `Bash` does not catch. Why protection rests on the git hooks and only the remainder is here: the template's `docs/system.md`, "Protection: flags and git hooks".

| File | Event | What it does |
|---|---|---|
| `session-start.mjs` | SessionStart | injects `harness/status.md` (the law is loaded through `@`, not duplicated), OpenSpec changes with the number of closed tasks and the continue command, the age of the zvec-grep index, harness code that differs from the last harness commit |
| `set-flag.mjs` | UserPromptExpansion | the owner typed a command → a flag with a timestamp; `--force` on `task` and `commit` → the `force` flag. The hook checks the command name itself; a command inside ordinary text does not trigger it (tested). Fallback: `UserPromptSubmit` (receives `/check` as typed) |
| `guard-shell.mjs` | PreToolUse (Bash\|PowerShell) | first checks that `core.hooksPath` points at the harness githooks (otherwise only reads go through), then `shell-rules.mjs` rules → refuse or ask the owner (list below) |
| `shell-rules.mjs` | — | parsing of the agent's command; the refusal reasons are the source of the "Mechanically forbidden" table (the template's `scripts/forbidden.mjs`) |
| `guard-agent.mjs` | PreToolUse (Agent) | `reviewer-*` without the `review` flag, `commit-writer` without the `commit` flag → refuse |
| `guard-skill.mjs` | PreToolUse (Skill) | `--force` without the flag → refuse; on `openspec-apply-change` with more than 150k context a warning |
| `guard-edit.mjs` | PreToolUse (Edit\|Write\|NotebookEdit) | writing to git internals (`.git`: `core.hooksPath` lives in `.git/config`), to `.harness-state` (forging flags), to `suppressions.json` (the owner extends legacy violations) and to harness code (`harness/hooks`, `githooks`, `bin`, `lint`, `.claude/settings*.json`, `.claude/agents`, `.agents/skills`: it comes from the template) → refuse; turning a knowledge record into `status: verified` without the `commit` flag → refuse |
| `stop.mjs` | Stop | checks nothing. Clears the `check`, `e2e`, `review`, `force`, `merge` flags and the retry counters at the end of a reply. The `commit` flag is cleared when the last `/commit` commit went through in this reply (a harness commit and nothing uncommitted in the template's `catalog/`); otherwise it lives 30 minutes |
| `plan.mjs` | — | state of the branch's OpenSpec plan: how much is closed, whether the last group remains (for `session-start.mjs` and for admission to the full suite) |
| `knowledge.mjs` | — | knowledge records: matching to files (`get_rules`), header checks (`checkRecord`, called by pre-commit) |
| `lib.mjs` | — | shared by the hooks |

## What `guard-shell.mjs` catches

Only what bypasses the git hooks or the flags, and commands that damage the project:

- bypass: `--no-verify` and its prefixes (`--no-verif`), `-c core.hooksPath` / changing `core.hooksPath` (the word is caught anywhere in the command, `node -e` included, and with quotes or backslashes inside it: `hoo''ksPath`, `core.hooks\Path`), removing or renaming the git config `core` section (`--remove-section` and the git 2.46 `remove-section`), `harness.*` in git config, mentioning `.harness-state`;
- git internals, because `core.hooksPath` lives in `.git/config`: any command that names a `.git` path (any case) and is not a pure read, `cd`/`pushd`/`Set-Location` into `.git`, `git config --edit`. A list of writers is never complete (`dd of=`, `find -delete`, `xargs rm`, `Clear-Content`, `[IO.File]::Delete`), so the rule goes by the name. Excludes do not count (`--exclude`, `--ignore-pattern`, `--ignore`, `--git-dir=…/.git` of `/commit`; `find -not -path ./.git/*` and `fd -E .git` are pure reads). The price: `wc -l .git/config && npm run lint` is refused, split it. Two commands can still change `.git` (Bash keeps its folder), so guard-shell checks `core.hooksPath` before every command and lets only reads through while it is off;
- the agent marker: a mention of `CLAUDECODE` or `HARNESS_AGENT` in a command that is not a pure read (the earlier check of the forms `VAR=`, `unset`, `env -u` missed `delete process.env.CLAUDECODE` inside `node -e`);
- hook modules (`set-flag.mjs` with a made-up command sets an owner flag, `lib.mjs` exports `setFlag`): a runtime (`node`, `bun`, `deno`, `tsx`, `npx`, `zx`, `python`…, by name or full path) and `harness/hooks` or `harness/githooks` in one command, a pipeline counting as one; a copy of a hook module elsewhere; `cd` into the hook folders; `set-flag`, `setFlag`, `clearFlag` outside a pure read. A project's own `src/hooks/` is not touched. Reading the files is allowed; `node --test` on the hook folder is refused too;

A pure read: every segment of the command (split by `|`, `;`, `&&`, `||`, `&`, newline) starts with a read-only word (`grep`, `rg`, `cat`, `echo`, `head`, `tail`, `wc`, `cut`, `ls`, `du`, `tree`, `find`, `fd`, `cd`, `test`, `git log|show|diff|status|grep|rev-parse|ls-files`, `git config --get` and the PowerShell equivalents; not `sort`, `uniq`, `less`, which can write), there is no `$(…)`, backtick or `<(…)`, no redirect writes a file (`2>/dev/null` and `2>&1` are fine), no `--output`, and no `find -delete|-exec`, `fd -x|-X`, `rg --pre`, `tree -o`, `git grep -O`, which run, write or delete. A read-only command with an unusual writing option can still slip through; the `core.hooksPath` check stops the next command.
- branches: `git rebase|cherry-pick|revert|pull|am` without the `commit` flag, before launch, because a git hook refusal does not roll the working folder back; `git merge` is a question to the owner (the hook sets the `merge` flag until the end of the reply);
- writes across the whole project: scripts `npm run build|format` (by the names in `package.json`, not by the word `build`, otherwise `tsc --build` would match), `--fix`, `--write`, except `prettier --write` by name on changed files (no globs or folders);
- harness code: writes to `harness/hooks|githooks|bin|lint`, `.claude/settings*.json`, `.claude/agents`, `.agents/skills` (redirects, `sed -i`, `tee`, `cp` into them, `mv`, `rm`, PowerShell `Set-Content` and the like); `verified` written into `harness/knowledge` without the `commit` flag;
- runs: a full test run (`npm test`, `vitest run` without files) and `harness/bin/check.mjs --full` without the `check` flag and before the plan is closed; `playwright test` without the `e2e` flag.

This is string parsing: a bypass through a script is possible, the residual risk is accepted, and the goal is to keep a rule from being broken by accident. What still passes, on purpose and recorded in `tests/shell-rules2.test.mjs`: a split string (`'core.hooks' + 'Path'`), a script from a file, a child process started with a rebuilt environment that does not name the marker. A script can do anything the hooks would refuse on the command line.

## Command flags

Flags are files outside the project: `~/.harness-state/<key>/{check,e2e,review,commit,force,merge}`.

- **The key** is a hash of `git rev-parse --show-toplevel` normalized: lowercase, forward slashes, no trailing slash. Git Bash, node and `CLAUDE_PROJECT_DIR` write the same path differently (`D:/…`, `D:\…`, `d:\…`); without normalization the Claude hook would set the flag under one key and the git hook look under another. `--show-toplevel`, not `harness.dir`: the main folder's flag must not allow a commit in a worktree and vice versa.
- The `commit` flag is set under three keys at once: the current folder (main or worktree), the project's main folder (`core.worktree` of the harness repo) and the template (`harness.template`). Otherwise `/commit` from a worktree could not commit the harness and the template: their hooks look for the flag under their own working folder's key. All three are cleared together.
- Two sessions in one folder see one flag, which is acceptable for a single developer.
