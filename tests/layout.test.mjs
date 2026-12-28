// layout.mjs and verify.mjs: which targets are checked, new and known breaks, "not checked" is red, the attempts limit, the owner's
// commands, one command for the whole end of a task (P-156, P-157). A temporary repo with stub tools: no browser, no project of yours.
// node tests/layout.test.mjs
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'layout-test-')));
const [root, home, template, bin] = ['project', 'home', 'template', 'bin'].map((name) => join(base, name));
for (const dir of [root, home, bin]) mkdirSync(dir);
const env = { ...process.env, HOME: home, USERPROFILE: home, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path');
env[pathKey] = `${bin}${delimiter}${env[pathKey]}`;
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
const freePort = () =>
	new Promise((done) => {
		const server = createServer().listen(0, '127.0.0.1', () => {
			const { port } = server.address();
			server.close(() => done(port));
		});
	});

let count = 0;
let bad = 0;
const check = (name, ok, extra = '') => {
	count += 1;
	if (ok) return;
	bad += 1;
	console.log(`BAD ${name}\n${extra}`);
};
const AGENT = { HARNESS_AGENT: '1' };
const PAGE = 'src/pages/users/ui/users-page.tsx';
const SHARED = 'src/shared/ui/card.tsx';
const ORDERS = 'src/pages/orders/ui/orders-page.tsx';
const PUBLIC = 'src/app/(shop)/[id]/page.tsx';
const EDIT = 'src/features/edit/ui/edit.tsx';
const ALONE = 'src/features/alone/ui/alone.tsx';
const scans = () => (existsSync(join(base, 'scans')) ? readFileSync(join(base, 'scans'), 'utf8').trim().split('\n') : []);
const forget = () => rmSync(join(base, 'scans'), { force: true });
const stop = () => run('../hooks/stop.mjs', [], { CLAUDE_PROJECT_DIR: root });

try {
	const port = await freePort();
	git('init', '-q', '-b', 'main');
	git('config', 'harness.template', template);
	cpSync(join(TEMPLATE, 'core', 'harness'), join(root, 'harness'), { recursive: true });
	put('.gitignore', 'harness/\nnode_modules/\nserver.mjs\n');
	put('package.json', '{}');
	put('harness/check.json', JSON.stringify({ typecheck: ['tsc.js'], formatPattern: '^src/.*\\.tsx$', tests: { bin: 'vitest.js', workers: 1, batches: 1, retryLimit: 10, retryTimeout: 1000, limitSeconds: 60 } }));
	put('harness/lint/keep.txt', '');
	put('node_modules/package.json', '{"type":"commonjs"}');
	put('node_modules/tsc.js', "if (require('node:fs').existsSync('node_modules/type-error')) { console.log('src/a.ts(1,1): error TS1: broken'); process.exit(1); }");
	put('node_modules/prettier/bin/prettier.cjs', "const fs = require('node:fs'); if (fs.existsSync('node_modules/format-error')) process.exit(2); if (process.argv.includes('--write')) for (const file of process.argv.filter((arg) => arg.endsWith('.tsx'))) fs.appendFileSync(file, '// formatted\\n');");
	put('node_modules/eslint/bin/eslint.js', '');
	put('node_modules/vitest.js', `
		const fs = require('node:fs');
		const report = process.argv.find((arg) => arg.startsWith('--outputFile.json=')).split('=')[1];
		const red = fs.existsSync('node_modules/red-tests');
		fs.writeFileSync(report, JSON.stringify({ numPassedTests: red ? 0 : 1, numFailedTests: red ? 1 : 0, testResults: [{ name: require('node:path').resolve('src/pages/users/ui/users-page.test.tsx'), status: red ? 'failed' : 'passed' }] }));
		process.exit(red ? 1 : 0);`);
	// The project's dev server: answers until it is killed.
	put('server.mjs', `import { createServer } from 'node:http'; if (!process.env.MOCKS) process.exit(1); createServer((_, answer) => answer.end('page')).listen(${port}, '127.0.0.1');`);

	const modules = join(template, 'tools', 'node_modules');
	write(join(template, 'tools', 'stretchproof-ready.mjs'), '');
	write(join(modules, 'playwright', 'index.mjs'), `
		import { writeFileSync } from 'node:fs';
		let signed = [];
		const field = { first: () => field, fill: async (value) => signed.push(value), click: async () => signed.push('click') };
		const page = { goto: async () => {}, locator: () => field, waitForURL: async () => {}, evaluate: async (_, items) => signed.push(...Object.entries(items).flat()) };
		const context = { newPage: async () => page, storageState: async ({ path }) => writeFileSync(path, signed.join('+')), close: async () => {} };
		export const chromium = { launch: async () => ({ newContext: async () => context, close: async () => {} }) };`);
	// The stub tool logs its routes, clicks and login, and gives the breaks from the file "breaks"; a route named in "fails" does not open.
	write(join(modules, 'stretchproof', 'package.json'), '{"type":"module"}');
	write(join(modules, 'stretchproof', 'dist', 'cli.js'), `
		import { appendFileSync, existsSync, readFileSync } from 'node:fs';
		const base = ${JSON.stringify(base)};
		const value = (flag) => process.argv[process.argv.indexOf(flag) + 1];
		const routes = value('--routes').split(',');
		appendFileSync(base + '/how', JSON.stringify({ exec: process.execArgv, args: process.argv.slice(2), ready: process.env.LAYOUT_READY }) + '\\n');
		appendFileSync(base + '/scans', routes.join('+') + ' ' + process.env.LAYOUT_OPEN + (process.argv.includes('--storage-state') && readFileSync(value('--storage-state'), 'utf8') === 'a+click+tour+1' ? ' login' : '') + '\\n');
		const read = (name) => (existsSync(base + '/' + name) ? JSON.parse(readFileSync(base + '/' + name, 'utf8')) : []);
		const fails = read('fails');
		const blind = read('blind');
		if (existsSync(base + '/hang')) await new Promise((done) => setTimeout(done, 6000));
		console.log(JSON.stringify({ routes: routes.filter((route) => !read('drops').includes(route)).map((route) => (fails.includes(route) ? { route, error: 'Timeout' } : blind.length ? { route, unreliableWidths: blind } : { route })), issues: read('breaks').filter(({ route }) => routes.includes(route)) }));`);
	// The stub CodeGraph: every page depends on the shared card, nothing on other files. "off" breaks it.
	write(join(bin, 'codegraph.mjs'), `
		import { existsSync, readFileSync } from 'node:fs';
		if (existsSync(${JSON.stringify(join(base, 'off'))})) process.exit(1);
		if (process.argv[2] === 'sync' && existsSync(${JSON.stringify(join(base, 'off-sync'))})) process.exit(1);
		if (process.argv[2] === 'affected') {
			// Brackets are pattern syntax in the filter, as in the real tool.
			const filter = process.argv[process.argv.indexOf('-f') + 1];
			const entry = /[()[\\]]/.test(filter) ? '' : ${JSON.stringify([PAGE, ORDERS, PUBLIC, EDIT])}.find((path) => path.length === filter.length && [...filter].every((char, i) => char === '?' || char === path[i]));
			if (entry && readFileSync(0, 'utf8').split('\\n').includes('${SHARED}')) console.log(entry);
		}`);
	write(join(bin, 'codegraph.cmd'), `@node "%~dp0codegraph.mjs" %*\r\n`);
	write(join(bin, 'codegraph'), `#!/bin/sh\nexec node "$(dirname "$0")/codegraph.mjs" "$@"\n`);
	chmodSync(join(bin, 'codegraph'), 0o755);

	const breaks = (...list) => write(join(base, 'breaks'), JSON.stringify(list));
	const issue = (fingerprint, route, more = {}) => ({ fingerprint, groupKey: 'g', route, rule: 'page-overflow', severity: 'error', message: 'extends 76px', hints: ['grid item'], widths: [320, 440], source: [{ component: 'Form < Page < App' }, { file: 'src/form.tsx', line: 82 }], ...more });
	const layout = (more = {}) =>
		put('harness/layout.json', JSON.stringify({
			url: `http://127.0.0.1:${port}`,
			server: { cmd: ['server.mjs'], env: { MOCKS: '1' } },
			logins: { admin: { path: '/login', fill: { email: 'a' }, submit: 'button', storage: { tour: '1' } } },
			targets: [
				{ name: 'users', path: '/users', entry: PAGE, login: 'admin' },
				{ name: 'orders', path: '/orders', entry: ORDERS, login: 'admin' },
				{ name: 'public', path: '/public', entry: PUBLIC },
				{ name: 'dialog', path: '/users', entry: EDIT, login: 'admin', open: ['#menu', '#edit'] }
			],
			...more
		}));

	for (const file of [PAGE, SHARED, ORDERS, PUBLIC, EDIT, ALONE, 'src/app/styles.css', 'src/shared/tokens/colors.ts', 'src/pages/users/ui/users-page.test.tsx']) put(file, 'one\n');
	put('src/lib.ts', 'one\n');
	git('add', '-A');
	git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init');
	const reset = () => {
		git('checkout', '-q', '--', '.');
		stop();
		forget();
	};

	put(PAGE, 'two\n');
	let result = run('layout.mjs');
	check('no settings: the step does not exist', result.status === 0 && result.out.includes('no harness/layout.json') && !scans().length, result.out);
	layout();
	reset();
	put('src/lib.ts', 'two\n');
	put('src/pages/users/ui/users-page.test.tsx', 'two\n');
	result = run('layout.mjs');
	check('no interface in the changes: nothing runs', result.status === 0 && result.out.includes('no interface files') && !scans().length, result.out);

	reset();
	put(PAGE, 'two\n');
	breaks(issue('small', '/users', { rule: 'small-text', severity: 'warn' }), issue('note', '/users', { severity: 'info' }));
	const began = Date.now();
	result = run('layout.mjs', [], AGENT);
	check('nothing holds the command after the work', Date.now() - began < 9000, `${Date.now() - began} ms`);
	check('only the changed page, signed in; notes and size rules are not breaks', result.status === 0 && /^ok {2}layout \(\d+ s\): users$/m.test(result.out) && scans().join() === '/users [] login', `${result.out}${scans()}`);
	result = run('layout.mjs', [], AGENT);
	check('the agent does not repeat a green run', result.status === 0 && result.out.includes('already green') && scans().length === 1, result.out);

	reset();
	put(SHARED, 'two\n');
	run('layout.mjs');
	check('a shared component: all its pages, the dialog by itself with its clicks', scans().toSorted().join('|') === '/public []|/users ["#menu","#edit"] login|/users+/orders [] login', scans().join('|'));
	breaks(issue('cover', '/users', { rule: 'fixed-coverage' }));
	result = run('layout.mjs');
	const how = readFileSync(join(base, 'how'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
	check('the tool gets the preload, the ready mark and no outside requests', how.every(({ exec, args, ready }) => exec.join().includes('stretchproof-ready.mjs') && ready === 'main :is(h1, h2)' && args.includes('--local-only')));
	check('only a dialog is measured without the page under it', how.at(-1).args.includes('--ignore') && !how.at(-2).args.includes('--ignore'));
	check('an open dialog may cover the screen, a page may not', result.out.includes('1 new') && result.out.includes('users (/users)') && !result.out.includes('dialog (/users)'), result.out);
	breaks();
	forget();
	reset();
	put(ALONE, 'two\n');
	result = run('layout.mjs');
	check('a changed file no target covers is red', result.status === 1 && result.out.includes('not checked: no target') && !scans().length, result.out);
	put(PAGE, 'two\n');
	result = run('layout.mjs');
	check('one covered file does not hide an uncovered one', result.status === 1 && result.out.includes(`shows ${ALONE}`) && !scans().length, result.out);
	reset();
	put(SHARED, 'two\n');
	for (const name of ['off', 'off-sync']) {
		write(join(base, name), '');
		result = run('layout.mjs');
		check(`CodeGraph fails (${name}): red`, result.status === 1 && result.out.includes('CodeGraph did not answer') && !scans().length, result.out);
		rmSync(join(base, name));
	}
	reset();
	put('src/features/alone/ui/alone.module.css', 'two\n');
	result = run('layout.mjs');
	check('a CSS module without its component next to it: every target', scans().length === 3, result.out);
	put(ALONE, "import './alone.module.css';\n");
	git('add', ALONE);
	git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'module');
	put('src/features/alone/ui/alone.module.css', 'three\n');
	forget();
	result = run('layout.mjs');
	check('a CSS module of a component no page shows is red', result.status === 1 && result.out.includes(`shows ${ALONE}`) && !scans().length, result.out);
	rmSync(join(root, 'src/features/alone/ui/alone.module.css'));
	put('src/tests/render.tsx', 'one\n');
	check('a test helper is not interface', run('layout.mjs').out.includes('no interface files'));
	rmSync(join(root, 'src/tests'), { recursive: true });
	reset();
	const many = Array.from({ length: 12 }, (_, i) => ({ name: `p${i}`, path: `/p${i}`, entry: PAGE }));
	layout({ targets: [...many, { name: 'orders', path: '/orders', entry: ORDERS }] });
	put('src/app/styles.css', 'two\n');
	put(ORDERS, 'two\n');
	result = run('layout.mjs', [], AGENT);
	check('many pages: the agent checks ten, the changed page among them, and says so', result.status === 0 && result.out.includes('10 of 13 affected targets checked') && scans().join().split(/[+ ]/).filter((path) => path.startsWith('/')).length === 10 && scans().join().includes('/orders'), result.out + scans());
	stop();
	breaks(issue('one', '/orders'));
	check('a break in a part of the pages is red', run('layout.mjs', [], AGENT).status === 1);
	breaks();
	forget();
	result = run('layout.mjs');
	check('the owner checks all of them', !result.out.includes('affected targets checked') && scans().join().split('+').length === 13, result.out + scans());
	layout();
	for (const [file, more] of [['src/app/styles.css', {}], ['src/shared/tokens/colors.ts', { shared: ['src/shared/tokens/'] }]]) {
		reset();
		layout(more);
		put(file, 'two\n');
		result = run('layout.mjs');
		check(`${file}: every target`, result.status === 0 && scans().length === 3, result.out);
	}
	layout();

	reset();
	put(PAGE, 'two\n');
	write(join(base, 'fails'), '["/users"]');
	breaks();
	result = run('layout.mjs');
	check('a page that did not open is red, not clean', result.status === 1 && result.out.includes('not checked: /users: Timeout'), result.out);
	for (const text of ['three\n', 'four\n', 'five\n']) {
		put(PAGE, text);
		result = run('layout.mjs', [], AGENT);
	}
	check('"not checked" does not spend the attempts', result.out.includes('/users: Timeout') && !result.out.includes('two attempts'), result.out);
	put(PAGE, 'two\n');
	put(ORDERS, 'two\n');
	breaks(issue('other', '/orders'));
	result = run('layout.mjs');
	check('the breaks of the other pages are still shown', result.status === 1 && result.out.includes('/users: Timeout') && result.out.includes('orders (/orders)'), result.out);
	check('no baseline from a part of the pages', run('layout.mjs', ['--baseline']).status === 1 && !existsSync(join(root, 'harness/layout.suppressions.json')));
	put(ORDERS, 'one\n');
	breaks();
	rmSync(join(base, 'fails'));
	write(join(base, 'drops'), '["/users"]');
	result = run('layout.mjs');
	check('a page missing in the result is red', result.status === 1 && result.out.includes('missing in the result'), result.out);
	rmSync(join(base, 'drops'));
	write(join(base, 'blind'), '[320, 336]');
	result = run('layout.mjs');
	check('widths that were not measured are red', result.status === 1 && result.out.includes('2 widths could not be measured'), result.out);
	breaks(issue('wide', '/users', { widths: [320, 336] }));
	check('where a break was found, the break is shown', run('layout.mjs').out.includes('1 new'));
	breaks();
	rmSync(join(base, 'blind'));
	put('stretchproof.config.json', '{}');
	check("the tool's own settings file is refused", run('layout.mjs').out.includes('can switch its rules off'));
	rmSync(join(root, 'stretchproof.config.json'));
	layout({ dir: 'nowhere' });
	check('a wrong folder is "not checked"', run('layout.mjs').out.includes('no folder nowhere'));
	layout({ targets: [{ name: 'users', path: '/users', entry: PAGE }, { name: 'old', path: '/old', entry: 'src/old.tsx' }] });
	result = run('layout.mjs');
	check('a target of another branch is skipped and named', result.status === 0 && result.out.includes('skipped: old (src/old.tsx)'), result.out);
	git('mv', PAGE, 'src/pages/users/ui/members-page.tsx');
	result = run('layout.mjs');
	check('a renamed page is not lost', result.status === 1 && result.out.includes('members-page.tsx'), result.out);
	git('mv', 'src/pages/users/ui/members-page.tsx', PAGE);
	layout();
	// Killed in the middle: the server must not stay.
	write(join(base, 'hang'), '');
	forget();
	const killed = spawn(process.execPath, [join(root, 'harness', 'bin', 'layout.mjs')], { cwd: root, env, stdio: 'ignore' });
	for (let i = 0; i < 200 && !scans().length; i += 1) await new Promise((done) => setTimeout(done, 100));
	killed.kill('SIGKILL');
	await new Promise((done) => setTimeout(done, 2500));
	rmSync(join(base, 'hang'));
	check('layout.mjs was killed: its server is stopped', scans().length === 1 && (await fetch(`http://127.0.0.1:${port}`).then(() => false, () => true)));
	const other = spawn(process.execPath, [join(root, 'server.mjs')], { stdio: 'ignore', env: { ...env, MOCKS: '1' } });
	await new Promise((done) => setTimeout(done, 1000));
	result = run('layout.mjs');
	check('somebody else answers on the port: red, their server is left alone', result.status === 1 && result.out.includes('already taken') && other.exitCode === null, result.out);
	other.kill();
	await new Promise((done) => other.on('close', done));
	layout({ server: { cmd: ['missing.mjs'] } });
	result = run('layout.mjs');
	check('a project that did not start is red', result.status === 1 && result.out.includes('the project did not start'), result.out);
	layout({ targets: [{ name: 'x', path: '/', entry: 'a"; rm' }] });
	check('an entry that is not a path is refused', run('layout.mjs').out.includes('entry is not a file path'));
	layout();

	reset();
	put(PAGE, 'two\n');
	breaks(issue('aaa1', '/users'), issue('aaa2', '/users', { widths: [500] }), issue('bbb', '/users', { rule: 'text-overlap', source: [] }));
	result = run('layout.mjs', [], AGENT);
	check('a break: widths, rule, place; the same ones are one entry', result.status === 1 && result.out.includes('3 new') && result.out.includes('users (/users), 320–500 px: page-overflow ×2, extends 76px') && result.out.includes('Form in Page; src/form.tsx:82; grid item; id aaa1'), result.out);
	for (const flag of [['--all'], ['--baseline'], ['--accept', 'aaa1', 'why']]) check(`the agent may not ${flag[0]}`, run('layout.mjs', flag, AGENT).status === 1 && !existsSync(join(root, 'harness/layout.suppressions.json')));
	check('an accepted break needs a reason', run('layout.mjs', ['--accept', 'bbb']).status === 1);
	check('the owner accepts one', run('layout.mjs', ['--accept', 'bbb', 'as designed']).status === 0);
	put(PAGE, 'three\n');
	result = run('layout.mjs', [], AGENT);
	check('a known break is only counted', result.out.includes('2 new, 1 known') && !result.out.includes('text-overlap'), result.out);
	check('no stop after the first attempt', !result.out.includes('two attempts'), result.out);
	put(PAGE, 'four\n');
	result = run('layout.mjs', [], AGENT);
	check('two attempts did not help: stop', result.status === 1 && result.out.includes('two attempts did not help'), result.out);
	forget();
	put(PAGE, 'five\n');
	result = run('layout.mjs', [], AGENT);
	check('no further runs until the owner answers', result.status === 1 && !scans().length, result.out);
	stop();
	check('the owner accepts everything there is', run('layout.mjs', ['--baseline']).status === 0 && scans().length === 3);
	result = run('layout.mjs', [], AGENT);
	check('after the baseline it is green', result.status === 0 && result.out.includes('3 known'), result.out);
	check('the reason of an earlier record stays in the file', ['baseline', 'as designed'].every((why) => readFileSync(join(root, 'harness/layout.suppressions.json'), 'utf8').includes(why)));

	rmSync(join(root, 'harness/layout.suppressions.json'));
	reset();
	put(PAGE, 'two\n');
	breaks(issue('aaa1', '/users'), issue('aaa2', '/users', { widths: [500] }));
	run('layout.mjs');
	run('layout.mjs', ['--accept', 'aaa1', 'as designed']);
	check('one id accepts its whole entry', run('layout.mjs').status === 0);
	breaks(issue('aaa1', '/users', { widths: [320, 1900] }));
	check('a known break that spread to other widths is new', run('layout.mjs').status === 1);
	rmSync(join(root, 'harness/layout.suppressions.json'));
	breaks(issue('place1', '/users', { text: 'Name Orders' }));
	run('layout.mjs');
	run('layout.mjs', ['--accept', 'place1', 'as designed']);
	breaks(issue('place2', '/users', { text: 'Name Orders' }));
	check('a known break in a new place of the DOM is known by its text', run('layout.mjs').status === 0);
	breaks(issue('place2', '/users', { text: 'Another' }));
	check('another text is another break', run('layout.mjs').status === 1);
	breaks(issue('aaa1', '/users'));
	run('layout.mjs');
	run('layout.mjs', ['--accept', 'aaa1', 'as designed']);
	check('accepting one keeps the others', readFileSync(join(root, 'harness/layout.suppressions.json'), 'utf8').includes('place1'));
	put(PAGE, 'one\n');
	put(ORDERS, 'two\n');
	breaks(issue('aaa1', '/orders'));
	check('a break accepted on one page is new on another', run('layout.mjs').status === 1);
	breaks();
	reset();
	put(PAGE, 'two\n');
	run('layout.mjs', [], AGENT);
	breaks(issue('zzz', '/users'));
	for (const text of ['three\n', 'four\n']) {
		put(PAGE, text);
		run('layout.mjs', [], AGENT);
	}
	breaks();
	put(PAGE, 'five\n');
	run('layout.mjs', [], AGENT);
	breaks(issue('zzz', '/users'));
	put(PAGE, 'six\n');
	check('a green run gives the attempts back', !run('layout.mjs', [], AGENT).out.includes('two attempts'));
	breaks();
	put(PAGE, 'seven\n');
	run('layout.mjs', [], AGENT);
	forget();
	put('harness/layout.json', readFileSync(join(root, 'harness/layout.json'), 'utf8').replace('"public"', '"public page"'));
	result = run('layout.mjs', [], AGENT);
	check('new settings on the same code are checked again', !result.out.includes('already green') && scans().length === 1, result.out + scans().join('|'));

	reset();
	put(PAGE, 'two\n');
	put(SHARED, 'mine\n');
	result = run('verify.mjs', [PAGE], AGENT);
	check('verify: every step, green', result.status === 0 && ['ok  format: 1', 'ok  tests', 'ok  typecheck', 'ok  layout', 'verify is green'].every((text) => result.out.includes(text)), result.out);
	check('verify formats only the named files', readFileSync(join(root, PAGE), 'utf8').includes('formatted') && !readFileSync(join(root, SHARED), 'utf8').includes('formatted'));
	breaks(issue('ccc1', '/users'));
	put(PAGE, 'five\n');
	result = run('verify.mjs', [PAGE], AGENT);
	check('a red layout makes verify red', result.status === 1 && result.out.includes('verify is red: layout'), result.out);
	breaks();
	put('node_modules/format-error', '');
	result = run('verify.mjs', [PAGE]);
	check('a red format makes verify red', result.status === 1 && result.out.includes('verify is red: format'), result.out);
	rmSync(join(root, 'node_modules/format-error'));
	stop();
	forget();
	put('node_modules/red-tests', '');
	put('node_modules/type-error', '');
	put(PAGE, 'six\n');
	result = run('verify.mjs', [PAGE], AGENT);
	check('verify shows every red step at once and does not start the browser', result.status === 1 && result.out.includes('verify is red: tests, check') && result.out.includes('error TS1') && !scans().length, result.out);
	rmSync(join(root, 'node_modules/red-tests'));
	rmSync(join(root, 'node_modules/type-error'));
	stop();
	result = run('verify.mjs', ['--full', PAGE], AGENT);
	check('verify --full runs the full suite', result.status === 0 && result.out.includes('full suite green'), result.out);
	rmSync(join(root, ALONE));
	check('verify accepts a file deleted in the task', !run('verify.mjs', [ALONE, PAGE]).out.includes('no changes in'));
	put('harness/keep.json', '{}');
	put('openspec/changes/x/tasks.md', 'x');
	check('verify skips the files of the harness', !run('verify.mjs', ['harness/keep.json', 'openspec/changes/x/tasks.md', PAGE]).out.includes('no changes in'));
	check('verify refuses a file without changes', run('verify.mjs', ['src/lib.ts']).status === 1);
	check('verify refuses an unknown flag', run('verify.mjs', ['--fix']).status === 1);

	// The real preload, only its address rule.
	write(join(modules, 'playwright', 'package.json'), '{"type":"module","exports":"./index.mjs"}');
	cpSync(join(TEMPLATE, 'tools', 'stretchproof-ready.mjs'), join(template, 'tools', 'ready.mjs'));
	process.env.LAYOUT_READY = 'h1';
	process.env.LAYOUT_OPEN = '["#open"]';
	const { samePage, settle } = await import(pathToFileURL(join(template, 'tools', 'ready.mjs')).href);
	const at = (path) => `http://localhost${path}`;
	for (const [asked, opened, same] of [['/users', '/users/?tab=1', true], ['/users', '/en/users', true], ['/', '/en', true], ['/users', '/login', false], ['/', '/login', false], ['/en/users', '/en/login', false], ['/#/users', '/#/login', false]])
		check(`asked ${asked}, opened ${opened}`, samePage(at(asked), at(opened)) === same);
	// A page without a browser: how many dialogs are visible before and after the click, where it is, whether it is quiet.
	const page = ({ before = 0, after = 1, path = '/users', quiet = true, heading = true }) => {
		const log = [];
		let shown = before;
		const locator = (css) => {
			const self = { filter: () => self, first: () => self, count: async () => shown };
			self.waitFor = async () => {
				if (!heading && css === 'h1') throw new Error('Timeout');
				log.push(css);
			};
			self.click = async () => (log.push(`click ${css}`), (shown = after));
			self.nth = (n) => ({ waitFor: async () => { if (shown <= n) throw new Error('no dialog'); log.push('dialog'); } });
			return self;
		};
		return { log, locator, waitForLoadState: async (state) => log.push(state), url: () => at(path), evaluate: async () => quiet };
	};
	const settled = async (options) => {
		const fake = page(options);
		return settle(fake, at('/users')).then(() => fake.log.join(), ({ message }) => message);
	};
	check('the page is waited for, then the dialog', (await settled({})) === 'networkidle,h1,click #open,dialog', await settled({}));
	check('a cookie banner is not the dialog', (await settled({ before: 1, after: 1 })) === 'no dialog');
	check('a page without the ready mark names the setting', (await settled({ heading: false })).includes('"ready" in harness/layout.json'));
	check('a page that never stops is an error', (await settled({ quiet: false })) === 'the page keeps changing');
	check('the login instead of the page is an error', (await settled({ path: '/login' })) === 'opened /login instead');
} finally {
	rmSync(base, { recursive: true, force: true, maxRetries: 5 });
}

console.log(`cases: ${count}, mismatches: ${bad}`);
process.exit(bad ? 1 : 0);
