// What each check step costs the model: format, check (types, ESLint, steiger), tests, layout, verify (all of them in one command).
// The tools themselves spend no tokens: a request to the model does, because it reads the whole context again.
//   run: requests that only start checks. A request that also reads or edits code is work, not a check.
//   fix: requests from a red result to the next result of the same step that is not red, or to the owner's message.
//        An upper bound: other work done in between is counted too.
import { at, content, isOwner } from './transcripts.mjs';

const STEPS = ['format', 'check', 'tests', 'layout', 'verify'];
const COMMANDS = [
	['verify', /\bverify\.mjs/],
	['layout', /\blayout\.mjs/],
	['check', /\bcheck\.mjs(?!.*--status)|\btsc\b|\beslint\b|\bsteiger\b|\bmypy\b|\bruff check\b|\brun (?:lint|type-?check)\b/],
	['tests', /\btest\.mjs|\bvitest\b|\bpytest\b|\b(?:npm|pnpm|yarn|bun) (?:run )?test\b/],
	['format', /\bprettier\b|\bruff format\b/]
];
// The summary lines of the harness scripts: "ERROR  eslint (12 s)". The second spelling is the output before 2026-12-15.
// The number in front is of the Read tool: the output of a background run is read from a file.
const SUMMARY = /^(?:\s*\d+[\t→])?(ok|ERROR|ОШИБКА)\s+(?:[\w./-]+: )?(format|prettier|typecheck|eslint|steiger|aegis|tests|тесты|layout|[\w.-]+(?: [\w.-]+)*(?= \(\d+ [sс]\)))(?=[\s:(]|$)/gm;
const STEP_OF = { format: 'format', prettier: 'format', tests: 'tests', тесты: 'tests', layout: 'layout' };
const RED = /error TS\d+|✖ \d+ problems? \([1-9]|\b[1-9]\d* failed\b|Code style issues|^Found [1-9]\d* errors?/m;
// Refused by a hook, a permission or the owner: the check did not run.
const REFUSED = /hook error|^harness: |doesn't want to proceed|^Permission /;

// Only what is started: `cat check.mjs`, `grep eslint` and the text of a heredoc are not runs. Several checks in one command: the first of COMMANDS.
const STARTS = /^[\s(&]*(?:(?:\w+=\S*|timeout\s+\S+|time)\s+)*["']?(?:\S*[\\/])?(?:node|npx|npm|pnpm|yarn|bunx?|uvx?|python3?|tsc|eslint|vitest|prettier|mypy|pytest|ruff)(?:\.exe|\.cmd)?["']?\s(?!-e\b)/;
function commandStep(part) {
	const command = String(part.input?.command ?? '').replace(/<<-?\s*["']?(\w+)["']?[\s\S]*?\n\s*\1\b/g, '');
	const started = command.split(/&&|\|\||[;|\n]/).filter((piece) => STARTS.test(`${piece} `));
	return COMMANDS.find(([, pattern]) => started.some((piece) => pattern.test(piece)))?.[0] ?? null;
}
const outputOf = (part) => (typeof part.content === 'string' ? part.content : (part.content ?? []).map((piece) => piece.text ?? '').join(''));

// step → whether it is red. The lines of the harness scripts are trusted wherever they are read: a background run is read from a file.
function resultsOf(part, step) {
	const output = outputOf(part);
	const results = new Map();
	for (const [, mark, name] of output.matchAll(SUMMARY)) {
		const key = STEP_OF[name] ?? 'check';
		results.set(key, results.get(key) || mark !== 'ok');
	}
	if (!results.size && step && step !== 'verify' && !/running in background/i.test(output)) results.set(step, Boolean(part.is_error) || RED.test(output));
	return results;
}

// rows: the main session's entries inside the window. weigh: the weight of a list of messages by the formula of metrics.mjs.
export function measureSteps(rows, weigh) {
	const table = Object.fromEntries(STEPS.map((step) => [step, { runs: 0, red: 0, run: [], fix: [], ms: 0 }]));
	const messages = new Map();
	for (const row of rows) {
		if (row.type !== 'assistant' || !row.message?.usage || row.message.model === '<synthetic>') continue;
		const known = messages.get(row.message.id) ?? { parts: [] };
		messages.set(row.message.id, { message: row.message, parts: [...known.parts, ...content(row)] });
	}
	const calls = new Map();
	const counted = new Set();
	const red = new Set();
	for (const row of rows) {
		if (isOwner(row)) red.clear();
		const id = row.message?.id;
		if (messages.has(id) && !counted.has(id)) {
			counted.add(id);
			const { message, parts } = messages.get(id);
			const uses = parts.filter(({ type }) => type === 'tool_use');
			const steps = uses.map(commandStep);
			uses.forEach((part, index) => steps[index] && calls.set(part.id, { step: steps[index], from: at(row) }));
			// Several red steps: the cost goes to the first one, so nothing is counted twice.
			const fixing = STEPS.find((step) => red.has(step));
			if (steps.length && steps.every(Boolean)) table[steps[0]].run.push(message);
			else if (fixing) table[fixing].fix.push(message);
		}
		for (const part of content(row).filter(({ type }) => type === 'tool_result')) {
			const call = calls.get(part.tool_use_id);
			if (call && part.is_error && REFUSED.test(outputOf(part))) continue;
			if (call) {
				table[call.step].runs += 1;
				table[call.step].ms += at(row) - call.from;
			}
			for (const [step, isRed] of resultsOf(part, call?.step)) {
				if (isRed && !red.has(step)) table[step].red += 1;
				if (isRed) red.add(step);
				else red.delete(step);
			}
		}
	}
	return Object.entries(table)
		.filter(([, { runs, run, fix, red: reds }]) => runs || run.length || fix.length || reds)
		.map(([step, { runs, red: reds, run, fix, ms }]) => ({
			step,
			runs,
			red: reds,
			requests_run: run.length,
			weight_run_m: Number((weigh(run) / 1e6).toFixed(3)),
			requests_fix: fix.length,
			weight_fix_m: Number((weigh(fix) / 1e6).toFixed(3)),
			min_run: Number((ms / 60000).toFixed(1))
		}));
}
