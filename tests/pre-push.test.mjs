// The project's pre-push on temporary repos: harness traces in the pushed commits, the fast push, the harness backup.
// The full suite is a stub. node tests/pre-push.test.mjs does not touch your own projects.
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'pre-push-test-'));
const at = (name) => join(root, name);
const [project, harness, remote, backup] = ['project', 'harness', 'remote.git', 'backup.git'].map(at);

const env = { ...process.env, HOME: root, USERPROFILE: root, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com' };
for (const key of Object.keys(env)) if (/^(GIT_(DIR|WORK_TREE|INDEX_FILE|CONFIG_.*)|CLAUDECODE|HARNESS_AGENT)$/.test(key)) delete env[key];
const git = (args, cwd = project) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const push = (args, extra = {}) => {
	const { status, stderr } = spawnSync('git', args, { cwd: project, env: { ...env, ...extra }, encoding: 'utf8' });
	return { ok: status === 0, err: stderr };
};

let bad = 0;
let count = 0;
const check = (name, ok, details = '') => {
	count += 1;
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `\n${details}`}`);
	if (!ok) bad += 1;
};
const commit = (line, message = 'work') => {
	appendFileSync(join(project, 'src', 'a.ts'), `${line}\n`);
	git(['add', 'src']);
	git(['commit', '-q', '--no-verify', '-m', message]);
};
const branch = (name) => git(['checkout', '-q', '-b', name, 'origin/main']);
const ranSuite = (result) => result.err.includes('STUB SUITE') || result.err.includes('the full suite failed');

try {
	for (const dir of [project, harness]) {
		mkdirSync(dir, { recursive: true });
		git(['init', '-q', '-b', 'main'], dir);
	}
	for (const dir of [remote, backup]) git(['init', '-q', '--bare', '-b', 'main', dir], root);
	mkdirSync(join(project, 'src'));
	writeFileSync(join(project, 'src', 'a.ts'), '// old openspec/ trace, already published\n');
	git(['add', '-A']);
	git(['commit', '-q', '-m', 'init']);
	git(['remote', 'add', 'origin', remote]);
	git(['push', '-q', 'origin', 'main']);

	const install = (command) => execFileSync(process.execPath, [join(TEMPLATE, 'scripts', 'install.mjs'), command, '--project', project, '--harness', harness, '--stack', 'frontend-vite-fsd'], { env, encoding: 'utf8' });
	install('prepare');
	git(['commit', '-q', '-m', 'feat: harness init'], harness);
	git(['remote', 'add', 'origin', backup], harness);
	install('link');
	check('link writes the alias', git(['config', '--get', 'alias.pushf']) === '-c harness.fast=true push');
	// The suite is always red: a push that passes did not run it.
	writeFileSync(join(project, 'harness', 'bin', 'check.mjs'), "console.error('STUB SUITE');\nprocess.exit(1);\n");

	branch('clean');
	commit('export const openSpecialOffer = () => 1;');
	let result = push(['push', 'origin', 'clean']);
	check('a clean branch is pushed, old published traces do not matter', result.ok, result.err);
	check('the harness is backed up', git(['rev-parse', 'main'], backup) === git(['rev-parse', 'main'], harness));

	branch('line');
	commit('// see harness/INVARIANTS.md');
	result = push(['push', 'origin', 'line']);
	check('a trace in a line is refused, the place is named', !result.ok && result.err.includes('src/a.ts:2'), result.err);
	git(['revert', '--no-edit', 'HEAD', '-n']);
	git(['commit', '-q', '--no-verify', '-m', 'remove it']);
	result = push(['push', 'origin', 'line']);
	check('a trace removed by a later commit is still refused', !result.ok, result.err);
	result = push(['pushf', 'origin', 'line']);
	check('the fast push does not let a trace through', !result.ok && result.err.includes('harness traces'), result.err);

	branch('message');
	commit('// ok', 'fix: per the openspec plan');
	result = push(['push', 'origin', 'message']);
	check('a trace in a message is refused', !result.ok && result.err.includes('message'), result.err);

	branch('file');
	git(['add', '-f', 'AGENTS.md']);
	git(['commit', '-q', '--no-verify', '-m', 'work']);
	result = push(['push', 'origin', 'file']);
	check('a harness file is refused', !result.ok && result.err.includes('file AGENTS.md'), result.err);
	result = push(['push', '--no-verify', 'origin', 'file:refs/heads/skipped']);
	check('--no-verify skips everything', result.ok, result.err);

	git(['checkout', '-q', 'main']);
	commit('// ok');
	result = push(['push', 'origin', 'main']);
	check('a push to main runs the full suite', !result.ok && ranSuite(result), result.err);
	git(['config', 'harness.fast', 'true']);
	result = push(['push', 'origin', 'main']);
	check('harness.fast left in the config does not switch the suite off', !result.ok && ranSuite(result), result.err);
	git(['config', '--unset', 'harness.fast']);
	result = push(['pushf', 'origin', 'main'], { HARNESS_AGENT: '1' });
	check('the agent has no fast push', !result.ok && result.err.includes('the agent does not push'), result.err);
	result = push(['pushf', 'origin', 'main']);
	check('the fast push to main skips the suite and says so', result.ok && !ranSuite(result) && result.err.includes('NOT run'), result.err);
	result = push(['push', 'origin', '--delete', 'clean']);
	check('deleting a remote branch passes', result.ok, result.err);
} finally {
	rmSync(root, { recursive: true, force: true });
}
console.log(`cases ${count}, mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
