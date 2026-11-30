// git pre-commit, роль по git config harness.role. Везде: агент без флага commit → отказ.
// Проект: охрана от утечек обвязки, ESLint харнеса, в main — быстрая проверка. Харнес: пути по манифесту,
// пределы закона, списки exclude, enforcement, шапки записей знания, gitleaks, lint. Шаблон: типы коммитов,
// gitleaks, записи catalog, доки (scripts/check-docs.mjs).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkRecord } from '../hooks/knowledge.mjs';
import {
	addedLines,
	COMMIT_TYPES,
	cleanEnv,
	findMarker,
	git,
	inUnit,
	lintArgs,
	lintDir,
	readManifest,
	readUnits,
	refuse,
	refuseAgentCommit,
	role,
	runCheck,
	templateDir,
	toplevel,
	tryGit,
	tryGitClean,
	underRoots,
	unitOf
} from './lib.mjs';

const ESLINT = join('node_modules', 'eslint', 'bin', 'eslint.js');
const top = toplevel();

const staged = (filter = 'ACMR') =>
	git(['diff', '--cached', '--name-only', '-z', '--no-renames', `--diff-filter=${filter}`])
		.split('\0')
		.filter(Boolean);

// cwd — папка подпроекта (от корня, '' — корень): ESLint, его конфиг и пути файлов — от неё.
function eslint(files, config, cwd = '') {
	if (!existsSync(join(top, cwd, ESLINT))) refuse(`нет eslint в ${cwd ? `${cwd}/` : ''}node_modules`, 'поставь зависимости проекта');
	for (let i = 0; i < files.length; i += 100) {
		try {
			execFileSync(process.execPath, [ESLINT, ...config, '--no-warn-ignored', '--quiet', ...files.slice(i, i + 100)], {
				cwd: join(top, cwd),
				env: cleanEnv(),
				stdio: 'inherit'
			});
		} catch {
			refuse('ESLint нашёл ошибки в коммите', 'исправь ошибки выше');
		}
	}
}

// Утилита, без которой проверка секретов не состоится, — обязательна.
function gitleaks() {
	try {
		execFileSync('gitleaks', ['git', '--staged', '--pre-commit', '--no-banner', '--redact', '--log-level', 'error', top], {
			stdio: ['ignore', 'inherit', 'inherit']
		});
	} catch (error) {
		if (error.code === 'ENOENT') refuse('gitleaks не найден', 'поставь (SETUP шаг 0) или перезапусти терминал');
		refuse('gitleaks нашёл секрет в коммите', 'убери секрет; токены — только через env');
	}
}

// Запись с ошибкой в шапке молча не подставится агенту — отказ сразу. Текст — из индекса, как уйдёт в коммит.
function checkRecords(dir, { stacksDir, projectFiles = null }) {
	const stacks = existsSync(stacksDir) ? readdirSync(stacksDir) : [];
	const errors = git(['ls-files', '-z', '--', dir])
		.split('\0')
		.filter((file) => file.endsWith('.md'))
		.flatMap((file) => checkRecord(stagedText(file) ?? '', { stacks, projectFiles }).map((error) => `${file}: ${error}`));
	if (!errors.length) return;
	for (const error of errors.slice(0, 20)) console.error(`  ${error}`);
	refuse(`записи знания с ошибками: ${errors.length}`, 'исправь шапки записей выше');
}

function guardLeaks() {
	const manifest = readManifest();
	const files = staged();
	const own = [...manifest.roots, ...manifest.projectOnly, ...manifest.foreignRoots];
	const leaked = files.filter((file) => underRoots(file, own));
	if (leaked.length) refuse(`в коммит проекта попали файлы обвязки: ${leaked.join(', ')}`, 'git restore --staged <файл>');

	const named = files.filter((file) => findMarker(file, manifest));
	if (named.length) refuse(`след обвязки в имени файла: ${named.join(', ')}`, 'переименуй файл');

	const diff = git(['diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--text']);
	const hits = addedLines(diff)
		.map((added) => ({ ...added, marker: findMarker(added.text, manifest) }))
		.filter((added) => added.marker);
	if (!hits.length) return;
	for (const hit of hits.slice(0, 10)) console.error(`  ${hit.file}:${hit.line} — «${hit.marker}»`);
	refuse(`следы обвязки в добавленных строках: ${hits.length}`, 'убери их; законный код — поправь маркеры в манифесте');
}

function commitProject() {
	guardLeaks();

	// ESLint харнеса — по подпроектам Node: свой конфиг в harness/lint[/<папка>], запуск из папки подпроекта.
	const code = staged().filter((file) => /\.(ts|tsx)$/.test(file));
	const units = readUnits(top);
	if (code.length && !units.length) console.error('harness: в этой папке нет обвязки — ESLint харнеса не запущен');
	for (const unit of units.filter((item) => (item.kind ?? 'node') === 'node')) {
		const own = code.filter((file) => unitOf(units, file) === unit).map((file) => inUnit(unit, file));
		if (!own.length) continue;
		if (existsSync(join(top, lintDir(unit), 'eslint.harness.js'))) eslint(own, lintArgs(top, unit), unit.dir);
		else console.error(`harness: нет ${lintDir(unit)}/eslint.harness.js — ESLint харнеса не запущен`);
	}

	// Полный набор — на пуше в main; коммиту хватает быстрой проверки.
	if (tryGit(['symbolic-ref', '--short', '-q', 'HEAD']) === 'main') runCheck(top, { full: false });

	const drafts = join(top, 'harness', 'knowledge', '_drafts');
	const count = existsSync(drafts) ? readdirSync(drafts).filter((name) => name.endsWith('.md')).length : 0;
	if (count) console.error(`harness: в _drafts ${count} черновиков`);
}

const stagedText = (file) => tryGit(['show', `:${file}`]);

function checkLimits() {
	for (const [file, limit] of [['AGENTS.md', 100], ['harness/INVARIANTS.md', 80]]) {
		const text = stagedText(file);
		const lines = text ? text.split('\n').length : 0;
		if (lines > limit) refuse(`${file}: ${lines} строк, предел ${limit}`, 'сократи: закон короткий');
	}
}

async function checkLists(manifest) {
	const dir = templateDir();
	const lists = await import(pathToFileURL(join(dir, 'scripts', 'lists.mjs')).href);
	const projectDir = tryGitClean(top, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
	const harnessDir = tryGit(['rev-parse', '--path-format=absolute', '--git-common-dir']);
	for (const [path, expected] of [
		[projectDir, lists.projectExclude(manifest)],
		[harnessDir, lists.harnessWhitelist(manifest)]
	]) {
		const file = join(path, 'info', 'exclude');
		const actual = existsSync(file) ? lists.readBlock(readFileSync(file, 'utf8')) : null;
		if (!actual || actual.join('\n') !== expected.join('\n')) {
			refuse(`${file} расходится с манифестом`, 'перезапусти install.mjs link');
		}
	}
}

// Правило, на которое ссылается подтверждённая запись, должно существовать.
function checkEnforcement() {
	const lint = git(['ls-files', '-z', '--', 'harness/lint'])
		.split('\0')
		.filter((file) => /\.m?js$/.test(file))
		.map((file) => stagedText(file) ?? '')
		.join('\n');
	const records = git(['ls-files', '-z', '--', 'harness/knowledge']).split('\0').filter((file) => file.endsWith('.md'));
	for (const file of records) {
		const text = stagedText(file) ?? '';
		const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
		if (!/^status:\s*verified\s*$/m.test(head)) continue;
		const value = /^enforcement:\s*(\S+)/m.exec(head)?.[1] ?? 'none';
		const [kind, name] = value.split(':');
		const exists =
			kind === 'eslint' ? lint.includes(`"${name.replace(/^harness\//, '')}"`) || lint.includes(`'${name.replace(/^harness\//, '')}'`) :
			kind === 'aegis' ? Boolean(git(['ls-files', '--', `.aegis/rules/**/${name}.*`, `.aegis/rules/${name}.*`]).trim()) :
			true;
		if (!exists) refuse(`${file}: правила ${value} нет`, 'добавь правило или поставь enforcement: none');
	}
}

async function commitHarness() {
	const manifest = readManifest();
	const outside = staged('ACMRD').filter(
		(file) => !underRoots(file, manifest.roots) || manifest.harnessExclude.some((path) => `/${file}`.startsWith(path))
	);
	const added = outside.filter((file) => stagedText(file) !== null);
	if (added.length) refuse(`в коммите харнеса чужие файлы: ${added.join(', ')}`, 'добавляй только через harness/bin/stage.mjs');
	checkLimits();
	await checkLists(manifest);
	checkEnforcement();
	gitleaks();
	const projectFiles = (tryGitClean(top, ['ls-files']) ?? '').split('\n').filter(Boolean);
	checkRecords('harness/knowledge', { stacksDir: join(templateDir() ?? '', 'stacks'), projectFiles });
	const code = staged().filter((file) => /^harness\/.*\.(mjs|js)$/.test(file) && existsSync(join(top, file)));
	// Код обвязки проходит lint проекта: его `eslint .` видит harness/. Подпроекты в папках корневой
	// harness/ не линтят — и проверять его нечем: в корне нет ни eslint, ни конфига.
	const units = readUnits(top);
	const nested = units.length > 0 && units.every((unit) => unit.dir);
	if (code.length && nested && !existsSync(join(top, ESLINT))) console.error('harness: подпроекты в папках — lint кода обвязки не нужен');
	else if (code.length) eslint(code, []);
}

// Типы коммитов записаны дважды: в хуке (проверяет) и у субагента (объясняет).
function checkCommitTypes() {
	const file = 'core/.claude/agents/commit-writer.md';
	const text = stagedText(file);
	if (text === null) return;
	const rows = text.split('\n').filter((line) => /^\| `[a-z]+`/.test(line));
	const documented = rows.flatMap((line) => [...line.split('|')[1].matchAll(/`([a-z]+)`/g)].map(([, type]) => type));
	if ([...documented].sort().join() !== [...COMMIT_TYPES].sort().join()) {
		refuse(`типы коммитов расходятся: ${file} — ${documented.join(', ')}; хук — ${COMMIT_TYPES.join(', ')}`, 'приведи таблицу и COMMIT_TYPES в lib.mjs к одному списку');
	}
}

// Доки шаблона против кода (пути, ссылки, README механики, предел system.md) — по индексу: что уходит в коммит.
// Сам скрипт проверки грузится из рабочей папки.
async function checkDocs() {
	const docs = await import(pathToFileURL(join(top, 'scripts', 'check-docs.mjs')).href);
	const errors = docs.checkDocs(top, { source: docs.indexSource(top) });
	if (!errors.length) return;
	for (const error of errors.slice(0, 20)) console.error(`  ${error}`);
	refuse(`доки расходятся с кодом: ${errors.length}`, 'поправь доки или README механики; node scripts/check-docs.mjs');
}

async function commitTemplate() {
	checkCommitTypes();
	gitleaks();
	checkRecords('catalog', { stacksDir: join(top, 'stacks') });
	await checkDocs();
}

refuseAgentCommit();
if (!top) refuse('не определился корень репо');
const kind = role();
if (kind === 'harness') await commitHarness();
else if (kind === 'template') await commitTemplate();
else commitProject();
