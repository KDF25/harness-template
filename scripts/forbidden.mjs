// The "Mechanically forbidden" table for INVARIANTS.md: built from the hook rules and settings.json so it does not drift from the mechanism.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BEGIN = '<!-- forbidden:begin — generated, do not edit by hand -->';
const BEGIN_PATTERN = /<!-- forbidden:begin[^>]*-->/; // also matches the marker text of earlier versions
const END = '<!-- forbidden:end -->';

async function table(template) {
	const rules = await import(pathToFileURL(join(template, 'core/harness/hooks/shell-rules.mjs')).href);
	const settings = JSON.parse(readFileSync(join(template, 'core/.claude/settings.json'), 'utf8'));
	const rows = [
		...rules.denyReasons.map((reason) => [reason, 'refuse', 'harness/hooks/shell-rules.mjs']),
		...rules.askReasons.map((reason) => [reason, 'ask the owner', 'harness/hooks/shell-rules.mjs']),
		['any command except reads while core.hooksPath does not point at the harness hooks', 'refuse', 'harness/hooks/guard-shell.mjs'],
		['a commit or branch move inside a command without the commit or merge flag', 'reported after the command; only reads until the owner checks it', 'harness/hooks/after-shell.mjs'],
		['a commit outside /commit, moving branches, push', 'git hook refuses', 'harness/githooks/'],
		['harness traces in code and messages, Co-Authored-By', 'git hook refuses', 'harness/githooks/'],
		['reviewer-* subagents outside /review', 'refuse', 'harness/hooks/guard-agent.mjs'],
		['--force that the owner did not type', 'refuse', 'harness/hooks/guard-skill.mjs'],
		['a tool of an MCP server outside the harness, or one that only has the name of a harness server', 'ask the owner, unless allowed in .claude/settings.local.json', 'harness/hooks/guard-mcp.mjs'],
		['Edit/Write of git internals (.git), harness code, .mcp.json, flags, the legacy list; knowledge verified outside /commit', 'refuse', 'harness/hooks/guard-edit.mjs']
	];
	if (settings.autoMemoryEnabled === false) rows.push(['Claude Code auto-memory', 'turned off', '.claude/settings.json']);
	return ['| Action | Result | Where |', '|---|---|---|', ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n');
}

export async function withForbidden(text, template) {
	const start = text.search(BEGIN_PATTERN);
	const end = text.indexOf(END);
	if (start === -1 || end < start) return text;
	const eol = text.includes('\r\n') ? '\r\n' : '\n';
	const block = [BEGIN, '', await table(template), '', END].join('\n').replaceAll('\n', eol);
	return text.slice(0, start) + block + text.slice(end + END.length);
}
