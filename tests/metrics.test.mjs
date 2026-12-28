// Session metrics: the owner's pauses, the fullest copy of a transcript, the table next to the run description (P-152).
// In its own temporary folders and home. node tests/metrics.test.mjs
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = join(resolve(fileURLToPath(import.meta.url), '..', '..'), 'scripts');
const base = mkdtempSync(join(tmpdir(), 'harness-metrics-'));
const template = join(base, 'template');
const home = join(base, 'home');
const copied = join(base, 'transcripts', 'project');
const live = join(home, '.claude', 'projects', 'project');
const outside = join(base, 'metrics');
const inside = join(template, 'docs', 'history');
for (const dir of [join(template, 'scripts'), copied, live, join(outside, 'runs'), join(inside, 'runs')]) mkdirSync(dir, { recursive: true });
const script = join(template, 'scripts', 'metrics.mjs');
for (const name of ['metrics.mjs', 'transcripts.mjs']) copyFileSync(join(scripts, name), join(template, 'scripts', name));

const time = (clock) => `2026-01-01T${clock}:00Z`;
let replies = 0;
const agent = (clock, ...content) => ({ type: 'assistant', timestamp: time(clock), message: { id: `m${(replies += 1)}`, model: 'test', usage: { input_tokens: 1, output_tokens: 1 }, content } });
const says = (clock) => agent(clock, { type: 'text', text: 'text' });
const thinks = (clock) => agent(clock, { type: 'thinking', thinking: '' });
const calls = (clock) => agent(clock, { type: 'tool_use', id: clock, name: 'Read', input: {} });
const gets = (clock, id) => ({ type: 'user', timestamp: time(clock), message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
const owner = (clock) => ({ type: 'user', timestamp: time(clock), message: { content: 'text' } });
const meta = (clock) => ({ ...owner(clock), isMeta: true });
const save = (dir, id, rows) => writeFileSync(join(dir, `${id}.jsonl`), rows.map((row) => JSON.stringify(row)).join('\n'));

const describe = (dir, id, to) => {
	const file = join(dir, `${id}.json`);
	writeFileSync(file, JSON.stringify({ id, phases: [{ name: 'code', session: id, from: time('10:00'), to: time(to) }] }));
	return file;
};
const run = (...files) => spawnSync(process.execPath, [script, ...files], { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home } });
const table = (dir) => {
	const [head, ...lines] = readFileSync(join(dir, 'metrics.csv'), 'utf8').trim().split('\n').map((line) => line.split(','));
	return lines.map((line) => Object.fromEntries(head.map((name, index) => [name, line[index]])));
};

let count = 0;
let bad = 0;
const check = (name, actual, expected) => {
	count += 1;
	if (actual === expected) return;
	bad += 1;
	console.log(`MISMATCH: ${name}: ${actual}, expected ${expected}`);
};

try {
	// Ten minutes of work: 10:00–10:10.
	const work = [owner('10:00'), calls('10:05'), gets('10:06', '10:05'), says('10:10')];
	const pauses = [
		['the owner writes later', [...work, owner('13:10')], '13:10', '10'],
		['the session ends with a reply, the commit comes later', work, '13:10', '10'],
		['the window ends before the reply', work, '10:08', '8'],
		['a service entry before the owner', [...work, meta('13:09'), owner('13:10')], '13:10', '10'],
		['two service entries before the owner', [...work, meta('11:00'), meta('13:09'), owner('13:10')], '13:10', '10'],
		['a service entry at the very end', [...work, meta('10:11')], '13:10', '10'],
		['a service entry wakes the agent: a tool', [...work, meta('10:40'), calls('10:41'), gets('10:42', '10:41'), says('10:50')], '13:10', '50'],
		['a service entry wakes the agent: thinking', [...work, meta('10:40'), thinks('10:41'), says('10:50')], '13:10', '50'],
		['the last call has no reply', [owner('10:00'), calls('10:05')], '10:30', '30']
	];
	for (const [index, [name, rows, to, expected]] of pauses.entries()) {
		save(live, `pause-${index}`, rows);
		const result = run(describe(join(outside, 'runs'), `pause-${index}`, to));
		check(`${name}: exit`, result.status, 0);
		check(name, table(outside).find((row) => row.run === `pause-${index}`)?.min_active, expected);
	}

	const bash = (clock, command, output) => [
		agent(clock, { type: 'tool_use', id: clock, name: 'Bash', input: { command } }),
		{ ...gets('10:05', clock), message: { content: [{ type: 'tool_result', tool_use_id: clock, content: output }] } }
	];
	for (const [id, output, expected] of [['checks-old', 'ok  тесты (26 с)', '5'], ['checks-new', 'ok  tests (26 s)', '5'], ['checks-none', 'usage', '0']]) {
		save(live, id, [owner('09:59'), ...bash('10:00', 'node harness/bin/test.mjs', output)]);
		run(describe(join(outside, 'runs'), id, '10:10'));
		check(`${id}: minutes of checks`, table(outside).find((row) => row.run === id)?.min_checks, expected);
	}

	const longer = [...work, owner('10:20'), says('10:30')];
	for (const [id, short, full] of [['copy-old', copied, live], ['live-old', live, copied]]) {
		save(short, id, work);
		save(full, id, longer);
		run(describe(join(outside, 'runs'), id, '10:30'));
		check(`${id}: the fullest transcript`, table(outside).find((row) => row.run === id)?.requests, '3');
	}

	check('a description outside leaves the template alone', existsSync(join(inside, 'metrics.csv')), false);
	const rows = table(outside).length;
	run(join(outside, 'runs', 'pause-0.json'), describe(join(inside, 'runs'), 'pause-1', '13:10'));
	check('a repeat adds no row', table(outside).length, rows);
	check('a description in the template goes to its table', table(inside).map((row) => row.run).join(), 'pause-1');

	const stray = run(describe(base, 'pause-0', '13:10'));
	check('a description outside a runs folder is refused', stray.status, 1);
	check('the refusal names the folder', /runs folder/.test(stray.stderr), true);
	check('no arguments', run().status, 1);
	check('an unknown session', /no transcript missing/.test(run(describe(join(outside, 'runs'), 'missing', '10:30')).stderr), true);
} finally {
	rmSync(base, { recursive: true, force: true });
}

console.log(`cases: ${count}, mismatches: ${bad}`);
process.exit(bad ? 1 : 0);
