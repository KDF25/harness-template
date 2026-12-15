// PreToolUse (Bash|PowerShell): shell-rules.mjs rules cover what bypasses git hooks or flags,
// and commands that rewrite the project or run everything. Deny, or ask the owner.
import { isAbsolute, relative } from 'node:path';
import { changedFiles, readUnits, slash } from '../githooks/lib.mjs';
import { decide, flagged, input, root, setFlag } from './lib.mjs';
import { readPlan } from './plan.mjs';
import { judge } from './shell-rules.mjs';

const top = root();
let own = null;
// Own files are counted only when the command writes something: running git on every command is wasted latency.
const isOwn = (file) => {
	if (!top) return false;
	own ??= new Set(changedFiles(top));
	const path = slash(isAbsolute(file) ? relative(top, file) : file).replace(/^\.\//, '');
	// A relative path from the subproject folder (cd backend && uv run ruff format src/app/x.py) is resolved from that folder.
	return own.has(path) || (!isAbsolute(file) && readUnits(top).some((unit) => unit.dir && own.has(`${unit.dir}/${path}`)));
};

// "plan" is not an owner flag but a state: only the checks group is left in the branch plan.
const allowed = (name) => (name === 'plan' ? Boolean(top) && Boolean(readPlan(top).current?.readyForCheck) : flagged(name));

const verdict = judge(String(input().tool_input?.command ?? ''), allowed, isOwn);
if (verdict) {
	if (verdict.flag && top) setFlag(verdict.flag, top);
	decide(verdict.decision, verdict.reason);
}
