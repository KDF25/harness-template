#!/usr/bin/env node
// Тесты задачи: изменённые и те, что рядом с изменённым кодом. Без аргументов — по файлам без свежего прогона; с аргументами — по названным.
// Предел времени, одна повторная попытка без правок, квитанция для check.mjs. В проекте ничего не меняет.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { diffHash, slash } from '../githooks/lib.mjs';
import { bin, config, countUnstable, digest, disabledTests, nearTests, remember, repeated, saveLog, snapshot, state, testState, toolEnv, top, writeReceipt } from './lib.mjs';

const { bin: cli, workers, limitSeconds = 180, retryLimit, retryTimeout } = config.tests;
const MAX_RUNS = 2;
// Ноль собранных тестов при этих ошибках — сломанный код, а не окружение.
const BROKEN_CODE = /Failed to resolve import|Cannot find (module|package)|SyntaxError|Transform failed|does not provide an export/;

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
if (before?.result === 'green') {
	console.log('ok  тесты: этот набор уже зелёный на этом состоянии кода');
	process.exit(0);
}
if (before?.result === 'env') halt('Окружение не даёт запустить тесты, повтор без правок не поможет.');
if (before?.result === 'timeout') halt(`Прогон уже не уложился в ${limitSeconds} с, код не менялся.`);
if (before && before.runs >= MAX_RUNS) halt(`Код не менялся, тесты красные ${before.runs} раза подряд.`);

const began = Date.now();
const deadline = began + limitSeconds * 1000;
// Каждый процесс заново грузит setup (десятки секунд): на несколько файлов лишние процессы только мешают.
const processes = Math.min(workers, Math.ceil(tests.length / 8));

function vitest(list, extra = []) {
	const report = join(state, 'vitest-task.json');
	rmSync(report, { force: true });
	return new Promise((done) => {
		const child = spawn(
			process.execPath,
			[bin(cli), 'run', ...list, `--maxWorkers=${processes}`, '--reporter=default', '--reporter=json', `--outputFile.json=${report}`, ...extra],
			{ cwd: top, env: toolEnv, detached: process.platform !== 'win32' }
		);
		let output = '';
		let timedOut = false;
		child.stdout.on('data', (chunk) => (output += chunk));
		child.stderr.on('data', (chunk) => (output += chunk));
		const timer = setTimeout(() => {
			timedOut = true;
			// Снять надо и рабочие процессы vitest, а не только родителя.
			try {
				if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
				else process.kill(-child.pid, 'SIGKILL');
			} catch {
				child.kill();
			}
		}, Math.max(1000, deadline - Date.now()));
		child.on('close', (status) => {
			clearTimeout(timer);
			const json = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : null;
			done({
				status,
				output,
				timedOut,
				started: Boolean(json),
				passed: json?.numPassedTests ?? 0,
				failed: json?.numFailedTests ?? 0,
				failedFiles: (json?.testResults ?? []).filter((file) => file.status === 'failed').map((file) => slash(relative(top, file.name)))
			});
		});
	});
}

console.log(`тесты: файлов ${tests.length}, предел ${limitSeconds} с`);
const result = await vitest(tests);
const seconds = () => Math.round((Date.now() - began) / 1000);
let { output, passed, failed } = result;
let ok = result.status === 0 && !result.timedOut;
const notes = [];

if (result.timedOut) {
	remember('test', key, 'timeout');
	console.log(`полный вывод: ${saveLog('tests', output)}`);
	halt(`ОШИБКА  тесты не уложились в ${limitSeconds} с и остановлены.`);
}
if (!ok && passed + failed === 0 && (!result.started || !BROKEN_CODE.test(output))) {
	remember('test', key, 'env');
	console.log(digest(output));
	console.log(`полный вывод: ${saveLog('tests', output)}`);
	halt('ОШИБКА  ни один тест не собран: похоже на окружение, а не на код.');
}
// Тест, который падает только в общем прогоне: упавшие файлы ещё раз, по одному, пока есть время.
// Один файл второй раз не гоняем: он и так был один.
const canRetry = tests.length > 1 && result.failedFiles.length <= Math.min(3, retryLimit) && deadline - Date.now() > 50_000;
if (!ok && result.failedFiles.length && canRetry) {
	const unstable = [];
	let broken = '';
	for (const file of result.failedFiles) {
		const retry = await vitest([file], [`--testTimeout=${retryTimeout}`]);
		if (retry.status === 0 && !retry.timedOut && retry.passed) unstable.push(file);
		else broken += retry.timedOut ? result.output : retry.output;
	}
	notes.push(...countUnstable(unstable));
	if (broken) output = broken;
	else ok = true;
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
