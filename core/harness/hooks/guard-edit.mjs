// PreToolUse (Edit|Write|NotebookEdit): the agent does not write to git internals (.git: core.hooksPath lives there),
// to the .harness-state flag folder (it would forge a command),
// to the legacy-violations list suppressions.json (only the owner extends it), to harness code (it comes from the template
// and acts at once), to .mcp.json (a server added there would pass as a harness one) and does not turn a knowledge record into verified outside /commit (only the owner confirms knowledge).
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { slash } from '../githooks/lib.mjs';
import { decide, flagged, input, MCP_CONFIG, PROTECTED, projectDir, root } from './lib.mjs';

const args = input().tool_input ?? {};
const path = args.file_path ?? args.notebook_path ?? '';
if (path.includes('.harness-state')) decide('deny', 'the flag folder is closed to the agent');
if (path.endsWith('suppressions.json')) decide('deny', 'only the owner extends the legacy-violations list');

const top = root();
if (top && path) {
	const absolute = resolve(projectDir(), path);
	const file = slash(relative(top, absolute));
	// git internals of any repo (the project, the main folder of a worktree, the harness, the template): core.hooksPath
	// lives in .git/config. Windows paths are case-insensitive. The same rule is in shell-rules.mjs.
	if (/(^|\/)\.git(\/|$)/i.test(slash(absolute))) decide('deny', 'git internals are closed to the agent: core.hooksPath lives in .git/config');
	if (MCP_CONFIG.test(file)) decide('deny', 'only the owner adds or changes MCP servers (.mcp.json): tell the owner what to change');
	if (PROTECTED.test(file))
		decide('deny', 'harness code (hooks, scripts, lint, settings, agents, skills) comes from the template: tell the owner what to change, it goes into the template and install.mjs update');
	const VERIFIED = /^\s*status:\s*verified\b/m;
	if (/^harness\/knowledge\//.test(file) && !flagged('commit')) {
		const edits = args.edits ?? (args.new_string !== undefined ? [args] : []);
		const turns =
			args.content !== undefined
				? VERIFIED.test(args.content) && !(existsSync(absolute) && VERIFIED.test(readFileSync(absolute, 'utf8')))
				: edits.some((edit) => VERIFIED.test(edit.new_string ?? '') && !VERIFIED.test(edit.old_string ?? ''));
		if (turns) decide('deny', 'only the owner makes knowledge verified: keep status: draft, the owner confirms it in /commit');
	}
}
