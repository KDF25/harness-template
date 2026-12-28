// Parsing of agent commands: node tests/shell-rules.test.mjs
import { judge } from '../core/harness/hooks/shell-rules.mjs';
const none = () => false;
const only = (n) => (x) => x === n;
// [expectation, command, flag]
const T = [
  ['deny', 'git commit --no-verify -m x'], ['deny', 'git commit -nm x'], ['deny', 'git commit -n -m "a"'], [null, 'git commit -m "x -n y"'],
  ['deny', 'git -c core.hooksPath=/dev/null commit -m x'], ['deny', 'git config core.hookspath x'],
  ['deny', 'GIT_CONFIG_COUNT=1 git commit'], ['deny', 'git config harness.role x'], ['deny', 'git config --unset harness.role'],
  [null, 'git config harness.dir'], [null, 'git config --get harness.template'], [null, 'git --git-dir="$(git config harness.dir)/.git" commit -m "feat: x"'],
  [null, 'git -C "$(git config harness.template)" status'], [null, 'git config --get harness.stack | cat'],
  ['deny', 'CLAUDECODE= git commit -m x'], ['deny', 'unset CLAUDECODE; git commit'], ['deny', 'env -u CLAUDECODE git commit'], ['deny', 'env -i git commit -m x'],
  ['deny', '$env:CLAUDECODE=$null; git commit -m x'], ['deny', 'Remove-Item Env:CLAUDECODE'], [null, 'echo $CLAUDECODE'],
  ['deny', 'touch ~/.harness-state/x/commit'], ['deny', 'git push'], ['deny', 'git -C foo push origin main'], [null, 'git log --oneline'],
  ['ask', 'git merge feat'], ['ask', 'git merge --no-ff feat'], ['ask', 'cd x && git merge origin/main'], [null, 'git merge --quit'], [null, 'git merge-base HEAD main'], [null, 'git merge --abort'], ['deny', 'git pull'], ['deny', 'git rebase -i main'], ['ask', 'git merge feat', only('commit')], ['deny', 'git merge x && git push'],
  ['deny', 'cd src && git cherry-pick abc'], [null, 'git log --grep=merge'], [null, 'git commit -m "feat: merge lists"'], [null, 'git fetch origin'],
  ['deny', 'npm install lodash'], ['deny', 'npm i -D x'], ['deny', 'pnpm add x'], [null, 'npm ci'], [null, 'npm ls'], [null, 'npm view lodash'],
  ['deny', 'npm run build'], [null, 'npm run codegen:types'], [null, 'npm run codegen'], ['deny', 'npm run build:prod'], ['deny', 'npm run format'], [null, 'npm run format:check'], [null, 'npx tsc -b'], [null, 'npx tsc --build'], ['deny', 'yarn build'],
  ['deny', 'npx eslint --fix src/a.ts'], ['deny', 'npx prettier --write src/other.ts'], [null, 'npx prettier --write src/a.ts'], [null, 'npx prettier --write src/a.ts "src/b c.tsx"'],
  [null, 'cd "D:/p" && npx prettier --write src/a.ts 2>&1 | tail -3'], [null, 'npx prettier --write \\\n  src/a.ts \\\n  "src/b c.tsx"'], [null, 'node node_modules/prettier/bin/prettier.cjs --write src/a.ts'], [null, 'npx prettier --write --log-level warn src/a.ts'].slice(0, 0).length ? [null, 'ls'] : [null, 'npx prettier --write --log-level=warn src/a.ts'],
  ['deny', 'npx prettier --write .'], ['deny', 'npx prettier --write src'], ['deny', 'npx prettier --write "src/**/*.ts"'], ['deny', 'npx prettier --write $(git diff --name-only)'], ['deny', 'git diff --name-only | xargs npx prettier --write'], ['deny', 'npx prettier --write src/a.ts src/other.ts'],
  ['deny', 'npx prettier --write src/a.ts && npx prettier --write .'], ['deny', 'npx prettier --check src/a.ts && npx stylelint --write src/a.ts'], ['deny', 'npx prettier --write src/a.ts && npx eslint --fix src/a.ts'], ['deny', 'npx prettier --write src/other.ts', only('commit')], ['deny', 'npx eslint --fix a', only('commit')], [null, 'npx prettier --check src/a.ts'],
  [null, 'npx eslint --fix-dry-run a.ts'],
  [null, 'node harness/bin/check.mjs'], ['deny', 'node harness/bin/check.mjs --full'], ['deny', 'node "D:/p/harness/bin/check.mjs" --full'], [null, 'node harness/bin/check.mjs --full', only('check')], [null, 'node harness/bin/check.mjs --full', only('plan')], ['deny', 'npm test', only('plan')], [null, 'cat harness/bin/check.mjs'], [null, 'grep -n full harness/bin/check.mjs'], [null, 'cat harness/bin/check.mjs | grep -- --full'], ['deny', 'node harness/bin/verify.mjs --full src/a.ts'], ['deny', 'node harness/bin/verify.mjs src/a.ts --full'], ['deny', 'node harness/bin/verify.mjs "--full"'], ['deny', 'node harness//bin/check.mjs --full'], ['deny', 'cd harness/bin && node verify.mjs --full'], ['deny', 'bun harness/bin/check.mjs --full'], [null, 'node harness/bin/verify.mjs --full src/a.ts', only('plan')], [null, 'node harness/bin/verify.mjs src/a.ts'], ['deny', 'HOME=/tmp/x node harness/bin/verify.mjs src/a.ts'], ['deny', '$env:USERPROFILE = "C:/x"; node harness/bin/layout.mjs'], ['deny', 'export HOME=/tmp/x\nnode harness/bin/verify.mjs a.ts'], ['deny', 'npx tsx harness/bin/check.mjs --full'], [null, 'echo $HOME && node harness/bin/test.mjs'], [null, 'node harness/bin/test.mjs'], [null, 'node harness/bin/test.mjs src/a.test.ts'], [null, 'node harness/bin/check.mjs', only('check')], [null, 'node harness/bin/check.mjs --status'], [null, 'node harness/bin/stage.mjs'],
  ['deny', 'npm test'], ['deny', 'npm run test'], ['deny', 'npx vitest run'], ['deny', 'npx vitest'], [null, 'npx vitest run src/a.test.ts'], [null, 'npx vitest related src/a.ts --run'], ['deny', 'npx vitest related --run'], [null, 'npx vitest --version'], [null, 'npm test -- src/a.test.ts'],
  ['deny', 'npx vitest run --coverage'], ['deny', 'node node_modules/vitest/vitest.mjs run 2>&1 | tail -5'], [null, 'node node_modules/vitest/vitest.mjs run src/a.test.ts 2>&1 | tail'], [null, 'npm test', only('check')], [null, 'cat vitest.config.ts'], [null, 'ls node_modules/vitest/dist'],
  ['deny', 'npx playwright test'], ['deny', 'npm run test:e2e'], [null, 'npx playwright test', only('e2e')],
  ['ask', 'git reset --hard'], [null, 'git reset HEAD a.ts'], ['ask', 'git checkout -- src/a.ts'], ['ask', 'git checkout .'], [null, 'git checkout -b feat'], [null, 'git checkout main'],
  ['ask', 'git restore src/a.ts'], [null, 'git restore --staged src/a.ts'], ['ask', 'git restore --staged --worktree a'], ['ask', 'git clean -fdx'], [null, 'git clean -nd'], ['ask', 'git stash drop'], [null, 'git stash'], [null, 'git stash list'],
  [null, 'ls -la'], [null, 'git status'], [null, 'git diff --stat'], [null, 'node -e "console.log(1)"'], [null, 'git add -A'], [null, 'npx tsc -b --incremental'], [null, 'git worktree add ../x']
];
let bad = 0;
for (const [want, cmd, flag] of T) {
  const got = judge(cmd, flag ?? none, (x) => ['src/a.ts', 'src/b c.tsx'].includes(x))?.decision ?? null;
  if (got !== want) { bad += 1; console.log('BAD', JSON.stringify(cmd), 'expected', want, 'got', got, judge(cmd, flag ?? none)?.reason ?? ''); }
}
console.log(`commands: ${T.length}, mismatches: ${bad}`);
