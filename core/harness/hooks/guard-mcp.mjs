// PreToolUse (mcp__.*): an MCP server can write files or run commands, and neither guard-shell nor guard-edit sees it (P-137).
// The harness's own servers only read and pass, and only when their definition comes from the project's .mcp.json: a name can be
// taken by a server from another place, so Claude Code advises to trust mcp_server.source, not the name (P-140). The agent may
// not edit .mcp.json (guard-edit, shell-rules). Any other server or tool is a question to the owner until the owner lists it in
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

const { tool_name: tool = '', mcp_server: server } = input();
const own = OWN.some((rule) => matches(rule, tool));
const allowed = ['settings.json', 'settings.local.json'].flatMap(allowedByOwner).some((rule) => matches(rule, tool));
// No source (Claude Code before 2.1.274) is not trusted either.
if (own && server?.source !== 'project' && !allowed)
	decide('ask', `${tool} has the name of a harness server, but its definition does not come from the project's .mcp.json (source: ${server?.source ?? 'not given'})`);
if (!own && !allowed)
	decide('ask', `${tool} is an MCP tool the harness does not check: it may write files or run commands. To stop asking, the owner adds it to permissions.allow in .claude/settings.local.json`);
