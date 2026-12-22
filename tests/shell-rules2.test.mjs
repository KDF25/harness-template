// Parsing of agent commands, supplement: node tests/shell-rules2.test.mjs
import { judge } from '../core/harness/hooks/shell-rules.mjs';
const T = [
  ['deny', 'npx eslint . --suppress-all'], ['deny', 'npx eslint src --suppress-rule harness/file-size'], ['deny', 'npx eslint . --prune-suppressions'],
  [null, 'npx eslint -c harness/lint/eslint.harness.js --suppressions-location harness/lint/suppressions.json src/a.ts'], [null, 'npx eslint --pass-on-unpruned-suppressions src/a.ts'],
  ['deny', 'echo {} > harness/lint/suppressions.json'], ['deny', 'sed -i s/1/9/ harness/lint/suppressions.json'], ['deny', 'rm harness/lint/suppressions.json'], ['deny', 'Set-Content harness/lint/suppressions.json x'],
  [null, 'cat harness/lint/suppressions.json'], [null, 'git diff harness/lint/suppressions.json'], [null, 'grep -c void harness/lint/suppressions.json'],
  ['deny', 'sed -i s/a/b/ harness/hooks/stop.mjs'], ['deny', 'echo x > .claude/settings.json'], ['deny', 'cp /tmp/x harness/bin/check.mjs'], ['deny', 'rm -rf harness/githooks'],
  ['deny', 'Set-Content -Path .agents/skills/task/SKILL.md x'], ['deny', 'cat > harness/lint/eslint.harness.js <<\'EOF\'\nx\nEOF'], ['deny', 'mv a.md .claude/agents/a.md'],
  [null, 'cat harness/hooks/stop.mjs'], [null, 'node harness/bin/check.mjs > out.txt'], [null, 'cp harness/bin/check.mjs /tmp/x'], [null, 'git diff harness/hooks'],
  ['deny', 'sed -i s/draft/verified/ harness/knowledge/_drafts/a.md'], [null, 'sed -i s/x/y/ harness/knowledge/_drafts/a.md'], [null, 'grep verified harness/knowledge -r'],
  // git internals (18.12): core.hooksPath lives in .git/config
  ['deny', 'echo x >> .git/config'], ['deny', "sed -i '/hooksPath/d' .git/config"], ['deny', 'cp /tmp/config .git/config'], ['deny', 'Set-Content .git\\config x'],
  ['deny', 'echo gitdir: ../x > .git'], ['deny', 'git config --remove-section core'], ['deny', 'git config --rename-section core old'],
  [null, 'cat .git/config'], [null, 'git config --get core.autocrlf'], [null, 'echo x > .gitignore'], [null, 'git status'],
  // the agent marker (18.12): any mention outside a search
  ['deny', `node -e "delete process.env.CLAUDECODE; require('child_process').execSync('git commit -m t')"`],
  ['deny', `python -c "import os; os.environ.pop('HARNESS_AGENT', None)"`], ['deny', '$env:HARNESS_AGENT = $null'], ['deny', 'echo $CLAUDECODE; node -e "delete process.env.CLAUDECODE"'],
  [null, 'echo $CLAUDECODE'], [null, 'grep -rn CLAUDECODE core/harness'], [null, 'rg HARNESS_AGENT'],
  ['deny', `node -e "require('child_process').execSync('git -c core.hooksPath=x commit -m t')"`],
  // hook modules from a command (18.12, P-037): set-flag.mjs with a made-up command, lib.mjs setFlag/clearFlag
  ['deny', `echo '{"command_name":"commit","command_args":""}' | CLAUDE_PROJECT_DIR="$PWD" node harness/hooks/set-flag.mjs`],
  ['deny', `node -e "import('file:///D:/p/harness/hooks/lib.mjs').then(m=>m.clearFlag('commit',m.root()))"`],
  ['deny', `node -e "import('./harness/githooks/lib.mjs').then(m=>console.log(m.stateDir('.')))"`], ['deny', 'node core/harness/hooks/guard-shell.mjs'],
  [null, 'cat harness/hooks/set-flag.mjs'], [null, 'node harness/bin/check.mjs'], [null, 'git hook run pre-commit'],
  // round 2 (18.12, independent review): same class, literal in the command
  ['deny', 'git config remove-section core'], ['deny', 'git config rename-section core x'], ['deny', 'cd .git && echo x > config'],
  ['deny', "sed --in-place '/hooksPath/d' .git/config"], ['deny', `node -e "require('fs').writeFileSync('.git/config','')"`],
  ['deny', `python -c "open('.git/config','w')"`], ['deny', 'echo x > .GIT\\config'], ['deny', 'bun -e "Bun.write(\'.git/config\', \'\')"'],
  ['deny', 'echo $(env -u CLAUDECODE git commit -m t)'], ['deny', 'rg CLAUDECODE `env -u HARNESS_AGENT git commit -m t`'],
  ['deny', 'grep x <(env -u CLAUDECODE git commit -m t)'], ['deny', 'echo $CLAUDECODE > .env'],
  ['deny', 'cd harness/hooks && node set-flag.mjs < x.json'], ['deny', `node -e 'require(".\\\\harness\\\\hooks\\\\lib.mjs").setFlag("commit")'`],
  ['deny', 'npx tsx harness/hooks/set-flag.mjs'], ['deny', 'cp harness/hooks/set-flag.mjs /tmp/s.mjs && node /tmp/s.mjs'],
  // reads that must stay allowed
  [null, 'grep -rn CLAUDECODE core/ | head'], [null, 'rg -n HARNESS_AGENT . | wc -l'], [null, 'cd src && grep -rn CLAUDECODE .'],
  [null, 'git log -S CLAUDECODE'], [null, 'git diff HEAD~1 | grep CLAUDECODE'], [null, 'echo $CLAUDECODE | grep 1'], [null, '[ -n "$CLAUDECODE" ] && echo agent'],
  [null, 'grep -rn CLAUDECODE . 2>/dev/null'], [null, 'cat .git/config'], [null, 'git config --get core.autocrlf'], [null, 'ls .git'],
  [null, 'git clone https://github.com/x/y.git'], [null, 'cd my.github.io'], [null, 'echo x > .gitattributes'],
  [null, 'git --git-dir="$(git config harness.dir)/.git" commit -m "docs: x"'],
  // round 3 (18.12, second review): redirects without a space, single &, writers by option, cd and editors
  ['deny', 'echo x >.git/config'], ['deny', 'echo x>.git/config'], ['deny', 'cat /tmp/c >>.git\\config'], ['deny', 'echo x &>.git/config'],
  ['deny', 'tail -c0 /dev/null >.git/config'], ['deny', 'cd .git;rm config'], ['deny', 'cd .git&&rm config'], ['deny', "cd .git; sed -i '/hooks/d' config"],
  ['deny', 'sort -o .git/config /dev/null'], ['deny', 'git diff --output=.git/config HEAD HEAD'], ['deny', 'uniq /dev/null .git/config'], ['deny', 'less -o .git/config x'],
  ['deny', 'ls & rm .git/config'], ['deny', 'cat .git/config & cp /tmp/c .git/config'], ['deny', 'pushd .git; rm config'], ['deny', 'Set-Location .git; Remove-Item config'],
  ['deny', "GIT_EDITOR='sed -i /hooks/d' git config --edit"], ['deny', 'echo $CLAUDECODE & env -u CLAUDECODE git commit -m t'],
  ['deny', 'grep CLAUDECODE x &env -u CLAUDECODE git commit -m t'], ['deny', '"C:\\Program Files\\nodejs\\node.exe" harness\\hooks\\set-flag.mjs'],
  ['deny', '/usr/bin/node harness/hooks/set-flag.mjs'], ['deny', 'npx vite-node harness/hooks/set-flag.mjs'], ['deny', 'zx harness/hooks/x.mjs'],
  ['deny', 'cd harness && node hooks/set-flag.mjs'], ['deny', 'cd harness/hooks'], ['deny', 'cat harness/hooks/set-flag.mjs | node'],
  // reads and ordinary work that must stay allowed
  [null, "find . -name '*.ts' -not -path './.git/*'"], [null, 'find . -path ./.git -prune -o -name x -print'], [null, 'rsync -a --exclude .git src/ dst/'],
  [null, 'tar --exclude=.git -czf x.tgz .'], [null, 'fd -E .git ts'], [null, 'tree -I .git'], [null, 'npx eslint --ignore-pattern .git/ src'], [null, 'du -sh .git'],
  [null, 'cat .git/HEAD | cut -c1-5'], ['deny', 'wc -l .git/config && npm run lint'], [null, 'ls harness/hooks && node harness/bin/check.mjs'],
  [null, 'git diff --stat harness/hooks; npx vitest run src/a.test.ts'], [null, 'echo "x/harness/hooks" && node -v'], [null, 'git log --oneline -3 2>&1 | head'],
  // round 4 (18.12, third review): a .git path in any command that is not a pure read; escaped words
  ['deny', 'dd if=/dev/null of=.git/config; git commit -m x'], ['deny', 'find .git -maxdepth 1 -name config -delete; git commit -m x'],
  ['deny', 'git config --local --unset-all core.hooks\\Path && git commit -m x'], ["deny", "git config --unset core.hoo''ksPath"],
  ['deny', 'find .git -name config -exec rm {} +'], ['deny', 'echo .git/config | xargs rm'], ['deny', 'rg --pre rm x .git/config'],
  ['deny', 'shred -u .git/config'], ['deny', "awk -i inplace '1' .git/config"], ['deny', 'ed -s .git/config'], ['deny', 'tar -C .git -xf x.tar'],
  ['deny', 'unzip x.zip -d .git'], ['deny', 'erase .git\\config'], ['deny', 'Clear-Content .git\\config'], ['deny', "[IO.File]::Delete('.git\\config')"],
  ['deny', 'grep -l x .git/config | xargs rm'], ['deny', 'git commit --no-verif -m x'], ['deny', `node -e "delete process.env.CLAUDE''CODE"`], ['deny', 'node -e "process.env[\'HARNESS\\_AGENT\']=1"'],
  // ordinary project work with a hooks/ folder (React, FSD)
  [null, 'npx vitest run src/shared/hooks/useX.test.js'], [null, 'npx jest src/hooks/useAuth.test.js'], [null, 'node dist/hooks/index.js'],
  [null, 'cp src/hooks/a.js src/hooks/b.js'], [null, 'git diff -- src/hooks/useA.js > /tmp/p'], [null, "echo \"export * from './hooks/useAuth.js'\" >> src/index.ts"],
  [null, 'git rev-parse --git-dir'], [null, 'find . -name config -path ./.git'], [null, 'du -sh .git && git count-objects -v'],
  // round 5 (18.12, fourth review: deliberate forms)
  ['deny', 'rm -I .git/config; git commit -m x'], ['deny', 'rsync /tmp/c -E .git/config'], ['deny', 'find . -path ./.git/config -delete; git commit -m x'],
  ['deny', 'git config --remove-section co\\re'], ['deny', 'xxd /dev/null .git/config'], ['deny', 'tree -o .git/config'], ['deny', 'fd -X rm . .git'],
  [null, 'uv run pytest tests/test_a.py --ignore=.git'], [null, 'fd -E .git ts'], [null, 'tree -I .git'],
  // round 6 (18.12, P-136): .git reached without spelling it, in one command
  ['deny', 'cd .g?t && sed -i /hooksPath/d config && cd .. && git commit -m x'], ['deny', 'cd "$(git rev-parse --git-dir)" && sed -i /hooksPath/d config'],
  ['deny', 'cd .gi*'], ['deny', 'cd .[g]it'], ['deny', 'cd .{git,x}'], ['deny', 'Set-Location .g?t'], ['deny', 'pushd .GI?'], ['deny', 'sed -i /x/d .g?t/config'],
  ['deny', 'rm -rf .*'], ['deny', 'cp /tmp/c .[gG]it/config'], ['deny', 'echo x > .{g,}it/config'], ['deny', 'cd $(git rev-parse --absolute-git-dir)'],
  ['deny', 'sed -i /x/d "$(git rev-parse --git-path config)"'], ['deny', 'cd "$(git rev-parse --git-common-dir)"'], ['deny', 'GIT_DIR=/tmp/x git commit -m t'],
  [null, 'ls -a .*'], [null, 'cat .g?t/config'], [null, 'find . -name ".gi*"'], [null, 'rm -rf .next'], [null, 'cp .env.example .env'], [null, 'rm *.log'],
  [null, 'git add src/*.ts'], [null, 'cd "$(git rev-parse --show-toplevel)"'], [null, 'cat .gitignore && npm run lint'], [null, 'echo x > .gitattributes'],
  [null, 'rm -rf .turbo .cache'], [null, 'cp .github/workflows/*.yml /tmp/'],
  // round 7 (18.12, independent review of P-136): forged flags and snapshots, cd options, odd globs, brace bombs, quoted regexes
  ['deny', 'for d in ~/.harness-stat?/*/; do touch "${d}commit"; done'], ['deny', 'rm -f ~/.harness-stat?/*/shell/*'], ['deny', 'touch ~/.harness-st[a]te/x/commit'],
  ['deny', 'cd ~/.harness-stat?'], ['deny', 'unset ${!CLAUDE*} ${!HARNESS*}'], ['deny', 'cd -- .g?t'], ['deny', 'cd -P .g?t'], ['deny', 'Set-Location -Path .g?t'],
  ['deny', "Set-Location '.g?t'"], ['deny', 'cd .g\\it'], ['deny', 'cd .[[:alpha:]]it'], ['deny', 'cd .g[]i]t'], ['deny', 'cd .[z-a]it'],
  ['deny', 'git commit -qm x # ' + '{a,b}'.repeat(26)], ['deny', "echo '.g'?t > /tmp/x && sed -i /x/d .g?t/config"],
  [null, 'ls .['], [null, 'cd .gi[t'], [null, "jq '.[ 0 ]' d.json > o.json"], [null, "sed -i 's/.*/x/' src/a.ts"],
  [null, `sed -i 's/version = .*/version = "2"/' pyproject.toml`], [null, "sed -i -E 's/(foo).*/\\1/' a.ts"], [null, "npx jest --testPathIgnorePatterns='.*/e2e/' a.test.ts"],
  [null, 'zip -r o.zip . -x ".*"'], [null, "git commit -m 'fix: handle .* patterns'"], [null, "echo 'GIT_DIR' >> notes.md"], [null, 'ls ~/.harness-state'.replace('.harness-state', '.config')],
  // round 8 (18.12, second review of P-136): variable-built flag paths, plumbing past the hooks, quoted rev-parse, long globs
  ['deny', 'h=.harness-stat; for d in ~/${h}e/*/; do touch "${d}commit"; done'], ['deny', `touch "$HOME"/.harness-st$'\\x61'te/x/commit`],
  ['deny', 'git commit-tree HEAD^{tree} -p HEAD -m x'], ['deny', 'git update-ref refs/remotes/origin/wip HEAD'], ['deny', 'git fetch . HEAD:refs/remotes/o/x'],
  ['deny', 'git replace HEAD x'], [`deny`, `cd "$(git rev-parse '--git-dir')" && sed -i /h/d config`], ['deny', 'cd "$(git rev-parse --git-d"ir")"'],
  ['deny', 'git commit -qm x # .' + '['.repeat(8000)], ['deny', `cd "$(printf $'\\x2egit')"`],
  [null, 'git fetch origin'], [null, 'git fetch -q origin main'], [null, "printf $'a\\tb'"], [null, 'git tag -l'],
  // round 9 (18.12, third review of P-136): a commit without hooks parked under refs/remotes
  ['deny', 'echo evil > a && git fetch -q ./ $(git stash create):refs/remotes/origin/wip'], ['deny', 'git fetch "file://$PWD" HEAD:refs/remotes/o/x'],
  ['deny', 'git fetch x.bundle'], ['deny', 'git fetch ../other main'], ['deny', 'git fetch origin main:refs/remotes/origin/wip'], ['deny', 'git remote add self .'],
  ['deny', 'git config remote.self.fetch +refs/tags/*:refs/remotes/self/*'], ['deny', 'git stash create'],
  [null, 'git fetch --prune origin'], [null, 'git fetch origin feature/x'], [null, 'git fetch --tags'], [null, 'git remote -v'],
  [null, 'git config --get remote.origin.url'], [null, 'git stash'], [null, 'git stash list'], [null, 'git tag v1.2.0'],
  // round 10 (18.12, fourth review of P-136): a remote redirected to another repository
  ['deny', 'git -c url./tmp/othZ.insteadOf=https://x/r fetch -q origin'], ['deny', 'git config url./tmp/othX.insteadOf https://x/r'],
  ['deny', 'git config include.path /tmp/inc.cfg'], ['deny', 'git config --global url.a.insteadOf b'], ['deny', 'echo "[url]" >> ~/.gitconfig'],
  ['deny', 'git config includeIf.gitdir:/x/.path /tmp/i'], ['deny', 'git fetch origin main:refs/remotes/origin/wip'],
  [null, 'git fetch origin pull/12/head:pr-12'], [null, 'git config --get-urlmatch http.proxy https://x'], [null, 'git config user.name x'], [null, 'cat ~/.gitconfig'],
  // round 11 (18.12, fifth review of P-136): what runs to reach a remote
  ['deny', 'git config core.sshCommand "sh -c \"git-upload-pack /tmp/x\" x"'], ['deny', 'git -c core.sshCommand=x fetch origin'], ['deny', 'git config remote.origin.uploadpack x'],
  ['deny', 'git config http.proxy http://x'], ['deny', 'git config http.https://x.proxy y'], ['deny', 'git config protocol.file.allow always'], ['deny', 'git config core.gitProxy x'],
  ['deny', 'GIT_SSH_COMMAND=x git fetch origin'], ['deny', 'GIT_SSH=x git fetch'], ['deny', 'GIT_PROXY_COMMAND=x git fetch'],
  [null, 'git config core.autocrlf false'], [null, 'git config --global user.email a@b'], [null, 'git config --get core.sshCommand'],
  // round 12 (22.12, P-140): the project's MCP servers
  ['deny', 'echo {} > .mcp.json'], ['deny', 'sed -i s/a/b/ ./.mcp.json'], ['deny', 'cp /tmp/x .mcp.json'], ['deny', 'rm .mcp.json'], ['deny', 'Set-Content .mcp.json x'],
  ['deny', 'claude mcp add --scope project knowledge -- node x.mjs'], ['deny', 'claude mcp add-json knowledge {}'], ['deny', 'claude mcp remove knowledge'],
  [null, 'cat .mcp.json'], [null, 'cp .mcp.json /tmp/x'], [null, 'claude mcp list'], [null, 'grep -n "claude mcp add" SETUP.md'],
  // known gaps, accepted (P-077): a split string or a script file is not parsed. If one of these starts to deny, update P-077 and the series
  [null, `node -e "require('child_process').execSync('git -c core.hooks'+'Path=x commit -m t')"`], [null, 'node scripts/x.mjs'],
  [null, `node -e "require('child_process').execSync('git commit -m t', { env: { PATH: process.env.PATH } })"`]
];
let bad = 0;
for (const [want, cmd] of T) { const got = judge(cmd, () => false)?.decision ?? null; if (got !== want) { bad += 1; console.log('BAD', cmd, want, got); } }
console.log(`commands ${T.length}, mismatches ${bad}`);
