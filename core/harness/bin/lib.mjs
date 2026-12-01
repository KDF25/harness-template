// Общее для check.mjs, test.mjs, finish.mjs: подпроекты и их настройки, квитанция тестов, счётчик повторов.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { addedLines, changedFiles, cleanEnv, gitClean, hasFlag, inUnit, isAgent, readUnits, slash, stateDir, tryGitClean, unitOf } from '../githooks/lib.mjs';

// rev-parse даёт букву диска как на диске (D:), а не как в cwd Git Bash (d:): от неё зависит, запустится ли vitest.
export const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);
if (!top) {
	console.error('не git-репо');
	process.exit(1);
}

// Подпроекты — harness/check.json (githooks/lib.mjs → readUnits). Старый формат — один подпроект в корне.
export const units = readUnits(top);
if (!units.length) {
	console.error('нет harness/check.json — прокинь обвязку (install.mjs link)');
	process.exit(1);
}
export const state = stateDir(top);
mkdirSync(state, { recursive: true });
// Подпроект Node (по умолчанию) — tsc, ESLint, prettier, vitest из его node_modules; commands — свои команды из check.json.
export const kindOf = (unit) => unit.kind ?? 'node';
export const unitCwd = (unit) => join(top, unit.dir);
export const bin = (unit, path) => join(top, unit.dir, 'node_modules', path);
export const label = (unit, name) => (unit.name ? `${unit.name}: ${name}` : name);
// TERM=dumb: rich (import-linter и др.) без прогресс-баров и жирного — в выводе только текст.
// PYTHONUTF8=1: Python на Windows пишет в канал в cp1251 и падает на кириллице (имена тестов, сообщения).
export const toolEnv = { ...cleanEnv(), FORCE_COLOR: '0', NO_COLOR: '1', TERM: 'dumb', PYTHONUTF8: '1' };

const readJson = (name, empty) => {
	try {
		return JSON.parse(readFileSync(join(state, name), 'utf8'));
	} catch {
		return empty;
	}
};
const writeJson = (name, value) => writeFileSync(join(state, name), JSON.stringify(value, null, '\t'));
const sha = (file) => createHash('sha256').update(readFileSync(join(top, file))).digest('hex');

// Важное из длинного вывода: имена упавших тестов и ошибки, а не хвост с дампом DOM.
// Строки «Error:» внутри логов приложения не берём: только с начала строки.
const KEY_LINE = /^\s*(FAIL|×|✗|✖)\s|^(\w*Error): |\berror TS\d+|^\[warn\]|^\s+\d+:\d+\s+error\s/;
export function digest(output) {
	const lines = output.split('\n');
	const key = lines.filter((line) => KEY_LINE.test(line)).map((line) => line.slice(0, 200));
	return (key.length ? key : lines.slice(-40)).slice(0, 60).join('\n');
}

// Не в папке флагов: она закрыта для агента, а лог ему нужен.
export function saveLog(name, output) {
	const log = join(tmpdir(), `${basename(top)}-${name}.log`);
	writeFileSync(log, output);
	return slash(log);
}

// --- Тесты: что гонять и что уже прогнано

// Шаблоны путей — от папки подпроекта: codePattern (код под тестами), tests.sharedPattern, tests.testPattern.
const unitTest = (file, read) => {
	const unit = unitOf(units, file);
	return unit ? read(unit, inUnit(unit, file)) : false;
};
const isShared = (file) =>
	unitTest(file, (unit, path) => Boolean(unit.tests?.sharedPattern) && new RegExp(unit.tests.sharedPattern).test(path));
export const isCode = (file) =>
	unitTest(file, (unit, path) => new RegExp(unit.codePattern ?? '^src/.*\\.(ts|tsx)$').test(path) && !path.endsWith('.d.ts'));

// fresh — прогнан и не менялся, red — последний прогон красный, stale — менялся или не прогонялся,
// shared — общее (моки, маршруты, переводы): касается почти всех тестов, проверяет CI.
export function testState(files = changedFiles(top)) {
	const receipt = readJson('tests.json', { files: {} });
	const result = { receipt, fresh: [], red: [], stale: [], shared: [] };
	for (const file of files.filter((name) => isCode(name) || isShared(name))) {
		const known = receipt.files[file];
		if (isShared(file)) result.shared.push(file);
		else if (!known || known.sha !== sha(file)) result.stale.push(file);
		else result[known.ok ? 'fresh' : 'red'].push(file);
	}
	return result;
}

export const isTest = (file) =>
	unitTest(file, (unit, path) => new RegExp(unit.tests?.testPattern ?? '\\.(test|spec)\\.tsx?$').test(path));
// dir — от корня репо; найденные тесты — тоже от корня.
const testsIn = (dir) =>
	existsSync(join(top, dir))
		? readdirSync(join(top, dir), { recursive: true })
				.map((name) => `${dir}/${slash(String(name))}`)
				.filter(isTest)
		: [];
const fromRoot = (unit, path) => (unit.dir ? `${unit.dir}/${path}` : path);

// Node: в ближайшей папке вверх, где есть тесты, но не выше слайса (src/слой/слайс).
// vitest related здесь не годится: одна сущность через общие импорты тянет треть набора. Дальние поломки ловит CI.
function sliceTests(unit, path) {
	for (let dir = dirname(path); dir.split('/').length >= 3; dir = dirname(dir)) {
		const found = testsIn(fromRoot(unit, dir));
		if (found.length) return found;
	}
	return [];
}

// mirror (Python): src/app/domain/breadth.py → tests/domain/test_breadth.py, иначе тесты ближайшей папки tests/domain… до tests.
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

// Тесты рядом с кодом: правило — tests.near подпроекта (slice по умолчанию, mirror).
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
	// Записи об удалённых файлах не нужны.
	for (const file of Object.keys(files)) if (!existsSync(join(top, file))) delete files[file];
	writeJson('tests.json', { at, ok, passed, failed, seconds, files });
}

const short = (files) => `${files.slice(0, 5).join(', ')}${files.length > 5 ? ` и ещё ${files.length - 5}` : ''}`;
const time = (iso) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function receiptLines(files = changedFiles(top)) {
	const { receipt, fresh, red, stale, shared } = testState(files);
	if (!fresh.length && !red.length && !stale.length && !shared.length) return ['–  тесты: кода в изменениях нет'];
	const last = receipt.at ? `последний прогон ${time(receipt.at)}: прошло ${receipt.passed}, упало ${receipt.failed}` : 'не запускались';
	const lines = [`${red.length ? 'ОШИБКА' : stale.length ? '!' : 'ok'}  тесты: ${last}`];
	if (red.length) lines.push(`   красные: ${short(red)}`);
	if (stale.length) lines.push(`   без прогона или изменились после него: ${short(stale)}`);
	if (shared.length) lines.push(`   общие файлы, их проверит CI: ${short(shared)}`);
	return lines;
}

// Сколько раз файл падал в общем прогоне и проходил отдельно: нестабильный тест всегда на виду.
export function countUnstable(files) {
	const counts = readJson('unstable.json', {});
	for (const file of files) counts[file] = (counts[file] ?? 0) + 1;
	writeJson('unstable.json', counts);
	return files.map((file) => `   нестабильный (${counts[file]}-й раз): ${file}`);
}

// Отключённые тесты среди добавленных строк: тест, который не запускается, ничего не проверяет.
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
		.map(({ file, line, text }) => `!  отключённый тест ${file}:${line} — ${text.trim().slice(0, 100)}`);
}

// --- Защита от цикла: только для агента. Счётчики снимает Stop — остановка и есть «сообщил владельцу».

// null — можно запускать; иначе прежний итог и сколько раз он уже получен.
export function repeated(name, key) {
	if (!isAgent() || hasFlag('check', top)) return null;
	const saved = readJson('loop.json', {})[name];
	return saved?.key === key ? saved : null;
}

// Полный набор агента — не больше двух за час: он идёт в фоне, и Stop между прогонами счётчик цикла снимает.
const HOUR_MS = 60 * 60 * 1000;
export function refuseFull(key) {
	if (!isAgent() || hasFlag('check', top) || hasFlag('commit', top)) return null;
	const runs = readJson('full.json', []).filter(({ at }) => Date.now() - Date.parse(at) < HOUR_MS);
	if (runs.some((run) => run.key === key)) return 'на этом состоянии кода полный набор уже запускался';
	if (runs.length >= 2) return 'полный набор уже запускался дважды за час';
	writeJson('full.json', [...runs, { key, at: new Date().toISOString() }]);
	return null;
}

// Прогон до тестов не дошёл — он дешёвый, в лимит не считаем.
export function forgetFull(key) {
	if (isAgent()) writeJson('full.json', readJson('full.json', []).filter((run) => run.key !== key));
}

export function remember(name, key, result) {
	if (!isAgent()) return;
	const all = readJson('loop.json', {});
	const runs = all[name]?.key === key ? all[name].runs + 1 : 1;
	writeJson('loop.json', { ...all, [name]: { key, runs, result } });
}
