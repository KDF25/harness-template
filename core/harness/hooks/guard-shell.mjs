// PreToolUse (Bash|PowerShell): shell-rules.mjs rules cover what bypasses git hooks or flags,
// and commands that rewrite the project or run everything. Deny, or ask the owner.
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { changedFiles, readUnits, slash, tryGitClean } from '../githooks/lib.mjs';
import { decide, flagged, input, root, setFlag } from './lib.mjs';
import { readPlan } from './plan.mjs';
import { judge, readsOnly } from './shell-rules.mjs';

const top = root();
const command = String(input().tool_input?.command ?? '');

// The git hooks work only while core.hooksPath points at the harness githooks (install.mjs link sets it). One command
// cannot change it without naming .git or core.hooksPath (shell-rules.mjs), but two can: Bash keeps its folder between
// calls (`cd .git`, then `rm config`), and a script from a file is not parsed. So every command checks it first and,
// when the hooks are off, only reads go through until the owner restores it (P-132).
function hooksOff() {
	if (!top) return null;
	const path = tryGitClean(top, ['config', '--get', 'core.hooksPath']);
	if (!path) return 'core.hooksPath is not set';
	const dir = resolve(top, path);
	const ok = /harness[/\\]githooks[/\\]?$/i.test(path) && ['pre-commit', 'reference-transaction'].every((hook) => existsSync(join(dir, hook)));
	return ok ? null : `core.hooksPath is ${path}`;
}
const off = hooksOff();
if (off && !readsOnly(command))
	decide('deny', `the git hooks are off (${off}). Do not bypass: tell the owner and stop; the owner restores it with git config core.hooksPath <project>/harness/githooks`);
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

const verdict = judge(command, allowed, isOwn);
if (verdict) {
	if (verdict.flag && top) setFlag(verdict.flag, top);
	decide(verdict.decision, verdict.reason);
}
