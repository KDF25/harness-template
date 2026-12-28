// Collecting a run description: sessions, boundaries, commits, versions; without --commits nothing is written (P-155).
// In its own temporary folders, repository and home. node tests/collect.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(fileURLToPath(import.meta.url), '..', '..');
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'harness-collect-')));
const [template, home, project] = ['template', 'home', 'app'].map((name) => join(base, name));
const live = join(home, '.claude', 'projects', project.replace(/[^a-zA-Z0-9]/g, '-'));
for (const dir of [live, join(home, '.harness-state'), join(project, 'src')]) mkdirSync(dir, { recursive: true });
for (const path of ['scripts', join('core', 'harness', 'githooks')]) cpSync(join(source, path), join(template, path), { recursive: true });

const env = { ...process.env, HOME: home, USERPROFILE: home };
for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
const git = (...args) => execFileSync('git', args, { cwd: project, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const time = (clock, day = '01') => `2026-01-${day}T${clock}:00Z`;
function commit(name, lines, date) {
	writeFileSync(join(project, 'src', name), 'line\n'.repeat(lines));
	git('add', '.');
	execFileSync('git', ['commit', '-q', '-m', name], { cwd: project, env: { ...env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
	return git('rev-parse', 'HEAD');
}
git('init', '-q', '-b', 'main');
for (const [key, value] of [['user.name', 'test'], ['user.email', 'test@example.com'], ['core.autocrlf', 'false']]) git('config', key, value);
commit('base.ts', 1, time('08:00'));
const taskCommit = commit('task.ts', 100, time('13:00'));
commit('foreign.ts', 1000, time('13:30'));
const fixCommit = commit('fix.ts', 10, time('10:00', '05'));
git('checkout', '-q', '-b', 'feat/other');
const strayCommit = commit('stray.ts', 1, time('11:00', '05'));
git('checkout', '-q', 'main');

let replies = 0;
const row = (stamp, type, message, more = {}) => ({ type, timestamp: stamp, message, gitBranch: 'main', ...more });
const agent = (stamp, content, stop_reason) => row(stamp, 'assistant', { id: `m${(replies += 1)}`, model: 'test', usage: { input_tokens: 1000, output_tokens: 1000 }, stop_reason, content: [content] });
const says = (stamp, text = 'text') => agent(stamp, { type: 'text', text }, 'end_turn');
const skill = (stamp, name, args) => agent(stamp, { type: 'tool_use', id: stamp, name: 'Skill', input: { skill: name, args } }, 'tool_use');
const owner = (stamp, text = 'text', more) => row(stamp, 'user', { content: text }, more);
const command = (stamp, name, args = '') => owner(stamp, `<command-name>/${name}</command-name> <command-args>${args}</command-args>`);
const save = (id, rows) => writeFileSync(join(live, `${id}.jsonl`), rows.map((line) => JSON.stringify(line)).join('\n'));

// The usual way: the plan, /clear, the code, corrections, a commit; four days later a fix on the task's branch.
save('plan', [owner(time('09:00'), 'a question'), says(time('09:05')), command(time('10:00'), 'task', 'cards'), skill(time('10:01'), 'openspec-propose', 'cards'), says(time('10:10'), 'Plan recorded')]);
const code = [
	command(time('10:30'), 'openspec-apply-change', 'cards'),
	says(time('10:40'), 'Item 5 is open, so I do not write "task complete"\nA task complete comes later. Then "task complete"'),
	says(time('11:00'), 'All groups are closed, the suite is green.\n\n**Task complete.** One screen'),
	owner(time('11:10'), '<ide_opened_file>noise</ide_opened_file>move the button'),
	says(time('11:20'), 'Task complete'),
	command(time('11:30'), 'commit'),
	says(time('11:35'))
];
save('code', [...code, command(time('14:00'), 'task', 'another one'), says(time('14:30'), 'Task complete')]);
save('fix', [owner(time('09:00', '05'), 'a bug', { gitBranch: 'fix/cards' }), says(time('09:30', '05'))]);
// The same name inside a longer one, and a session that only reads the plan.
save('longer', [command(time('10:30'), 'openspec-apply-change', 'cards-list'), says(time('10:50'))]);
save('reader', [owner(time('10:30'), 'look at openspec/changes/cards/tasks.md'), says(time('10:50'))]);
// The agent starts the code itself, the session is resumed into a new file that repeats the old one.
const started = [owner(time('10:00', '10'), 'make it'), skill(time('10:01', '10'), 'task', 'x'), skill(time('10:02', '10'), 'openspec-propose', 'forked'), says(time('10:10', '10')), owner(time('10:20', '10'), 'go'), skill(time('10:21', '10'), 'openspec-apply-change', 'forked'), says(time('10:30', '10'))];
save('fork-a', started);
save('fork-b', [...started, owner(time('10:40', '10'), 'continue', { gitBranch: 'feat/forked' }), says(time('10:50', '10'), 'Задача выполнена.')]);
save('small', [owner(time('10:00', '12'), 'fix the typo'), says(time('10:05', '12'), 'fixed')]);
const forkCommit = commit('fork.ts', 5, time('11:00', '10'));
const smallCommit = commit('small.ts', 5, time('11:00', '12'));
// Two tasks in one session; the first ends without the words, the second is planned on the first one's branch.
const old = { gitBranch: 'feat/first-one' };
save('two', [command(time('10:00', '14'), 'task', 'one'), skill(time('10:01', '14'), 'openspec-propose', 'first-one'), says(time('10:10', '14')), command(time('10:20', '14'), 'openspec-apply-change', 'first-one.'), says(time('10:30', '14'), 'stopped'), command(time('11:00', '14'), 'task', 'two'), skill(time('11:01', '14'), 'openspec-propose', 'second-one — like first-one'), says(time('11:10', '14')), command(time('11:20', '14'), 'openspec-apply-change', 'second-one'), says(time('12:00', '14'), 'Task complete')]);
save('next', [owner(time('13:00', '14'), 'hi', old), { ...command(time('13:01', '14'), 'task', 'three'), ...old }, skill(time('13:02', '14'), 'openspec-propose', 'third-one'), says(time('13:10', '14'))]);
// The agent calls the task skill for a correction; a reply cut off in the middle and a subagent's words are not the end.
save('inner', [
	command(time('10:00', '16'), 'openspec-apply-change', 'inner'),
	says(time('10:10', '16')),
	owner(time('10:20', '16'), 'and the header'),
	skill(time('10:21', '16'), 'task', 'the header'),
	agent(time('10:22', '16'), { type: 'text', text: 'Task complete' }, 'tool_use'),
	{ ...says(time('10:23', '16'), 'Task complete'), isSidechain: true },
	says(time('10:30', '16'), 'Task complete')
]);
// A small task without a plan after the finished one, still on its branch.
const solo = { gitBranch: 'feat/solo' };
save('solo', [command(time('10:00', '17'), 'openspec-apply-change', 'solo'), says(time('10:10', '17'), 'Task complete'), { ...command(time('11:00', '17'), 'task', 'small'), ...solo }, says(time('11:30', '17'))]);
// Without OpenSpec: two sessions, each opens with /task.
save('part-a', [command(time('10:00', '18'), 'task', 'typo'), says(time('10:10', '18'))]);
save('part-b', [command(time('10:20', '18'), 'task', 'typo again'), says(time('10:30', '18'), 'Task complete')]);
// The resumed copy: the task's command is only in the repeated part, the branch is main.
const early = [command(time('10:00', '20'), 'openspec-apply-change', 'resumed'), says(time('10:10', '20'))];
save('res-a', early);
save('res-b', [...early, owner(time('10:20', '20'), 'continue'), says(time('10:30', '20'), 'Task complete')]);
// Parallel sessions, one in a worktree; merged with a merge commit.
const tree = join(base, 'tree');
git('worktree', 'add', '-q', '-b', 'feat/wide', tree);
const treeSessions = join(home, '.claude', 'projects', tree.replace(/[^a-zA-Z0-9]/g, '-'));
mkdirSync(treeSessions);
save('wide-a', [command(time('10:00', '22'), 'openspec-apply-change', 'wide'), says(time('10:30', '22'), 'Task complete')]);
save(join('..', basename(treeSessions), 'wide-b'), [owner(time('10:10', '22'), 'help', { gitBranch: 'feat/wide' }), says(time('10:20', '22'))]);
writeFileSync(join(tree, 'src', 'wide.ts'), 'line\n'.repeat(7));
execFileSync('git', ['-C', tree, 'add', '.'], { env });
execFileSync('git', ['-C', tree, 'commit', '-q', '-m', 'wide'], { env });
commit('meanwhile.ts', 300, time('10:40', '22'));
execFileSync('git', ['merge', '-q', '--no-ff', '-m', 'merge', 'feat/wide'], { cwd: project, env: { ...env, GIT_AUTHOR_DATE: time('11:00', '22'), GIT_COMMITTER_DATE: time('11:00', '22') } });
const mergeCommit = git('rev-parse', 'HEAD');
// The versions of a task older than the session log are in its archived plan.
const archived = join(project, 'openspec', 'changes', 'archive', '2026-01-20-resumed');
mkdirSync(archived, { recursive: true });
writeFileSync(join(archived, 'proposal.md'), '```\nharness: hOLD\ntemplate: tOLD\n```\n');
git('rm', '-q', join('src', 'foreign.ts'));
execFileSync('git', ['commit', '-q', '-m', 'only deletions'], { cwd: project, env: { ...env, GIT_AUTHOR_DATE: time('12:00', '22'), GIT_COMMITTER_DATE: time('12:00', '22') } });
const deletion = git('rev-parse', 'HEAD');

const version = (session, stamp, sha) => JSON.stringify({ session, at: stamp, harness: `h${sha}`, template: `t${sha}`, dirty: [] });
writeFileSync(join(home, '.harness-state', 'sessions.jsonl'), [version('plan', time('09:00'), 1), version('code', time('10:29'), 2), version('longer', time('10:29'), 9), version('res-b', time('10:19', '20'), 3)].join('\n'));

const collect = (...args) => spawnSync(process.execPath, [join(template, 'scripts', 'collect.mjs'), ...args, '--project', project], { encoding: 'utf8', env });
const metrics = join(base, 'metrics');
const runOf = (name) => JSON.parse(readFileSync(join(metrics, 'runs', `app-${name}.json`), 'utf8'));
const phasesOf = (name) => runOf(name).phases.map((phase) => `${phase.name} ${phase.session} ${phase.from.slice(8, 16)}-${phase.to.slice(8, 16)}`).join(' | ');
const table = () => {
	const [head, ...lines] = readFileSync(join(metrics, 'metrics.csv'), 'utf8').trim().split('\n').map((line) => line.split(','));
	return lines.map((line) => Object.fromEntries(head.map((name, index) => [name, line[index]])));
};
const cell = (run, phase, name) => table().find((line) => line.run === `app-${run}` && line.phase === phase)?.[name];

let count = 0;
let bad = 0;
const check = (name, actual, expected) => {
	count += 1;
	if (actual === expected) return;
	bad += 1;
	console.log(`MISMATCH: ${name}:\n  ${actual}\n  expected ${expected}`);
};
const refuses = (name, pattern, ...args) => {
	const { status, stderr } = collect(...args);
	check(name, status === 1 && pattern.test(stderr) ? 'refused' : `${status} ${stderr}`, 'refused');
};

try {
	const seen = collect('cards');
	check('view: exit', seen.status, 0);
	check('view: nothing is written', existsSync(metrics), false);
	check('view: the correction without the editor tag', /11:10:00 {2}move the button/.test(seen.stdout), true);
	check('view: the commit is offered', seen.stdout.includes(`${taskCommit.slice(0, 7)}`), true);
	check('view: other sessions are not taken', /longer|reader/.test(seen.stdout), false);

	const one = collect('cards', '--commits', taskCommit, '--fixes', '1');
	check('one commit: exit', `${one.status}${one.stderr}`, '0');
	check('one commit: phases', phasesOf('cards'), '2-plan plan 01T10:00-01T10:10 | 3-code code 01T10:30-01T11:00 | 4-rework code 01T11:00-01T11:29 | 5-commit code 01T11:30-01T11:35');
	check('every request is counted once', table().reduce((sum, line) => sum + Number(line.requests), 0), 6);
	check('the wait for the commit is not work', cell('cards', '5-commit', 'min_active'), '5');
	check('the version at the start of the code', runOf('cards').harness.template, 't2');
	check('a changed version is a warning', /harness changed/.test(one.stdout), true);
	check('corrections', runOf('cards').manual.owner_fixes, 1);
	check('lines of the task only', cell('cards', '3-code', 'lines_added'), '100');

	const file = join(metrics, 'runs', 'app-cards.json');
	writeFileSync(file, JSON.stringify({ ...runOf('cards'), task: 'by hand', manual: { owner_fixes: 1, quality: 'good' } }));
	collect('cards', '--commits', `${fixCommit},${taskCommit.slice(0, 8)}`);
	check('a later fix: phases', phasesOf('cards').split(' | ').slice(3).join(' | '), '5-commit code 01T11:30-01T11:35 | 6-after-commit fix 05T09:00-05T09:30');
	check('a later fix: a foreign commit in between is not counted', cell('cards', '3-code', 'lines_added'), '110');
	check('notes by hand survive', `${runOf('cards').task} ${runOf('cards').manual.quality} ${runOf('cards').manual.owner_fixes}`, 'by hand good 1');
	collect('cards', '--commits', taskCommit);
	check('a repeat leaves no old phases', table().map((line) => line.phase).join(), '2-plan,3-code,4-rework,5-commit');

	check('a resumed session: exit', collect('forked', '--commits', forkCommit).status, 0);
	check('a resumed session: nothing twice', phasesOf('forked'), '2-plan fork-a 10T10:00-10T10:19 | 3-code fork-a 10T10:20-10T10:30 | 3-code-2 fork-b 10T10:40-10T10:50');
	check('several code sessions: no price per 1000 lines', `${cell('forked', '3-code', 'lines_added')}/${cell('forked', '3-code', 'min_per_1000')}`, '5/');

	refuses('no "task complete"', /not found/, 'typo', '--session', 'small', '--commits', smallCommit);
	check('a small task by hand', collect('typo', '--session', 'small', '--complete', time('10:05', '12'), '--commits', smallCommit).status, 0);
	check('a small task: phases', phasesOf('typo'), '3-code small 12T10:00-12T10:05');

	const view = (name, ...more) => collect(name, ...more).stdout;
	const boundary = (name, line, ...more) => new RegExp(`^${line} +(.{19}) `, 'm').exec(view(name, ...more))?.[1].trim();
	check('the end of another task is not taken', boundary('first-one', 'complete'), '—');
	check('the next task is not in this one', /11:|13:/.test(view('first-one').split('Your messages')[0]), false);
	check('a name with a dot at the end', boundary('first-one', 'code'), '2026-01-14 10:20:00');
	check('the second task has its own bounds', `${boundary('second-one', 'start')} ${boundary('second-one', 'complete')}`, '2026-01-14 11:00:00 2026-01-14 12:00:00');
	check('the first word names the change', view('second-one').includes('10:20:00'), false);
	check('the task skill called for a correction', boundary('inner', 'complete'), '2026-01-16 10:30:00');
	check('the task skill called for a correction: a warning', /called the task skill/.test(view('inner')), true);
	check('a small next task is not in this one', view('solo').includes(' 11:'), false);
	check('without OpenSpec the first /task is the start', boundary('typo', 'start', '--session', 'part-a,part-b'), '2026-01-18 10:00:00');
	check('a resumed copy on main is found', boundary('resumed', 'complete'), '2026-01-20 10:30:00');
	check('a later version is not taken for the earlier one', /Harness hOLD, template tOLD/.test(view('resumed')), true);
	check('a worktree and parallel sessions', /wide-b/.test(view('wide')) && /in parallel/.test(view('wide')), true);

	check('a merge commit, given twice', collect('wide', '--commits', `${mergeCommit},${mergeCommit.slice(0, 9)}`).status, 0);
	check('a merge commit: its own lines once', cell('wide', '3-code', 'lines_added'), '7');
	collect('inner', '--commits', deletion);
	check('only deletions: no price per 1000 lines', `${cell('inner', '3-code', 'lines_added')}/${cell('inner', '3-code', 'min_per_1000')}`, '0/');
	const inner = join(metrics, 'runs', 'app-inner.json');
	writeFileSync(inner, JSON.stringify({ ...runOf('inner'), diff: { repo: '/another/app' } }));
	refuses('the same folder name of another project', /another project/, 'inner', '--commits', deletion);
	git('branch', '-m', 'main', 'master');
	check('the main branch is master', /Commits in master/.test(view('cards')), true);
	git('branch', '-m', 'master', 'main');

	refuses('an unknown task', /no sessions/, 'nothing');
	refuses('an unknown session', /no transcript/, 'typo', '--session', 'nothing');
	refuses('an unknown commit', /no commit/, 'cards', '--commits', 'ffffff1');
	refuses('a commit outside main', /not in main/, 'cards', '--commits', strayCommit);
	refuses('a commit before the task', /earlier/, 'cards', '--commits', git('rev-list', '--max-parents=0', 'HEAD'));
	refuses('a time without a zone', /with a zone/, 'cards', '--complete', '2026-01-01T11:00:00');
	refuses('a path instead of a name', /file name/, '../cards');
	refuses('corrections not a number', /number/, 'cards', '--fixes', 'two');
	refuses('no task', /collect\.mjs <change>/);
	check('the template is untouched', readdirSync(template).sort().join(), 'core,scripts');
} finally {
	rmSync(base, { recursive: true, force: true });
}

console.log(`cases: ${count}, mismatches: ${bad}`);
process.exit(bad ? 1 : 0);
