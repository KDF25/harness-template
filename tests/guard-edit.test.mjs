// The Edit/Write guard: harness code, flags, the legacy list and verified knowledge. In its own temporary folder. node tests/guard-edit.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const template = resolve(fileURLToPath(import.meta.url), '..', '..');
const hook = join(template, 'core', 'harness', 'hooks', 'guard-edit.mjs');
const top = mkdtempSync(join(tmpdir(), 'harness-guard-'));
const home = mkdtempSync(join(tmpdir(), 'harness-home-'));
execFileSync('git', ['-C', top, 'init', '-q']);
mkdirSync(join(top, 'harness', 'knowledge', 'patterns'), { recursive: true });
writeFileSync(join(top, 'harness', 'knowledge', 'patterns', 'old.md'), '---\nstatus: verified\n---\nbody\n');
const decision = (tool_input) => {
  const result = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_input }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: top, HOME: home, USERPROFILE: home } });
  return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : null;
};
const at = (path) => join(top, path);
const T = [
  ['deny', { file_path: at('harness/hooks/stop.mjs'), content: 'x' }],
  ['deny', { file_path: at('harness/githooks/pre-commit.mjs'), old_string: 'a', new_string: 'b' }],
  ['deny', { file_path: at('.claude/settings.json'), content: '{}' }],
  ['deny', { file_path: at('.claude/settings.local.json'), content: '{}' }],
  ['deny', { file_path: at('.agents/skills/task/SKILL.md'), content: 'x' }],
  ['deny', { file_path: at('harness/lint/eslint.harness.js'), content: 'x' }],
  ['deny', { file_path: at('.git/config'), content: '[core]\n' }],
  ['deny', { file_path: at('.git/config'), old_string: 'hooksPath = x', new_string: '' }],
  ['deny', { file_path: at('.git/hooks/pre-commit'), content: 'x' }],
  ['deny', { file_path: at('.git'), content: 'gitdir: ../x' }],
  ['deny', { file_path: at('.GIT/config'), content: 'x' }],
  ['deny', { file_path: at('.Git/config'), content: 'x' }],
  ['deny', { file_path: join(top, '..', 'main-folder', '.git', 'config'), content: 'x' }],
  ['deny', { file_path: 'D:/projects/harness/some/project/.git/config', content: 'x' }],
  ['deny', { file_path: at('.mcp.json'), content: '{}' }],
  ['deny', { file_path: at('.mcp.json'), old_string: 'a', new_string: 'b' }],
  [null, { file_path: at('src/x.mcp.json'), content: '{}' }],
  [null, { file_path: at('.gitignore'), content: 'x' }],
  [null, { file_path: at('src/.gitkeep'), content: '' }],
  [null, { file_path: at('harness/status.md'), content: 'x' }],
  [null, { file_path: at('AGENTS.md'), content: 'x' }],
  [null, { file_path: at('src/a.ts'), content: 'x' }],
  [null, { file_path: at('harness/knowledge/_drafts/new.md'), content: '---\nstatus: draft\n---\n' }],
  ['deny', { file_path: at('harness/knowledge/_drafts/new.md'), content: '---\nstatus: verified\n---\n' }],
  ['deny', { file_path: at('harness/knowledge/_drafts/new.md'), old_string: 'status: draft', new_string: 'status: verified' }],
  [null, { file_path: at('harness/knowledge/patterns/old.md'), content: '---\nstatus: verified\n---\nnew body\n' }],
  [null, { file_path: at('harness/knowledge/patterns/old.md'), old_string: 'body', new_string: 'new body' }]
];
let bad = 0;
const check = (want, input) => {
  const got = decision(input);
  if (got !== want) { bad += 1; console.log('BAD', JSON.stringify(input).slice(0, 120), 'expected', want, 'got', got); }
};
for (const [want, input] of T) check(want, input);
// In /commit (the owner's commit flag) the record may become verified.
process.env.HOME = home;
process.env.USERPROFILE = home;
const { stateDir } = await import('../core/harness/githooks/lib.mjs');
mkdirSync(stateDir(top), { recursive: true });
writeFileSync(join(stateDir(top), 'commit'), new Date().toISOString());
check(null, { file_path: at('harness/knowledge/_drafts/new.md'), old_string: 'status: draft', new_string: 'status: verified' });
check('deny', { file_path: at('harness/hooks/stop.mjs'), content: 'x' });
rmSync(top, { recursive: true, force: true });
rmSync(home, { recursive: true, force: true });
console.log(`edits ${T.length + 2}, mismatches ${bad}`);
