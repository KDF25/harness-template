#!/usr/bin/env node
// Тесты задачи: изменённые и те, что рядом с изменённым кодом. Без аргументов — по файлам без свежего прогона; с аргументами — по названным.
// Предел времени, одна повторная попытка без правок, квитанция для check.mjs. В проекте ничего не меняет.
// По подпроектам: Node — vitest из его node_modules, commands — tests.cmd из check.json (pytest и т. п.).
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { diffHash, inUnit, slash, unitOf } from '../githooks/lib.mjs';
import { bin, countUnstable, digest, disabledTests, kindOf, nearTests, remember, repeated, saveLog, snapshot, state, testState, toolEnv, top, unitCwd, units, writeReceipt } from './lib.mjs';

const MAX_RUNS = 2;
// Ноль собранных тестов при этих ошибках — сломанный код, а не окружение.
const BROKEN_CODE = /Failed to resolve import|Cannot find (module|package)|SyntaxError|Transform failed|does not provide an export|ImportError|ModuleNotFoundError/;

function stop(text) {
	console.log(text);
	process.exit(1);
}
const halt = (reason) => stop(`${reason}\n→ Остановись и сообщи владельцу: что запускал и что видишь.`);

const args = process.argv.slice(2);
if (args.some((arg) => arg.startsWith('-'))) stop('test: только пути файлов, без флагов');
const named = args.map((arg) => slash(isAbsolute(arg) ? relative(top, arg) : relative(top, resolve(arg))).replace(/^\.\//, ''));
const missing = named.filter((file) => !existsSync(join(top, file)));
if (missing.length) stop(`test: нет файлов ${missing.join(', ')}`);

const { red, stale, shared } = testState(named.length ? named : undefined);
const files = named.length ? named.filter((file) => !shared.includes(file)) : [...red, ...stale];
for (const line of disabledTests()) console.log(line);
if (shared.length) console.log(`–  общие файлы не гоняю, их проверит CI: ${shared.join(', ')}`);
if (!files.length) {
	console.log('ok  тесты: гонять нечего, всё прогнано и не менялось');
	process.exit(0);
}

const { tests, alone } = nearTests(files);
if (alone.length) console.log(`–  рядом нет тестов: ${alone.join(', ')}`);
const shas = snapshot(files);
if (!tests.length) {
	writeReceipt(shas, { ok: true, passed: 0, failed: 0 });
	console.log('ok  тесты: гонять нечего');
	process.exit(0);
}

const key = createHash('sha256').update(JSON.stringify([files.toSorted(), diffHash(top)])).digest('hex');
const before = repeated('test', key);
// Предел — у первого подпроекта с тестами (в стеке 180 с); один на весь прогон.
const groups = units
	.map((unit) => ({ unit, list: tests.filter((test) => unitOf(units, test) === unit) }))
	.filter(({ list }) => list.length);
const limitSeconds = groups[0].unit.tests?.limitSeconds ?? 180;
if (before?.result === 'green') {
	console.log('ok  тесты: этот набор уже зелёный на этом состоянии кода');
	process.exit(0);
}
if (before?.result === 'env') halt('Окружение не даёт запустить тесты, повтор без правок не поможет.');
if (before?.result === 'timeout') halt(`Прогон уже не уложился в ${limitSeconds} с, код не менялся.`);
if (before && before.runs >= MAX_RUNS) halt(`Код не менялся, тесты красные ${before.runs} раза подряд.`);

const began = Date.now();
const deadline = began + limitSeconds * 1000;

// Процесс с пределом времени: снять надо всё дерево (рабочие процессы vitest, pytest-xdist), а не только родителя.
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
	// Каждый процесс заново грузит setup (десятки секунд): на несколько файлов лишние процессы только мешают.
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

// commands: tests.cmd + файлы от папки подпроекта; счёт — из итоговой строки pytest («3 passed, 1 failed»).
async function commandRun(unit, list) {
	const [exe, ...rest] = unit.tests.cmd;
	const run = await spawnWithDeadline(exe, [...rest, ...list.map((file) => inUnit(unit, file))], unitCwd(unit));
	const count = (word) => Number(new RegExp(`(\\d+) ${word}`).exec(run.output)?.[1] ?? 0);
	const passed = count('passed');
	const failed = count('failed') + count('error');
	return { ...run, started: passed + failed > 0, passed, failed, failedFiles: [] };
}

// Тест, который падает только в общем прогоне: упавшие файлы ещё раз, по одному, пока есть время. Только vitest.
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
		else ok = true;
	}
	return { ...result, ok, output, notes };
}

console.log(`тесты: файлов ${tests.length}, предел ${limitSeconds} с`);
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
		console.log(`полный вывод: ${saveLog('tests', output)}`);
		halt(`ОШИБКА  тесты не уложились в ${limitSeconds} с и остановлены.`);
	}
	if (!unitOk && result.passed + result.failed === 0 && (!result.started || !BROKEN_CODE.test(result.output))) {
		remember('test', key, 'env');
		console.log(digest(output));
		console.log(`полный вывод: ${saveLog('tests', output)}`);
		halt('ОШИБКА  ни один тест не собран: похоже на окружение, а не на код.');
	}
	if (!unitOk) ok = false;
}

writeReceipt(shas, { ok, passed, failed: ok ? 0 : failed, seconds: seconds() });
remember('test', key, ok ? 'green' : 'red');
console.log(`${ok ? 'ok' : 'ОШИБКА'}  тесты (${seconds()} с): прошло ${passed}, упало ${failed}`);
for (const note of notes) console.log(note);
if (!ok) {
	console.log(digest(output));
	console.log(`полный вывод: ${saveLog('tests', output)}`);
	process.exit(1);
}
