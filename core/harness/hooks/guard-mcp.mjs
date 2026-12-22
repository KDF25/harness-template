// PreToolUse (mcp__.*): an MCP server can write files or run commands, and neither guard-shell nor guard-edit sees it (P-137).
// The harness's own servers only read and pass. Any other server or tool is a question to the owner until the owner lists it in
// permissions.allow of the project's .claude/settings.local.json; the agent may not edit that file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decide, input, projectDir } from './lib.mjs';

// The same servers as in the template's core/.mcp.json; tests/guard-mcp.test.mjs compares them.
const OWN = ['mcp__knowledge', 'mcp__codegraph', 'mcp__zvec-grep'];

// A missing or broken settings file allows nothing.
function allowedByOwner(file) {
	try {
		const rules = JSON.parse(readFileSync(join(projectDir(), '.claude', file), 'utf8')).permissions?.allow;
		return Array.isArray(rules) ? rules.filter((rule) => typeof rule === 'string' && rule.startsWith('mcp__')) : [];
	} catch {
		return [];
	}
}

// A rule names a server (mcp__figma), a tool (mcp__figma__get_file) or a pattern (mcp__figma__get_*).
function matches(rule, tool) {
	const pattern = rule
		.split('*')
		.map((part) => part.replace(/[\\^$.|?+()[\]{}]/g, '\\$&'))
		.join('.*');
	return new RegExp(`^${pattern}$`).test(tool) || tool.startsWith(`${rule}__`);
}

const tool = String(input().tool_name ?? '');
const rules = [...OWN, ...['settings.json', 'settings.local.json'].flatMap(allowedByOwner)];
if (!rules.some((rule) => matches(rule, tool)))
	decide('ask', `${tool} is an MCP tool the harness does not check: it may write files or run commands. To stop asking, the owner adds it to permissions.allow in .claude/settings.local.json`);
