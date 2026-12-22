// PreToolUse (Bash|PowerShell|Monitor): shell-rules.mjs rules cover what bypasses git hooks or flags,
// and commands that rewrite the project or run everything. Deny, or ask the owner.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { changedFiles, readUnits, slash, tryGitClean } from '../githooks/lib.mjs';
import { bypassFile, clearFlag, decide, flagged, flagTimes, input, refState, root, setFlag, snapshotFile, tipsOf } from './lib.mjs';
import { readPlan } from './plan.mjs';
import { fetchRemotes, judge, localUrl, onlyFetch, readsOnly } from './shell-rules.mjs';

const top = root();
const data = input();
const command = String(data.tool_input?.command ?? '');

// The git hooks work only while core.hooksPath points at the harness githooks (install.mjs link sets it). shell-rules.mjs refuses
// a command that names .git or core.hooksPath, but a path can be computed at run time, Bash keeps its folder between calls (one
// call steps into the git folder, the next edits config), and a script from a file is not parsed. So every command checks it
// first and, when the hooks are off, only reads go through until the owner restores it (P-132); a commit made inside the same
// command is caught afterwards by after-shell.mjs (P-136).
function hooksOff() {
	if (!top) return null;
	const path = tryGitClean(top, ['config', '--get', 'core.hooksPath']);
	if (!path) return 'core.hooksPath is not set';
	const dir = resolve(top, path);
	const ok = /harness[/\\]githooks[/\\]?$/i.test(path) && ['pre-commit', 'reference-transaction'].every((hook) => existsSync(join(dir, hook)));
	return ok ? null : `core.hooksPath is ${path}`;
}
// The merge flag lives for the one command the owner was asked about: set below with the question, gone at the next command,
// so an answer "no" leaves nothing behind (stop.mjs clears it too).
if (top) clearFlag('merge', top);
const off = hooksOff();
if (off && !readsOnly(command))
	decide('deny', `the git hooks are off (${off}). Do not bypass: tell the owner and stop; the owner restores it with git config core.hooksPath <project>/harness/githooks`);
// An earlier command made a commit or moved a branch without the commit flag (after-shell.mjs): only reads until the owner checks it.
const bypass = top && bypassFile(top);
if (bypass && existsSync(bypass) && !readsOnly(command))
	decide('deny', `an earlier command made a commit or moved a branch without the commit flag: ${readFileSync(bypass, 'utf8').trim()}. Do not bypass: tell the owner and stop; the owner checks it and deletes ${bypass}`);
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

// A plain fetch is trusted only from a remote that is not a local path once insteadOf and includes are applied.
const trustedFetch = () =>
	onlyFetch(command) &&
	fetchRemotes(command).every((remote) => {
		// a remote name resolves through the config; a URL is taken as written
		const url = /^\w+:\/\//.test(remote) ? remote : (tryGitClean(top, ['ls-remote', '--get-url', remote]) ?? '.');
		return !localUrl(url);
	});

// The branches before a command that may run, for after-shell.mjs.
function snapshot() {
	if (!top || !data.tool_use_id) return;
	try {
		const file = snapshotFile(top, data.tool_use_id);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, JSON.stringify({ refs: refState(top), known: tipsOf(top, 'refs/remotes', 'refs/tags'), flags: flagTimes(top), fetch: trustedFetch() }));
	} catch {
		// no snapshot: after-shell stays silent for this command
	}
}

const verdict = judge(command, allowed, isOwn);
if (verdict) {
	if (verdict.flag && top) setFlag(verdict.flag, top);
	if (verdict.decision !== 'deny') snapshot();
	decide(verdict.decision, verdict.reason);
}
snapshot();
