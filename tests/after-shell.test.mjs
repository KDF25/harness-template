// A commit or branch move inside one agent command without the commit or merge flag means the git hooks did not run (P-136):
// after-shell reports it and guard-shell lets only reads through. In its own temporary folder. node tests/after-shell.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const template = resolve(fileURLToPath(import.meta.url), '..', '..');
const hooksDir = join(template, 'core', 'harness', 'hooks');
const top = mkdtempSync(join(tmpdir(), 'harness-after-'));
const home = mkdtempSync(join(tmpdir(), 'harness-home-'));
const env = { ...process.env, CLAUDE_PROJECT_DIR: top, HOME: home, USERPROFILE: home };
const git = (...args) => execFileSync('git', ['-C', top, ...args], { encoding: 'utf8', env });
git('init', '-q', '-b', 'main');
git('config', 'user.email', 't@t');
git('config', 'user.name', 't');
git('config', 'advice.ignoredHook', 'false');
const hooks = join(top, 'harness', 'githooks');
mkdirSync(hooks, { recursive: true });
for (const name of ['pre-commit', 'reference-transaction']) writeFileSync(join(hooks, name), '#!/bin/sh\n');
git('config', 'core.hooksPath', hooks.replaceAll('\\', '/'));
const commit = (name) => {
	writeFileSync(join(top, name), name);
	git('add', name);
	git('commit', '-qm', name);
};
commit('a');
const run = (hook, input) => spawnSync(process.execPath, [join(hooksDir, hook)], { input: JSON.stringify(input), encoding: 'utf8', env });
const pre = (id, command) => {
	const out = run('guard-shell.mjs', { tool_input: { command }, tool_use_id: id }).stdout;
	return out ? JSON.parse(out).hookSpecificOutput.permissionDecision : null;
};
const post = (id, event = 'PostToolUse') => {
	const out = run('after-shell.mjs', { hook_event_name: event, tool_input: { command: 'x' }, tool_use_id: id }).stdout;
	return out ? JSON.parse(out) : null;
};
const lib = pathToFileURL(join(hooksDir, 'lib.mjs')).href;
const flag = (name, on) =>
	spawnSync(process.execPath, ['-e', `import('${lib}').then((m) => m.${on ? 'setFlag' : 'clearFlag'}('${name}', '${top.replaceAll('\\', '/')}'))`], { env });
const bypass = () =>
	spawnSync(process.execPath, ['-e', `import('${lib}').then((m) => console.log(m.bypassFile('${top.replaceAll('\\', '/')}')))`], { env, encoding: 'utf8' }).stdout.trim();

let bad = 0;
let count = 0;
const check = (name, ok) => {
	count += 1;
	if (!ok) { bad += 1; console.log('BAD', name); }
};
let n = 0;
// one agent command: guard-shell before, the action, after-shell after
const step = (action, event, command = 'node script.mjs') => {
	n += 1;
	const id = `toolu_${n}`;
	const decision = pre(id, command);
	action();
	return { decision, out: post(id, event) };
};

check('nothing changed: silent', step(() => {}).out === null);
check('a read changes nothing', step(() => git('log', '--oneline')).out === null);
check('a new branch at an existing commit: silent', step(() => git('branch', 'feature')).out === null);
check('a checkout: silent', step(() => git('checkout', '-q', 'feature')).out === null);
git('checkout', '-q', 'main');
flag('commit', true);
check('a commit with the commit flag: silent', step(() => commit('b')).out === null);
flag('commit', false);
const hit = step(() => commit('c'));
check('a commit without a flag: reported', hit.out?.decision === 'block' && /without the commit flag/.test(hit.out.reason) && /commit \w+ c/.test(hit.out.reason));
check('the bypass file is written', existsSync(bypass()));
check('then a read goes through', pre('toolu_r', 'git status') === null);
check('then any other command is refused', pre('toolu_w', 'npm run lint') === 'deny');
rmSync(bypass());
const failed = step(() => commit('d'), 'PostToolUseFailure');
check('a failed command is checked too', /without the commit flag/.test(failed.out?.hookSpecificOutput?.additionalContext ?? '') && failed.out.decision === undefined);
rmSync(bypass());
const gone = step(() => git('branch', '-D', 'feature'));
check('a deleted branch: reported', /branch feature deleted/.test(gone.out?.reason ?? ''));
rmSync(bypass());
const reset = step(() => git('reset', '-q', '--hard', 'HEAD~1'));
check('a branch moved back: reported', /branch main moved/.test(reset.out?.reason ?? ''));
rmSync(bypass());
check('a refused command leaves no snapshot', pre('toolu_x', 'git push') === 'deny' && post('toolu_x') === null);
check('no snapshot: silent', post('toolu_unknown') === null);
// a flag written during the command is forged: the owner sets flags before a tool call
const forged = step(() => {
	flag('commit', true);
	commit('e');
});
check('a commit flag written during the command does not count', /without the commit flag/.test(forged.out?.reason ?? ''));
flag('commit', false);
rmSync(bypass());
// a branch fetched from another repository is not an agent commit
const other = mkdtempSync(join(tmpdir(), 'harness-other-'));
execFileSync('git', ['clone', '-q', top, other], { env });
execFileSync('git', ['-C', other, '-c', 'user.email=o@o', '-c', 'user.name=o', 'commit', '-q', '--allow-empty', '-m', 'teammate'], { env });
git('remote', 'add', 'mate', other);
git('fetch', '-q', 'mate');
check('a checkout of a fetched branch: silent', step(() => git('checkout', '-q', '-b', 'mate-main', 'mate/main')).out === null);
check('a detached checkout of a fetched commit: silent', step(() => git('checkout', '-q', '--detach', 'mate/main')).out === null);
git('checkout', '-q', 'main');
// a release tag on no branch, brought by a plain git fetch, is not an agent commit
execFileSync('git', ['-C', other, '-c', 'user.email=o@o', '-c', 'user.name=o', 'commit', '-q', '--allow-empty', '-m', 'release-fix'], { env });
execFileSync('git', ['-C', other, 'tag', 'v9'], { env });
execFileSync('git', ['-C', other, 'reset', '-q', '--hard', 'HEAD~1'], { env });
// guard-shell checks the configured URL; the test fetches from the local copy under it
git('remote', 'set-url', 'mate', 'https://example.invalid/mate');
check('a tag-only commit from git fetch --tags: silent', step(() => git('fetch', '-q', '--tags', other), undefined, 'git fetch --tags mate').out === null);
git('remote', 'set-url', 'mate', other);
// a remote ref written during a command that is not a trusted fetch: a fresh commit parked there is reported
execFileSync('git', ['-C', other, '-c', 'user.email=o@o', '-c', 'user.name=o', 'commit', '-q', '--allow-empty', '-m', 'parked-commit'], { env });
const parked = step(() => git('fetch', '-q', other, '+refs/heads/main:refs/remotes/mate/parked'), undefined, 'node script.mjs');
check('a fresh commit parked under a remote ref by another command: reported', /without the commit flag/.test(parked.out?.reason ?? ''));
rmSync(bypass());
// a fetch from a remote whose URL is a local path is not trusted, even as a plain git fetch
execFileSync('git', ['-C', other, '-c', 'user.email=o@o', '-c', 'user.name=o', 'commit', '-q', '--allow-empty', '-m', 'local-remote'], { env });
const local = step(() => git('fetch', '-q', 'mate'), undefined, 'git fetch mate');
check('a plain fetch from a local-path remote is not trusted', /without the commit flag/.test(local.out?.reason ?? ''));
rmSync(bypass());
rmSync(other, { recursive: true, force: true });
// a commit kept under a tag: commit-tree runs no hook, reference-transaction guards only branches
const tagged = step(() => git('tag', 'wip', git('commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'unhooked').trim()));
check('a fresh commit under a tag: reported', /commit \w+ unhooked/.test(tagged.out?.reason ?? ''));
git('tag', '-d', 'wip');
rmSync(bypass());
// the merge flag lives for the asked command only: the next command clears it, so a "no" leaves nothing behind
const isFlagged = (name) => spawnSync(process.execPath, ['-e', `import('${lib}').then((m) => console.log(m.flagged('${name}')))`], { env, encoding: 'utf8' }).stdout.trim();
flag('merge', true);
pre('toolu_m', 'git status');
check('the next command clears the merge flag', isFlagged('merge') === 'false');
// the hooks run through fail-closed.mjs: a crash refuses the action instead of letting it through
const closed = (args, input) => spawnSync(process.execPath, [join(hooksDir, 'fail-closed.mjs'), ...args], { input: JSON.stringify(input), encoding: 'utf8', env }).stdout;
check('a hook that does not load is a refusal', JSON.parse(closed(['missing.mjs'], {}) || '{}').hookSpecificOutput?.permissionDecision === 'deny');
check('a bad hook name is a refusal', JSON.parse(closed(['../x.mjs'], {}) || '{}').hookSpecificOutput?.permissionDecision === 'deny');
check('after the command a failed check tells the agent to stop', /hook failed/.test(JSON.parse(closed(['missing.mjs', 'PostToolUse'], {}) || '{}').hookSpecificOutput?.additionalContext ?? ''));
check('the guard runs through it: a read passes', closed(['guard-shell.mjs'], { tool_input: { command: 'ls .[' }, tool_use_id: 'toolu_fc' }) === '');
check('the guard runs through it: a refusal stays a refusal', /deny/.test(closed(['guard-shell.mjs'], { tool_input: { command: 'git push' } })));

rmSync(top, { recursive: true, force: true });
rmSync(home, { recursive: true, force: true });
console.log(`cases ${count}, mismatches ${bad}`);
