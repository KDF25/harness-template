// check.mjs: a red test.mjs receipt fails the fast check, warnings about the changed files are printed.
// A temporary repo with stub tools in node_modules and a stub steiger, does not touch your own projects. node tests/check.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'check-test-')));
const root = join(base, 'project');
const home = join(base, 'home');
const tools = join(base, 'template');
mkdirSync(root);
mkdirSync(home);
// A home of its own: the flag folder (~/.harness-state) of the real one stays untouched.
const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
for (const key of Object.keys(env)) if (/^(GIT_(DIR|WORK_TREE|INDEX_FILE)|CLAUDECODE|HARNESS_AGENT)$/.test(key)) delete env[key];
const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' });
const run = (script, args = [], extra = {}) => {
	const result = spawnSync(process.execPath, [join(root, 'harness', 'bin', script), ...args], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8' });
	return { status: result.status, out: `${result.stdout}${result.stderr}` };
};
const write = (file, text) => {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, text);
};
const put = (file, text) => write(join(root, file), text);

let bad = 0;
const check = (name, ok, extra = '') => {
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `\n${extra}`}`);
	if (!ok) bad += 1;
};

const AGENT = { HARNESS_AGENT: '1' };
const FILE = 'src/entities/order/ui/order.ts';

try {
	git('init', '-q', '-b', 'main');
	git('config', 'harness.template', tools);
	cpSync(join(TEMPLATE, 'core', 'harness'), join(root, 'harness'), { recursive: true });
	put('.gitignore', 'harness/\nnode_modules/\n');
	put('package.json', JSON.stringify({ devDependencies: { 'eslint-plugin-boundaries': '1' } }));
	put('harness/check.json', JSON.stringify({ typecheck: ['tsc.js'], formatPattern: '^src/.*\\.ts$', steiger: 'src', tests: { bin: 'vitest.js', workers: 1, batches: 1, retryLimit: 10, retryTimeout: 1000, limitSeconds: 60 } }));
	put('harness/lint/keep.txt', '');
	put('node_modules/package.json', '{"type":"commonjs"}');
	put('node_modules/tsc.js', '');
	put('node_modules/prettier/bin/prettier.cjs', '');
	put('node_modules/eslint/bin/eslint.js', `
		const { resolve } = require('node:path');
		for (const file of ['${FILE}', 'src/entities/old/ui/old.ts']) console.log(resolve(file) + '\\n  3:5  warning  Raw button  harness/no-raw-button\\n');
		console.log('✖ 2 problems (0 errors, 2 warnings)');`);
	// The stub test run is red while the code says BROKEN.
	put('node_modules/vitest.js', `
		const fs = require('node:fs');
		const { resolve } = require('node:path');
		const report = process.argv.find((arg) => arg.startsWith('--outputFile.json=')).split('=')[1];
		const red = fs.readFileSync('${FILE}', 'utf8').includes('BROKEN') || fs.existsSync('node_modules/flaky');
		fs.writeFileSync(report, JSON.stringify({ numPassedTests: red ? 0 : 1, numFailedTests: red ? 1 : 0, testResults: [{ name: resolve('src/entities/order/ui/order.test.ts'), status: red ? 'failed' : 'passed' }] }));
		process.exit(red ? 1 : 0);`);
	const steiger = (severity) => write(join(tools, 'tools', 'node_modules', 'steiger', 'dist', 'cli.mjs'), `
		import { resolve } from 'node:path';
		const item = (path) => ({ message: 'No references.', ruleName: 'fsd/insignificant-slice', severity: '${severity}', location: { path: resolve('../../src', path) } });
		console.log(JSON.stringify([item('entities/order'), item('entities/old')], null, 2));
		process.exitCode = ${severity === 'error' ? 1 : 0};`);
	steiger('warn');
	put('src/entities/order/ui/order.test.ts', 'test\n');
	put('src/entities/old/ui/old.ts', 'old\n');
	git('add', '-A');
	git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init');

	put(FILE, 'one\n');
	let result = run('check.mjs');
	check('tests did not run: named, the check is green', result.status === 0 && result.out.includes('not run, or changed since the run'), result.out);
	check('an ESLint warning in a changed file is printed', result.out.includes(`warn ${FILE}:3:5 Raw button harness/no-raw-button`), result.out);
	check('a steiger warning about the changed slice is printed', result.out.includes('warn src/entities/order: No references. fsd/insignificant-slice'), result.out);
	check('warnings about other files are only counted', !result.out.includes('src/entities/old') && result.out.includes('Found 0 errors, 2 warnings'), result.out);

	put(FILE, 'BROKEN\n');
	check('test.mjs is red', run('test.mjs').status === 1);
	result = run('check.mjs');
	check('red tests fail the fast check', result.status === 1 && result.out.includes('the last test run is red'), result.out);
	check('--status names red tests', run('check.mjs', ['--status']).out.startsWith('tests are red'));

	put(FILE, 'fixed\n');
	result = run('check.mjs');
	check('an edit after red tests does not clear them', result.status === 1 && result.out.includes('the last test run is red'), result.out);
	check('test.mjs is green after the fix', run('test.mjs').status === 0);
	result = run('check.mjs');
	check('green tests: the check is green', result.status === 0, result.out);
	check('--status is green', run('check.mjs', ['--status']).out.startsWith('green'));

	// The agent: static steps are green once per code state, the tests go red after that.
	put(FILE, 'agent\n');
	check('agent: green before the tests', run('check.mjs', [], AGENT).status === 0);
	put('node_modules/flaky', '');
	check('agent: tests are red on the same code', run('test.mjs', [], AGENT).status === 1);
	result = run('check.mjs', [], AGENT);
	check('agent: a remembered green check does not hide red tests', result.status === 1 && result.out.includes('already green') && result.out.includes('the last test run is red'), result.out);
	rmSync(join(root, 'node_modules', 'flaky'));
	check('agent: tests are green on the retry', run('test.mjs', [], AGENT).status === 0);
	check('agent: the check is green again on the same code', run('check.mjs', [], AGENT).status === 0);

	check('the full suite is green', run('check.mjs', ['--full']).status === 0);
	check('the full suite is not repeated on the same code', run('check.mjs', ['--full']).out.includes('no repeat needed'));
	put('node_modules/flaky', '');
	run('test.mjs', [FILE]);
	result = run('check.mjs', ['--full']);
	check('a full suite with red tests is red', result.status === 1, result.out);
	rmSync(join(root, 'node_modules', 'flaky'));

	// A red full suite after a green test.mjs: the stub names order.test.ts, a file that is not among the changes.
	run('test.mjs');
	put('node_modules/flaky', '');
	put(FILE, 'far\n');
	run('check.mjs', ['--full']);
	rmSync(join(root, 'node_modules', 'flaky'));
	run('test.mjs', [FILE.replace('.ts', '.test.ts')]);
	check('a green run of the failed test clears a red full suite', run('check.mjs').status === 0);
	put('node_modules/flaky', '');
	run('check.mjs', ['--full']);
	result = run('check.mjs');
	check('a red full suite fails the fast check', result.status === 1 && result.out.includes('red in the full suite: src/entities/order/ui/order.test.ts'), result.out);
	check('a red full suite: --status is red', run('check.mjs', ['--status']).out.startsWith('tests are red'));
	put(FILE, 'far 2\n');
	check('an edit does not clear a red full suite', run('check.mjs').status === 1);
	rmSync(join(root, 'node_modules', 'flaky'));
	result = run('test.mjs');
	check('test.mjs with no arguments reruns the failed test', result.status === 0 && result.out.includes('passed 1'), result.out);
	check('after that the fast check is green', run('check.mjs').status === 0);
	put('node_modules/flaky', '');
	run('check.mjs', ['--full']);
	rmSync(join(root, 'node_modules', 'flaky'));
	run('check.mjs', ['--full']);
	check('a green full suite clears a red one', run('check.mjs').status === 0);

	steiger('error');
	result = run('check.mjs');
	check('a steiger error fails the check and is printed', result.status === 1 && result.out.includes('Error: src/entities/order: No references.'), result.out);
} finally {
	rmSync(base, { recursive: true, force: true });
}

console.log(`mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
