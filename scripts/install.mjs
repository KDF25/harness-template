#!/usr/bin/env node
// Установка обвязки в проект. SETUP шаги 2–3.
//   prepare — копирует core + стек в $H (существующие файлы не трогает) и стейджит их. Коммитит владелец.
//   link    — exclude → белый список → конфиг git → файлы в $P (из индекса $H) → junction. Не коммитит и не удаляет.
//   update  — общие файлы шаблона → уже прокинутый проект. Проектные файлы не трогает, только показывает отличия.
//             --prune — удалить общие файлы, которых в шаблоне больше нет (только папки шаблона, см. PRUNABLE).
// node install.mjs prepare|link|update --project <P> --harness <H> --stack <имя> [--dry-run] [--prune]
//   один подпроект в корне — --stack <имя>; несколько в папках — --unit <папка>=<стек> на каждый (один агент, одна обвязка).
import { execFileSync } from 'node:child_process';
import {
	appendFileSync,
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withForbidden } from './forbidden.mjs';
import { BEGIN, END, harnessAttributes, harnessWhitelist, projectExclude, STACK_FILES } from './lists.mjs';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(readFileSync(join(TEMPLATE, 'scripts/manifest.json'), 'utf8'));

// Общие файлы: хозяин — шаблон, update их перезаписывает. Остальное — проектное.
const SHARED = ['harness/githooks/', 'harness/hooks/', 'harness/bin/', '.agents/skills/', '.claude/agents/', '.claude/settings.json'];
const isShared = (file) => SHARED.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root));
// Папки целиком шаблона: лишнее в них удаляет update --prune. В скиллах и агентах бывают проектные — их только показываем.
const PRUNABLE = ['harness/githooks/', 'harness/hooks/', 'harness/bin/'];

class InstallError extends Error {}
const fail = (message) => {
	throw new InstallError(message);
};
const slash = (path) => path.replaceAll('\\', '/');

// Переменные git из окружения хука или чужого вызова увели бы команду в другой репо.
const cleanEnv = () => {
	const env = { ...process.env };
	for (const key of Object.keys(env)) {
		if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|OBJECT_DIRECTORY)$/i.test(key)) delete env[key];
	}
	return env;
};
const git = (args, cwd) =>
	execFileSync('git', args, { cwd, env: cleanEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const tryGit = (args, cwd) => {
	try {
		return git(args, cwd).trim();
	} catch {
		return null;
	}
};

function parseArgs(argv) {
	const [command, ...rest] = argv;
	const options = { command, dryRun: false, prune: false, unit: [] };
	for (let i = 0; i < rest.length; i += 1) {
		const name = rest[i];
		if (name === '--dry-run') {
			options.dryRun = true;
			continue;
		}
		if (name === '--prune') {
			options.prune = true;
			continue;
		}
		if (!['--project', '--harness', '--stack', '--unit'].includes(name)) fail(`неизвестный параметр: ${name}`);
		i += 1;
		if (!rest[i]) fail(`нет значения у ${name}`);
		if (name === '--unit') options.unit.push(rest[i]);
		else options[name.slice(2)] = rest[i];
	}
	if (!['prepare', 'link', 'update'].includes(command)) fail('первая команда: prepare, link или update');
	if (options.prune && command !== 'update') fail('--prune — только для update');
	for (const key of ['project', 'harness']) if (!options[key]) fail(`нужен --${key}`);
	if (Boolean(options.stack) === Boolean(options.unit.length)) fail('нужен либо --stack <стек> (подпроект в корне), либо --unit <папка>=<стек> на каждый подпроект');
	options.units = options.stack ? [{ dir: '', stack: options.stack }] : options.unit.map(parseUnit);
	const dirs = options.units.map((unit) => unit.dir);
	if (new Set(dirs).size !== dirs.length) fail('две --unit с одной папкой');
	options.project = resolve(options.project);
	options.harness = resolve(options.harness);
	return options;
}

// --unit frontend=frontend-next-fsd: папка от корня проекта (через «/», без ./) и стек.
function parseUnit(value) {
	const match = /^([^=]+)=([\w-]+)$/.exec(value);
	if (!match) fail(`--unit ${value}: нужно <папка>=<стек>`);
	const dir = slash(match[1]).replace(/^\.\/|\/+$/g, '');
	if (!dir || dir === '.' || dir.split('/').includes('..') || dir.startsWith('harness')) fail(`--unit ${value}: папка подпроекта — внутри проекта, не корень и не harness`);
	return { dir, stack: match[2] };
}

const nested = (units) => units.some((unit) => unit.dir);
// Куда кладётся файл стека: у подпроекта в папке правила линтера — в harness/lint/<папка>; check.json собирается из всех.
const stackTarget = (unit, to) => (!unit.dir ? to : to === 'harness/check.json' ? null : to.replace('harness/lint/', `harness/lint/${unit.dir}/`));
// Конфиг ESLint обвязки импортирует конфиг проекта из корня; у подпроекта в папке — из его папки.
function stackContent(unit, from, source) {
	const text = readFileSync(source, 'utf8');
	if (from !== 'eslint.rules.mjs' || !unit.dir) return text;
	const up = '../'.repeat(2 + unit.dir.split('/').length);
	return text.replace(/(["'])\.\.\/\.\.\/(eslint\.config\.[cm]?js)\1/, (all, quote, name) => `${quote}${up}${unit.dir}/${name}${quote}`);
}
// harness/check.json подпроектов: { units: [{ name, dir, stack, …check.json стека }] } — пути внутри — от папки подпроекта.
function unitsCheck(units) {
	const list = units.map(({ dir, stack }) => ({ name: dir, dir, stack, ...JSON.parse(readFileSync(join(TEMPLATE, 'stacks', stack, 'check.json'), 'utf8')) }));
	return `${JSON.stringify({ units: list }, null, '\t')}\n`;
}

function checkRepos({ project, harness, units }) {
	for (const [name, path] of [['проект', project], ['харнес', harness]]) {
		if (!existsSync(join(path, '.git'))) fail(`${name}: ${path} — не корень git-репо`);
	}
	if (!lstatSync(join(project, '.git')).isDirectory()) fail('проект — linked worktree; ставить в основную папку');
	if (realpathSync(project) === realpathSync(harness)) fail('проект и харнес — одна папка');
	for (const { dir, stack } of units) {
		if (!existsSync(join(TEMPLATE, 'stacks', stack, 'AGENTS.stack.md'))) fail(`стек ${stack} не заполнен (нет AGENTS.stack.md)`);
		if (dir && !existsSync(join(project, dir))) fail(`нет папки подпроекта ${dir} в ${slash(project)}`);
	}
}

function walk(dir, base = dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		return entry.isDirectory() ? walk(path, base) : [relative(base, path)];
	});
}

// Таблица «Запрещено механически» — единственное, что update меняет в проектном файле.
async function refreshForbidden(path, dryRun) {
	if (!existsSync(path)) return false;
	const text = readFileSync(path, 'utf8');
	const next = await withForbidden(text, TEMPLATE);
	if (next === text) return false;
	if (!dryRun) writeFileSync(path, next);
	return true;
}

async function prepare(options) {
	const { harness, units, dryRun } = options;
	if (tryGit(['config', '--get', 'core.worktree'], harness)) {
		fail('харнес уже прокинут (core.worktree задан) — для правок шаблона есть update');
	}
	const core = join(TEMPLATE, 'core');
	const created = [];
	const kept = [];
	for (const file of walk(core)) {
		const target = join(harness, file);
		if (existsSync(target)) {
			kept.push(file);
			continue;
		}
		created.push(file);
		if (dryRun) continue;
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(join(core, file), target);
	}
	const put = (to, text) => {
		const target = join(harness, to);
		if (existsSync(target)) {
			kept.push(to);
			return;
		}
		created.push(to);
		if (dryRun) return;
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, text);
	};
	for (const unit of units) {
		for (const [from, to] of STACK_FILES) {
			const source = join(TEMPLATE, 'stacks', unit.stack, from);
			const target = stackTarget(unit, to);
			if (existsSync(source) && target) put(target, stackContent(unit, from, source));
		}
	}
	if (nested(units)) put('harness/check.json', unitsCheck(units));
	// Часть стека дописывается только в только что созданный файл: повторный запуск не задваивает её.
	// Подпроекты в папках — разделом на каждый: «Подпроект `frontend/` — стек …», заголовки стека на уровень ниже.
	for (const [from, to] of [['AGENTS.stack.md', 'AGENTS.md'], ['INVARIANTS.stack.md', 'harness/INVARIANTS.md']]) {
		if (!created.map(slash).includes(to)) continue;
		for (const { dir, stack } of units) {
			const source = join(TEMPLATE, 'stacks', stack, from);
			if (!existsSync(source)) continue;
			const text = readFileSync(source, 'utf8');
			const part = dir ? `## Подпроект \`${dir}/\` — стек ${stack}\n\n${text.replace(/^## /gm, '### ')}` : text;
			if (!dryRun) appendFileSync(join(harness, to), `\n${part}`);
		}
	}
	console.log(`создано: ${created.length}, оставлено как есть: ${kept.length}`);
	for (const file of kept.filter((name) => !name.endsWith('.gitkeep'))) console.log(`  оставлен ${slash(file)}`);
	if (dryRun) return;
	await refreshForbidden(join(harness, 'harness/INVARIANTS.md'), dryRun);
	git(['add', '-A'], harness);
	console.log(`Файлы застейджены в ${slash(harness)}. Дальше link; коммит («feat: harness init») — за владельцем.`);
}

function managedBlock(path, lines, dryRun) {
	const current = existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : '';
	const start = current.indexOf(BEGIN);
	const end = current.indexOf(END);
	if ((start === -1) !== (end === -1) || end < start) fail(`${path}: повреждён блок ${BEGIN}`);
	const block = [BEGIN, ...lines, END].join('\n');
	const rest =
		start === -1 ? current.trimEnd() : (current.slice(0, start) + current.slice(end + END.length)).trimEnd();
	if (dryRun) return;
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${rest ? `${rest}\n` : ''}${block}\n`);
}

// Списки из манифеста: link пишет их при установке, update — после правки манифеста.
function writeLists({ project, harness, dryRun }) {
	const gitDir = (repo) => resolve(repo, git(['rev-parse', '--git-common-dir'], repo).trim());
	managedBlock(join(gitDir(project), 'info', 'exclude'), projectExclude(MANIFEST), dryRun);
	managedBlock(join(gitDir(harness), 'info', 'exclude'), harnessWhitelist(MANIFEST), dryRun);
	managedBlock(join(gitDir(harness), 'info', 'attributes'), harnessAttributes(), dryRun);
}

function checkLink({ project, harness }) {
	if (!git(['ls-files'], harness).trim()) fail('в харнесе нет файлов — сначала prepare');
	const worktree = tryGit(['config', '--get', 'core.worktree'], harness);
	if (worktree && resolve(worktree) !== project) fail(`харнес привязан к другой папке: ${worktree}`);
	const hooksPath = tryGit(['config', '--get', 'core.hooksPath'], project);
	if (hooksPath && resolve(project, hooksPath) !== join(project, 'harness', 'githooks')) {
		fail(`у проекта свой core.hooksPath: ${hooksPath}`);
	}
	const tracked = tryGit(['ls-files', '--', ...MANIFEST.roots.map((root) => root.replace(/^\//, ''))], project);
	if (tracked) fail(`проект отслеживает файлы обвязки, спрятать нельзя:\n${tracked}`);

	const files = git(['ls-files', '-z'], harness).split('\0').filter(Boolean);
	const roots = MANIFEST.roots.map((root) => root.slice(1));
	const outside = files.filter((file) => !roots.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root)));
	if (outside.length) fail(`в индексе харнеса файлы вне манифеста:\n${outside.join('\n')}`);

	// checkout -f перезапишет файлы: правки, которых нет в индексе, не терять.
	// --no-filters нельзя: переводы строк приводит git, поэтому сверяется хеш с фильтрами.
	const changed = files.filter((file) => {
		const path = join(project, file);
		if (!existsSync(path)) return false;
		const actual = tryGit(['hash-object', `--path=${file}`, '--', path], harness);
		return actual !== tryGit(['rev-parse', `:${file}`], harness);
	});
	if (changed.length) fail(`в проекте уже есть другие версии этих файлов:\n${changed.join('\n')}`);
}

// prepare стейджит файлы, а link выкладывает их из индекса: правки песочницы после prepare
// иначе теряются (P-098). Пока харнес не привязан к проекту, его папка — сама песочница.
function stageSandbox({ harness, dryRun }) {
	if (tryGit(['config', '--get', 'core.worktree'], harness)) return;
	const pending = git(['status', '--porcelain', '--untracked-files=all'], harness)
		.split('\n')
		.filter((line) => line && line[1] !== ' ');
	if (!pending.length) return;
	console.log(`правки песочницы вне индекса — подхватываю (${pending.length}):`);
	for (const line of pending) console.log(`  ${line.slice(3)}`);
	if (!dryRun) git(['add', '-A'], harness);
}

function link(options) {
	const { project, harness, units, dryRun } = options;
	stageSandbox(options);
	checkLink(options);
	const before = git(['status', '--porcelain'], project);

	// exclude — до появления файлов в проекте.
	writeLists(options);

	const hooks = slash(join(project, 'harness', 'githooks'));
	const config = [
		[harness, 'core.worktree', slash(project)],
		[harness, 'core.hooksPath', hooks],
		[harness, 'harness.role', 'harness'],
		[harness, 'status.showUntrackedFiles', 'no'],
		[project, 'core.hooksPath', hooks],
		[project, 'harness.dir', slash(harness)],
		[project, 'harness.template', slash(TEMPLATE)],
		// Один подпроект в корне — harness.stack; в папках — harness.units (стеки и знание берутся из harness/check.json).
		nested(units) ? [project, 'harness.units', units.map(({ dir, stack }) => `${dir}=${stack}`).join(',')] : [project, 'harness.stack', units[0].stack]
	];
	for (const [repo, key, value] of config) {
		console.log(`${slash(repo)}: ${key} = ${value}`);
		if (!dryRun) git(['config', '--local', key, value], repo);
	}
	if (dryRun) return;

	git([`--git-dir=${join(harness, '.git')}`, 'checkout', '-f', '--', '.'], project);

	const skills = join(project, '.agents', 'skills');
	const junction = join(project, '.claude', 'skills');
	mkdirSync(skills, { recursive: true });
	mkdirSync(dirname(junction), { recursive: true });
	if (!existsSync(junction)) symlinkSync(skills, junction, 'junction');
	else if (realpathSync(junction) !== realpathSync(skills)) fail(`${junction} — не junction на .agents/skills`);

	const after = git(['status', '--porcelain'], project);
	if (after !== before) fail(`git проекта видит изменения:\n${after}`);
	// Вторая колонка — отличие рабочей папки от индекса; застейдженное до первого коммита — норма.
	const own = git([`--git-dir=${join(harness, '.git')}`, 'status', '--porcelain'], project)
		.split('\n')
		.filter((line) => line && line[1] !== ' ');
	if (own.length) fail(`git харнеса видит расхождения:\n${own.join('\n')}`);
	console.log('готово: git проекта обвязку не видит, файлы харнеса на месте');
	console.log(`Файлы песочницы в ${slash(harness)} (всё, кроме .git) можно удалить.`);
}

async function update(options) {
	const { project, harness, units, dryRun, prune } = options;
	const worktree = tryGit(['config', '--get', 'core.worktree'], harness);
	if (!worktree || resolve(worktree) !== project) fail('проект не прокинут — сначала link');
	writeLists(options);
	const same = (a, b) => readFileSync(a, 'utf8').replaceAll('\r\n', '\n') === readFileSync(b, 'utf8').replaceAll('\r\n', '\n');

	const core = join(TEMPLATE, 'core');
	const shared = walk(core).map(slash).filter((file) => isShared(file) && !file.endsWith('.gitkeep'));
	const stale = shared.filter((file) => !existsSync(join(project, file)) || !same(join(core, file), join(project, file)));
	const backup = join(homedir(), '.harness-state', 'backup', new Date().toISOString().replace(/[:.]/g, '-'));
	for (const file of stale) {
		const target = join(project, file);
		console.log(`${existsSync(target) ? 'обновлён' : 'новый   '}  ${file}`);
		if (dryRun) continue;
		if (existsSync(target)) {
			mkdirSync(dirname(join(backup, file)), { recursive: true });
			copyFileSync(target, join(backup, file));
		}
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(join(core, file), target);
	}

	if (await refreshForbidden(join(project, 'harness/INVARIANTS.md'), dryRun)) console.log('обновлена таблица «Запрещено механически»');

	// В проекте остались общие файлы, которых в шаблоне больше нет. Удаляю только с --prune и только в PRUNABLE.
	const known = new Set(shared);
	const extra = SHARED.flatMap((root) => {
		const path = join(project, root);
		return existsSync(path) && root.endsWith('/') ? walk(path).map((file) => root + slash(file)) : [];
	}).filter((file) => !known.has(file) && !file.endsWith('.gitkeep'));
	let pruned = 0;
	const harnessGit = (args) => git([`--git-dir=${join(harness, '.git')}`, ...args], project);
	for (const file of extra) {
		const prunable = PRUNABLE.some((root) => file.startsWith(root));
		if (!prune || !prunable) {
			console.log(`нет в шаблоне: ${file}${prune ? ' (проектный — не удаляю)' : ''}`);
			continue;
		}
		console.log(`удалён   ${file}`);
		pruned += 1;
		if (dryRun) continue;
		mkdirSync(dirname(join(backup, file)), { recursive: true });
		copyFileSync(join(project, file), join(backup, file));
		// Отслеживаемый — git rm -f (копия уже в бэкапе; удаление сразу в индексе харнеса), иначе просто файл
		if (harnessGit(['ls-files', '--', file]).trim()) harnessGit(['rm', '-q', '-f', '--', file]);
		else rmSync(join(project, file));
	}
	if (extra.some((file) => PRUNABLE.some((root) => file.startsWith(root))) && !prune) {
		console.log('лишние общие файлы удаляет update --prune');
	}

	const sameText = (text, path) => text.replaceAll('\r\n', '\n') === readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
	for (const unit of units) {
		for (const [from, to] of STACK_FILES) {
			const source = join(TEMPLATE, 'stacks', unit.stack, from);
			const place = stackTarget(unit, to);
			if (!place || !existsSync(source)) continue;
			const target = join(project, place);
			if (existsSync(target) && !sameText(stackContent(unit, from, source), target)) console.log(`проектный файл отличается от стека: ${place}`);
			if (!existsSync(target)) console.log(`в стеке новый проектный файл: ${place}`);
		}
	}
	console.log(`общих файлов: ${shared.length}, к обновлению: ${stale.length}${dryRun ? ' (пробный запуск)' : ''}`);
	if ((stale.length || pruned) && !dryRun) console.log(`прежние версии: ${slash(backup)}. Посмотри дифф, затем stage.mjs и коммит.`);
}

try {
	const options = parseArgs(process.argv.slice(2));
	checkRepos(options);
	if (options.command === 'prepare') await prepare(options);
	else if (options.command === 'link') link(options);
	else await update(options);
} catch (error) {
	if (!(error instanceof InstallError)) throw error;
	console.error(`install: ${error.message}`);
	process.exitCode = 1;
}
