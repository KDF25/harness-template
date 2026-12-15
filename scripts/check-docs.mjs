#!/usr/bin/env node
// Доки шаблона против кода: пути в доках и ссылки [..](путь) существуют, ссылки «system.md → «раздел»» ведут
// на заголовок, каждый файл механики с шапкой и назван в README своей папки, у каждой папки скилла есть SKILL.md.
// История (docs/history) не проверяется: она законно помнит старые пути; в планах (docs/plans) — только ссылки на разделы.
// node scripts/check-docs.mjs — ошибки и код 1; --staged — по индексу; --copy <папка> — копия для чата.
// pre-commit шаблона проверяет то, что уходит в коммит (индекс), а не рабочую папку.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STACK_FILES } from './lists.mjs';

export const SYSTEM_LIMIT = 250; // итог чистки 30.11 — 241 строка; поднимать только с записью в истории
export const MECHANICS = ['core/harness/hooks', 'core/harness/githooks', 'core/harness/bin'];
const PREFIXES = ['core', 'scripts', 'stacks', 'catalog', 'tests', 'docs', 'harness'];

// Откуда читать: рабочая папка или индекс git. Пути — от корня шаблона, через «/».
export function folderSource(top) {
	const full = (path) => join(top, path);
	return {
		exists: (path) => existsSync(full(path)),
		read: (path) => readFileSync(full(path), 'utf8').replaceAll('\r\n', '\n'),
		entries: (dir) =>
			existsSync(full(dir)) ? readdirSync(full(dir)).map((name) => ({ name, dir: statSync(join(full(dir), name)).isDirectory() })) : []
	};
}

export function indexSource(top) {
	const git = (args) => execFileSync('git', args, { cwd: top, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	const files = git(['ls-files', '-z']).split('\0').filter(Boolean);
	const set = new Set(files);
	const under = (dir) => files.filter((file) => file.startsWith(`${dir}/`));
	const cache = new Map();
	return {
		exists: (path) => set.has(path) || under(path).length > 0,
		read: (path) => {
			if (!cache.has(path)) cache.set(path, git(['show', `:${path}`]).replaceAll('\r\n', '\n'));
			return cache.get(path);
		},
		entries: (dir) => {
			const names = new Map();
			for (const file of under(dir)) {
				const [name, ...rest] = file.slice(dir.length + 1).split('/');
				names.set(name, names.get(name) || rest.length > 0);
			}
			return [...names].map(([name, isDir]) => ({ name, dir: isDir }));
		}
	};
}

export function docFiles(source) {
	return [
		'CLAUDE.md',
		'README.md',
		'SETUP.md',
		'docs/system.md',
		...source
			.entries('docs/plans')
			.filter((entry) => !entry.dir && entry.name.endsWith('.md'))
			.map((entry) => `docs/plans/${entry.name}`),
		...MECHANICS.map((dir) => `${dir}/README.md`)
	].filter((file) => source.exists(file));
}

// Пути из `кода`: только с известным началом и без подстановок; «\» считается «/».
export function pathsIn(text) {
	const found = [];
	for (const [, span] of text.matchAll(/`([^`\n]+)`/g)) {
		for (const [, path] of span.matchAll(new RegExp(`(?:^|[\\s("'=])((?:${PREFIXES.join('|')})[/\\\\][^\\s"'),;]*)`, 'g'))) {
			if (/[<>*${}|]/.test(path) || path.includes('…')) continue;
			found.push(path.replaceAll('\\', '/').replace(/:\d+(-\d+)?$/, '').replace(/[.:]+$/, ''));
		}
	}
	return found;
}

// Ссылки markdown на файлы: от папки документа, без внешних, якорей и блоков кода.
export function linksIn(text, file) {
	return [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/\]\(([^)\s]+)\)/g)]
		.map(([, target]) => decodeURI(target.split('#')[0]))
		.filter((target) => target && !/^[a-z]+:/i.test(target) && !target.startsWith('/'))
		.map((target) => posix.normalize(posix.join(posix.dirname(file), target)));
}

function pathExists(source, stacks, path) {
	const clean = path.replace(/\/$/, '');
	if (clean === 'harness' || source.exists(clean)) return true;
	if (!clean.startsWith('harness/')) return false;
	if (source.exists(`core/${clean}`)) return true;
	// Файл стека: install кладёт stacks/<стек>/<источник> в это место.
	if (STACK_FILES.some(([from, to]) => to === clean && stacks.some((stack) => source.exists(`stacks/${stack}/${from}`)))) return true;
	// harness/<правило> — имя правила ESLint обвязки, не путь.
	const rule = /^harness\/([a-z0-9-]+)$/.exec(clean)?.[1];
	if (!rule) return false;
	return stacks.some((stack) =>
		source
			.entries(`stacks/${stack}`)
			.some((entry) => entry.name.endsWith('.mjs') && source.read(`stacks/${stack}/${entry.name}`).includes(`harness/${rule}`))
	);
}

const headings = (text) => [...text.matchAll(/^#{2,3} (.+)$/gm)].map(([, title]) => title.trim());
const hasHeader = (text) => Boolean(text.split('\n').find((line) => line.trim() && !line.startsWith('#!'))?.startsWith('//'));

export function checkDocs(top, { source = folderSource(top), limit = SYSTEM_LIMIT } = {}) {
	const errors = [];
	const stacks = source
		.entries('stacks')
		.filter((entry) => entry.dir)
		.map((entry) => entry.name);
	const system = source.exists('docs/system.md') ? source.read('docs/system.md') : '';
	const sections = headings(system);

	for (const file of docFiles(source)) {
		const text = source.read(file);
		// Планы описывают то, чего ещё нет: пути в `коде` в них не проверяются, ссылки — да.
		for (const path of file.startsWith('docs/plans/') ? [] : new Set(pathsIn(text))) {
			if (!pathExists(source, stacks, path)) errors.push(`${file}: нет пути \`${path}\``);
		}
		for (const link of new Set(linksIn(text, file))) {
			if (!source.exists(link.replace(/\/$/, ''))) errors.push(`${file}: битая ссылка (${link})`);
		}
		for (const [, title] of text.matchAll(/system\.md\s*→\s*«([^»]+)»/g)) {
			if (!sections.some((section) => section === title || section.startsWith(`${title} `))) {
				errors.push(`${file}: в system.md нет раздела «${title}»`);
			}
		}
	}

	for (const dir of MECHANICS) {
		const readme = source.exists(`${dir}/README.md`) ? source.read(`${dir}/README.md`) : null;
		if (readme === null) errors.push(`${dir}: нет README.md`);
		for (const { name } of source.entries(dir).filter((entry) => !entry.dir && entry.name.endsWith('.mjs'))) {
			if (!hasHeader(source.read(`${dir}/${name}`))) errors.push(`${dir}/${name}: нет шапки-комментария`);
			if (readme !== null && !readme.includes(`\`${name}\``)) errors.push(`${dir}/${name}: не назван в README.md папки`);
		}
	}

	for (const { name } of source.entries('core/.agents/skills').filter((entry) => entry.dir)) {
		if (!source.exists(`core/.agents/skills/${name}/SKILL.md`)) errors.push(`core/.agents/skills/${name}: нет SKILL.md`);
	}

	const lines = system.split('\n').length;
	if (limit && lines > limit) errors.push(`docs/system.md: ${lines} строк, предел ${limit}`);
	return errors;
}

// Копия для чата: путь — только аргументом.
export function copyDocs(top, target) {
	const source = folderSource(top);
	writeFileSync(join(target, 'harness system.md'), source.read('docs/system.md'));
	const reference = MECHANICS.filter((dir) => source.exists(`${dir}/README.md`))
		.map((dir) => `<!-- ${dir}/README.md -->\n\n${source.read(`${dir}/README.md`).trim()}\n`)
		.join('\n');
	writeFileSync(join(target, 'harness reference.md'), reference);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const top = resolve(dirname(fileURLToPath(import.meta.url)), '..');
	const at = process.argv.indexOf('--copy');
	if (at !== -1) {
		const target = process.argv[at + 1];
		if (!target || !existsSync(target)) {
			console.error('check-docs: --copy <существующая папка>');
			process.exit(1);
		}
		copyDocs(top, target);
		console.log(`копия: ${target}/harness system.md, harness reference.md`);
	} else {
		const errors = checkDocs(top, { source: process.argv.includes('--staged') ? indexSource(top) : folderSource(top) });
		for (const error of errors) console.log(error);
		console.log(`ошибок: ${errors.length}`);
		process.exit(errors.length ? 1 : 0);
	}
}
