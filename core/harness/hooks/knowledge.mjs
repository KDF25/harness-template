// Pick knowledge records for a file: project ones (harness/knowledge) and the template catalog. Only verified; _drafts never.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { inUnit, readUnits, slash, tryGitClean, unitOf } from '../githooks/lib.mjs';

function walk(dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return entry.name === '_drafts' ? [] : walk(path);
		return entry.name.endsWith('.md') ? [path] : [];
	});
}

const unquote = (value) => value.trim().replace(/^(["'])(.*)\1$/, '$2').replaceAll('\\"', '"');
// The list is written on one line: [a, "b"]. A comma inside {a,b} is part of the path, so split outside quotes and braces.
function list(value) {
	const text = value.trim();
	if (!text.startsWith('[')) return text ? [unquote(text)] : [];
	const items = text.slice(1, -1).match(/"[^"]*"|'[^']*'|[^,]+/g) ?? [];
	return items.map(unquote).filter(Boolean);
}

export function parseRecord(text) {
	const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
	if (!match) return null;
	const head = Object.fromEntries(
		match[1]
			.split(/\r?\n/)
			.map((line) => /^(\w+):\s*(.*?)(?:\s+#.*)?$/.exec(line))
			.filter(Boolean)
			.map(([, key, value]) => [key, value])
	);
	return {
		title: unquote(head.title ?? ''),
		status: unquote(head.status ?? ''),
		scope: list(head.scope ?? ''),
		paths: list(head.paths ?? ''),
		body: match[2].trim(),
		head
	};
}

const FIELDS = ['type', 'title', 'scope', 'paths', 'enforcement', 'status', 'source'];
const TYPES = ['Pattern', 'AntiPattern', 'Gotcha', 'Decision'];

// Record formatting errors: with them the record is silently not injected. stacks are the template's stacks/ folders,
// projectFiles are project files: the path of a verified record must match at least one.
export function checkRecord(text, { stacks, projectFiles = null }) {
	const record = parseRecord(text);
	if (!record) return ['no --- … --- header'];
	const { head } = record;
	const errors = FIELDS.filter((key) => !unquote(head[key] ?? '')).map((key) => `missing field ${key}`);
	const value = (key) => unquote(head[key] ?? '');
	if (head.type && !TYPES.includes(value('type'))) errors.push(`type "${value('type')}": only ${TYPES.join(', ')}`);
	if (head.status && !['draft', 'verified'].includes(record.status)) errors.push(`status "${record.status}": only draft or verified`);
	for (const item of record.scope) {
		const known = item === 'core' || item === 'project' || (item.startsWith('stack:') && stacks.includes(item.slice(6)));
		if (!known) errors.push(`scope "${item}": only core, project or stack:<${stacks.join('|')}>`);
	}
	if (head.enforcement && !/^(none|(eslint|aegis):\S+)$/.test(value('enforcement'))) {
		errors.push(`enforcement "${value('enforcement')}": none, eslint:<rule> or aegis:<rule>`);
	}
	if (head.paths && !record.paths.length) errors.push('paths is empty');
	if (projectFiles && record.status === 'verified' && record.paths.length) {
		const globs = record.paths.map(globToRegExp);
		if (!projectFiles.some((file) => globs.some((glob) => glob.test(file)))) {
			errors.push(`paths match no project file: ${record.paths.join(', ')}`);
		}
	}
	return errors;
}

export function globToRegExp(glob) {
	let source = '';
	for (let i = 0; i < glob.length; i += 1) {
		const char = glob[i];
		if (char === '*' && glob[i + 1] === '*') {
			const slashAfter = glob[i + 2] === '/';
			source += slashAfter ? '(?:.*/)?' : '.*';
			i += slashAfter ? 2 : 1;
		} else if (char === '*') source += '[^/]*';
		else if (char === '?') source += '[^/]';
		else if (char === '{') source += '(?:';
		else if (char === '}') source += ')';
		else if (char === ',' && /\{[^}]*$/.test(glob.slice(0, i))) source += '|';
		else source += /[\\^$.|+()[\]]/.test(char) ? `\\${char}` : char;
	}
	return new RegExp(`^${source}$`);
}

// The more literal characters in the pattern, the more precisely the record targets this file.
const weight = (glob) => glob.replace(/[*?{}]/g, '').length;

// Subprojects for matching: from harness/check.json; without it, a single one at the root with the stack from git config.
export function knowledgeUnits(top) {
	const units = readUnits(top);
	return units.length ? units : [{ dir: '', stack: tryGitClean(top, ['config', '--get', 'harness.stack']) ?? '' }];
}

export function loadRecords(top, units = knowledgeUnits(top)) {
	const template = tryGitClean(top, ['config', '--get', 'harness.template']);
	const allowed = new Set(['core', ...units.map((unit) => `stack:${unit.stack}`)]);
	const read = (dir, own) =>
		walk(dir)
			.map((file) => ({ id: `${own ? 'project' : 'catalog'}:${slash(file.slice(dir.length + 1))}`, name: basename(file), own, ...parseRecord(readFileSync(file, 'utf8')) }))
			.filter((record) => record.status === 'verified' && record.paths?.length);
	const project = read(join(top, 'harness', 'knowledge'), true);
	const names = new Set(project.map((record) => record.name));
	// A project record outranks a stack record: same topic, same file name.
	const catalog = template
		? read(join(template, 'catalog'), false).filter((record) => record.scope.some((item) => allowed.has(item)) && !names.has(record.name))
		: [];
	return [...project, ...catalog];
}

// A project record has paths from the repo root (frontend/src/**). A catalog record has paths from the subproject folder (src/**)
// and only for a subproject of its own stack: a Next stack record does not land on a Python subproject file.
export function matchRecords(records, path, units = [{ dir: '', stack: null }]) {
	const unit = unitOf(units, path);
	const target = (record) => {
		if (record.own) return path;
		if (!unit) return null;
		const fits = !unit.stack || record.scope.some((item) => item === 'core' || item === `stack:${unit.stack}`);
		return fits ? inUnit(unit, path) : null;
	};
	return records
		.map((record) => ({ record, hits: target(record) === null ? [] : record.paths.filter((glob) => globToRegExp(glob).test(target(record))) }))
		.filter(({ hits }) => hits.length)
		.sort((a, b) => Number(b.record.own) - Number(a.record.own) || Math.max(...b.hits.map(weight)) - Math.max(...a.hits.map(weight)))
		.map(({ record }) => record);
}

export const render = (record) => `### ${record.title}\n${record.body}`;

// At most limit records and maxChars characters; a record that is too long does not block the next short one.
export function pick(records, limit, maxChars) {
	const chosen = [];
	let size = 0;
	for (const record of records) {
		const length = render(record).length;
		if (chosen.length === limit) break;
		if (size + length > maxChars) continue;
		chosen.push(record);
		size += length;
	}
	return chosen;
}
