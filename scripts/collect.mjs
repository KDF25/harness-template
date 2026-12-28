#!/usr/bin/env node
// Collects the run description of a finished task and passes it to metrics.mjs.
// node scripts/collect.mjs <change> --project <folder>                       shows what is found, writes nothing
// node scripts/collect.mjs <change> --project <folder> --commits a1b2,c3d4   writes ../metrics/runs/<project>-<change>.json and the table
// Options: --session <id,id> instead of the found sessions (a task without OpenSpec: any name and --session);
// --fixes <n> the owner's corrections; --start, --code, --complete <ISO time> when a boundary is not found or is wrong.
//
// The task ends at its last commit in main. A boundary comes from a signal in the transcript, otherwise "not found": nothing is guessed.
// The result has real project names, so it lies next to the template, never inside: the template is public.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { tryGitClean } from '../core/harness/githooks/lib.mjs';
import { at, content, findTranscript, isOwner, listTranscripts, readLines, template, textOf } from './transcripts.mjs';

const USAGE = 'node scripts/collect.mjs <change> --project <folder> [--commits a1b2,c3d4] [--session <id,id>] [--fixes <n>] [--start|--code|--complete <ISO time>]';
// AGENTS.md tells the agent to end a finished task with these words; the agent may answer in the owner's language.
// Only as a statement at the start of a line or a sentence: "so I do not write 'task complete'" is not the end.
const COMPLETE = /(^|[.!] )[\s*_#>✓✅-]*(task complete|задача выполнена)(?=[*_]*\s*([.,:;!()—–-]|$))/im;

function fail(message) {
	console.error(`collect: ${message}`);
	process.exit(1);
}

function readArgs() {
	const text = { type: 'string' };
	try {
		const { values, positionals } = parseArgs({ allowPositionals: true, options: { project: text, commits: text, session: text, fixes: text, start: text, code: text, complete: text } });
		if (positionals.length !== 1 || !values.project) fail(USAGE);
		return { change: positionals[0], ...values };
	} catch (error) {
		return fail(`${error.message}\n${USAGE}`);
	}
}

const args = readArgs();
const { change } = args;
if (!/^[\w.-]+$/.test(change)) fail(`the name "${change}" does not fit a file name`);
const listOf = (value) => value?.split(',').map((part) => part.trim()).filter(Boolean);
const timeOf = (name) => {
	if (!args[name]) return null;
	const time = Date.parse(args[name]);
	if (Number.isNaN(time) || !/(Z|[+-]\d\d:?\d\d)$/.test(args[name])) fail(`--${name}: a time with a zone is needed, for example 2026-01-31T10:00:00Z`);
	return time;
};
const manual = { start: timeOf('start'), code: timeOf('code'), complete: timeOf('complete') };
if (args.fixes !== undefined && !/^\d+$/.test(args.fixes)) fail('--fixes: a number is needed');

const project = tryGitClean(resolve(args.project), ['rev-parse', '--show-toplevel']);
if (!project) fail(`${args.project} is not a git repo`);
const git = (...params) => tryGitClean(project, params);
const main = ['main', 'master'].find((name) => git('rev-parse', '-q', '--verify', `refs/heads/${name}`));
if (!main) fail('no main branch');

// ── Sessions ──────────────────────────────────────────────────────────────────────────────────────────────────────────

// Claude Code names a transcript folder after the working folder; a copy next to the template may be named after the project.
function projectSessions() {
	const worktrees = (git('worktree', 'list', '--porcelain') ?? '').split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice(9));
	const names = new Set([basename(project), ...[project, ...worktrees].map((path) => path.replace(/[^a-zA-Z0-9]/g, '-'))].map((name) => name.toLowerCase()));
	return [...new Set(listTranscripts().filter((file) => names.has(basename(dirname(file)).toLowerCase())).map((file) => basename(file, '.jsonl')))];
}

// A command typed by the owner or a skill called by the agent. For a skill the step begins at the owner's message that led to it.
function commandsOf(rows) {
	const found = [];
	let asked = null;
	for (const row of rows) {
		if (isOwner(row)) {
			asked = at(row);
			const [, name] = /<command-name>\/?([^<]+)</.exec(textOf(row)) ?? [];
			if (name) found.push({ name, args: /<command-args>([^<]*)/.exec(textOf(row))?.[1] ?? '', time: at(row), typed: true });
		}
		for (const { type, name, input } of content(row)) if (type === 'tool_use' && name === 'Skill') found.push({ name: String(input?.skill ?? ''), args: String(input?.args ?? ''), time: asked ?? at(row), typed: false });
	}
	return found;
}

// The change an OpenSpec command is about; null if its arguments do not name one ("continue with group 3").
// The first word decides: "cart-tour — like catalog-tour" is about cart-tour.
function changeOf({ name, args: text }) {
	if (!/^openspec-(propose|apply-change|update-change)$/.test(name)) return null;
	const words = text.split(/[\s"'`]+/).map((word) => word.replace(/[.,:;]+$/, '')).filter(Boolean);
	if (/^\w+(-\w+)+$/.test(words[0]) || (words.length === 1 && /^[\w.-]+$/.test(words[0]))) return words[0];
	return words.includes(change) ? change : null;
}

// One session may hold several tasks: a part begins at a typed /task or at a plan of another change and belongs to one task.
// The agent also calls the task skill for a correction, so its call alone does not begin a part.
function splitByTask({ id, rows }) {
	const commands = commandsOf(rows);
	const parts = [{ from: -Infinity, byTask: false, change: null }];
	let called = null;
	for (const command of commands) {
		const part = parts.at(-1);
		const named = changeOf(command);
		if (command.name === 'task' && command.typed) parts.push({ from: command.time, byTask: true, change: null });
		else if (command.name === 'task' && command.time > part.from) called = command.time;
		if (!named && !command.typed) continue;
		if (named && part.byTask && !part.change && !called) part.change = named;
		else if (named && named !== part.change) parts.push({ from: called ?? command.time, byTask: false, change: named });
		called = null;
	}
	const firstTask = parts.find(({ byTask }) => byTask);
	const opening = rows.find(isOwner);
	return parts.map((part, index) => {
		const inside = (time) => time >= part.from && time < (parts[index + 1]?.from ?? Infinity);
		return {
			id,
			index,
			change: part.change,
			// A nameless /task is this task only if the session opens with it: a later one is the next task.
			nameless: !part.change && (!part.byTask || (part === firstTask && opening && at(opening) === part.from)),
			rows: rows.filter((row) => inside(at(row))),
			commands: commands.filter(({ time }) => inside(time))
		};
	});
}

const given = listOf(args.session);
const onBranch = ({ rows }) => rows.some((row) => isOwner(row) && row.gitBranch?.split('/').at(-1) === change);

// A resumed session starts with a copy of the old one: a message counts only in the first session that has it.
function loadParts(ids) {
	const sessions = ids
		.map((id) => ({ id, rows: readLines(findTranscript(id)).filter((row) => row.timestamp && !row.isSidechain) }))
		.filter(({ rows }) => rows.length)
		.toSorted((a, b) => at(a.rows[0]) - at(b.rows[0]) || at(a.rows.at(-1)) - at(b.rows.at(-1)) || a.id.localeCompare(b.id));
	const seen = new Set();
	return sessions.flatMap((session) => {
		const copied = session.rows.findLast((row) => row.type === 'assistant' && seen.has(row.message?.id));
		for (const row of session.rows) if (row.type === 'assistant') seen.add(row.message?.id);
		const since = copied ? at(copied) : -Infinity;
		return splitByTask(session)
			.filter((part) => part.change === change || (part.nameless && (given || onBranch(part))))
			.map((part) => ({ ...part, rows: part.rows.filter((row) => at(row) > since), commands: part.commands.filter(({ time }) => time > since) }))
			.filter(({ rows }) => rows.some((row) => row.type === 'assistant'))
			// Neighbouring parts of one task are one stretch of work.
			.reduce((joined, part) => {
				const previous = joined.at(-1);
				if (previous?.index !== part.index - 1) return [...joined, part];
				return [...joined.slice(0, -1), { ...part, rows: [...previous.rows, ...part.rows], commands: [...previous.commands, ...part.commands] }];
			}, []);
	});
}

const parts = loadParts(given ?? projectSessions());
if (!parts.length) fail(`no sessions of "${change}" found: neither its OpenSpec commands nor a branch with this name. ${given ? 'The given sessions are about other changes' : 'Give --session <id>'}`);

// ── Boundaries ────────────────────────────────────────────────────────────────────────────────────────────────────────

const commands = parts.flatMap((part) => part.commands).toSorted((a, b) => a.time - b.time);
const firstOwner = Math.min(...parts.map(({ rows }) => at(rows.find(isOwner) ?? rows[0])));
const pick = (name, found, reason) => (manual[name] ? { time: manual[name], why: `--${name}` } : found ? { time: found, why: reason } : { time: null, why: 'not found' });

const opened = commands.find((command) => changeOf(command) === change)?.time;
const tasks = commands.filter(({ name }) => name === 'task');
const task = opened ? tasks.findLast(({ time }) => time <= opened) : tasks[0];
const start = pick('start', task?.time ?? firstOwner, task ? '/task' : "the owner's first message");
const code = pick('code', commands.find((command) => command.name === 'openspec-apply-change' && changeOf(command) === change && command.time >= start.time)?.time, '/openspec-apply-change');
const finished = parts
	.flatMap(({ rows }) => rows)
	.filter((row) => row.type === 'assistant' && row.message?.stop_reason === 'end_turn' && at(row) > (code.time ?? start.time))
	.filter((row) => COMPLETE.test(textOf(row)))
	.map(at);
const complete = pick('complete', finished.length ? Math.min(...finished) : null, 'the reply "task complete"');
const commitCommand = complete.time && commands.find(({ name, time }) => name === 'commit' && time >= complete.time)?.time;

// ── Commits ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const shas = listOf(args.commits)?.map((asked) => {
	const sha = git('rev-parse', '-q', '--verify', `${asked}^{commit}`);
	if (!sha) return fail(`no commit ${asked}`);
	if (git('merge-base', '--is-ancestor', sha, main) === null) return fail(`${asked} is not in ${main}`);
	return sha;
});
const commits = shas && [...new Set(shas)].map((sha) => ({ sha, time: Date.parse(git('log', '-1', '--format=%cI', sha)) })).toSorted((a, b) => a.time - b.time);
const end = commits?.at(-1).time ?? Infinity;
if (commits && end <= start.time) fail('the last commit is earlier than the start of the task');
// Commits after "task complete": what the owner still had to change once the task was in main.
const landed = complete.time && commits?.find(({ time }) => time >= complete.time)?.time;

// ── Phases ────────────────────────────────────────────────────────────────────────────────────────────────────────────

// metrics.mjs counts both ends of a window, so the phases must not touch: the reply "task complete" belongs to the code.
const marks = [
	{ name: code.time ? '2-plan' : '3-code', time: start.time },
	{ name: '3-code', time: code.time },
	{ name: '4-rework', time: complete.time && complete.time + 1 },
	{ name: '5-commit', time: commitCommand },
	{ name: '6-after-commit', time: landed }
].filter(({ time }) => time);
marks.forEach((mark, index) => (mark.until = Math.min(end, ...marks.slice(index + 1).map(({ time }) => time - 1))));

function phasesOf({ id, rows }) {
	const first = at(rows.find(isOwner) ?? rows[0]);
	const last = at(rows.at(-1));
	return marks.flatMap(({ name, time, until }) => {
		const from = Math.max(time, first);
		const to = Math.min(until, last);
		return rows.some((row) => row.type === 'assistant' && at(row) >= from && at(row) <= to) ? [{ name, session: id, from, to }] : [];
	});
}
const used = new Map();
const phases = parts
	.flatMap(phasesOf)
	.toSorted((a, b) => a.from - b.from)
	.map((phase) => {
		const number = (used.get(phase.name) ?? 0) + 1;
		used.set(phase.name, number);
		return { ...phase, step: phase.name, name: number > 1 ? `${phase.name}-${number}` : phase.name };
	});
const overlap = phases.find((phase, index) => phases.slice(0, index).some((other) => other.session !== phase.session && other.to > phase.from));

// ── Versions ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function versions() {
	const log = join(homedir(), '.harness-state', 'sessions.jsonl');
	const ids = new Set(parts.map(({ id }) => id));
	const entries = existsSync(log) ? readLines(log).filter(({ session, at: time }) => ids.has(session) && Date.parse(time) <= Math.min(end, Date.now())) : [];
	const from = code.time ?? start.time;
	const entry = entries.findLast(({ at: time }) => Date.parse(time) <= from);
	const changed = new Set(entries.map(({ harness, template: sha }) => `${harness} ${sha}`)).size > 1;
	if (entry) return { harness: entry.harness, template: entry.template, dirty: entry.dirty, changed };
	// Before the session log only the plan knew the versions.
	const dir = join(project, 'openspec', 'changes');
	const archive = join(dir, 'archive');
	const archived = existsSync(archive) ? readdirSync(archive).filter((name) => name.replace(/^\d{4}-\d\d-\d\d-/, '') === change).map((name) => join(archive, name)) : [];
	const file = [join(dir, change), ...archived].map((path) => join(path, 'proposal.md')).find(existsSync);
	const text = file ? readFileSync(file, 'utf8') : '';
	const read = (name) => new RegExp(`^${name}: (.+)$`, 'm').exec(text)?.[1].trim() ?? 'unknown';
	return { harness: read('harness'), template: read('template'), changed: false };
}
const { changed, ...harness } = versions();

// ── Output ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const iso = (time) => new Date(time).toISOString();
const show = (time) => (time ? iso(time).slice(0, 19).replace('T', ' ') : '—'.padEnd(19));
const short = (text, size) => text.replace(/\s+/g, ' ').trim().slice(0, size);
// The owner's words without what the editor adds to them; a command is shown by its name.
const wordsOf = (row) => /<command-name>([^<]+)/.exec(textOf(row))?.[1] ?? textOf(row).replace(/<([\w-]+)>[\s\S]*?<\/\1>|\[Request interrupted[^\]]*\]/g, '').trim();
const COMMITS_SHOWN = 10;

console.log(`Task ${change}, times are UTC\n`);
for (const [name, { time, why }] of Object.entries({ start, code, complete })) console.log(`${name.padEnd(9)} ${show(time)}  ${why}`);
console.log(`${'end'.padEnd(9)} ${show(commits && end)}  ${commits ? 'the last commit' : 'give --commits'}`);
console.log('\nPhases:');
for (const { name, session, from, to } of phases) console.log(`  ${name.padEnd(16)} ${show(from)} → ${show(to)}  ${session}`);
console.log(`\nHarness ${harness.harness}, template ${harness.template}${harness.dirty?.length ? `, uncommitted changes: ${harness.dirty.join(', ')}` : ''}`);
if (!code.time || code.time === start.time) console.log('Warning: no start of the code, the plan is counted as code. For a task with a plan give --code');
if (changed) console.log('Warning: the harness changed during the task, the version at the start of the code is taken');
const inner = tasks.find(({ time, typed }) => !typed && time > (code.time ?? start.time));
if (inner) console.log(`Warning: at ${show(inner.time)} the agent called the task skill itself; it is counted as a correction of this task`);
if (overlap) console.log(`Warning: sessions ran in parallel (${overlap.name}), their time adds up`);

if (!commits) {
	const after = parts.flatMap(({ rows }) => rows.filter((row) => complete.time && isOwner(row) && at(row) > complete.time && wordsOf(row))).toSorted((a, b) => at(a) - at(b));
	console.log('\nYour messages after "task complete" (count the corrections → --fixes):');
	for (const row of after) console.log(`  ${show(at(row))}  ${short(wordsOf(row), 160)}`);
	if (!after.length) console.log('  none');
	const log = (git('log', main, '--first-parent', '--reverse', `--since=${iso(start.time)}`, '--format=%h  %cI  %s') ?? '').split('\n').filter(Boolean);
	console.log(`\nCommits in ${main} since the start (the task's own → --commits):`);
	for (const line of log.slice(0, COMMITS_SHOWN)) console.log(`  ${short(line, 120)}`);
	if (!log.length) console.log('  none');
	if (log.length > COMMITS_SHOWN) console.log(`  … and ${log.length - COMMITS_SHOWN} more: git log ${main}`);
	console.log('\nNothing is written.');
	process.exit(0);
}

if (!complete.time) fail('"task complete" is not found, the price of rework is unknown: give --complete <ISO time>');
if (!phases.some(({ step }) => step === '3-code')) fail('no code phase between the boundaries: check --session, --start, --code');

const id = `${basename(project)}-${change}`;
if (/[,"]/.test(id)) fail(`the folder name "${basename(project)}" does not fit the table`);
const dir = join(template, '..', 'metrics', 'runs');
const file = join(dir, `${id}.json`);
// Notes added by hand survive a repeat.
const existing = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
if (existing.diff && existing.diff.repo.toLowerCase() !== project.toLowerCase()) fail(`${file} belongs to another project: ${existing.diff.repo}`);
const severalCode = phases.filter(({ step }) => step === '3-code').length > 1;
const firstCode = phases.find(({ step }) => step === '3-code');
const run = {
	...existing,
	id,
	project: basename(project),
	harness,
	diff: { repo: project, commits: commits.map(({ sha }) => sha) },
	manual: { ...existing.manual, ...(args.fixes === undefined ? {} : { owner_fixes: Number(args.fixes) }) },
	phases: phases.map((phase) => ({
		name: phase.name,
		session: phase.session,
		from: iso(phase.from),
		to: iso(phase.to),
		...(phase === firstCode ? { diff: severalCode ? 'lines' : true } : {})
	}))
};
mkdirSync(dir, { recursive: true });
writeFileSync(file, `${JSON.stringify(run, null, '\t')}\n`);
console.log(`\n${file}`);
execFileSync(process.execPath, [join(template, 'scripts', 'metrics.mjs'), file], { stdio: 'inherit' });
