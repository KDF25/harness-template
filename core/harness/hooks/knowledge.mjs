// Подбор записей знания под файл: проектные (harness/knowledge) и каталог шаблона. Только verified, _drafts — никогда.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { slash, tryGitClean } from '../githooks/lib.mjs';

function walk(dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return entry.name === '_drafts' ? [] : walk(path);
		return entry.name.endsWith('.md') ? [path] : [];
	});
}

const unquote = (value) => value.trim().replace(/^(["'])(.*)\1$/, '$2').replaceAll('\\"', '"');
// Список пишется в одну строку: [a, "b"]. Запятая внутри {a,b} — часть пути, поэтому делим вне кавычек и скобок.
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
		body: match[2].trim()
	};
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

// Чем больше в шаблоне обычных символов, тем точнее запись про этот файл.
const weight = (glob) => glob.replace(/[*?{}]/g, '').length;

export function loadRecords(top) {
	const config = (key) => tryGitClean(top, ['config', '--get', key]);
	const template = config('harness.template');
	const stack = config('harness.stack');
	const allowed = new Set(['core', `stack:${stack}`]);
	const read = (dir, own) =>
		walk(dir)
			.map((file) => ({ id: `${own ? 'project' : 'catalog'}:${slash(file.slice(dir.length + 1))}`, name: basename(file), own, ...parseRecord(readFileSync(file, 'utf8')) }))
			.filter((record) => record.status === 'verified' && record.paths?.length);
	const project = read(join(top, 'harness', 'knowledge'), true);
	const names = new Set(project.map((record) => record.name));
	// Проектная запись главнее записи стека: та же тема — то же имя файла.
	const catalog = template
		? read(join(template, 'catalog'), false).filter((record) => record.scope.some((item) => allowed.has(item)) && !names.has(record.name))
		: [];
	return [...project, ...catalog];
}

export function matchRecords(records, path) {
	return records
		.map((record) => ({ record, hits: record.paths.filter((glob) => globToRegExp(glob).test(path)) }))
		.filter(({ hits }) => hits.length)
		.sort((a, b) => Number(b.record.own) - Number(a.record.own) || Math.max(...b.hits.map(weight)) - Math.max(...a.hits.map(weight)))
		.map(({ record }) => record);
}

export const render = (record) => `### ${record.title}\n${record.body}`;

// Не больше limit записей и maxChars символов; слишком длинная не мешает следующей короткой.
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
