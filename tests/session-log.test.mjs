// The session log: every start appends the project, harness and template commits, nothing of it reaches the context (P-151).
// In its own temporary folders and home. node tests/session-log.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = join(resolve(fileURLToPath(import.meta.url), '..', '..'), 'core', 'harness', 'hooks', 'session-start.mjs');
const base = mkdtempSync(join(tmpdir(), 'harness-session-log-'));
const [project, harness, template] = ['project', 'harness', 'template'].map((name) => join(base, name));
const env = { ...process.env };
for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function repo(dir, file) {
	mkdirSync(dir, { recursive: true });
	git(dir, 'init', '-q', '-b', 'main');
	git(dir, 'config', 'user.name', 'test');
	git(dir, 'config', 'user.email', 'test@example.com');
	git(dir, 'config', 'core.autocrlf', 'false');
	writeFileSync(join(dir, file), 'one\n');
	git(dir, 'add', file);
	git(dir, 'commit', '-q', '-m', 'first');
}
repo(project, 'app.txt');
repo(template, 'catalog.txt');
// As after install: the harness repo's working folder is the project, its files are there.
repo(harness, 'AGENTS.md');
writeFileSync(join(project, 'AGENTS.md'), 'one\n');
git(harness, 'config', 'core.worktree', project);

let homes = 0;
const newHome = () => {
	const home = join(base, `home-${(homes += 1)}`);
	mkdirSync(home);
	return home;
};
const start = (home, input) =>
	spawnSync(process.execPath, [hook], { cwd: project, input, encoding: 'utf8', env: { ...env, HOME: home, USERPROFILE: home, CLAUDE_PROJECT_DIR: project } });
const log = (home) => {
	const file = join(home, '.harness-state', 'sessions.jsonl');
	return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
};
const event = (session_id, source = 'startup') => JSON.stringify({ session_id, source, hook_event_name: 'SessionStart' });

let bad = 0;
let count = 0;
const check = (name, ok) => {
	count += 1;
	if (!ok) {
		bad += 1;
		console.log('BAD', name);
	}
};

try {
	// No harness connected: the project is still logged.
	const bare = newHome();
	start(bare, event('s0'));
	check('without a harness', log(bare)[0]?.project === git(project, 'rev-parse', 'HEAD') && log(bare)[0].harness === null && log(bare)[0].template === null);

	git(project, 'config', 'harness.dir', harness);
	git(project, 'config', 'harness.template', template);
	const home = newHome();
	const first = start(home, event('s1'));
	const [entry] = log(home);
	check('one line', log(home).length === 1);
	check('session and source', entry?.session === 's1' && entry.source === 'startup');
	check('time', !Number.isNaN(Date.parse(entry?.at)));
	check('only the known fields', Object.keys(entry ?? {}).sort().join() === 'at,dirty,harness,project,session,source,template');
	check('project commit', entry?.project === git(project, 'rev-parse', 'HEAD'));
	check('harness commit', entry?.harness === git(harness, 'rev-parse', 'HEAD'));
	check('template commit', entry?.template === git(template, 'rev-parse', 'HEAD'));
	check('clean', entry?.dirty.length === 0);
	check('nothing in the context', first.status === 0 && first.stdout === '' && first.stderr === '');

	start(home, event('s1', 'resume'));
	check('a resumed session adds a line', log(home).length === 2 && log(home)[1].source === 'resume');

	writeFileSync(join(project, 'untracked.txt'), 'x\n');
	start(home, event('s2'));
	check('an untracked file is not dirty', log(home).at(-1).dirty.length === 0);
	writeFileSync(join(template, 'catalog.txt'), 'two\n');
	start(home, event('s3'));
	check('dirty template', log(home).at(-1).dirty.join() === 'template');
	writeFileSync(join(project, 'AGENTS.md'), 'two\n');
	writeFileSync(join(project, 'app.txt'), 'two\n');
	start(home, event('s4'));
	check('dirty everywhere', log(home).at(-1).dirty.join() === 'project,harness,template');

	git(project, 'checkout', '-q', '--detach');
	start(home, event('s5'));
	check('detached HEAD', log(home).at(-1).session === 's5' && log(home).at(-1).project === git(project, 'rev-parse', 'HEAD'));

	// The names of the folders, the branch and a remote must not get into the file.
	git(project, 'checkout', '-q', '-b', 'feat/secret-branch');
	git(project, 'remote', 'add', 'origin', 'https://example.com/secret-client/secret-repo.git');
	start(home, event('s7'));
	const raw = readFileSync(join(home, '.harness-state', 'sessions.jsonl'), 'utf8');
	check('no names', log(home).at(-1).session === 's7' && !/secret|harness-session-log|main|[\\/]/.test(raw));

	const lines = log(home).length;
	for (const [name, input] of [['no input', ''], ['broken input', '{ broken'], ['no session id', '{}']]) {
		const { status, stderr } = start(home, input);
		check(name, status === 0 && stderr === '' && log(home).length === lines);
	}
	const blocked = newHome();
	writeFileSync(join(blocked, '.harness-state'), 'a file instead of the folder');
	const result = start(blocked, event('s6'));
	check('a failed write is silent', result.status === 0 && result.stdout === '' && result.stderr === '');
} finally {
	rmSync(base, { recursive: true, force: true });
}

console.log(`cases: ${count}, mismatches: ${bad}`);
process.exit(bad ? 1 : 0);
