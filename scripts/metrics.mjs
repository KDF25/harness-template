#!/usr/bin/env node
// Claude Code session metrics from a run description: node scripts/metrics.mjs <run.json> [<run.json> …]
// The description is <folder>/runs/<id>.json, the numbers go to <folder>/metrics.csv (a row = run + phase, a repeat updates it).
// Next to it is <folder>/steps.csv: what each check step costs, a row = run + phase + step (steps.mjs).
// The template's own folder is docs/history, and it is public: keep descriptions with real project names outside the template.
// Transcripts are looked up in transcripts next to the template and in ~/.claude/projects, the fullest copy is taken. Writes nothing except the csv.
//
// Formula v1. Weight = input + cache read×0.1 + cache write×2 + output×5; the subscription limit weights are unknown, compare only with each other.
// A request = message.id (the last entry is taken: a streamed reply is written several times).
// Active time = the window minus the owner's waiting (from a reply with no tool calls to their next message, or to the end of the window).
// Checks = a union of intervals: parallel tsc and vitest do not add up; a background run lasts until its notification.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { measureSteps } from './steps.mjs';
import { at, content, findTranscript, isNotice, isOwner, readLines, textOf } from './transcripts.mjs';

const FORMULA = 'v1';
const CHECK = /vitest|\btest\.mjs|check\.mjs|\bverify\.mjs|\blayout\.mjs|\btsc\b|\beslint\b|prettier|npm (run )?test/;
// The last two words are the harness output before 2026-12-15: without them checks in old sessions are not found.
const CHECK_OUTPUT = /RUN\s+v|Tests\s+\d|tests:|tests \(|typecheck|problems? \(|error TS|All matched files|find the runner|EXIT|static checks|тесты|статика/i;

function loadSession(id) {
	const file = findTranscript(id);
	const dir = join(file.replace(/\.jsonl$/, ''), 'subagents');
	const subagents = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.jsonl')).flatMap((name) => readLines(join(dir, name))) : [];
	return { rows: readLines(file), subagents };
}

function usageOf(rows) {
	const byId = new Map();
	for (const row of rows) if (row.type === 'assistant' && row.message?.usage && row.message.model !== '<synthetic>') byId.set(row.message.id, row.message);
	return [...byId.values()];
}
const total = (messages, key) => messages.reduce((sum, message) => sum + (message.usage[key] ?? 0), 0);
const weight = (messages) =>
	total(messages, 'input_tokens') + total(messages, 'cache_read_input_tokens') * 0.1 + total(messages, 'cache_creation_input_tokens') * 2 + total(messages, 'output_tokens') * 5;
const contextOf = ({ usage }) => (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);

function union(intervals) {
	let end = -Infinity;
	let sum = 0;
	for (const [from, to] of intervals.toSorted((a, b) => a[0] - b[0])) {
		sum += Math.max(0, to - Math.max(from, end));
		end = Math.max(end, to);
	}
	return sum;
}

// The owner's waiting across the whole session: the window may start in the middle of a pause. A pause after context compaction is also waiting.
// A service entry (isMeta) ends the pause only if the agent reacts to it, as to a subagent's report; before the owner's message it does not.
// The pause after the last reply has no end in the transcript: it lasts until the end of the window.
function waits(rows) {
	const found = [];
	let answered = null;
	let beforeMeta = null;
	for (const row of rows.filter(({ type }) => type === 'user' || type === 'assistant')) {
		const parts = content(row).map(({ type }) => type);
		if (row.isMeta && !row.isCompactSummary) {
			beforeMeta ??= answered;
			answered = null;
			continue;
		}
		if (isOwner(row)) answered ??= beforeMeta;
		beforeMeta = null;
		if (row.isCompactSummary) answered ??= at(row);
		else if (row.type === 'assistant' && parts.includes('tool_use')) answered = null;
		else if (row.type === 'assistant' && parts.includes('text')) answered = at(row);
		else if (row.type === 'assistant' && answered && at(row) - answered > 5 * 60000) answered = void found.push([answered, at(row)]);
		else if (isOwner(row)) answered = void (answered && found.push([answered, at(row)]));
		else if (row.type === 'user') answered = null;
	}
	const last = answered ?? beforeMeta;
	if (last) found.push([last, Infinity]);
	return found;
}

function toolsOf(rows) {
	const tools = new Map();
	for (const row of rows) {
		for (const part of content(row)) {
			if (part.type === 'tool_use') tools.set(part.id, { name: part.name, from: at(row), input: part.input ?? {}, command: String(part.input?.command ?? '') });
			const tool = part.type === 'tool_result' && tools.get(part.tool_use_id);
			if (tool) {
				tool.to = at(row);
				tool.error = Boolean(part.is_error);
				tool.output = typeof part.content === 'string' ? part.content : (part.content ?? []).map((piece) => piece.text ?? '').join('');
			}
		}
		const notice = isNotice(row) && /<tool-use-id>([^<]+)/.exec(textOf(row));
		const tool = notice && tools.get(notice[1]);
		if (tool) tool.to = at(row);
	}
	return [...tools.values()];
}

function measure(session, { from, to }) {
	const inside = (row) => at(row) >= Date.parse(from) && at(row) <= Date.parse(to);
	const rows = session.rows.filter(inside);
	const requests = usageOf(rows);
	const sub = usageOf(session.subagents.filter(inside));
	const contexts = requests.map(contextOf);
	const tools = toolsOf(rows);
	const checks = tools.filter((tool) => tool.to && CHECK.test(tool.command) && (tool.input.run_in_background || CHECK_OUTPUT.test(tool.output ?? '')));
	const window = Date.parse(to) - Date.parse(from);
	const idle = union(
		waits(session.rows)
			.map(([start, end]) => [Math.max(start, Date.parse(from)), Math.min(end, Date.parse(to))])
			.filter(([start, end]) => end > start)
	);
	const round = (value, digits = 1) => Number(value.toFixed(digits));
	return {
		models: [...new Set(requests.map((message) => message.model))].join('+'),
		min_window: round(window / 60000),
		min_active: round((window - idle) / 60000),
		min_checks: round(union(checks.map((tool) => [tool.from, tool.to])) / 60000),
		requests: requests.length,
		weight_m: round(weight(requests) / 1e6, 2),
		weight_sub_m: round(weight(sub) / 1e6, 2),
		cache_read_m: round(total(requests, 'cache_read_input_tokens') / 1e6),
		cache_write_k: Math.round(total(requests, 'cache_creation_input_tokens') / 1000),
		output_k: Math.round(total(requests, 'output_tokens') / 1000),
		ctx_start_k: Math.round((contexts[0] ?? 0) / 1000),
		ctx_end_k: Math.round((contexts.at(-1) ?? 0) / 1000),
		ctx_max_k: Math.round(Math.max(0, ...contexts) / 1000),
		ctx_avg_k: Math.round(contexts.reduce((sum, value) => sum + value, 0) / (contexts.length || 1) / 1000),
		tools: tools.length,
		tool_errors: tools.filter((tool) => tool.error).length,
		harness_denials: tools.filter((tool) => tool.error && /harness:/.test(tool.output ?? '')).length,
		owner_messages: rows.filter(isOwner).length
	};
}

const KINDS = [
	['lines_codegen', /\/generated\//],
	['lines_tests', /\.(test|spec)\./],
	['lines_locales', /^public\/locales\//],
	['lines_mocks', /\/(mock|handlers|mws)\//],
	['lines_code', /^src\//]
];
// commits: other people's commits may stand between the task's own, so each is counted against its first parent. Otherwise base and result.
function diffOf({ repo, commits, base, result }) {
	const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
	const stat = commits ? commits.map((sha) => git('show', '--numstat', '--format=', '--first-parent', sha)).join('\n') : git('diff', '--numstat', base, result);
	const lines = Object.fromEntries([['files', 0], ['lines_added', 0], ...KINDS.map(([kind]) => [kind, 0])]);
	const files = new Set();
	for (const [added, , path] of stat.split('\n').filter(Boolean).map((line) => line.split('\t'))) {
		const count = Number(added) || 0;
		files.add(path);
		lines.lines_added += count;
		const kind = KINDS.find(([, pattern]) => pattern.test(path));
		if (kind) lines[kind[0]] += count;
	}
	return { ...lines, files: files.size };
}

const COLUMNS = [
	'run', 'phase', 'date', 'formula', 'models', 'min_window', 'min_active', 'min_checks', 'requests', 'weight_m', 'weight_sub_m', 'cache_read_m', 'cache_write_k', 'output_k',
	'ctx_start_k', 'ctx_end_k', 'ctx_max_k', 'ctx_avg_k', 'tools', 'tool_errors', 'harness_denials', 'owner_messages',
	'files', 'lines_added', 'lines_code', 'lines_tests', 'lines_codegen', 'lines_locales', 'lines_mocks', 'min_per_1000', 'weight_per_1000'
];
const STEP_COLUMNS = ['run', 'phase', 'step', 'runs', 'red', 'requests_run', 'weight_run_m', 'requests_fix', 'weight_fix_m', 'min_run'];
// keys: how many first columns name a row.
const readCsv = (file, keys) => {
	const [, ...lines] = existsSync(file) ? readFileSync(file, 'utf8').trim().split(/\r?\n/) : [];
	return new Map(lines.map((line) => [line.split(',').slice(0, keys).join(','), line]));
};
const dropRun = (table, id) => {
	for (const key of table.keys()) if (key.startsWith(`${id},`)) table.delete(key);
};

const runs = process.argv.slice(2).map((path) => resolve(path));
const stray = runs.find((path) => basename(dirname(path)) !== 'runs');
if (!runs.length || stray) {
	console.error(stray ? `metrics: ${stray} is not in a runs folder; metrics.csv is written next to that folder` : 'node scripts/metrics.mjs <folder>/runs/<id>.json …');
	process.exit(1);
}
const tables = new Map();
for (const path of runs) {
	const run = JSON.parse(readFileSync(path, 'utf8'));
	const csv = join(dirname(path), '..', 'metrics.csv');
	const stepsCsv = join(dirname(path), '..', 'steps.csv');
	if (!tables.has(csv)) tables.set(csv, { columns: COLUMNS, rows: readCsv(csv, 2) });
	if (!tables.has(stepsCsv)) tables.set(stepsCsv, { columns: STEP_COLUMNS, rows: readCsv(stepsCsv, 3) });
	const table = tables.get(csv).rows;
	const steps = tables.get(stepsCsv).rows;
	// A phase that is no longer in the description must not stay in the tables.
	dropRun(table, run.id);
	dropRun(steps, run.id);
	const diff = run.diff ? diffOf(run.diff) : null;
	for (const phase of run.phases) {
		const session = loadSession(phase.session);
		const result = measure(session, phase);
		// Diff lines belong to the implementation: other phases have none. "lines": the code took several sessions, the price of one is not the price of all.
		const withDiff = diff && phase.diff ? { ...diff, ...(phase.diff === 'lines' || !diff.lines_added ? {} : { min_per_1000: Number(((result.min_active / diff.lines_added) * 1000).toFixed(1)), weight_per_1000: Number(((result.weight_m / diff.lines_added) * 1000).toFixed(2)) }) } : {};
		const row = { run: run.id, phase: phase.name, date: phase.from.slice(0, 10), formula: FORMULA, ...result, ...withDiff };
		table.set(`${run.id},${phase.name}`, COLUMNS.map((column) => row[column] ?? '').join(','));
		const inside = session.rows.filter((entry) => at(entry) >= Date.parse(phase.from) && at(entry) <= Date.parse(phase.to));
		for (const step of measureSteps(inside, weight)) {
			const cells = { run: run.id, phase: phase.name, ...step };
			steps.set(`${run.id},${phase.name},${step.step}`, STEP_COLUMNS.map((column) => cells[column]).join(','));
		}
		console.log(`${run.id} / ${phase.name}: active ${result.min_active} min of ${result.min_window}, weight ${result.weight_m}+${result.weight_sub_m} M, requests ${result.requests}, context ${result.ctx_start_k}→${result.ctx_max_k}k, checks ${result.min_checks} min, owner messages ${result.owner_messages}`);
	}
}
for (const [csv, { columns, rows }] of tables)
	writeFileSync(csv, `${[columns.join(','), ...[...rows].sort(([a], [b]) => a.localeCompare(b)).map(([, line]) => line)].join('\n')}\n`);
