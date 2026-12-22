// MCP tools outside the harness servers are a question to the owner; every guard is wired to fail closed (P-137, P-138, P-139, P-140).
// In its own temporary folder. node tests/guard-mcp.test.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const core = join(resolve(fileURLToPath(import.meta.url), '..', '..'), 'core');
const hooks = join(core, 'harness', 'hooks');
const top = mkdtempSync(join(tmpdir(), 'harness-mcp-'));
mkdirSync(join(top, '.claude'));
const local = join(top, '.claude', 'settings.local.json');
const decision = (tool_name, source = 'project') => {
	const mcp_server = source ? { name: tool_name.split('__')[1], source } : undefined;
	const result = spawnSync(process.execPath, [join(hooks, 'fail-closed.mjs'), 'guard-mcp.mjs'], { input: JSON.stringify({ tool_name, tool_input: {}, mcp_server }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: top } });
	return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : null;
};
let bad = 0;
let count = 0;
const check = (name, ok) => {
	count += 1;
	if (!ok) { bad += 1; console.log('BAD', name); }
};
const wants = (want, tool, state, source) => check(`${state}: ${tool} expected ${want}`, decision(tool, source) === want);

const servers = Object.keys(JSON.parse(readFileSync(join(core, '.mcp.json'), 'utf8')).mcpServers);
for (const server of servers) wants(null, `mcp__${server}__any`, 'harness server');
for (const source of ['user', 'local', 'dynamic', 'plugin', null]) wants('ask', 'mcp__knowledge__get_rules', `source ${source}`, source);
wants('ask', 'mcp__filesystem__write_file', 'no settings');
wants('ask', 'mcp__knowledge2__get_rules', 'a name that only starts like ours');
wants('ask', 'mcp__plugin_x_knowledge__get_rules', 'a plugin server');
writeFileSync(local, '{ broken');
wants('ask', 'mcp__figma__get_file', 'broken settings');
writeFileSync(local, JSON.stringify({ permissions: { allow: ['Bash(ls *)', 'mcp__figma', 'mcp__browser__get_*', 'mcp__db__query'] } }));
wants(null, 'mcp__figma__get_file', 'server allowed');
wants(null, 'mcp__figma__get_file', 'server allowed, user scope', 'user');
wants('ask', 'mcp__figma2__get_file', 'another server');
wants(null, 'mcp__browser__get_text', 'pattern allowed');
wants('ask', 'mcp__browser__click', 'outside the pattern');
wants(null, 'mcp__db__query', 'tool allowed');
wants('ask', 'mcp__db__execute', 'another tool');

// Wiring in settings.json. A matcher of letters and | is a list of names, anything else is a regular expression.
const settings = JSON.parse(readFileSync(join(core, '.claude', 'settings.json'), 'utf8')).hooks;
const hits = (matcher, tool) => (/^[\w|]+$/.test(matcher) ? matcher.split('|').includes(tool) : new RegExp(matcher).test(tool));
const wired = (event, tool, file) => settings[event].some((entry) => hits(entry.matcher, tool) && entry.hooks.some((hook) => hook.command.includes(`fail-closed.mjs ${file}`)));
for (const tool of ['Bash', 'PowerShell', 'Monitor']) {
	check(`guard-shell before ${tool}`, wired('PreToolUse', tool, 'guard-shell.mjs'));
	for (const event of ['PostToolUse', 'PostToolUseFailure']) check(`after-shell on ${event} of ${tool}`, wired(event, tool, 'after-shell.mjs'));
}
check('guard-mcp before an MCP tool', wired('PreToolUse', 'mcp__a__b', 'guard-mcp.mjs'));
check('guard-mcp not before Edit', !wired('PreToolUse', 'Edit', 'guard-mcp.mjs'));
for (const event of ['PreToolUse', 'PostToolUse', 'PostToolUseFailure'])
	for (const { matcher, hooks: list } of settings[event])
		for (const hook of list) check(`${event} ${matcher}: onFailure block and a timeout`, hook.onFailure === 'block' && hook.timeout > 0);

rmSync(top, { recursive: true, force: true });
console.log(`cases ${count}, mismatches ${bad}`);
