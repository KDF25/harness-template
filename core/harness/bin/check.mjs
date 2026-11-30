#!/usr/bin/env node
// Набор проверок. Ничего не меняет в проекте.
// По умолчанию — быстрый: формат, типы, ESLint изменённых, steiger; тесты по квитанции test.mjs, сами не гоняются.
// --full (конец плана, пуш в main, /check full) — ESLint всего проекта и все тесты; зелёный на том же
// содержимом файлов не повторяется. Коммит в main — быстрый набор.
// Команды — harness/check.json, по подпроектам (из стеков, уточняет harness-init). Подпроект Node проверяется
// своими tsc, ESLint, prettier, vitest; подпроект commands — своими командами. При успехе пишет хеш изменений.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { changedFiles, contentHash, diffHash, gitClean, inUnit, lintArgs, lintDir, slash, tryGitClean, unitOf, upFrom } from '../githooks/lib.mjs';
import { bin, countUnstable, digest, disabledTests, forgetFull, kindOf, label, receiptLines, refuseFull, remember, repeated, saveLog, snapshot, state as dir, testState, toolEnv, top, unitCwd, units, writeReceipt } from './lib.mjs';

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

const spawnOptions = { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
const run = (unit, args, options = {}) => spawnSync(process.execPath, args, { cwd: unitCwd(unit), ...spawnOptions, ...options });
// Команда подпроекта commands: исполняемый файл и аргументы, {lint} — папка его правил от папки подпроекта.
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

// Тесты идут пачками: меньше файлов делят один процесс и память. Упавшие файлы — ещё раз, по одному.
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
		// Ненулевой код без упавших файлов — сбой прогона или ошибка вне теста: перезапуск её скрыл бы.
		if (!result.failedFiles.length) return { status: 1, stdout: `${output}\nFAIL пачка ${shard}: ошибка вне тестов` };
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
		const retry = vitest(unit, [inUnit(unit, file), `--testTimeout=${retryTimeout}`], report);
		if (retry.status === 0) unstable.push(file);
		else broken += retry.output;
	}
	if (!broken) green();
	return { status: broken ? 1 : 0, stdout: broken || output, notes: countUnstable(unstable) };
}

// Есть ли в подпроекте файлы тестов (tests.testPattern от его папки): пустой набор — не ошибка
// (pytest без тестов выходит с кодом 5), шаг пропускается.
function hasTests(unit) {
	const pattern = new RegExp(unit.tests.testPattern ?? '.');
	const files = gitClean(top, ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', unit.dir || '.']).split('\0').filter(Boolean);
	return files.some((file) => pattern.test(inUnit(unit, file)));
}

// Подпроект commands: весь набор тестов одной командой из tests.cmd; квитанция — по зелёному.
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
			// steiger ищет конфиг только в текущей папке, поэтому запускается из папки правил подпроекта.
			label(unit, 'steiger'),
			unit.steiger
				? () => {
						const cli = join(tools, 'node_modules', 'steiger', 'dist', 'cli.mjs');
						if (!existsSync(cli)) return { status: 1, stdout: '', stderr: `нет ${cli}: npm ci в tools шаблона` };
						const rules = join(top, lintDir(unit));
						return run(unit, [cli, relative(rules, join(unitCwd(unit), unit.steiger))], { cwd: rules });
					}
				: null
		],
		...(full ? [[label(unit, 'тесты'), () => (failed ? null : nodeTests(unit))]] : [])
	];
}

// Подпроект commands: fast — всегда, full — только с --full. files: true — команда получает изменённые файлы
// подпроекта по codePattern (в полном наборе — без файлов, на всю папку); нет таких файлов — шаг пропускается.
function commandSteps(unit, files) {
	const code = files.filter((file) => new RegExp(unit.codePattern ?? '.').test(file));
	const step = ({ name, cmd, files: withFiles }) => [
		label(unit, name),
		!withFiles || full ? () => command(unit, cmd) : code.length ? () => chunked(code, (list) => command(unit, cmd, list)) : null
	];
	return [
		...(unit.fast ?? []).map(step),
		...(full ? (unit.full ?? []).map(step) : []),
		...(full && unit.tests?.cmd ? [[label(unit, 'тесты'), hasTests(unit) ? () => (failed ? null : commandTests(unit)) : null]] : [])
	];
}

// Быстрый набор — подпроекты с изменениями; без изменений и в полном — все (typecheck идёт всегда).
const touched = units.filter((unit) => ownFiles(unit, changed).length);
const checked = full || !touched.length ? units : touched;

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
// Тесты — минуты: при красной статике их всё равно гонять заново. Поэтому тесты всех подпроектов — в конце.
steps.sort(([a], [b]) => Number(a.endsWith('тесты')) - Number(b.endsWith('тесты')));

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
	const summary = output.split('\n').filter((line) => /problems? \(|^Found \d+|^\s*Tests {2}\d|^=+ .*(passed|failed)/.test(line)).at(-1)?.trim() ?? '';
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
