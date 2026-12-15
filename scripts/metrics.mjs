#!/usr/bin/env node
// Claude Code session metrics from a run description: node scripts/metrics.mjs <run.json> [<run.json> …]
// The description is docs/history/runs/<id>.json, the numbers go to docs/history/metrics.csv (a row = run + phase, a repeat updates it).
// Transcripts are looked up in transcripts next to the template, otherwise in ~/.claude/projects. Writes nothing except the csv.
//
// Formula v1. Weight = input + cache read×0.1 + cache write×2 + output×5; the subscription limit weights are unknown, compare only with each other.
// A request = message.id (the last entry is taken: a streamed reply is written several times).
// Active time = the window minus the owner's waiting (from a reply with no tool calls to their next message).
// Checks = a union of intervals: parallel tsc and vitest do not add up; a background run lasts until its notification.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FORMULA = 'v1';
const template = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CSV = join(template, 'docs', 'history', 'metrics.csv');
const ROOTS = [join(template, '..', 'transcripts'), join(homedir(), '.claude', 'projects')];
const CHECK = /vitest|\btest\.mjs|check\.mjs|\btsc\b|\beslint\b|prettier|npm (run )?test/;
const CHECK_OUTPUT = /RUN\s+v|Tests\s+\d|tests:|tests \(|typecheck|problems? \(|error TS|All matched files|find the runner|EXIT|static checks/i;

const readLines = (file) =>
	readFileSync(file, 'utf8')
		.split('\n')
		.filter(Boolean)
		.flatMap((line) => {
			try {
				return [JSON.parse(line)];
			} catch {
				return [];
			}
		});

function findTranscript(id) {
	for (const root of ROOTS.filter(existsSync)) {
		const hit = readdirSync(root, { recursive: true }).find((name) => String(name).endsWith(`${id}.jsonl`) && !String(name).includes('subagents'));
		if (hit) return join(root, String(hit));
	}
	throw new Error(`no transcript ${id} in ${ROOTS.join(', ')}`);
}

function loadSession(id) {
	const file = findTranscript(id);
	const dir = join(file.replace(/\.jsonl$/, ''), 'subagents');
	const subagents = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.jsonl')).flatMap((name) => readLines(join(dir, name))) : [];
	return { rows: readLines(file), subagents };
}

const at = (row) => Date.parse(row.timestamp);
const content = (row) => (Array.isArray(row.message?.content) ? row.message.content : []);
const textOf = (row) => (typeof row.message?.content === 'string' ? row.message.content : content(row).filter((part) => part.type === 'text').map((part) => part.text).join('\n'));
const isNotice = (row) => /<task-notification>/.test(textOf(row));
// A command's output and a notification are also "user": the owner's words are only text without them.
const isOwner = (row) => row.type === 'user' && !row.isMeta && !row.isCompactSummary && !isNotice(row) && textOf(row).trim() !== '';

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
function waits(rows) {
	const found = [];
	let answered = null;
	for (const row of rows.filter(({ type }) => type === 'user' || type === 'assistant')) {
		const parts = content(row).map(({ type }) => type);
		if (row.isCompactSummary) answered ??= at(row);
		else if (row.type === 'assistant' && parts.includes('tool_use')) answered = null;
		else if (row.type === 'assistant' && parts.includes('text')) answered = at(row);
		else if (row.type === 'assistant' && answered && at(row) - answered > 5 * 60000) answered = void found.push([answered, at(row)]);
		else if (isOwner(row)) answered = void (answered && found.push([answered, at(row)]));
		else if (row.type === 'user') answered = null;
	}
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
function diffOf({ repo, base, result }) {
	const stat = execFileSync('git', ['-C', repo, 'diff', '--numstat', base, result], { encoding: 'utf8' });
	const lines = Object.fromEntries([['files', 0], ['lines_added', 0], ...KINDS.map(([kind]) => [kind, 0])]);
	for (const [added, , path] of stat.split('\n').filter(Boolean).map((line) => line.split('\t'))) {
		const count = Number(added) || 0;
		lines.files += 1;
		lines.lines_added += count;
		const kind = KINDS.find(([, pattern]) => pattern.test(path));
		if (kind) lines[kind[0]] += count;
	}
	return lines;
}

const COLUMNS = [
	'run', 'phase', 'date', 'formula', 'models', 'min_window', 'min_active', 'min_checks', 'requests', 'weight_m', 'weight_sub_m', 'cache_read_m', 'cache_write_k', 'output_k',
	'ctx_start_k', 'ctx_end_k', 'ctx_max_k', 'ctx_avg_k', 'tools', 'tool_errors', 'harness_denials', 'owner_messages',
	'files', 'lines_added', 'lines_code', 'lines_tests', 'lines_codegen', 'lines_locales', 'lines_mocks', 'min_per_1000', 'weight_per_1000'
];
const saved = new Map();
if (existsSync(CSV)) {
	const [, ...lines] = readFileSync(CSV, 'utf8').trim().split(/\r?\n/);
	for (const line of lines) saved.set(line.split(',').slice(0, 2).join(','), line);
}

const runs = process.argv.slice(2);
if (!runs.length) {
	console.error('node scripts/metrics.mjs docs/history/runs/<id>.json …');
	process.exit(1);
}
for (const path of runs) {
	const run = JSON.parse(readFileSync(path, 'utf8'));
	const diff = run.diff ? diffOf(run.diff) : null;
	for (const phase of run.phases) {
		const result = measure(loadSession(phase.session), phase);
		// Diff lines belong to the implementation: other phases have none.
		const withDiff = diff && phase.diff ? { ...diff, min_per_1000: Number(((result.min_active / diff.lines_added) * 1000).toFixed(1)), weight_per_1000: Number(((result.weight_m / diff.lines_added) * 1000).toFixed(2)) } : {};
		const row = { run: run.id, phase: phase.name, date: phase.from.slice(0, 10), formula: FORMULA, ...result, ...withDiff };
		saved.set(`${run.id},${phase.name}`, COLUMNS.map((column) => row[column] ?? '').join(','));
		console.log(`${run.id} / ${phase.name}: active ${result.min_active} min of ${result.min_window}, weight ${result.weight_m}+${result.weight_sub_m} M, requests ${result.requests}, context ${result.ctx_start_k}→${result.ctx_max_k}k, checks ${result.min_checks} min, owner messages ${result.owner_messages}`);
	}
}
writeFileSync(CSV, `${[COLUMNS.join(','), ...[...saved].sort(([a], [b]) => a.localeCompare(b)).map(([, line]) => line)].join('\n')}\n`);
