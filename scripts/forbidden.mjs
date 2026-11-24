// Таблица «Запрещено механически» для INVARIANTS.md: из правил хуков и settings.json, чтобы не расходилась с механизмом.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BEGIN = '<!-- forbidden:begin — генерируется, руками не править -->';
const END = '<!-- forbidden:end -->';

async function table(template) {
	const rules = await import(pathToFileURL(join(template, 'core/harness/hooks/shell-rules.mjs')).href);
	const settings = JSON.parse(readFileSync(join(template, 'core/.claude/settings.json'), 'utf8'));
	const rows = [
		...rules.denyReasons.map((reason) => [reason, 'отказ', 'harness/hooks/shell-rules.mjs']),
		...rules.askReasons.map((reason) => [reason, 'вопрос владельцу', 'harness/hooks/shell-rules.mjs']),
		['коммит вне /commit, сдвиг веток, пуш', 'отказ git-хука', 'harness/githooks/'],
		['следы обвязки в коде и сообщениях, Co-Authored-By', 'отказ git-хука', 'harness/githooks/'],
		['субагенты reviewer-* вне /review', 'отказ', 'harness/hooks/guard-agent.mjs'],
		['--force, который владелец не набирал', 'отказ', 'harness/hooks/guard-skill.mjs']
	];
	if (settings.autoMemoryEnabled === false) rows.push(['автопамять Claude Code', 'выключена', '.claude/settings.json']);
	return ['| Действие | Что будет | Где |', '|---|---|---|', ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');
}

export async function withForbidden(text, template) {
	const start = text.indexOf(BEGIN);
	const end = text.indexOf(END);
	if (start === -1 || end < start) return text;
	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const block = [BEGIN, '', await table(template), '', END].join('\n').replaceAll('\n', eol);
	return text.slice(0, start) + block + text.slice(end + END.length);
}
