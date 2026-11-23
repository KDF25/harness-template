#!/usr/bin/env node
// Набор проверок: один скрипт для /check, git-хуков main и прогонов. Ничего не меняет в проекте.
// Тесты: по умолчанию — связанные с изменениями; --full (git-хуки main) — все.
// Команды — harness/check.json (из стека, уточняет harness-init). При успехе пишет хеш изменений.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { cleanEnv, diffHash, gitClean, lintArgs, slash, stateDir, tryGitClean } from '../githooks/lib.mjs';

const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);
if (!top) {
	console.error('check: не git-репо');
	process.exit(1);
}
// Для /commit: менялся ли код после последнего зелёного прогона. Проверки не запускает.
if (process.argv.includes('--status')) {
	const saved = join(stateDir(top), 'check.hash');
	const state = !existsSync(saved)
		? 'не запускался'
		: readFileSync(saved, 'utf8') === diffHash(top)
			? 'зелёный'
			: 'изменения после зелёного прогона';
	console.log(state);
	process.exit(0);
}

const config = JSON.parse(readFileSync(join(top, 'harness', 'check.json'), 'utf8'));
const template = tryGitClean(top, ['config', '--get', 'harness.template']);
const tools = template ? join(template, 'tools') : '';
const env = { ...cleanEnv(), HARNESS_TOOLS: tools, FORCE_COLOR: '0', NO_COLOR: '1' };
const bin = (path) => join(top, 'node_modules', path);

function changedFiles() {
	const lists = [
		['diff', '--name-only', '-z', '--diff-filter=ACMR', 'HEAD'],
		['ls-files', '--others', '--exclude-standard', '-z']
	];
	// Уже закоммиченное в ветке тоже проверяем: при пуше рабочая папка чистая.
	const base = tryGitClean(top, ['merge-base', 'HEAD', 'origin/main']);
	if (base) lists.push(['diff', '--name-only', '-z', '--diff-filter=ACMR', base, 'HEAD']);
	const files = lists.flatMap((args) => gitClean(top, args).split('\0').filter(Boolean));
	return [...new Set(files)].map(slash).filter((file) => existsSync(join(top, file)));
}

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

const dir = stateDir(top);
mkdirSync(dir, { recursive: true });

function vitest(args, report, command = ['run']) {
	rmSync(report, { force: true });
	const { bin: cli, workers } = config.tests;
	const result = run([
		bin(cli),
		...command,
		`--maxWorkers=${workers}`,
		'--reporter=default',
		'--reporter=json',
		`--outputFile.json=${report}`,
		...args
	]);
	const files = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')).testResults : [];
	return {
		...result,
		output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
		failedFiles: files.filter((file) => file.status === 'failed').map((file) => slash(relative(top, file.name)))
	};
}

// Сколько раз файл падал в общем прогоне и проходил отдельно: нестабильный тест всегда на виду.
function countUnstable(files) {
	const path = join(dir, 'unstable.json');
	const counts = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
	for (const file of files) counts[file] = (counts[file] ?? 0) + 1;
	writeFileSync(path, JSON.stringify(counts, null, '\t'));
	return files.map((file) => `   нестабильный (${counts[file]}-й раз): ${file}`);
}

// Какие прогоны нужны. Все тесты — при --full (main) и когда изменилось то, чего граф импортов теста не видит:
// конфиги, зависимости, общие моки и setup. Иначе — только тесты, связанные с изменёнными файлами.
function testRuns(report) {
	const { batches, fullPattern } = config.tests;
	const everything = process.argv.includes('--full') || changed.some((file) => new RegExp(fullPattern).test(file));
	if (everything) {
		return Array.from({ length: batches }, (_, i) => [`пачка ${i + 1}/${batches}`, () => vitest([`--shard=${i + 1}/${batches}`], report)]);
	}
	const code = changed.filter((file) => /^src\/.*\.(ts|tsx)$/.test(file));
	const runs = [];
	for (let i = 0; i < code.length; i += 100) {
		const files = code.slice(i, i + 100);
		runs.push([`связанные с ${files.length} файлами`, () => vitest([...files, '--passWithNoTests'], report, ['related', '--run'])]);
	}
	return runs;
}

// Тесты идут пачками: меньше файлов делят один процесс и память. Упавшие файлы — ещё раз, по одному.
function runTests() {
	const { retryLimit, retryTimeout } = config.tests;
	const report = join(dir, 'vitest.json');
	const failed = new Set();
	let output = '';
	const runs = testRuns(report);
	if (!runs.length) return { status: 0, stdout: '', notes: ['   кода в изменениях нет — тесты не нужны'] };
	for (const [name, start] of runs) {
		const result = start();
		output += result.output;
		if (result.status === 0) continue;
		// Ненулевой код без упавших файлов — сбой прогона или ошибка вне теста: перезапуск её скрыл бы.
		if (!result.failedFiles.length) return { status: 1, stdout: `${output}\nFAIL ${name}: ошибка вне тестов` };
		for (const file of result.failedFiles) failed.add(file);
	}
	if (!failed.size) return { status: 0, stdout: output };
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
	return { status: broken ? 1 : 0, stdout: broken || output, notes: countUnstable(unstable) };
}

const changed = changedFiles();
const format = changed.filter((file) => new RegExp(config.formatPattern).test(file));
const aegisRules = join(top, '.aegis', 'rules');
const hasAegis = existsSync(aegisRules) && readdirSync(aegisRules, { recursive: true }).some((name) => /\.(md|ya?ml)$/.test(String(name)));

const steps = [
	['typecheck', () => run([bin(config.typecheck[0]), ...config.typecheck.slice(1)])],
	['eslint', () => run([bin('eslint/bin/eslint.js'), ...lintArgs(top), '.'])],
	['prettier', format.length ? () => chunked(format, (files) => run([bin('prettier/bin/prettier.cjs'), '--check', ...files])) : null],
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
	['тесты', runTests]
];

// Важное из длинного вывода: имена упавших тестов и ошибки, а не хвост с дампом DOM.
// Строки «Error:» внутри логов приложения не берём: только с начала строки.
const KEY_LINE = /^\s*(FAIL|×|✗|✖)\s|^(\w*Error): |\berror TS\d+|^\[warn\]|^\s+\d+:\d+\s+error\s/;
function digest(output) {
	const lines = output.split('\n');
	const key = lines.filter((line) => KEY_LINE.test(line)).map((line) => line.slice(0, 200));
	return (key.length ? key : lines.slice(-40)).slice(0, 60).join('\n');
}

let failed = 0;
for (const [name, start] of steps) {
	if (!start) {
		console.log(`–  ${name}: нечего проверять`);
		continue;
	}
	const began = Date.now();
	const result = start();
	const seconds = Math.round((Date.now() - began) / 1000);
	const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `\n${result.error.message}` : ''}`.trim();
	const summary = output.split('\n').filter((line) => /problems? \(|^Found \d+|^\s*Tests {2}\d/.test(line)).at(-1)?.trim() ?? '';
	console.log(`${result.status === 0 ? 'ok' : 'ОШИБКА'}  ${name} (${seconds} с) ${summary}`);
	for (const note of result.notes ?? []) console.log(note);
	if (result.status !== 0) {
		failed += 1;
		// Не в папке флагов: она закрыта для агента, а лог ему нужен.
		const log = join(tmpdir(), `check-${basename(top)}-${failed}.log`);
		writeFileSync(log, output);
		console.log(digest(output));
		console.log(`полный вывод: ${slash(log)}`);
	}
}

if (failed) {
	console.log(`\nне прошло: ${failed}`);
	process.exit(1);
}
writeFileSync(join(dir, 'check.hash'), diffHash(top));
console.log(process.argv.includes('--full') ? '\nполный набор зелёный' : '\nнабор зелёный (тесты — связанные с изменениями)');
