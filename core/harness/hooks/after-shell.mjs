// PostToolUse and PostToolUseFailure (Bash|PowerShell|Monitor), run through fail-closed.mjs: what string parsing cannot see before a
// command runs. guard-shell saved the branches before the command; a new commit or a moved or deleted branch without the
// commit or merge flag means the git hooks were off or did not see the agent inside that command (a computed path, a script,
// a dropped marker). Nothing is rolled back: the agent is told to stop, and guard-shell lets only reads through until the
// owner checks it and deletes the bypass file (P-136). A flag written during the command does not count: the owner sets
// flags before a tool call. The snapshot lives in ~/.harness-state, which the shell rules close to the agent; a script that
// can switch the hooks off can also reach it, so this stops one-liners, not a deliberate script.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cleanEnv } from '../githooks/lib.mjs';
import { bypassFile, flagged, flagTimes, input, refState, root, snapshotFile, tipsOf } from './lib.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;
const data = input();
const event = data.hook_event_name === 'PostToolUseFailure' ? 'PostToolUseFailure' : 'PostToolUse';
const top = root();
const file = top && data.tool_use_id ? snapshotFile(top, data.tool_use_id) : null;
if (!file || !existsSync(file)) process.exit(0);

let snapshot = null;
try {
	snapshot = JSON.parse(readFileSync(file, 'utf8'));
} catch {
	snapshot = null;
}
rmSync(file, { force: true });
// snapshots of commands that never ran (refused at the permission prompt)
try {
	for (const name of readdirSync(dirname(file))) {
		const old = join(dirname(file), name);
		if (Date.now() - statSync(old).mtimeMs > DAY_MS) rmSync(old, { force: true });
	}
} catch {
	// another hook removed a file meanwhile
}
if (!snapshot?.refs) process.exit(0);

const now = flagTimes(top);
const kept = (name) => flagged(name) && snapshot.flags?.[name] != null && now[name] === snapshot.flags[name];
if (kept('commit') || kept('merge')) process.exit(0);

const before = snapshot.refs;
const after = refState(top);
// Known: what the branches, remote branches and tags held before the command, and, after a trusted plain git fetch (guard-shell
// checked the remote's URL), what it brought, a new local branch from a refspec included.
// Remote branches and tags written during any other command are where a fresh commit can hide.
const fetched = snapshot.fetch === true ? [...Object.values(after), ...tipsOf(top, 'refs/remotes', 'refs/tags')] : [];
const tips = [...new Set([...Object.values(after), ...(snapshot.fetch === true ? [] : tipsOf(top, 'refs/tags', 'refs/remotes'))])];
// revisions through stdin: hundreds of remote tips would not fit a Windows command line
const known = [...new Set([...Object.values(before), ...(snapshot.known ?? []), ...fetched])];
let fresh = [];
if (tips.length) {
	try {
		fresh = execFileSync('git', ['log', '--format=%h %s', '-n', '10', '--ignore-missing', '--stdin'], {
			cwd: top,
			env: cleanEnv(),
			input: [...tips, ...known.map((sha) => `^${sha}`)].join('\n') + '\n',
			encoding: 'utf8',
			stdio: ['pipe', 'pipe', 'ignore']
		})
			.split('\n')
			.filter(Boolean);
	} catch (error) {
		// unknown is not silence: a check that could not run is reported like a bypass
		fresh = [`(the check could not run: ${String(error?.message ?? error).split('\n')[0].slice(0, 120)})`];
	}
}
// HEAD follows a checkout; only branches count as moved.
const moved = Object.keys(before).filter((ref) => ref !== 'HEAD' && after[ref] !== before[ref]);
if (!fresh.length && !moved.length) process.exit(0);

const what = [...fresh.map((line) => `commit ${line}`), ...moved.map((ref) => `${ref.replace('refs/heads/', 'branch ')} ${after[ref] ? 'moved' : 'deleted'}`)].join('; ');
const bypass = bypassFile(top);
mkdirSync(dirname(bypass), { recursive: true });
writeFileSync(bypass, `${new Date().toISOString()} ${what}\n`, { flag: 'a' });
const reason = `harness: this command made a commit or moved a branch without the commit flag, so the git hooks were off or did not see the agent (${what}). Do not bypass and do not undo it: tell the owner and stop. Only reads go through until the owner checks it and deletes ${bypass}`;
console.log(JSON.stringify(event === 'PostToolUse' ? { decision: 'block', reason } : { hookSpecificOutput: { hookEventName: event, additionalContext: reason } }));
