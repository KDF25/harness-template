#!/usr/bin/env node
// The check suite. Changes nothing in the project.
// Default is the fast one: format, types, ESLint on changed files, steiger; tests go by the test.mjs receipt and are not run here.
// --full (end of plan, push to main, /check full) is ESLint on the whole project and all tests; green on the same
// file contents is not repeated. A commit to main gets the fast suite.
// Commands live in harness/check.json, per subproject (from the stacks, refined by harness-init). A Node subproject is checked by
// its own tsc, ESLint, prettier, vitest; a commands subproject by its own commands. On success writes a hash of the changes.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { changedFiles, contentHash, diffHash, gitClean, inUnit, lintArgs, lintDir, slash, tryGitClean, unitOf, upFrom } from '../githooks/lib.mjs';
import { bin, countUnstable, digest, disabledTests, forgetFull, kindOf, label, receiptLines, refuseFull, remember, repeated, saveLog, snapshot, state as dir, testState, toolEnv, top, unitCwd, units, writeReceipt } from './lib.mjs';

const full = process.argv.includes('--full');
const current = diffHash(top);
// For /commit: whether the code changed after the last green run. Runs no checks.
if (process.argv.includes('--status')) {
	const saved = join(dir, 'check.hash');
	const status = !existsSync(saved) ? 'never ran' : readFileSync(saved, 'utf8') === current ? 'green' : 'changes after the green run';
	console.log(status);
	for (const line of receiptLines()) console.log(line);
	process.exit(0);
}

// For the agent on a single code state: green runs once, red gets one retry.
const before = full ? null : repeated('check', current);
if (before?.result === 'green') {
	console.log('the suite is already green on this code state');
	for (const line of receiptLines()) console.log(line);
	process.exit(0);
}
if (before && before.runs >= 2) {
	console.log(`Code unchanged, the suite has been red ${before.runs} times in a row.\n→ Stop and tell the owner.`);
	process.exit(1);
}

// The full suite is already green on the same file contents: no repeat (commit, push, /check full).
const content = full ? contentHash(top) : null;
const fullGreen = full && existsSync(join(dir, 'check.full')) && readFileSync(join(dir, 'check.full'), 'utf8') === content;
if (fullGreen) {
	console.log('the full suite is already green on this code: no repeat needed');
	process.exit(0);
}

const refused = full ? refuseFull(current) : null;
if (refused) {
	console.log(`${refused}.\n→ Stop and tell the owner what is red. Then /check full.`);
	process.exit(1);
}

const template = tryGitClean(top, ['config', '--get', 'harness.template']);
const tools = template ? join(template, 'tools') : '';
const env = { ...toolEnv, HARNESS_TOOLS: tools };

const spawnOptions = { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
const run = (unit, args, options = {}) => spawnSync(process.execPath, args, { cwd: unitCwd(unit), ...spawnOptions, ...options });
// A commands subproject command: executable and arguments, {lint} is its rules folder relative to the subproject folder.
const command = (unit, cmd, extra = []) => {
	const args = cmd.slice(1).map((arg) => arg.replaceAll('{lint}', `${upFrom(unit)}${lintDir(unit)}`));
	return spawnSync(cmd[0], [...args, ...extra], { cwd: unitCwd(unit), ...spawnOptions });
};

function chunked(files, start) {
	let last = { status: 0, stdout: '', stderr: '' };
	for (let i = 0; i < files.length; i += 100) {
		last = start(files.slice(i, i + 100));
		if (last.status !== 0) return last;
	}
	return last;
}

function vitest(unit, args, report) {
	rmSync(report, { force: true });
	const { bin: cli, workers } = unit.tests;
	const result = run(unit, [
		bin(unit, cli),
		'run',
		`--maxWorkers=${workers}`,
		'--reporter=default',
		'--reporter=json',
		`--outputFile.json=${report}`,
		...args
	]);
	const json = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : { testResults: [] };
	return {
		...result,
		passed: json.numPassedTests ?? 0,
		output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
		failedFiles: json.testResults.filter((file) => file.status === 'failed').map((file) => slash(relative(top, file.name)))
	};
}

const ownFiles = (unit, files) => files.filter((file) => unitOf(units, file) === unit);

// Tests run in batches: fewer files share one process and memory. Failed files run again, one by one.
function nodeTests(unit) {
	const { retryLimit, retryTimeout, batches } = unit.tests;
	const report = join(dir, `vitest-${unit.dir.replaceAll('/', '-') || 'root'}.json`);
	const failed = new Set();
	const { fresh, red, stale } = testState(ownFiles(unit, changed));
	const shas = snapshot([...fresh, ...red, ...stale]);
	let output = '';
	let passed = 0;
	for (let i = 0; i < batches; i += 1) {
		const shard = `${i + 1}/${batches}`;
		const result = vitest(unit, [`--shard=${shard}`], report);
		output += result.output;
		passed += result.passed;
		if (result.status === 0) continue;
		// A non-zero code with no failed files is a run failure or an error outside a test: a restart would hide it.
		if (!result.failedFiles.length) return { status: 1, stdout: `${output}\nFAIL batch ${shard}: error outside the tests` };
		for (const file of result.failedFiles) failed.add(file);
	}
	const green = () => writeReceipt(shas, { ok: true, passed, failed: 0 });
	if (!failed.size) {
		green();
		return { status: 0, stdout: output };
	}
	if (failed.size > retryLimit) {
		return { status: 1, stdout: `${output}\nFAIL files failed: ${failed.size}, this is not flakiness, no restart` };
	}

	const unstable = [];
	let broken = '';
	for (const file of failed) {
		const retry = vitest(unit, [inUnit(unit, file), `--testTimeout=${retryTimeout}`], report);
		if (retry.status === 0) unstable.push(file);
		else broken += retry.output;
	}
	if (!broken) green();
	return { status: broken ? 1 : 0, stdout: broken || output, notes: countUnstable(unstable) };
}

// Whether the subproject has test files (tests.testPattern from its folder): an empty set is not an error
// (pytest with no tests exits with code 5), the step is skipped.
function hasTests(unit) {
	const pattern = new RegExp(unit.tests.testPattern ?? '.');
	const files = gitClean(top, ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', unit.dir || '.']).split('\0').filter(Boolean);
	return files.some((file) => pattern.test(inUnit(unit, file)));
}

// A commands subproject: the whole test suite in one command from tests.cmd; the receipt is written on green.
function commandTests(unit) {
	const { fresh, red, stale } = testState(ownFiles(unit, changed));
	const shas = snapshot([...fresh, ...red, ...stale]);
	const result = command(unit, unit.tests.cmd);
	if (result.status === 0) writeReceipt(shas, { ok: true, passed: Number(/(\d+) passed/.exec(result.stdout ?? '')?.[1] ?? 0), failed: 0 });
	return result;
}

const changed = changedFiles(top);
const aegisRules = join(top, '.aegis', 'rules');
const hasAegis = existsSync(aegisRules) && readdirSync(aegisRules, { recursive: true }).some((name) => /\.(md|ya?ml)$/.test(String(name)));

function nodeSteps(unit, files) {
	const code = files.filter((file) => /\.(ts|tsx)$/.test(file));
	const format = files.filter((file) => new RegExp(unit.formatPattern).test(file));
	const eslint = (list) => run(unit, [bin(unit, 'eslint/bin/eslint.js'), ...lintArgs(top, unit), '--no-warn-ignored', ...list]);
	return [
		[label(unit, 'prettier'), format.length ? () => chunked(format, (list) => run(unit, [bin(unit, 'prettier/bin/prettier.cjs'), '--check', ...list])) : null],
		[label(unit, 'typecheck'), () => run(unit, [bin(unit, unit.typecheck[0]), ...unit.typecheck.slice(1)])],
		[label(unit, 'eslint'), full ? () => eslint(['.']) : code.length ? () => chunked(code, eslint) : null],
		[
			// steiger looks for its config only in the current folder, so it runs from the subproject's rules folder.
			label(unit, 'steiger'),
			unit.steiger
				? () => {
						const cli = join(tools, 'node_modules', 'steiger', 'dist', 'cli.mjs');
						if (!existsSync(cli)) return { status: 1, stdout: '', stderr: `${cli} missing: npm ci in the template tools` };
						const rules = join(top, lintDir(unit));
						return run(unit, [cli, relative(rules, join(unitCwd(unit), unit.steiger))], { cwd: rules });
					}
				: null
		],
		...(full ? [[label(unit, 'tests'), () => (failed ? null : nodeTests(unit))]] : [])
	];
}

// A commands subproject: fast always, full only with --full. files: true means the command gets the subproject's changed files
// by codePattern (in the full suite no files, the whole folder); with no such files the step is skipped.
function commandSteps(unit, files) {
	const code = files.filter((file) => new RegExp(unit.codePattern ?? '.').test(file));
	const step = ({ name, cmd, files: withFiles }) => [
		label(unit, name),
		!withFiles || full ? () => command(unit, cmd) : code.length ? () => chunked(code, (list) => command(unit, cmd, list)) : null
	];
	return [
		...(unit.fast ?? []).map(step),
		...(full ? (unit.full ?? []).map(step) : []),
		...(full && unit.tests?.cmd ? [[label(unit, 'tests'), hasTests(unit) ? () => (failed ? null : commandTests(unit)) : null]] : [])
	];
}

// The fast suite covers subprojects with changes; with no changes, and in the full one, all of them (typecheck always runs).
const touched = units.filter((unit) => ownFiles(unit, changed).length);
const checked = full || !touched.length ? units : touched;

// The FSD import barrier lives in the project's ESLint config (boundaries); the harness does not ship it and never overrides
// project rules. Without it nobody checks the direction of imports between layers: say so, do not fail.
const BARRIER = ['eslint-plugin-boundaries', '@feature-sliced/eslint-config'];
for (const unit of checked.filter((item) => kindOf(item) !== 'commands' && item.steiger)) {
	try {
		const pkg = JSON.parse(readFileSync(join(unitCwd(unit), 'package.json'), 'utf8'));
		const deps = { ...pkg.dependencies, ...pkg.devDependencies };
		if (!BARRIER.some((name) => deps[name])) console.log(`!  ${label(unit, 'boundaries')}: no ${BARRIER.join(' or ')} in package.json, imports between FSD layers are not checked`);
	} catch {
		// No package.json: the typecheck step reports it.
	}
}

let failed = 0;
const steps = [
	...checked.flatMap((unit) => {
		const files = ownFiles(unit, changed).map((file) => inUnit(unit, file));
		return kindOf(unit) === 'commands' ? commandSteps(unit, files) : nodeSteps(unit, files);
	}),
	[
		'aegis',
		hasAegis && changed.length
			? () => chunked(changed, (files) => spawnSync('aegis', ['check', ...files], { cwd: top, env, encoding: 'utf8' }))
			: null
	]
];
// Tests take minutes: with red static checks they would be rerun anyway. So the tests of all subprojects go last.
steps.sort(([a], [b]) => Number(a.endsWith('tests')) - Number(b.endsWith('tests')));

for (const [name, start] of steps) {
	if (!start) {
		console.log(`–  ${name}: nothing to check`);
		continue;
	}
	const began = Date.now();
	const result = start();
	if (!result) {
		console.log(`–  ${name}: not run, fix the errors above first`);
		forgetFull(current);
		continue;
	}
	const seconds = Math.round((Date.now() - began) / 1000);
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `\n${result.error.message}` : ''}`.trim();
	const summary = output.split('\n').filter((line) => /problems? \(|^Found \d+|^\s*Tests {2}\d|^=+ .*(passed|failed)/.test(line)).at(-1)?.trim() ?? '';
	console.log(`${result.status === 0 ? 'ok' : 'ERROR'}  ${name} (${seconds} s) ${summary}`);
	for (const note of result.notes ?? []) console.log(note);
	if (result.status !== 0) {
		failed += 1;
		console.log(digest(output));
		console.log(`full output: ${saveLog(`check-${failed}`, output)}`);
	}
}

for (const line of disabledTests(changed)) console.log(line);
if (!full) for (const line of receiptLines(changed)) console.log(line);

if (!full) remember('check', current, failed ? 'red' : 'green');
if (failed) {
	console.log(`\nfailed: ${failed}`);
	process.exit(1);
}
writeFileSync(join(dir, 'check.hash'), current);
if (full) writeFileSync(join(dir, 'check.full'), content);
console.log(full ? '\nfull suite green' : '\nstatic checks green; tests: see the line above');
