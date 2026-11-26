#!/usr/bin/env node
// Набор проверок. Ничего не меняет в проекте.
// По умолчанию — быстрый: формат, типы, ESLint изменённых, steiger; тесты по квитанции test.mjs, сами не гоняются.
// --full (конец плана, пуш в main, /check full) — ESLint всего проекта и все тесты; зелёный на том же
// содержимом файлов не повторяется. Коммит в main — быстрый набор.
// Команды — harness/check.json (из стека, уточняет harness-init). При успехе пишет хеш изменений.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { changedFiles, contentHash, diffHash, lintArgs, slash, tryGitClean } from '../githooks/lib.mjs';
import { bin, config, countUnstable, digest, disabledTests, forgetFull, receiptLines, refuseFull, remember, repeated, saveLog, snapshot, state as dir, testState, toolEnv, top, writeReceipt } from './lib.mjs';

const full = process.argv.includes('--full');
const current = diffHash(top);
// Для /commit: менялся ли код после последнего зелёного прогона. Проверки не запускает.
if (process.argv.includes('--status')) {
	const saved = join(dir, 'check.hash');
	const status = !existsSync(saved) ? 'не запускался' : readFileSync(saved, 'utf8') === current ? 'зелёный' : 'изменения после зелёного прогона';
	console.log(status);
	for (const line of receiptLines()) console.log(line);
	process.exit(0);
}

// Агенту на одном состоянии кода: зелёный — один раз, красный — с одним повтором.
const before = full ? null : repeated('check', current);
if (before?.result === 'green') {
	console.log('набор уже зелёный на этом состоянии кода');
	for (const line of receiptLines()) console.log(line);
	process.exit(0);
}
if (before && before.runs >= 2) {
	console.log(`Код не менялся, набор красный ${before.runs} раза подряд.\n→ Остановись и сообщи владельцу.`);
	process.exit(1);
}

// Полный набор на том же содержимом файлов уже зелёный — не повторяем (коммит, пуш, /check full).
const content = full ? contentHash(top) : null;
const fullGreen = full && existsSync(join(dir, 'check.full')) && readFileSync(join(dir, 'check.full'), 'utf8') === content;
if (fullGreen) {
	console.log('полный набор уже зелёный на этом коде — повтор не нужен');
	process.exit(0);
}

const refused = full ? refuseFull(current) : null;
if (refused) {
	console.log(`${refused}.\n→ Остановись и сообщи владельцу, что красное. Дальше — /check full.`);
	process.exit(1);
}

const template = tryGitClean(top, ['config', '--get', 'harness.template']);
const tools = template ? join(template, 'tools') : '';
const env = { ...toolEnv, HARNESS_TOOLS: tools };

const run = (args, options = {}) =>
	spawnSync(process.execPath, args, { cwd: top, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });

function chunked(files, start) {
	let last = { status: 0, stdout: '', stderr: '' };
	for (let i = 0; i < files.length; i += 100) {
		last = start(files.slice(i, i + 100));
		if (last.status !== 0) return last;
	}
	return last;
}

function vitest(args, report) {
	rmSync(report, { force: true });
	const { bin: cli, workers } = config.tests;
	const result = run([
		bin(cli),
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

const testRuns = (report) =>
	Array.from({ length: config.tests.batches }, (_, i) => {
		const shard = `${i + 1}/${config.tests.batches}`;
		return [`пачка ${shard}`, () => vitest([`--shard=${shard}`], report)];
	});

// Тесты идут пачками: меньше файлов делят один процесс и память. Упавшие файлы — ещё раз, по одному.
function runTests() {
	const { retryLimit, retryTimeout } = config.tests;
	const report = join(dir, 'vitest.json');
	const failed = new Set();
	const { fresh, red, stale } = testState(changed);
	const shas = snapshot([...fresh, ...red, ...stale]);
	let output = '';
	let passed = 0;
	for (const [name, start] of testRuns(report)) {
		const result = start();
		output += result.output;
		passed += result.passed;
		if (result.status === 0) continue;
		// Ненулевой код без упавших файлов — сбой прогона или ошибка вне теста: перезапуск её скрыл бы.
		if (!result.failedFiles.length) return { status: 1, stdout: `${output}\nFAIL ${name}: ошибка вне тестов` };
		for (const file of result.failedFiles) failed.add(file);
	}
	const green = () => writeReceipt(shas, { ok: true, passed, failed: 0 });
	if (!failed.size) {
		green();
		return { status: 0, stdout: output };
	}
	if (failed.size > retryLimit) {
		return { status: 1, stdout: `${output}\nFAIL упало файлов: ${failed.size} — это не нестабильность, перезапуска нет` };
	}

	const unstable = [];
	let broken = '';
	for (const file of failed) {
		const retry = vitest([file, `--testTimeout=${retryTimeout}`], report);
		if (retry.status === 0) unstable.push(file);
		else broken += retry.output;
	}
	if (!broken) green();
	return { status: broken ? 1 : 0, stdout: broken || output, notes: countUnstable(unstable) };
}

const changed = changedFiles(top);
const code = changed.filter((file) => /\.(ts|tsx)$/.test(file));
const format = changed.filter((file) => new RegExp(config.formatPattern).test(file));
const aegisRules = join(top, '.aegis', 'rules');
const hasAegis = existsSync(aegisRules) && readdirSync(aegisRules, { recursive: true }).some((name) => /\.(md|ya?ml)$/.test(String(name)));

function eslintStep() {
	const eslint = (files) => run([bin('eslint/bin/eslint.js'), ...lintArgs(top), '--no-warn-ignored', ...files]);
	if (full) return () => eslint(['.']);
	return code.length ? () => chunked(code, eslint) : null;
}

let failed = 0;
const steps = [
	['prettier', format.length ? () => chunked(format, (files) => run([bin('prettier/bin/prettier.cjs'), '--check', ...files])) : null],
	['typecheck', () => run([bin(config.typecheck[0]), ...config.typecheck.slice(1)])],
	['eslint', eslintStep()],
	[
		// steiger ищет конфиг только в текущей папке, поэтому запускается из harness/lint.
		'steiger',
		config.steiger
			? () => {
					const cli = join(tools, 'node_modules', 'steiger', 'dist', 'cli.mjs');
					if (!existsSync(cli)) return { status: 1, stdout: '', stderr: `нет ${cli}: npm ci в tools шаблона` };
					return run([cli, join('..', '..', config.steiger)], { cwd: join(top, 'harness', 'lint') });
				}
			: null
	],
	[
		'aegis',
		hasAegis && changed.length
			? () => chunked(changed, (files) => spawnSync('aegis', ['check', ...files], { cwd: top, env, encoding: 'utf8' }))
			: null
	],
	// Тесты — минуты: при красной статике их всё равно гонять заново.
	...(full ? [['тесты', () => (failed ? null : runTests())]] : [])
];

for (const [name, start] of steps) {
	if (!start) {
		console.log(`–  ${name}: нечего проверять`);
		continue;
	}
	const began = Date.now();
	const result = start();
	if (!result) {
		console.log(`–  ${name}: не запускались, сначала исправь ошибки выше`);
		forgetFull(current);
		continue;
	}
	const seconds = Math.round((Date.now() - began) / 1000);
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `\n${result.error.message}` : ''}`.trim();
	const summary = output.split('\n').filter((line) => /problems? \(|^Found \d+|^\s*Tests {2}\d/.test(line)).at(-1)?.trim() ?? '';
	console.log(`${result.status === 0 ? 'ok' : 'ОШИБКА'}  ${name} (${seconds} с) ${summary}`);
	for (const note of result.notes ?? []) console.log(note);
	if (result.status !== 0) {
		failed += 1;
		console.log(digest(output));
		console.log(`полный вывод: ${saveLog(`check-${failed}`, output)}`);
	}
}

for (const line of disabledTests(changed)) console.log(line);
if (!full) for (const line of receiptLines(changed)) console.log(line);

if (!full) remember('check', current, failed ? 'red' : 'green');
if (failed) {
	console.log(`\nне прошло: ${failed}`);
	process.exit(1);
}
writeFileSync(join(dir, 'check.hash'), current);
if (full) writeFileSync(join(dir, 'check.full'), content);
console.log(full ? '\nполный набор зелёный' : '\nстатика зелёная; тесты — по строке выше');
