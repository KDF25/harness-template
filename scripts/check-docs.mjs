#!/usr/bin/env node
// Template docs against the code: paths in docs and links [..](path) exist, references "system.md → "section"" lead
// to a heading, every mechanics file has a header comment and is named in its folder's README, every skill folder has a SKILL.md.
// History (docs/history) is not checked: it legitimately remembers old paths; plans (docs/plans) get only section links checked.
// node scripts/check-docs.mjs prints errors and exits with 1; --staged checks the index; --copy <folder> makes a copy for chat.
// The template's pre-commit checks what goes into the commit (the index), not the working folder.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STACK_FILES } from './lists.mjs';

export const SYSTEM_LIMIT = 250; // result of the 30.11 cleanup was 241 lines; raise only with a history entry
export const MECHANICS = ['core/harness/hooks', 'core/harness/githooks', 'core/harness/bin'];
// Written in each project, so the template has no such files.
const PROJECT_FILES = ['harness/layout.json', 'harness/layout.suppressions.json'];
const PREFIXES = ['core', 'scripts', 'stacks', 'catalog', 'tests', 'docs', 'harness'];

// Where to read from: the working folder or the git index. Paths are from the template root, with "/".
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

// Paths from `code`: only with a known start and no substitutions; "\" counts as "/".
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

// Markdown links to files: relative to the document's folder, without external ones, anchors and code blocks.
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
	// A stack file: install puts stacks/<stack>/<source> at this place.
	if (PROJECT_FILES.includes(clean)) return true;
	if (STACK_FILES.some(([from, to]) => to === clean && stacks.some((stack) => source.exists(`stacks/${stack}/${from}`)))) return true;
	// harness/<rule> is the name of a harness ESLint rule, not a path.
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
		// Plans describe what does not exist yet: paths in `code` are not checked in them, links are.
		for (const path of file.startsWith('docs/plans/') ? [] : new Set(pathsIn(text))) {
			if (!pathExists(source, stacks, path)) errors.push(`${file}: no path \`${path}\``);
		}
		for (const link of new Set(linksIn(text, file))) {
			if (!source.exists(link.replace(/\/$/, ''))) errors.push(`${file}: broken link (${link})`);
		}
		for (const [, title] of text.matchAll(/system\.md\s*→\s*"([^"]+)"/g)) {
			if (!sections.some((section) => section === title || section.startsWith(`${title} `))) {
				errors.push(`${file}: system.md has no section "${title}"`);
			}
		}
	}

	for (const dir of MECHANICS) {
		const readme = source.exists(`${dir}/README.md`) ? source.read(`${dir}/README.md`) : null;
		if (readme === null) errors.push(`${dir}: no README.md`);
		for (const { name } of source.entries(dir).filter((entry) => !entry.dir && entry.name.endsWith('.mjs'))) {
			if (!hasHeader(source.read(`${dir}/${name}`))) errors.push(`${dir}/${name}: no header comment`);
			if (readme !== null && !readme.includes(`\`${name}\``)) errors.push(`${dir}/${name}: not named in the folder's README.md`);
		}
	}

	for (const { name } of source.entries('core/.agents/skills').filter((entry) => entry.dir)) {
		if (!source.exists(`core/.agents/skills/${name}/SKILL.md`)) errors.push(`core/.agents/skills/${name}: no SKILL.md`);
	}

	// In YAML an unquoted text with ": " is not a text: OpenSpec drops the whole list of rules with it, and says so only in a warning.
	const config = 'core/openspec/config.yaml';
	const texts = [
		...(source.exists(config) ? [[config, source.read(config).replace(/^context: \|\n(?: .*\n|\n)*/m, ''), /^\s+- (.*)$/gm]] : []),
		...source
			.entries('core/.agents/skills')
			.map(({ name }) => `core/.agents/skills/${name}/SKILL.md`)
			.concat(source.entries('core/.claude/agents').map(({ name }) => `core/.claude/agents/${name}`))
			.filter((file) => file.endsWith('.md') && source.exists(file))
			.map((file) => [file, source.read(file).split('\n---')[0], /^description: (.*)$/gm])
	];
	for (const [file, text, pattern] of texts)
		for (const [, value] of text.matchAll(pattern)) if (!/^["']/.test(value) && value.includes(': ')) errors.push(`${file}: quotes are needed around "${value.slice(0, 50)}…"`);

	const lines = system.split('\n').length;
	if (limit && lines > limit) errors.push(`docs/system.md: ${lines} lines, limit ${limit}`);
	return errors;
}

// A copy for chat: the path only as an argument.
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
			console.error('check-docs: --copy <existing folder>');
			process.exit(1);
		}
		copyDocs(top, target);
		console.log(`copy: ${target}/harness system.md, harness reference.md`);
	} else {
		const errors = checkDocs(top, { source: process.argv.includes('--staged') ? indexSource(top) : folderSource(top) });
		for (const error of errors) console.log(error);
		console.log(`errors: ${errors.length}`);
		process.exit(errors.length ? 1 : 0);
	}
}
