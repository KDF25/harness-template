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
  ['deny', 'sed -i s/draft/verified/ harness/knowledge/_drafts/a.md'], [null, 'sed -i s/x/y/ harness/knowledge/_drafts/a.md'], [null, 'grep verified harness/knowledge -r']
];
let bad = 0;
for (const [want, cmd] of T) { const got = judge(cmd, () => false)?.decision ?? null; if (got !== want) { bad += 1; console.log('BAD', cmd, want, got); } }
console.log(`commands ${T.length}, mismatches ${bad}`);
