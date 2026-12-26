#!/usr/bin/env node
// Task tests: the changed ones and those next to the changed code. With no arguments, files without a fresh run; with arguments, the named ones.
// Time limit, one retry without edits, a receipt for check.mjs. Changes nothing in the project.
// Per subproject: Node uses vitest from its node_modules, commands uses tests.cmd from check.json (pytest etc.).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { diffHash, inUnit, slash, unitOf } from '../githooks/lib.mjs';
import { ANY_TEST, bin, clearFullRed, countUnstable, digest, disabledTests, fullRed, kindOf, nearTests, remember, repeated, saveLog, snapshot, state, testState, toolEnv, top, unitCwd, units, writeReceipt } from './lib.mjs';

const MAX_RUNS = 2;
// Zero collected tests with these errors means broken code, not the environment.
const BROKEN_CODE = /Failed to resolve import|Cannot find (module|package)|SyntaxError|Transform failed|does not provide an export|ImportError|ModuleNotFoundError/;

function stop(text) {
	console.log(text);
	process.exit(1);
}
const halt = (reason) => stop(`${reason}\n→ Stop and tell the owner: what you ran and what you see.`);

const args = process.argv.slice(2);
if (args.some((arg) => arg.startsWith('-'))) stop('test: file paths only, no flags');
const named = args.map((arg) => slash(isAbsolute(arg) ? relative(top, arg) : relative(top, resolve(arg))).replace(/^\.\//, ''));
const missing = named.filter((file) => !existsSync(join(top, file)));
if (missing.length) stop(`test: no such files ${missing.join(', ')}`);

const { red, stale, shared } = testState(named.length ? named : undefined);
const files = named.length ? named.filter((file) => !shared.includes(file)) : [...new Set([...red, ...stale, ...fullRed().filter((file) => file !== ANY_TEST)])];
for (const line of disabledTests()) console.log(line);
if (shared.length) console.log(`–  not running shared files, the full suite and CI will check them: ${shared.join(', ')}`);
if (!files.length) {
	console.log('ok  tests: nothing to run, everything already ran and is unchanged');
	process.exit(0);
}

const { tests, alone } = nearTests(files);
if (alone.length) console.log(`–  no tests next to: ${alone.join(', ')}`);
const shas = snapshot(files);
if (!tests.length) {
	writeReceipt(shas, { ok: true, passed: 0, failed: 0 });
	console.log('ok  tests: nothing to run');
	process.exit(0);
}

const key = createHash('sha256').update(JSON.stringify([files.toSorted(), diffHash(top)])).digest('hex');
const before = repeated('test', key);
// The limit comes from the first subproject with tests (180 s in the stack); one for the whole run.
const groups = units
	.map((unit) => ({ unit, list: tests.filter((test) => unitOf(units, test) === unit) }))
	.filter(({ list }) => list.length);
const limitSeconds = groups[0].unit.tests?.limitSeconds ?? 180;
if (before?.result === 'green') {
	console.log('ok  tests: this suite is already green on this code state');
	process.exit(0);
}
if (before?.result === 'env') halt('The environment does not let the tests start, a retry without edits will not help.');
if (before?.result === 'timeout') halt(`The run already exceeded ${limitSeconds} s, the code is unchanged.`);
if (before && before.runs >= MAX_RUNS) halt(`Code unchanged, the tests have been red ${before.runs} times in a row.`);

const began = Date.now();
const deadline = began + limitSeconds * 1000;

// A process with a time limit: the whole tree must be killed (vitest workers, pytest-xdist), not just the parent.
function spawnWithDeadline(exe, list, cwd) {
	return new Promise((done) => {
		const child = spawn(exe, list, { cwd, env: toolEnv, detached: process.platform !== 'win32' });
		let output = '';
		let timedOut = false;
		child.stdout.on('data', (chunk) => (output += chunk));
		child.stderr.on('data', (chunk) => (output += chunk));
		const timer = setTimeout(() => {
			timedOut = true;
			try {
				if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
				else process.kill(-child.pid, 'SIGKILL');
			} catch {
				child.kill();
			}
		}, Math.max(1000, deadline - Date.now()));
		child.on('error', (error) => {
			clearTimeout(timer);
			done({ status: 1, output: `${output}${error.message}`, timedOut });
		});
		child.on('close', (status) => {
			clearTimeout(timer);
			done({ status, output, timedOut });
		});
	});
}

async function vitest(unit, list, extra = []) {
	const { bin: cli, workers } = unit.tests;
	// Each process loads setup again (tens of seconds): for a few files extra processes only get in the way.
	const processes = Math.min(workers, Math.ceil(list.length / 8));
	const report = join(state, 'vitest-task.json');
	rmSync(report, { force: true });
	const run = await spawnWithDeadline(
		process.execPath,
		[bin(unit, cli), 'run', ...list.map((file) => inUnit(unit, file)), `--maxWorkers=${processes}`, '--reporter=default', '--reporter=json', `--outputFile.json=${report}`, ...extra],
		unitCwd(unit)
	);
	const json = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : null;
	return {
		...run,
		started: Boolean(json),
		passed: json?.numPassedTests ?? 0,
		failed: json?.numFailedTests ?? 0,
		failedFiles: (json?.testResults ?? []).filter((file) => file.status === 'failed').map((file) => slash(relative(top, file.name)))
	};
}

// commands: tests.cmd + files relative to the subproject folder; the count comes from the pytest summary line ("3 passed, 1 failed").
async function commandRun(unit, list) {
	const [exe, ...rest] = unit.tests.cmd;
	const run = await spawnWithDeadline(exe, [...rest, ...list.map((file) => inUnit(unit, file))], unitCwd(unit));
	const count = (word) => Number(new RegExp(`(\\d+) ${word}`).exec(run.output)?.[1] ?? 0);
	const passed = count('passed');
	const failed = count('failed') + count('error');
	return { ...run, started: passed + failed > 0, passed, failed, failedFiles: [] };
}

// A test that fails only in the joint run: failed files run again, one by one, while time remains. vitest only.
async function runNode(unit, list) {
	const result = await vitest(unit, list);
	let ok = result.status === 0 && !result.timedOut;
	let output = result.output;
	const notes = [];
	const { retryLimit, retryTimeout } = unit.tests;
	const canRetry = list.length > 1 && result.failedFiles.length <= Math.min(3, retryLimit) && deadline - Date.now() > 50_000;
	if (!ok && !result.timedOut && result.failedFiles.length && canRetry) {
		const unstable = [];
		let broken = '';
		for (const file of result.failedFiles) {
			const retry = await vitest(unit, [file], [`--testTimeout=${retryTimeout}`]);
			if (retry.status === 0 && !retry.timedOut && retry.passed) unstable.push(file);
			else broken += retry.timedOut ? result.output : retry.output;
		}
		notes.push(...countUnstable(unstable));
		if (broken) output = broken;
		ok = unstable.length === result.failedFiles.length;
	}
	return { ...result, ok, output, notes };
}

console.log(`tests: ${tests.length} files, limit ${limitSeconds} s`);
const seconds = () => Math.round((Date.now() - began) / 1000);
let ok = true;
let passed = 0;
let failed = 0;
let output = '';
const notes = [];
for (const { unit, list } of groups) {
	const result = kindOf(unit) === 'commands' ? await commandRun(unit, list) : await runNode(unit, list);
	const unitOk = result.ok ?? (result.status === 0 && !result.timedOut);
	passed += result.passed;
	failed += result.failed;
	output += result.output;
	notes.push(...(result.notes ?? []));
	if (result.timedOut) {
		remember('test', key, 'timeout');
		console.log(`full output: ${saveLog('tests', output)}`);
		halt(`ERROR  tests did not finish in ${limitSeconds} s and were stopped.`);
	}
	if (!unitOk && result.passed + result.failed === 0 && (!result.started || !BROKEN_CODE.test(result.output))) {
		remember('test', key, 'env');
		console.log(digest(output));
		console.log(`full output: ${saveLog('tests', output)}`);
		halt('ERROR  no test collected: looks like the environment, not the code.');
	}
	if (!unitOk) ok = false;
}

writeReceipt(shas, { ok, passed, failed: ok ? 0 : failed, seconds: seconds() });
if (ok) clearFullRed(tests);
remember('test', key, ok ? 'green' : 'red');
console.log(`${ok ? 'ok' : 'ERROR'}  tests (${seconds()} s): passed ${passed}, failed ${failed}`);
for (const note of notes) console.log(note);
if (!ok) {
	console.log(digest(output));
	console.log(`full output: ${saveLog('tests', output)}`);
	process.exit(1);
}
