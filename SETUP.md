# Installing the system into a project

The order of setting up the harness for one project. How it is built and why: [docs/system.md](docs/system.md); mechanics per file: the README in `core/harness/{hooks,githooks,bin}/`.

The template is public, the installed harness is private: everything installed by this file lives in a personal harness repo and is invisible in the project's repo. The main agent is Claude Code; Codex gets only `AGENTS.md` and skills.

**The order matters:** first the harness files get into the project and are hidden from its git (step 3), then the law and the tools (steps 4–5). The tools work in the project folder: before step 3 they have nothing to find there, and what they create (`openspec/`) would be visible to the project's git.

Notation in the commands:

```powershell
$T = "D:\projects\harness\template"                  # this repository
$P = "D:\projects\main\<group>\<project>"            # the project (the team's repo)
$H = "D:\projects\harness\<group>\<project>"         # the project's harness repo (personal)
```

---

## 0. What the machine needs

| What | Why | Check |
|---|---|---|
| git (Git for Windows) ≥ 2.28 | all repositories, hooks (sh from Git for Windows), the `reference-transaction` hook | `git --version` |
| eslint_d | planned for checking every edit, there is no hook yet (P-122): may be skipped | `eslint_d --version` |
| Node.js 24 | scripts and hooks (.mjs), OpenSpec, CodeGraph, zvec-grep (needs ≥22), MCP, steiger via npx | `node -v` |
| Python 3.9+ and pipx | Aegis-Guardrails | `pipx --version` |
| uv | subprojects on the `backend-python` stack: environment, ruff, mypy, import-linter, pytest | `uv --version` |
| gitleaks | secrets when the harness and the template are committed | `gitleaks version` |
| Claude Code (main), Codex (optional) | agents | `claude --version`, `codex --version` |

The template `$T` is also under hooks (once): `git -C $T config core.hooksPath $T/core/harness/githooks; git -C $T config harness.role template`.

Tool versions are in `versions.json`, where they were verified is in the "Versions" table at the bottom. Update one at a time and run "Checklist: everything is alive".

---

## 1. The project's harness repo

```powershell
mkdir $H; git -C $H init -b main
git -C $H remote add origin git@github.com:<you>/<project>-harness.git   # a private repo
```

The structure of `$H` repeats the project root: the files land in the project one to one:

```
$H/
├── AGENTS.md                 # the law: how to work (the first line reminds to read INVARIANTS)
├── CLAUDE.md                 # @AGENTS.md + @harness/INVARIANTS.md
├── .ignore                   # makes harness/ visible to ripgrep/zvec-grep
├── .mcp.json                 # all harness MCP: knowledge, zvec-grep, CodeGraph (tokens via env)
├── .claude/{settings.json,agents/}   # .claude/skills is a junction to .agents/skills, not stored in the repo
├── .agents/skills/           # the only source of skills
├── .aegis/{config.json,rules/}
├── openspec/                 # created by openspec init (step 5.6)
└── harness/                  # code is only .mjs/.json/.md, kebab-case
    ├── README.md             # what this repo is, how to link it
    ├── INVARIANTS.md         # what must not be broken + the "Mechanically forbidden" table (generated)
    ├── status.md
    ├── knowledge/{_drafts,decisions,patterns,antipatterns,gotchas}/
    ├── lint/                 # eslint.harness.js, steiger.config.mjs
    ├── check.json            # check commands, the test time limit, shared files (from the stack, refined at install)
    ├── bin/                  # check.mjs: checks; test.mjs: task tests; layout.mjs: responsive layout; verify.mjs: all of it at the end of a task; finish.mjs: a commit without the model; reindex.mjs: index; stage.mjs: git add by the manifest
    ├── hooks/                # Claude Code hooks
    └── githooks/             # pre-commit, pre-push, commit-msg
```

---

## 2. Copy core and the stack into `$H`

```powershell
node $T\scripts\install.mjs prepare --project $P --harness $H --stack frontend-vite-fsd   # you can start with --dry-run
```

Copies core and appends the stack's parts; files already in `$H` are left alone.

**Subprojects.** A repo of several subprojects in folders (front and back) gets one harness and one agent: instead of `--stack`, one `--unit <folder>=<stack>` per subproject, identical in `prepare`, `link` and `update` (system.md → "Subprojects"):

```powershell
node $T\scripts\install.mjs prepare --project $P --harness $H --unit frontend=frontend-next-fsd --unit backend=backend-python
```

Then `harness/check.json` is the list of subprojects, the linter rules are in `harness/lint/<folder>/`, and `AGENTS.md` and `INVARIANTS.md` get a section per subproject. The owner installs a subproject's dependencies in its folder (`npm ci`, `uv sync`).

One stack per subproject:

| Stack | Reference project | What it gives |
|---|---|---|
| `stacks/frontend-next-fsd` | next-app | Next.js App Router, next-intl, boundaries + steiger |
| `stacks/frontend-vite-fsd` | vite-admin, vite-platform | Vite, react-router, react-i18next, boundaries + steiger |
| `stacks/backend-python` | next-python-app (`backend/`) | Python, uv, clean architecture (`domain` → `application` → `infrastructure`/`presentation` → `bootstrap`), import-linter, ruff, mypy, pytest; a `commands` subproject |
| `stacks/backend-node` | none | **empty for now** (P-123): the planned layers are http → application → ports, dependency-cruiser |

From the stack:
- `AGENTS.stack.md` → append to `$H\AGENTS.md`;
- `INVARIANTS.stack.md` → append to `$H\harness\INVARIANTS.md`;
- `eslint.rules.mjs` → the base of `$H\harness\lint\eslint.harness.js`;
- `steiger.config.mjs` → `$H\harness\lint\steiger.config.mjs`;
- `importlinter.ini` (Python) → `$H\harness\lint\importlinter.ini`;
- `.dependency-cruiser.json` (Node backend, once the stack exists) → `$H\harness\lint\`.

**Do not touch** the project's linter configs (`eslint.config.js` and the like): extra rules live only in `harness/lint/`.

Commit in `$H`:

```powershell
git -C $H add -A; git -C $H commit -m "feat: harness init"   # look before committing; add -A is safe here: no project code nearby
```

---

## 3. Link the harness into the project

```powershell
node $T\scripts\install.mjs link --project $P --harness $H --stack frontend-vite-fsd
```

Does 3.1–3.4 in full and checks that the project's git does not see the harness; below is what exactly. A repeat run is safe: it also restores files. After linking, add files to the harness only through `node harness/bin/stage.mjs` (a plain `h add -A` drags in project files that have a `!` in the project's `.gitignore`).

Steps 3.1–3.2 come **before** files appear in `$P`, otherwise the project's git has time to see them. Both lists are generated by `install.mjs` from `scripts/manifest.json`: do not edit them by hand.

**3.1–3.2. Hide from the project's git and keep project code out of the harness repo:** `$P\.git\info\exclude` (not `.gitignore`: it is committed) and the whitelist in `$H\.git\info\exclude`. `install.mjs` writes both from `scripts/manifest.json` (`roots`, `projectOnly`, `harnessExclude`; built by `scripts/lists.mjs`); `update` rewrites them after a manifest change. To look: the `# >>> private` block in both files.

**3.3. Git config** (local, the team does not see it):

```powershell
git -C $H config core.worktree $P             # the harness's working folder is always the project's main folder
git -C $H config core.hooksPath "$P/harness/githooks"   # absolute: a relative one is bypassed and does not work in a worktree
git -C $H config harness.role harness         # the hook understands that the harness is being committed
git -C $H config status.showUntrackedFiles no

git -C $P config core.hooksPath "$P/harness/githooks"
git -C $P config harness.dir $H               # the path to the harness repo for hooks and skills
git -C $P config harness.template $T          # the path to the template: catalog for injection and MCP, the commit flag for the template
git -C $P config harness.stack frontend-vite-fsd   # the stack: which catalog records to inject; for subprojects harness.units frontend=…,backend=…
git -C $P config alias.pushf "-c harness.fast=true push"   # your push without the full suite; the leak guard and the backup stay

function h { git --git-dir="$H\.git" @args }  # and in $PROFILE, for you; hooks and skills do not use it
```

- With `core.hooksPath` the `.git\hooks\` folder is ignored: all hooks, pre-push included, live only in `harness/githooks/`.
- If the project itself uses `core.hooksPath` (husky), that is a conflict to solve separately. vite-admin has no husky (checked 2026-11-22).
- `merge.ff` and `pull.ff` are left alone: the project's repo has a second author.

**3.4. Harness files → the project:**

```powershell
cd $P                     # the pathspec is counted from the current folder
h checkout -f HEAD -- .
New-Item -ItemType Junction -Path "$P\.claude\skills" -Target "$P\.agents\skills"   # Claude Code reads skills only from .claude/skills
git -C $P status          # the harness must not be in the list
h status                  # only harness files
```

After checking, delete the sandbox files in `$H`, leaving only `$H\.git`. Thanks to `core.worktree`, `h status` will then not show "everything deleted".

Limitation: a file the project **already tracks** (for example AGENTS.md in next-app) cannot be hidden this way. Options: `git rm --cached` in the team's repo (the team will see it) or connect the harness through `.claude/settings.local.json` (the SessionStart hook) and `AGENTS.override.md` in Codex. vite-admin has no such files.

---

## 4. The law

Done by the agent in `$P` under the rules below (there is no `harness-init` skill: `docs/plans/skills.md`).

**Loading:**

```markdown
<!-- CLAUDE.md -->
@AGENTS.md
@harness/INVARIANTS.md
```

```markdown
<!-- AGENTS.md, first line: a reminder for Codex and other agents, no guarantee -->
> Before any task, read harness/INVARIANTS.md
```

The SessionStart hook does not inject the law: only `harness/status.md`, the OpenSpec changes and the index age.

**Filling rules (harness-init invents nothing):**
- `AGENTS.md` ≤ 100 lines (commands, the S0–S3 process, tool routing, explicit commands), `INVARIANTS.md` ≤ 80 (what must not be broken);
- commands only those you ran yourself and that worked;
- **typecheck** is a command that really checks the project's code: verify it on a deliberate type error. In vite-admin it is `tsc -b` (the root `tsconfig.json` with references; `tsc --noEmit` on the root checks nothing);
- for a `commands` subproject (Python) every command from `check.json` runs from its folder and fails on a deliberate violation: mypy on a type error, import-linter on an import against a layer, ruff on a style error;
- checks only by commands without writes: not `build`, not `format`, no `--fix`/`--write` (in vite-admin `build` runs prettier `--write`);
- stack and structure only facts from `package.json`, `tsconfig*` and folders;
- rules, patterns, antipatterns only from the owner's sources (antipatterns.md, engineering.md, decisions.md, catalog), everything into `_drafts/`;
- no general phrases ("follow best practices").

The content of the law's rules: system.md → "Law". The "Mechanically forbidden" table is generated by `scripts/forbidden.mjs` (called by `install.mjs`) from the hook rules and `settings.json`.

---

## 5. Tools: one at a time, in this order

All commands run in `$P`. For each: install → check → work on 2–3 real tasks → the next one.

### 5.1 Search: zvec-grep + CodeGraph (right away, search is needed from the first task)

| Question | Tool |
|---|---|
| where, by meaning | zvec-grep |
| where a symbol is by name, who calls it, what will break | CodeGraph |
| an exact string that is not a symbol (i18n key, CSS class, text in a config/md) | built-in Grep |

**zvec-grep:**

```powershell
$env:ZG_INSTALL_ACCELERATOR="cpu"; $env:ZG_INSTALL_SKIP_AGENT_UPGRADE="1"   # no CUDA, do not touch agent configs
npm install -g @zvec/zvec-grep@<version>   # postinstall is needed: with ignore-scripts=true zg.exe stays a stub
cd $P; node harness/bin/reindex.mjs   # with vite closed; the default model is local; the index is in .zvec-grep/, embeddings are local
```

- Register the MCP in `$P\.mcp.json` (the harness), **not globally**. If `zg --install` registered itself in the global Claude Code config, remove it from there.
- Searches code and `harness/knowledge/` (without `_drafts/`). Does **not** replace grep.
- Do not enable remote embedding providers.

**CodeGraph:**

```powershell
npm install -g @colbymchenry/codegraph@<version>; codegraph telemetry off
cd $P; codegraph init            # the index is in .codegraph/
```

- MCP goes in `$P\.mcp.json`, not globally. If the installer (`npx @colbymchenry/codegraph`) appended a block to `~/.claude/CLAUDE.md`, remove it: routing lives in AGENTS.md, and a global block would spoil the runs "without the harness".
- We do not use CodeGraph memory (knowledge lives in `knowledge/`).
- Write the real names of the symbol search tools into the routing (step 6).

**To find out at install:** whether zvec-grep supports `.ignore` and junctions; whether both update their index themselves after edits (if not, reindex after a commit).

### 5.2 Guard: harness linters + Aegis + git hooks

**The harness ESLint** is `harness/lint/eslint.harness.js`: it imports the project's config and adds rules from the antipatterns. One run = project + harness.

- Harness rules live **only in their own `harness/*` plugin**, declared as an object right in `eslint.harness.js`. Do not override project rules (`no-restricted-syntax`, `no-restricted-imports`…): in a flat config that replaces the project's settings entirely.

```powershell
npx eslint -c harness/lint/eslint.harness.js .
```

- Old violations of new rules go to `harness/lint/suppressions.json` (empty in the stack). Record them at install, from your own terminal: `npx eslint -c harness/lint/eslint.harness.js src --suppress-rule harness/file-size --suppress-rule harness/jsx-complexity --suppress-rule harness/no-void-in-props --suppressions-location harness/lint/suppressions.json`. To remove what was fixed: the same with `--prune-suppressions` instead of `--suppress-rule`.
- The thresholds of `structure.rules.mjs` were taken from the admin: re-measure for another project.
- Plugins only those already in the project's `node_modules`: new ones must not be added to the project's `package.json` (the team would see them).
- The project's `npm run lint` (`eslint .`) checks `harness/` too: harness code must pass it (`.mjs`, kebab-case).

**steiger** is only the FSD structure. The import rules are off (ESLint boundaries owns them):

```js
// harness/lint/steiger.config.mjs
// 'fsd/forbidden-imports': 'off', 'fsd/no-public-api-sidestep': 'off'
// 'fsd/insignificant-slice': 'warn' (for good), the rest warn first, error after cleanup
```

```powershell
npm ci --prefix $T\tools      # steiger, the plugin and stretchproof live in the template, once per machine
```

- `check.mjs` runs it from `harness/lint` (steiger has no config flag, it looks for the config in the current folder).

**Responsive layout** (optional, frontend) is stretchproof through `harness/bin/layout.mjs`:

- Chromium for Playwright, once per machine: `npx playwright install chromium` in `$T\tools`.
- `harness/layout.json` in the project: the server on mocked data, logins, pages and dialogs. The format is in `core/harness/bin/README.md`, "Responsive layout"; the server and the account are usually already in the project's `playwright.config.ts`.
- List the main pages at once, not two or three: a change that no page shows is red. Then accept what is broken today, from your own terminal: `node harness/bin/layout.mjs --baseline`. Look at the list first: `--all`.

**Aegis** is only `forbid_ast`:

```powershell
pipx install aegis-guardrails==<version>   # not pinned yet: write it into versions.json
```

- Rules in `.aegis/rules/` only with `forbid_ast`, generated from records with `enforcement: aegis:<id>`.
- **Do not run `aegis init` blindly**: it writes its own block into AGENTS.md and CLAUDE.md. If you did, remove the blocks.
- No `aegis_scan` and no personas.
- Check: `aegis check <file>` fails on a file with a deliberate violation.
- **Not active yet:** the template ships no `.aegis/` rules and no knowledge record has `enforcement: aegis:`. `check.mjs` starts `aegis check` only once `.aegis/rules/` holds rules; pin the version in `versions.json` with the first rule.

**Git hooks** are `harness/githooks/` (connected in 3.3; the template's in step 0). What runs when and how it is built: `core/harness/githooks/README.md`. Your commits come from your own terminal: commands through `!` in Claude Code inherit the marker and will be rejected.

### 5.3 Team lead: the `knowledge` MCP

It lives in the harness (`harness/bin/mcp-knowledge.mjs`), is registered in `.mcp.json`, nothing to install. One tool, `get_rules(files)`: the verified records of the project and the catalog for the given files, including ones not created yet.

- We do not connect `react-rules-mcp` to the harness: rules for files have one owner, the `knowledge` MCP.
- Records whose behavior depends on the stack carry `scope: stack:<name>` (a list is allowed).
- Check: in Claude Code `/mcp` shows `knowledge` connected; `get_rules` returns rules.

### 5.4 Knowledge injection by a hook

There is no injection hook any more (2026-11-24): the plan writes the rules into `tasks.md` through `get_rules`: system.md → "Rules for the task".

### 5.5 Claude Code hooks, commands, reviewers

- **Skill commands** (all `disable-model-invocation: true`): `/check`, `/e2e`, `/review`, `/commit`: system.md → "Explicit commands". The harness commit in `/commit` is `git --git-dir="$(git config harness.dir)/.git" commit` (without `--work-tree`).
- **Reviewers** `.claude/agents/reviewer-behavior.md`, `reviewer-architecture.md`: no `Edit`/`Write` in the frontmatter, `model: sonnet`. They only return findings; the main agent writes them to `_drafts/`.
- **`.claude/settings.json`:**
  - `env`: `HARNESS_AGENT=1` (the backup marker; the main one is Claude Code's own `CLAUDECODE`);
  - `autoMemoryEnabled: false`;
  - `permissions.deny`: package install/add, `git push`, for Bash and PowerShell. **Check the PowerShell patterns first:** in a probe `PowerShell(git commit:*)` broke the command's start; if `deny`/`ask` behave the same, hand them to PreToolUse. **Do not put `git commit` in `ask`**: `ask` asks even when the hook says "allow"; commits are held by the git hooks;
  - `permissions.ask`: `git reset --hard`, `git clean`, `git stash drop/clear`; `git checkout -- <paths>` and `git restore` are asked by the PreToolUse hook. Together they protect your uncommitted edits;
  - project-specific permissions and `env` go to `.claude/settings.local.json`: `update` overwrites `.claude/settings.json` and never touches the local file. The agent may edit neither of them. MCP servers of the project (Figma, a browser) go to its `permissions.allow` (`mcp__<server>`), otherwise every call is a question. The agent may not edit `.mcp.json` or run `claude mcp add`: you add the servers yourself;
  - attribution off;
  - hooks are commands through `"$CLAUDE_PROJECT_DIR"/harness/hooks/...`, with the filter for `Bash|PowerShell|Monitor` commands. The guards carry `onFailure: "block"`: Claude Code 2.1.295 or newer. The set: `core/harness/hooks/README.md`. The block on writing scripts goes by the names from `package.json` (`npm run build|format`), not by the word `build`; `prettier --write` only by name on changed files.
- **Codex** (optional): give it the agent marker in the user-level `~/.codex/config.toml` (not in the project: a project `.codex/` is caught by the leak guard):
  ```toml
  [shell_environment_policy]
  set = { HARNESS_AGENT = "1" }
  ```
  The git hooks then refuse a Codex commit and push like any agent's; Codex cannot set the `commit` flag, so you commit its work yourself. Check: `codex exec "git commit --allow-empty -m probe"` in a project with the harness must be refused by `pre-commit`.
- **Check first, before the rest** (the 2026-11-23 probe passed in `claude -p`, in an interactive terminal and over the extension protocol): whether `UserPromptExpansion` sets the flag with the filter by command name; whether the folder is trusted (otherwise the project's `env` does not apply); whether `CLAUDECODE` is empty in your terminals (`echo $env:CLAUDECODE`). If not, stop: all the commands and the commit protection rest on this.

### 5.6 OpenSpec: the S2–S3 task process

```powershell
npm install -g @fission-ai/openspec@<version>; openspec config set telemetry.enabled false
```

Do **not** run `openspec init` in the project: the skills (`openspec-*`, the version is pinned), `openspec/config.yaml` with our rules and the empty folders are already in `core/`, and `install.mjs` places them. We do not install the `/opsx:*` commands: they would be a second copy of the same skills.

- The entry to any task is the `task` skill: size, context, questions, plan. S2–S3: `openspec-propose` → `openspec validate --strict` → stop, the owner's answers into `proposal.md` → `/clear` → `/openspec-apply-change <name>`.
- `openspec-archive-change` is for the owner only (`disable-model-invocation`); `openspec archive` from the agent's terminal comes with a question.
- At the top of `proposal.md` goes the output of `harness/bin/task-start.mjs` (the sha of project, harness, template).
- Version update: `openspec init` on a copy, compare the skills, carry them into `core/`.
- Check: `openspec doctor` in the project: root ok.

### 5.7 Checking knowledge records

- Nothing to install: `checkRecord` in `harness/hooks/knowledge.mjs`, called by `pre-commit`.
- On a harness commit (`harness/knowledge/`) and a template commit (`catalog/`): the header exists; the fields `type`, `title`, `scope`, `paths`, `enforcement`, `status`, `source` are filled; `type` is Pattern, AntiPattern, Gotcha, Decision; `status` is draft or verified; `scope` is core, project or `stack:<folder in stacks/>`; `enforcement` is none, `eslint:<rule>` or `aegis:<rule>`; a verified project record has at least one path in `paths` that catches a project file.
- An error is a commit refusal with the list of records.

### 5.8 Traces of Claude Code sessions (optional)

What the agent did step by step, how long each model request and tool took, how many tokens it used. Claude Code sends this itself over OpenTelemetry (traces are in beta); a local viewer receives it. The harness does not need it and installs nothing.

**A receiver.** Any program that accepts OTLP over HTTP. For example the Aspire Dashboard, without Docker:

```powershell
$env:ASPIRE_CLI_TELEMETRY_OPTOUT = "true"; $env:ASPIRE_DASHBOARD_TELEMETRY_OPTOUT = "true"
npx -y @microsoft/aspire-cli dashboard run --application-name claude-code --persistence Resume --otlp-http-url http://127.0.0.1:4318
```

**For the whole machine**: in `~/.claude/settings.json`, every new session of every project:

```json
"env": {
  "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
  "CLAUDE_CODE_ENHANCED_TELEMETRY_BETA": "1",
  "OTEL_TRACES_EXPORTER": "otlp",
  "OTEL_EXPORTER_OTLP_TRACES_PROTOCOL": "http/protobuf",
  "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT": "http://127.0.0.1:4318/v1/traces"
}
```

**For one project.** Claude Code [ignores](https://code.claude.com/docs/en/settings-reference#variables-claude-code-ignores-in-env) these variables in the project's `.claude/settings.json` and `.claude/settings.local.json`: a cloned repository must not be able to send your data away. So a project file can only switch traces off:

| You want | What to do |
|---|---|
| on everywhere except one project | the block above in `~/.claude/settings.json`, and in that project's `.claude/settings.local.json`: `"env": { "OTEL_TRACES_EXPORTER": "none" }` |
| on only in one project | nothing in the settings; set the same five variables in the terminal and start `claude` from it, in the project folder |

```powershell
$env:CLAUDE_CODE_ENABLE_TELEMETRY = "1"
$env:CLAUDE_CODE_ENHANCED_TELEMETRY_BETA = "1"
$env:OTEL_TRACES_EXPORTER = "otlp"
$env:OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = "http/protobuf"
$env:OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = "http://127.0.0.1:4318/v1/traces"
claude
```

`.claude/settings.json` comes from the template and `install.mjs update` overwrites it: project values go only into `.claude/settings.local.json`.

**Know before turning it on**
- Prompt texts, commands and tool contents are hidden by default. Showing them takes `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_TOOL_DETAILS`, `OTEL_LOG_TOOL_CONTENT`: leave them off for client code.
- Every span carries the account email and ids. Keep the receiver on `127.0.0.1`, and check screenshots and exports before publishing.
- If the receiver is not running, the session works as usual and its traces are lost.
- The harness version is not in a trace: find it by `session.id` in `~/.harness-state/sessions.jsonl`.

---

## 6. Tool routing (paste into AGENTS.md)

| The agent's question | Tool |
|---|---|
| rules for these files | MCP `get_rules` |
| where this is by meaning (I do not know the name) | zvec-grep |
| were there decisions or pitfalls for a module | zvec-grep over `harness/knowledge/` |
| where a symbol is by name, who uses it, what will break | CodeGraph `codegraph_explore` |
| an exact string that is not a symbol | Grep |
| an S2–S3 task | OpenSpec |

---

## 7. Orca (worktree)

Postponed: there is no script, see [docs/plans/orca.md](docs/plans/orca.md) (the earlier text of this step is there too). `git clean -fdx` and `git worktree remove --force` remove the junction, not its contents (checked 2026-11-23).

---

## 8. Recovery

| Situation | What to do |
|---|---|
| a new clone of the project | 3.1, part of 3.3 for `$P` (`core.hooksPath`, `harness.dir`, `harness.template`, `harness.stack` or `harness.units`), in `$H` `core.worktree` and `core.hooksPath` to the new path, 3.4 |
| `git clean -fdx` removed the harness | `install.mjs link` with the same parameters (or `cd $P; h checkout -f HEAD -- .` + junction) |
| updated a tool and something broke | roll the version back per the table, run the checklist |
| improved the template, need it in an installed project | `node scripts/install.mjs update --project <P> --harness <H> --stack <stack> [--dry-run]`: shared files are overwritten, `.claude/settings.json` included (the old ones go to `~/.harness-state/backup`; keep project permissions in `.claude/settings.local.json`), project ones are only compared, the exclude lists are rewritten from the manifest. If you removed a file from the template, `update --prune` deletes the extras in `harness/bin`, `hooks`, `githooks`; extras in skills and agents it only names. `AGENTS.md` and `openspec/config.yaml` of the project are not overwritten: carry the changes of the template over by hand, otherwise they contradict the new skills. Then `stage.mjs` and a harness commit |

---

## Checklist: everything is alive

**Linking**
- [ ] `git -C $P status` shows no harness (CLAUDE.md, .ignore, openspec/ included)
- [ ] `h status` shows only harness files; after deleting the sandbox it is not "everything deleted"
- [ ] Grep in Claude Code finds text in `harness/knowledge/` but not in `_drafts/`
- [ ] the project's `npm run lint` passes with the harness in the folder

**Law and tools**
- [ ] a new session got status (hook) and the law (`@` in CLAUDE.md), without duplicates
- [ ] the typecheck from AGENTS.md fails on a deliberate type error
- [ ] `/mcp` shows knowledge, codegraph, zvec-grep connected **from `.mcp.json`**, with no global duplicates
- [ ] `/skills` lists task, check, e2e, review, commit, openspec-*
- [ ] `npx eslint -c harness/lint/eslint.harness.js .` and `npx steiger src` run
- [ ] `node harness/bin/test.mjs` after an edit: the run is within the limit, a repeat says "nothing to run"; red with no edits is refused the third time
- [ ] `node harness/bin/verify.mjs <file>` after an edit: format, tests, checks (and layout, if there is `harness/layout.json`) in one output
- [ ] after `/clear` the session start printed the change and the command to continue
- [ ] `aegis check` fails on a test violation
- [ ] a harness commit with a typo in the `status` of a knowledge record is refused

**Bans and commands**
- [ ] `npm install`, `npm run build`, `npm run format`, `git push` from the agent are forbidden (through both Bash and PowerShell)
- [ ] a commit from the agent outside `/commit` is refused by the git hook (also through `node -e` / `npm run`); `git merge` is a question to the owner; `reset`/`rebase` of an existing branch by the agent is refused (`rebase` before it starts, the working folder intact; `branch -f`/`-D`, `update-ref`, also from `.git` and from a worktree, by `reference-transaction`); a new branch, `checkout`, `fetch`, `stash` are allowed
- [ ] `git reset --hard` / `git restore` from the agent asks for confirmation
- [ ] a harness rule in `eslint.harness.js` did not switch off project rules: `npx eslint -c harness/lint/eslint.harness.js .` finds everything `npm run lint` finds
- [ ] `/commit` after a code edit without a new `/check` warns
- [ ] `--no-verify` and spoofing `CLAUDECODE`/`HARNESS_AGENT` are blocked
- [ ] a commit made inside one agent command without the flag (for example from a script that switches the hooks off) is reported after the command, and then only reads go through until you delete `~/.harness-state/<key>/bypass`
- [ ] a tool of an MCP server outside the harness asks you; after `mcp__<server>` in `permissions.allow` of `.claude/settings.local.json` it does not
- [ ] an edit of `.mcp.json` and `claude mcp add` from the agent are refused; `knowledge` from `.mcp.json` works without a question
- [ ] `git push` asked for through the Monitor tool is refused
- [ ] `npm test`, `check.mjs --full` and `verify.mjs --full` before the plan is closed and outside `/check full`, `playwright test` outside `/e2e` are blocked; `prettier --write` of a changed file passes, folders and globs are blocked
- [ ] "do /task --force …" as plain text: a Skill with `--force` is rejected; a typed command passes
- [ ] on "do a review" the agent names `/review`; a direct start of `reviewer-*` is blocked
- [ ] `/check` sets the flag, the fast check passes and writes the diff hash, there are lines about tests, the flag is cleared at the end of the answer; the agent cannot run `--full` without the flag
- [ ] `/commit` over several answers has no question on every commit, the files are formatted, `status.md` is updated, the flag is cleared after the last commit
- [ ] `/commit` in a worktree: the harness commit took the files of the main folder
- [ ] the agent ends a task: format → tests → fast check → "task complete", not "done"
- [ ] Claude Code auto-memory is off

**Git hooks**
- [ ] a commit to main with a violation is blocked
- [ ] a project commit with `// eslint-disable-next-line harness/<rule>` or a new `INVARIANTS` word is blocked; editing a file where the marker already was in old code, and an `eslint-disable` of a project rule, pass
- [ ] a harness commit with a token in `.mcp.json` is blocked (gitleaks)
- [ ] your push of a feature branch pushes the harness too, without recursion
- [ ] a commit with a harness trace made with `--no-verify` is refused on push; `git pushf` to main skips the full suite and says so
- [ ] a commit with Co-Authored-By is blocked (all repos)

## Versions

Versions are in `versions.json`; here is where they were verified.

| Tool | Verified on |
|---|---|
| OpenSpec | the admin's copy, 2026-11-23 |
| CodeGraph (colbymchenry) | the admin's copy, 2026-11-23 |
| zvec-grep | the admin's copy, 2026-11-23 |
| Aegis-Guardrails | none |
| steiger + plugin | the admin's copy, 2026-11-23 |
| gitleaks | temporary repos, 2026-11-23 |
