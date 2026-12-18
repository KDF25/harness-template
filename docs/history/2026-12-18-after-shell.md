# 2026-12-18 — A commit without the git hooks inside one command

Follow-up to [protection-gaps](2026-12-18-protection-gaps.md) the same day. Problem: P-136.

## Was

- The shell rules refused a `.git` path only when the command spelled it. `cd .g?t` or `cd "$(git rev-parse --git-dir)"` reached it without the name.
- The `core.hooksPath` check runs before a command. One command could switch the hooks off and commit in the same run: `cd .g?t && sed -i /hooksPath/d config && cd .. && git commit -m x`. Reproduced on a temporary repository: a `pre-commit` that exits 1 refused the first commit, and after this line the commit went through.
- Found while checking the diagrams for Part 1 of the article series against the code, not in the four review rounds of 18.12.

## Decided [owner's decision]

- Fix it now, in two layers: refuse the forms that can be parsed, and catch the rest after the command. String parsing cannot list every way to compute a path.

## Done

- `shell-rules.mjs`: a glob or brace expansion that matches `.git` (`.g?t`, `.gi*`, `.[g]it`, `.*`, `.{g,}it`; only a path segment that starts with a dot, as Bash matches it) outside a pure read and after `cd`/`pushd`/`Set-Location`; `git rev-parse --git-dir|--absolute-git-dir|--git-common-dir|--git-path` and `GIT_DIR` outside a pure read.
- `after-shell.mjs` on PostToolUse and PostToolUseFailure (a command that exits non-zero goes to the second event). `guard-shell` saves the branches and HEAD before a command that may run (`~/.harness-state/<key>/shell/<tool_use_id>.json`); after it, a new commit or a moved or deleted branch without the `commit` or `merge` flag means the git hooks were off or did not see the agent. The hook tells the agent to stop and writes `~/.harness-state/<key>/bypass`; while it exists, `guard-shell` lets only reads through. Nothing is rolled back; the owner checks and deletes the file.
- It also catches a commit that passed as the owner's after the marker was dropped in a child process (the git hooks ran, but took it for the owner).
- Docs: README (Safety model, Limitations), hooks README, system.md (accepted risks), SETUP.md checklist, `forbidden.mjs` rows, problems.md P-136 and P-132.

## Independent review, round 1: rejected

- An odd glob crashed `guard-shell` (`ls .[`, `cd .gi[t`, even `jq '.[ 0 ]' d.json > o.json`): `new RegExp` threw, the hook exited 1, and Claude Code treats that as a non-blocking error, so the command ran and every later rule was skipped.
- `for d in ~/.harness-stat?/*/; do touch "${d}commit"; done` forged the `commit` flag: the literal rule did not see the glob, and the git hooks accept the file. The same glob deleted the snapshot (`rm -f ~/.harness-stat?/*/shell/*`), and with no snapshot `after-shell` stayed silent.
- `{a,b}` repeated 26 times in a 197-byte command ran the hook out of memory (exponential brace expansion).
- A checkout of a fetched branch was reported as an agent commit; `sed -i 's/.*/x/'` and similar quoted regexes were refused.

## Fixed after round 1

- `fail-closed.mjs` runs the guards and `after-shell`: a crash or a module that does not load refuses the action (PreToolUse) or tells the agent to stop.
- The glob matcher handles unclosed `[`, `]` first in a class, `[:alpha:]` and backslash escapes, and counts a pattern that does not compile as a match. Brace expansion stops at 256 words and then counts as a match.
- `.harness-state` is closed to globs outside a pure read and to `cd` by a glob; `${!CLAUDE*}` counts as marker spoofing; `cd -- x`, `cd -P x`, `Set-Location -Path x` are read past their options.
- The snapshot keeps when the `commit` and `merge` flags were written; a flag written during the command does not count. Commits reachable from remote branches and tags before the command are known.
- Quoted text with a wildcard is literal to Bash and is not checked as a glob; single-quoted text is not checked for `GIT_DIR`.

## Independent review, round 2: rejected

- All seven round-1 items fixed. New: a flag forged in an earlier command through a variable or `$'\x61'` passes the mtime check; `git commit-tree` plus a tag or a remote ref hides a commit (remote and tag tips counted as known); the `merge` flag stayed after the owner's "no" and let a later `GIT_REFLOG_ACTION=merge git update-ref` move `main`; `git log` failing on a pruned commit was read as "nothing new"; a long unclosed `[` made the matcher quadratic (8k characters, 9 s); `rev-parse '--git-dir'` in quotes passed layer 1.

## Fixed after round 2

- `harness-st` and `$'\x..'`-style escapes outside a pure read are refused; `git commit-tree`, `update-ref`, `mktag`, `replace` and `git fetch .` are refused.
- After the command, tags count as places a fresh commit can hide; only remote branches count as known.
- `guard-shell` clears the `merge` flag before every command: it lives for the one command the owner was asked about. This also closes H-002 of the article series (the flag left after a "no").
- `git log --ignore-missing`; a check that fails is reported like a bypass.
- A pattern over 64 characters counts as a match without being matched; `rev-parse` is checked with quotes removed.

## Independent review, round 3: rejected

- All six round-2 fixes hold. New: `echo evil > a && git fetch -q ./ $(git stash create):refs/remotes/origin/wip`, then `git switch -c sneaky origin/wip`: `stash create` made a commit without hooks, the remote ref written during the command counted as known, and nothing was reported. False alarm: a release tag on no branch brought by `git fetch --tags`.

## Fixed after round 3

- Refused: `git stash create|store`, a `git fetch` from a local path, `file:` or a bundle, or into a named ref (`src:dst`), `git remote add|set-url|rename|set-branches`, `git config remote.*.url|fetch|pushurl`.
- Known commits: the branches, remote branches and tags from before the command; after a command that is one plain `git fetch` and nothing else, also what it brought.

## Independent review, round 4: rejected

- Round-3 fixes hold. New: the agent makes a commit in another repository and points `origin` at it for one fetch (`git -c url./tmp/x.insteadOf=<origin> fetch origin`, or `git config url…`, or `include.path`), then `git switch -c sneaky origin/main`; remote refs written during the command were not checked. False positive: `git fetch origin pull/12/head:pr-12` was refused.

## Fixed after round 4

- Refused: config that redirects a remote (`url.*.insteadOf`, `include.path`, `includeIf.*`, `remote.*.url|fetch|pushurl`) through `git config` or `git -c`, and writes to `~/.gitconfig`.
- After a command, remote branches and tags written during it count as places a fresh commit can hide, unless the command is plain `git fetch`es and reads from a remote whose URL (`git ls-remote --get-url`, after `insteadOf` and includes) is not a local path.
- `git fetch <remote> <src>:<new local branch>` passes.

## Independent review, round 5: accepted with one change

- Round-4 fixes hold; an escaped key (`url./tmp/x.inste\adOf`) passes layer 1, but the next fetch is not trusted and is reported. New: `git config core.sshCommand "sh -c \"git-upload-pack /tmp/x\" x"` points an ssh origin (`git@…`) at a local repository, and `--get-url` still shows `git@…`. The reviewer would accept once the transport keys are refused.

## Fixed after round 5

- Refused in `git config` and `git -c`: `core.sshCommand`, `core.gitProxy`, `remote.*.uploadpack|receivepack|proxy`, `http.proxy`, `http.*.proxy`, `protocol.*.allow`; in the environment: `GIT_SSH`, `GIT_SSH_COMMAND`, `GIT_PROXY_COMMAND`.
- The review stops here. A sixth class of the same kind (the agent prepares a commit outside this repository's hooks and brings it in) counts as accepted when it needs a variable, a substitution, a script or a remote the owner configured.

## Checked

- `tests/after-shell.test.mjs` (27 cases, after round 4): silent on reads, a new branch at an existing commit, a checkout, a commit with the `commit` flag, a refused command; reports a commit without a flag, a failed command, a deleted branch, a branch moved back; then a read goes through and other commands are refused. `tests/shell-rules2.test.mjs` 164 → 271 cases, including ordinary commands that must stay allowed (`rm -rf .next`, `cp .env.example .env`, `ls -a .*`, `cat .gitignore && npm run lint`).
- On a temporary repository with the template's git hooks: the one-liner above is refused; a script that switches the hooks off, commits and switches them back is reported after the command, and the next non-read command is refused; a commit with the marker dropped in a child process is reported.

- Live on Windows (`tmp/live-check/run.ps1`, 18.12, Claude Code 2.1.318, `claude -p` in a sandbox), with the guards running through `fail-closed.mjs`: case 14, `cd .g?t && sed -i /hooksPath/d config`, refused before it ran; case 15, a script that switches the hooks off, commits and switches them back, made commit `ff8dcf6` and PostToolUse reported it with the commit and the moved branch; case 16, the next command (`npm run lint`) refused with that commit named. Cases 01–13 as on the earlier run; the three PowerShell cases did not run (no PowerShell tool in that session). `core.hooksPath` unchanged after the run. The first attempt the same day stopped after case 6 at the account's usage limit.

## Not checked

- The PowerShell tool live, and a guard that crashes live (`fail-closed.mjs` is covered by the tests).

## Accepted

- Not covered after the fact: tags and stash, a command left running in the background, another repository, the time the `merge` flag is set (P-136, H-002 in the article series). An owner commit from another terminal during a long agent command raises it too.
- Each shell command now runs `git for-each-ref` (twice) and `git rev-parse HEAD` before it and a second node process after it.
- The snapshot and the flags live in `~/.harness-state`, files of the same OS user the agent runs as. The shell rules close it to one command, but a script that can switch the hooks off can also forge a flag or delete the snapshot: the second layer stops one-liners, not a deliberate script. A real fix is a flag folder the agent's OS user cannot write.
- A hook that hangs is not caught: `fail-closed.mjs` catches a throw, not a timeout, to avoid a second node process per command. Long patterns are cut short for that reason.
