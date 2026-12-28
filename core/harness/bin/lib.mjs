// Shared by check.mjs, test.mjs, layout.mjs, verify.mjs, finish.mjs: subprojects and their settings, the test receipt, the retry counter.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { addedLines, changedFiles, cleanEnv, gitClean, hasFlag, inUnit, isAgent, readUnits, slash, stateDir, tryGitClean, unitOf } from '../githooks/lib.mjs';

// rev-parse gives the drive letter as on disk (D:), not as in Git Bash cwd (d:): whether vitest starts depends on it.
export const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);
if (!top) {
	console.error('not a git repo');
	process.exit(1);
}

// Subprojects are in harness/check.json (githooks/lib.mjs → readUnits). The old format is a single subproject at the root.
export const units = readUnits(top);
if (!units.length) {
	console.error('no harness/check.json: link the harness (install.mjs link)');
	process.exit(1);
}
export const state = stateDir(top);
mkdirSync(state, { recursive: true });
// A Node subproject (default) uses tsc, ESLint, prettier, vitest from its node_modules; commands uses its own commands from check.json.
export const kindOf = (unit) => unit.kind ?? 'node';
export const unitCwd = (unit) => join(top, unit.dir);
export const bin = (unit, path) => join(top, unit.dir, 'node_modules', path);
export const label = (unit, name) => (unit.name ? `${unit.name}: ${name}` : name);
// TERM=dumb: rich (import-linter etc.) without progress bars and bold, plain text only in the output.
// PYTHONUTF8=1: Python on Windows writes to the pipe in cp1251 and crashes on non-ASCII text (test names, messages).
export const toolEnv = { ...cleanEnv(), FORCE_COLOR: '0', NO_COLOR: '1', TERM: 'dumb', PYTHONUTF8: '1' };

// Formats these files (from the repo root) per subproject: Node is prettier by formatPattern, commands is format.cmd by format.pattern
// (paths relative to the subproject folder). Returns whether something could not be formatted.
export function formatFiles(files) {
	let failed = false;
	for (const unit of units) {
		const own = files.filter((file) => unitOf(units, file) === unit).map((file) => inUnit(unit, file));
		const commands = kindOf(unit) === 'commands';
		const pattern = commands ? unit.format?.pattern : unit.formatPattern;
		const format = pattern ? own.filter((file) => new RegExp(pattern).test(file)) : [];
		for (let i = 0; i < format.length; i += 100) {
			const list = format.slice(i, i + 100);
			const [exe, ...rest] = commands ? [...unit.format.cmd, ...list] : [process.execPath, bin(unit, 'prettier/bin/prettier.cjs'), '--write', '--log-level', 'warn', ...list];
			if (spawnSync(exe, rest, { cwd: unitCwd(unit), stdio: 'inherit' }).status !== 0) failed = true;
		}
	}
	return failed;
}

const readJson = (name, empty) => {
	try {
		return JSON.parse(readFileSync(join(state, name), 'utf8'));
	} catch {
		return empty;
	}
};
const writeJson = (name, value) => writeFileSync(join(state, name), JSON.stringify(value, null, '\t'));
const sha = (file) => createHash('sha256').update(readFileSync(join(top, file))).digest('hex');

// What matters from long output: names of failed tests and errors, not the tail with a DOM dump.
// "Error:" lines inside application logs are skipped: only at the start of a line.
const KEY_LINE = /^\s*(FAIL|×|✗|✖)\s|^(\w*Error): |\berror TS\d+|^\[warn\]|^\s+\d+:\d+\s+error\s/;
export function digest(output) {
	const lines = output.split('\n');
	const key = lines.filter((line) => KEY_LINE.test(line)).map((line) => line.slice(0, 200));
	return (key.length ? key : lines.slice(-40)).slice(0, 60).join('\n');
}

// Not in the flag folder: it is closed to the agent, and the agent needs the log.
export function saveLog(name, output) {
	const log = join(tmpdir(), `${basename(top)}-${name}.log`);
	writeFileSync(log, output);
	return slash(log);
}

// --- Tests: what to run and what has already run

// Path patterns are relative to the subproject folder: codePattern (code under tests), tests.sharedPattern, tests.testPattern.
const unitTest = (file, read) => {
	const unit = unitOf(units, file);
	return unit ? read(unit, inUnit(unit, file)) : false;
};
const isShared = (file) =>
	unitTest(file, (unit, path) => Boolean(unit.tests?.sharedPattern) && new RegExp(unit.tests.sharedPattern).test(path));
export const isCode = (file) =>
	unitTest(file, (unit, path) => new RegExp(unit.codePattern ?? '^src/.*\\.(ts|tsx)$').test(path) && !path.endsWith('.d.ts'));

// fresh: ran and unchanged, red: last run red (an edit alone does not clear it, only a new run), stale: changed or never ran,
// shared: common files (mocks, routes, translations): touch almost all tests, checked by CI.
export function testState(files = changedFiles(top)) {
	const receipt = readJson('tests.json', { files: {} });
	const result = { receipt, fresh: [], red: [], stale: [], shared: [] };
	for (const file of files.filter((name) => isCode(name) || isShared(name))) {
		const known = receipt.files[file];
		if (isShared(file)) result.shared.push(file);
		else if (known && !known.ok) result.red.push(file);
		else result[known?.sha === sha(file) ? 'fresh' : 'stale'].push(file);
	}
	return result;
}

export const isTest = (file) =>
	unitTest(file, (unit, path) => new RegExp(unit.tests?.testPattern ?? '\\.(test|spec)\\.tsx?$').test(path));
// dir is from the repo root; found tests are from the root too.
const testsIn = (dir) =>
	existsSync(join(top, dir))
		? readdirSync(join(top, dir), { recursive: true })
				.map((name) => `${dir}/${slash(String(name))}`)
				.filter(isTest)
		: [];
export const fromRoot = (unit, path) => (unit.dir ? `${unit.dir}/${path}` : path);

// Node: the nearest folder upward that has tests, but not above the slice (src/layer/slice).
// vitest related does not fit here: one entity through shared imports pulls in a third of the suite. CI catches distant breakage.
function sliceTests(unit, path) {
	for (let dir = dirname(path); dir.split('/').length >= 3; dir = dirname(dir)) {
		const found = testsIn(fromRoot(unit, dir));
		if (found.length) return found;
	}
	return [];
}

// mirror (Python): src/app/domain/breadth.py → tests/domain/test_breadth.py, otherwise the tests of the nearest folder tests/domain… up to tests.
function mirrorTests(unit, path) {
	const { sourceRoot = 'src', testRoot = 'tests' } = unit.tests ?? {};
	if (!path.startsWith(`${sourceRoot}/`)) return [];
	const sub = path.slice(sourceRoot.length + 1);
	const exact = fromRoot(unit, `${testRoot}/${dirname(sub) === '.' ? '' : `${dirname(sub)}/`}test_${basename(sub)}`);
	if (existsSync(join(top, exact))) return [exact];
	for (let dir = dirname(sub); ; dir = dirname(dir)) {
		const found = testsIn(fromRoot(unit, dir === '.' ? testRoot : `${testRoot}/${dir}`));
		if (found.length || dir === '.') return found;
	}
}

// Tests next to the code: the rule is the subproject's tests.near (slice by default, mirror).
export function nearTests(files) {
	const tests = new Set();
	const alone = [];
	for (const file of files) {
		const unit = unitOf(units, file);
		const path = unit ? inUnit(unit, file) : file;
		const found = isTest(file) ? [file] : !unit ? [] : unit.tests?.near === 'mirror' ? mirrorTests(unit, path) : sliceTests(unit, path);
		if (!found.length) alone.push(file);
		for (const test of found) tests.add(test);
	}
	return { tests: [...tests], alone };
}

export const snapshot = (files) => files.map((file) => [file, sha(file)]);

export function writeReceipt(shas, { ok, passed, failed, seconds }) {
	const at = new Date().toISOString();
	const { files } = readJson('tests.json', { files: {} });
	for (const [file, value] of shas) files[file] = { at, sha: value, ok };
	// Records of deleted files are not needed.
	for (const file of Object.keys(files)) if (!existsSync(join(top, file))) delete files[file];
	writeJson('tests.json', { at, ok, passed, failed, seconds, files });
}

const short = (files) => `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` and ${files.length - 5} more` : ''}`;
const time = (iso) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function receiptLines(files = changedFiles(top)) {
	const { receipt, fresh, red, stale, shared } = testState(files);
	const failed = fullRed();
	const far = failed.length ? [`ERROR  tests: red in the full suite: ${failed.includes(ANY_TEST) ? 'an error outside the tests, only a green full suite clears it' : short(failed)}`] : [];
	if (!fresh.length && !red.length && !stale.length && !shared.length) return far.length ? far : ['–  tests: no code in the changes'];
	const last = receipt.at ? `last run ${time(receipt.at)}: passed ${receipt.passed}, failed ${receipt.failed}` : 'never ran';
	const lines = [`${red.length ? 'ERROR' : stale.length ? '!' : 'ok'}  tests: ${last}`];
	if (red.length) lines.push(`   red: ${short(red)}`);
	if (stale.length) lines.push(`   not run, or changed since the run: ${short(stale)}`);
	if (shared.length) lines.push(`   shared files, the full suite and CI will check them: ${short(shared)}`);
	return [...lines, ...far];
}

// Tests that failed in the full suite, by subproject folder. They may be far from the change, so the receipt of the changed files
// does not know them. A green run of the same test clears it (test.mjs or the full suite). ANY_TEST: the run broke outside the tests.
export const ANY_TEST = '*';
const readFullRed = () => readJson('full-red.json', {});
export const fullRed = () => Object.values(readFullRed()).flat().filter((file) => file === ANY_TEST || existsSync(join(top, file)));
export const setFullRed = (unit, files) => writeJson('full-red.json', { ...readFullRed(), [unit.dir]: files });
export function clearFullRed(passed) {
	const left = Object.entries(readFullRed()).map(([dir, files]) => [dir, files.filter((file) => !passed.includes(file))]);
	writeJson('full-red.json', Object.fromEntries(left));
}

// The last test run is red, next to the changes or in the full suite: the check is red too, whatever the static steps say.
export const testsRed = (files = changedFiles(top)) => testState(files).red.length > 0 || fullRed().length > 0;

// Warnings do not fail a step, so they would go unseen. Only those about the changed files are printed: an old project has hundreds.
// steiger names a file or a folder (a slice, a segment): it concerns a changed file inside it.
const WARNINGS_SHOWN = 20;
export function warningNotes(warnings, files) {
	const near = warnings.filter(({ path }) => files.some((file) => file === path || file.startsWith(`${path}/`)));
	if (!near.length) return [];
	const lines = near.slice(0, WARNINGS_SHOWN).map(({ path, text }) => `   warn ${path}${text}`);
	if (near.length > WARNINGS_SHOWN) lines.push(`   … and ${near.length - WARNINGS_SHOWN} more warnings in the changed files`);
	return lines;
}

// ESLint "stylish" output: a line with the absolute file path, then its remarks "  12:3  warning  text  rule".
export function eslintWarnings(output) {
	const found = [];
	let path = '';
	for (const line of output.split(/\r?\n/)) {
		const [, place, text] = /^\s+(\d+:\d+)\s+warning\s+(.*)$/.exec(line) ?? [];
		if (place) found.push({ path, text: `:${place} ${text.replace(/\s+/g, ' ')}` });
		else if (/^\S/.test(line) && isAbsolute(line.trim())) path = slash(relative(top, line.trim()));
	}
	return found;
}

// How many times a file failed in a joint run and passed alone: a flaky test is always in view.
export function countUnstable(files) {
	const counts = readJson('unstable.json', {});
	for (const file of files) counts[file] = (counts[file] ?? 0) + 1;
	writeJson('unstable.json', counts);
	return files.map((file) => `   flaky (${counts[file]}th time): ${file}`);
}

// Disabled tests among the added lines: a test that does not run checks nothing.
export function disabledTests(files = changedFiles(top)) {
	const tests = files.filter(isTest);
	if (!tests.length) return [];
	const base = tryGitClean(top, ['merge-base', 'HEAD', 'origin/main']) ?? 'HEAD';
	const known = new Set(gitClean(top, ['ls-files', '-z', '--', ...tests]).split('\0'));
	const added = addedLines(gitClean(top, ['diff', '-U0', '--no-color', '--no-ext-diff', base, '--', ...tests]));
	for (const file of tests.filter((name) => !known.has(name))) {
		readFileSync(join(top, file), 'utf8').split('\n').forEach((text, index) => added.push({ file, line: index + 1, text }));
	}
	return added
		.filter(({ text }) => /\b(it|test|describe)\.(skip|only|todo|fails)\b|\b(xit|xdescribe|fit|fdescribe)\(|@pytest\.mark\.(skip|skipif|xfail)\b|\bpytest\.skip\(/.test(text))
		.map(({ file, line, text }) => `!  disabled test ${file}:${line} — ${text.trim().slice(0, 100)}`);
}

// --- Loop protection: for the agent only. Stop clears the counters: stopping is itself "reported to the owner".

// null: may run; otherwise the previous result and how many times it was already received.
export function repeated(name, key) {
	if (!isAgent() || hasFlag('check', top)) return null;
	const saved = readJson('loop.json', {})[name];
	return saved?.key === key ? saved : null;
}

// The agent's full suite: at most two per hour: it runs in the background, and Stop between runs clears the loop counter.
const HOUR_MS = 60 * 60 * 1000;
export function refuseFull(key) {
	if (!isAgent() || hasFlag('check', top) || hasFlag('commit', top)) return null;
	const runs = readJson('full.json', []).filter(({ at }) => Date.now() - Date.parse(at) < HOUR_MS);
	if (runs.some((run) => run.key === key)) return 'the full suite already ran on this code state';
	if (runs.length >= 2) return 'the full suite already ran twice in the past hour';
	writeJson('full.json', [...runs, { key, at: new Date().toISOString() }]);
	return null;
}

// A run that did not reach the tests is cheap, not counted toward the limit.
export function forgetFull(key) {
	if (isAgent()) writeJson('full.json', readJson('full.json', []).filter((run) => run.key !== key));
}

export function remember(name, key, result) {
	if (!isAgent()) return;
	const all = readJson('loop.json', {});
	const runs = all[name]?.key === key ? all[name].runs + 1 : 1;
	writeJson('loop.json', { ...all, [name]: { key, runs, result } });
}
