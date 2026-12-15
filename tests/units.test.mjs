// Subprojects in one repo: check.mjs and test.mjs per folder, knowledge by the subproject's stack.
// A temporary repo with two commands subprojects (the commands are node), does not touch your own projects. node tests/units.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchRecords } from '../core/harness/hooks/knowledge.mjs';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'units-test-'));
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
for (const key of Object.keys(env)) if (/^(GIT_(DIR|WORK_TREE|INDEX_FILE)|CLAUDECODE|HARNESS_AGENT)$/.test(key)) delete env[key];
const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' });
const node = (script, ...args) => spawnSync(process.execPath, [join(root, 'harness', 'bin', script), ...args], { cwd: root, env, encoding: 'utf8' });
const put = (file, text = '') => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};

let bad = 0;
const check = (name, ok, extra = '') => {
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `\n${extra}`}`);
	if (!ok) bad += 1;
};

// A check command: all arguments are .py and relative to the subproject folder (without the folder prefix).
const relativePy = `process.exit(process.argv.slice(1).length && process.argv.slice(1).every((f) => f.endsWith('.py') && !f.startsWith('api/')) ? 0 : 1)`;
const exe = process.execPath;
const units = {
	units: [
		{
			name: 'api',
			dir: 'api',
			stack: 'backend-python',
			kind: 'commands',
			codePattern: '^(src|tests)/.*\\.py$',
			fast: [
				{ name: 'always', cmd: [exe, '-e', 'process.exit(0)'] },
				{ name: 'files', cmd: [exe, '-e', relativePy], files: true }
			],
			tests: {
				cmd: [exe, '-e', `const ok = process.argv[1] === 'tests/domain/test_x.py'; console.log(ok ? '1 passed' : '1 failed'); process.exit(ok ? 0 : 1)`],
				near: 'mirror',
				sourceRoot: 'src/app',
				testRoot: 'tests',
				testPattern: '^tests/(.*/)?test_[^/]*\\.py$'
			}
		},
		{ name: 'jobs', dir: 'jobs', stack: 'backend-python', kind: 'commands', codePattern: '\\.py$', fast: [{ name: 'red', cmd: [exe, '-e', 'process.exit(1)'] }] }
	]
};

try {
	git('init', '-q', '-b', 'main');
	cpSync(join(TEMPLATE, 'core', 'harness'), join(root, 'harness'), { recursive: true });
	put('harness/check.json', JSON.stringify(units));
	put('README.md', '# x\n');
	put('api/tests/domain/test_x.py', 'def test_x(): pass\n');
	put('.gitignore', 'harness/\n');
	git('add', '-A');
	git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init');

	put('api/src/app/domain/x.py', 'X = 1\n');
	const fast = node('check.mjs');
	const out = `${fast.stdout}${fast.stderr}`;
	check('fast check: the touched subproject is green', fast.status === 0, out);
	check('a command with files gets paths relative to the subproject folder', out.includes('ok  api: files'), out);
	check('an untouched subproject is not checked', !out.includes('jobs:'), out);

	const tests = node('test.mjs');
	check('test.mjs: a test by mirroring tests/ from the subproject folder', tests.status === 0 && tests.stdout.includes('passed 1'), `${tests.stdout}${tests.stderr}`);

	put('jobs/run.py', 'print(1)\n');
	const red = node('check.mjs');
	check('the red command of the second subproject fails the suite', red.status === 1 && red.stdout.includes('ERROR  jobs: red'), `${red.stdout}${red.stderr}`);
} finally {
	rmSync(root, { recursive: true, force: true });
}

// Knowledge: a catalog record goes by the subproject's stack with a path from its folder; a project record with a path from the root.
const two = [
	{ dir: 'frontend', stack: 'frontend-next-fsd' },
	{ dir: 'backend', stack: 'backend-python' }
];
const records = [
	{ id: 'catalog:ui', own: false, scope: ['stack:frontend-next-fsd'], paths: ['src/**/ui/**'] },
	{ id: 'catalog:core', own: false, scope: ['core'], paths: ['src/**'] },
	{ id: 'project:api', own: true, scope: ['project'], paths: ['backend/src/**'] }
];
const ids = (path) => matchRecords(records, path, two).map((record) => record.id).sort().join(',');
check('stack catalog: onto a file of its own subproject', ids('frontend/src/features/a/ui/b.tsx') === 'catalog:core,catalog:ui', ids('frontend/src/features/a/ui/b.tsx'));
check('catalog of a foreign stack: no', ids('backend/src/features/a/ui/b.py') === 'catalog:core,project:api', ids('backend/src/features/a/ui/b.py'));
check('outside subprojects the catalog is not injected', ids('README.md') === '', ids('README.md'));
check('old call without subprojects: as before', matchRecords(records, 'src/x/ui/a.tsx').length === 2);

console.log(`mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
