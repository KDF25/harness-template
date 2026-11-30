// Общее для git-хуков, check.mjs и хуков Claude Code.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const FLAG_TTL_MS = 30 * 60 * 1000;
// Типы коммитов проверяет commit-msg; таблица для субагента — commit-writer.md (совпадение сверяет коммит шаблона).
export const COMMIT_TYPES = ['feat', 'fix', 'refactor', 'perf', 'style', 'test', 'docs', 'build', 'ci', 'chore', 'revert'];
const LOCAL_ENV = [
	'GIT_ALTERNATE_OBJECT_DIRECTORIES',
	'GIT_CONFIG',
	'GIT_CONFIG_PARAMETERS',
	'GIT_CONFIG_COUNT',
	'GIT_OBJECT_DIRECTORY',
	'GIT_DIR',
	'GIT_WORK_TREE',
	'GIT_IMPLICIT_WORK_TREE',
	'GIT_GRAFT_FILE',
	'GIT_INDEX_FILE',
	'GIT_NO_REPLACE_OBJECTS',
	'GIT_REPLACE_REF_BASE',
	'GIT_PREFIX',
	'GIT_SHALLOW_FILE',
	'GIT_COMMON_DIR',
	'GIT_QUARANTINE_PATH'
];

export const slash = (path) => path.replaceAll('\\', '/');

// Подпроекты репо: harness/check.json — { "units": [{ name, dir, stack, …команды стека }] }.
// Старый формат (команды без units) — один подпроект в корне, стек — git config harness.stack.
// dir — папка от корня через «/», '' — корень. Пути внутри настроек подпроекта — от его папки.
export function readUnits(top) {
	const file = join(top, 'harness', 'check.json');
	if (!existsSync(file)) return [];
	const config = JSON.parse(readFileSync(file, 'utf8'));
	if (!Array.isArray(config.units)) {
		return [{ ...config, name: config.name ?? '', dir: '', stack: config.stack ?? tryGitClean(top, ['config', '--get', 'harness.stack']) ?? '' }];
	}
	return config.units.map((unit) => {
		const dir = slash(unit.dir ?? '').replace(/^\.\/?|\/+$/g, '');
		return { ...unit, dir, name: unit.name ?? dir };
	});
}

// Подпроект файла (путь от корня): самая длинная подходящая папка, корневой — если других нет.
export function unitOf(units, file) {
	return (
		units
			.filter((unit) => !unit.dir || file === unit.dir || file.startsWith(`${unit.dir}/`))
			.sort((a, b) => b.dir.length - a.dir.length)[0] ?? null
	);
}

// Путь от папки подпроекта.
export const inUnit = (unit, file) => (unit.dir ? file.slice(unit.dir.length + 1) : file);

// Из папки подпроекта — к корню репо: '' для корня, '../' для frontend, '../../' для apps/web.
export const upFrom = (unit) => (unit.dir ? `${unit.dir.split('/').map(() => '..').join('/')}/` : '');

// Папка правил линтера подпроекта от корня: harness/lint или harness/lint/<dir>.
export const lintDir = (unit) => (unit.dir ? `harness/lint/${unit.dir}` : 'harness/lint');

// ESLint харнеса: конфиг и список старых нарушений. Починенное старое — не ошибка.
// Списка нет — строже: ругаемся на всё (с флагом на отсутствующий файл ESLint падает).
// Пути — от папки подпроекта: ESLint запускается из неё.
export function lintArgs(top, unit = { dir: '' }) {
	const dir = lintDir(unit);
	const up = upFrom(unit);
	const list = `${dir}/suppressions.json`;
	const known = existsSync(join(top, list)) ? ['--suppressions-location', `${up}${list}`, '--pass-on-unpruned-suppressions'] : [];
	return ['-c', `${up}${dir}/eslint.harness.js`, ...known];
}

// Для чужого репо и запуска инструментов: git кладёт в окружение хука пути своего репо.
export function cleanEnv() {
	const env = { ...process.env };
	for (const key of LOCAL_ENV) delete env[key];
	return env;
}

// Свой репо хука: окружение не чистить (GIT_INDEX_FILE у частичных коммитов указывает на временный индекс).
export const git = (args, options = {}) =>
	execFileSync('git', args, {
		encoding: 'utf8',
		maxBuffer: 256 * 1024 * 1024,
		stdio: ['ignore', 'pipe', 'pipe'],
		...options
	});
export const tryGit = (args, options) => {
	try {
		return git(args, options).trim();
	} catch {
		return null;
	}
};
export const gitClean = (cwd, args) => git(args, { cwd, env: cleanEnv() });
export const tryGitClean = (cwd, args) => tryGit(args, { cwd, env: cleanEnv() });

export const isAgent = () => Boolean(process.env.CLAUDECODE || process.env.HARNESS_AGENT);
export const role = () => tryGit(['config', '--get', 'harness.role']) || 'project';
export const toplevel = () => tryGit(['rev-parse', '--show-toplevel']);

export const normalize = (path) => slash(path).toLowerCase().replace(/\/+$/, '');
export const stateDir = (path) =>
	join(homedir(), '.harness-state', createHash('sha256').update(normalize(path)).digest('hex').slice(0, 16));

// Корень не определился — флага нет: в сомнительном случае отказ.
export function hasFlag(name, path = toplevel()) {
	if (!path) return false;
	const file = join(stateDir(path), name);
	return existsSync(file) && Date.now() - statSync(file).mtimeMs < FLAG_TTL_MS;
}

export function templateDir() {
	const own = tryGit(['config', '--get', 'harness.template']);
	if (own) return own;
	const top = toplevel();
	if (!top) return null;
	return role() === 'template' ? top : tryGitClean(top, ['config', '--get', 'harness.template']);
}

export function readManifest() {
	const dir = templateDir();
	const file = dir && join(dir, 'scripts', 'manifest.json');
	if (!file || !existsSync(file)) refuse('не найден манифест шаблона', 'проверь git config harness.template');
	return JSON.parse(readFileSync(file, 'utf8'));
}

// Причина и что делать — всегда: на молчаливый отказ агент ищет обход.
export function refuse(reason, action) {
	console.error(`harness: ${reason}`);
	if (action) console.error(`  → ${action}`);
	if (isAgent()) console.error('  → Не обходить. Сообщи владельцу и остановись.');
	process.exit(1);
}

export function refuseAgentCommit() {
	if (isAgent() && !hasFlag('commit')) refuse('агент коммитит только через /commit', 'попроси владельца набрать /commit');
}

// Вывод git diff -U0: строки «+» считаются по заголовкам @@, иначе добавленная строка «++ x» похожа на заголовок файла.
export function addedLines(diff) {
	const result = [];
	let file = null;
	let left = { old: 0, new: 0 };
	let line = 0;
	for (const text of diff.split('\n')) {
		if (left.old > 0 && text.startsWith('-')) {
			left.old -= 1;
		} else if (left.new > 0 && text.startsWith('+')) {
			result.push({ file, line, text: text.slice(1) });
			left.new -= 1;
			line += 1;
		} else if (text.startsWith('+++ ')) {
			file = text.slice(4).replace(/\t$/, '').replace(/^"?b\//, '').replace(/"$/, '');
		} else {
			const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
			if (!hunk) continue;
			left = { old: Number(hunk[1] ?? 1), new: Number(hunk[3] ?? 1) };
			line = Number(hunk[2]);
		}
	}
	return result;
}

export function findMarker(text, manifest) {
	const lower = text.toLowerCase();
	const literal = manifest.markers.find((marker) => lower.includes(marker.toLowerCase()));
	if (literal) return literal;
	const pattern = manifest.patterns.map((source) => new RegExp(source, 'i').exec(text)).find(Boolean);
	return pattern ? pattern[0] : null;
}

export function underRoots(file, roots) {
	return roots
		.map((root) => root.replace(/^\//, ''))
		.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root));
}

// Коммит в main — быстрая проверка; пуш в main — полный набор (зелёный на том же коде не повторяется).
export function runCheck(cwd, { full = true } = {}) {
	const what = full ? 'полный набор' : 'быстрая проверка';
	const script = join(cwd, 'harness', 'bin', 'check.mjs');
	if (!existsSync(script)) refuse(`нет harness/bin/check.mjs — ${what} не запустить`, 'прокинь обвязку (install.mjs link)');
	try {
		execFileSync(process.execPath, [script, ...(full ? ['--full'] : [])], { cwd, env: cleanEnv(), stdio: 'inherit' });
	} catch {
		refuse(full ? 'полный набор не прошёл' : 'быстрая проверка не прошла', 'исправь ошибки выше; в main попадает только проверенное');
	}
}

// Ключ полного набора — содержимое файлов проекта, а не дифф от HEAD: он одинаковый
// до коммита и после, поэтому пуш после зелёного прогона его не повторяет.
export function contentHash(top) {
	const files = gitClean(top, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
	const hash = createHash('sha256');
	for (const file of [...new Set(files)].sort()) {
		const path = resolve(top, file);
		if (!existsSync(path) || statSync(path).isDirectory()) continue;
		hash.update(file).update('\0').update(readFileSync(path)).update('\0');
	}
	return hash.digest('hex');
}

// Изменённое в рабочей папке и уже закоммиченное в ветке: при пуше рабочая папка чистая.
export function changedFiles(top) {
	const lists = [
		['diff', '--name-only', '-z', '--diff-filter=ACMR', 'HEAD'],
		['ls-files', '--others', '--exclude-standard', '-z']
	];
	const base = tryGitClean(top, ['merge-base', 'HEAD', 'origin/main']);
	if (base) lists.push(['diff', '--name-only', '-z', '--diff-filter=ACMR', base, 'HEAD']);
	const files = lists.flatMap((args) => gitClean(top, args).split('\0').filter(Boolean));
	return [...new Set(files)].map(slash).filter((file) => existsSync(join(top, file)));
}

// Хеш текущих изменений: /commit сверяет его с последним зелёным /check.
export function diffHash(top) {
	const hash = createHash('sha256').update(gitClean(top, ['diff', 'HEAD', '--binary', '--no-ext-diff', '--no-color']));
	const untracked = gitClean(top, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean).sort();
	for (const file of untracked) {
		hash.update(file).update('\0').update(readFileSync(resolve(top, file)));
	}
	return hash.digest('hex');
}
