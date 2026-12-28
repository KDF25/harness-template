#!/usr/bin/env node
// Responsive layout of the changed interface: stretchproof (in the template's tools) measures the DOM at about 60 widths, 320–1920 px.
// The rules are the tool's own; here: which pages, start the project on mocked data, sign in, show only new breaks.
//   node harness/bin/layout.mjs                       pages and dialogs that the changed files reach
//   node harness/bin/layout.mjs --all                 the owner: every target
//   node harness/bin/layout.mjs --baseline            the owner: accept everything there is now
//   node harness/bin/layout.mjs --accept <id> "why"   the owner: this one is intended
// Settings: harness/layout.json (README next to this file). Without it the step does not exist. "Not checked" is red, never green.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedFiles, diffHash, isAgent, refuse, tryGitClean, unitOf } from '../githooks/lib.mjs';
import { isTest, remember, repeated, saveLog, state, toolEnv, top, units } from './lib.mjs';

const MAX_REDS = 3;
// Everything together: with the tests before it a command must stay within the agent's 10 minutes. The owner is not in a hurry.
const BUDGET_MS = (isAgent() ? 6 : 60) * 60_000;
const began = Date.now();
const left = () => Math.max(1000, began + BUDGET_MS - Date.now());
// A page takes 7–19 s: a change that reaches every page does not fit into the budget. The agent checks this many and says so.
const MOST = isAgent() ? 10 : Infinity;
const SHOWN = 10;
// The size of buttons and of small text is a design decision, not a break.
const IGNORED_RULES = ['target-size', 'small-text'];
const COMPONENT = /(?<!\.stories)\.(tsx|jsx)$/;
// CodeGraph does not know who uses these: a change in them concerns every target.
const EVERYWHERE = /\.(css|scss)$|(^|\/)tailwind\.config\.\w+$|(^|\/)app\/(.*\/)?(layout|template)\.(tsx|jsx)$|(^|\/)_app\.(tsx|jsx)$/;
const CSS_MODULE = /\.module\.(css|scss)$/;
// Components that no page shows.
const OFFSTAGE = /(^|\/)(\.storybook|__tests__|__mocks__|tests|e2e)\//;

const [mode = '', ...rest] = process.argv.slice(2);
if (!['', '--all', '--baseline', '--accept'].includes(mode)) refuse(`layout: unknown argument ${mode}`, '--all, --baseline or --accept <id> "why"');
if (mode && isAgent()) refuse(`only the owner runs layout.mjs ${mode}`, 'yours: node harness/bin/verify.mjs <changed files>; if a break is intended, tell the owner its id and why');

const settingsFile = join(top, 'harness', 'layout.json');
if (!existsSync(settingsFile)) {
	console.log('–  layout: no harness/layout.json, not checked');
	process.exit(0);
}
const settingsText = readFileSync(settingsFile, 'utf8');
const { dir = '', url, server, ready = 'main :is(h1, h2)', logins = {}, targets = [], shared = [] } = JSON.parse(settingsText);

// The name ends like the ESLint list on purpose: guard-edit and the shell rules already close such files to the agent.
const knownFile = join(top, 'harness', 'layout.suppressions.json');
const lastFile = join(state, 'layout.json');
const known = existsSync(knownFile) ? JSON.parse(readFileSync(knownFile, 'utf8')) : [];
// The id is the place in the DOM: a block added above changes it. Then the same rule on the same text is the same break.
const sameBreak = (a, b) => a.path === b.path && (a.id === b.id || (a.rule === b.rule && a.text?.length >= 3 && a.text === b.text));
const saveKnown = (added) => writeFileSync(knownFile, `${JSON.stringify([...known.filter((old) => !added.some((item) => old.path === item.path && old.id === item.id)), ...added], null, '\t')}\n`);
const accepted = ({ path, id, rule, text, widths }, why) => ({ path, id, rule, text, widths, why });

if (mode === '--accept') {
	const [id, why] = rest;
	const last = existsSync(lastFile) ? JSON.parse(readFileSync(lastFile, 'utf8')) : [];
	// One id stands for its whole entry: the same break in ten cards is shown once.
	const entries = new Set(last.filter((item) => id && item.id.startsWith(id)).map(({ entry }) => entry));
	const found = last.filter(({ entry }) => entries.has(entry));
	if (!found.length || !why) refuse('layout: --accept <id> "why", the id from the last run', `ids: ${last.map((item) => item.id).join(', ') || 'none'}`);
	saveKnown(found.map((item) => accepted(item, why)));
	console.log(`accepted: ${found.map((item) => `${item.rule} ${item.path}`).join(', ')}`);
	process.exit(0);
}

// ── What to check ─────────────────────────────────────────────────────────────────────────────────────────────────────

const everywhere = (file) => EVERYWHERE.test(file) || shared.some((path) => file === path || file.startsWith(`${path.replace(/\/$/, '')}/`));
// Styles of one component stand for the components next to them that use them.
function shownBy(file) {
	const folder = posix.dirname(file);
	const users = CSS_MODULE.test(file) ? readdirSync(join(top, folder)).filter((name) => COMPONENT.test(name) && readFileSync(join(top, folder, name), 'utf8').includes(basename(file))) : [];
	return users.length ? users.map((name) => posix.join(folder, name)) : [file];
}
const interfaceFiles = changedFiles(top).filter((file) => (COMPONENT.test(file) || everywhere(file)) && !isTest(file) && !OFFSTAGE.test(file));
const changed = [...new Set(interfaceFiles.flatMap(shownBy))];

const codegraph = (args, input = '') =>
	new Promise((done) => {
		// A shell because on Windows the tool is a .cmd file; the file names go through stdin, not into the command.
		const child = spawn(`codegraph ${args}`, { cwd: top, env: toolEnv, shell: true, stdio: ['pipe', 'pipe', 'ignore'] });
		let output = '';
		child.stdout.on('data', (chunk) => (output += chunk));
		child.stdin.on('error', () => {});
		child.stdin.end(input);
		child.on('error', () => done(null));
		child.on('close', (status) => done(status === 0 ? output : null));
	});

// The targets that depend on the files, by CodeGraph; null: there is no tool or no index. `first`: any one is enough.
// One question per target: `affected` does not go further from a changed file that itself matches the filter, so a wide filter
// silently answers "nothing". "?" instead of brackets: in src/app/(shop)/[id]/page.tsx they are pattern syntax.
async function reached(files, list, first = false) {
	const found = [];
	for (let i = 0; i < list.length && !(first && found.length); i += 6) {
		const part = list.slice(i, i + 6);
		const answers = await Promise.all(part.map(({ entry }) => codegraph(`affected --stdin -q -d 12 -f "${entry.replace(/[()[\]@$]/g, '?')}"`, `${files.join('\n')}\n`)));
		if (answers.includes(null)) return null;
		found.push(...part.filter(({ entry }, index) => answers[index].split(/\r?\n/).some((line) => line.trim() === entry)));
	}
	return found;
}

async function select() {
	if (mode) return present;
	if (!changed.every(everywhere) && (await codegraph('sync -q')) === null) noGraph();
	if (changed.some(everywhere)) return present;
	const own = present.filter(({ entry }) => changed.includes(entry));
	const far = (await reached(changed, present.filter((target) => !own.includes(target)))) ?? noGraph();
	return [...own, ...far];
}

// A part of the changes checked is not "checked": every changed file needs a target that shows it.
async function uncovered(chosen) {
	const missed = [];
	const needed = [];
	for (const file of mode ? [] : changed) {
		if (everywhere(file)) continue;
		const own = present.find(({ entry }) => entry === file);
		const [target] = own ? [own] : ((await reached([file], chosen, true)) ?? noGraph());
		if (target) needed.push(target);
		else missed.push(file);
	}
	return { missed, needed: [...new Set(needed)] };
}

// Red for the agent: at most two attempts to fix, then the owner decides. Stop clears the counter, as in the other checks.
// The settings are not in the project's git, so they are added: a new target means there is something to check again.
const code = createHash('sha256').update(diffHash(top)).update(settingsText).digest('hex');
// An attempt is a fix of a break: "not checked" is not counted, it stops only on the same code.
function red(lines, attempt = true) {
	remember('layout', code, 'red');
	if (attempt) remember('layout-reds', 'task', 'red');
	console.log(lines.join('\n'));
	if (attempt && (repeated('layout-reds', 'task')?.runs ?? 0) >= MAX_REDS) console.log('→ Stop: two attempts did not help. Show the owner what is left.');
	process.exit(1);
}
const notChecked = (why, hint) => red([`ERROR  layout: not checked: ${why}`, `→ ${hint}`], false);
const noGraph = () => notChecked('CodeGraph did not answer, so it is not known which pages are affected', 'try codegraph sync; if it fails, tell the owner');

if (!mode && !changed.length) {
	console.log('–  layout: no interface files in the changes');
	process.exit(0);
}
const before = mode ? null : repeated('layout', code);
if (before?.result === 'green') {
	console.log('ok  layout: already green on this code state');
	process.exit(0);
}
if (!mode && (before?.runs >= 2 || (repeated('layout-reds', 'task')?.runs ?? 0) >= MAX_REDS)) {
	console.log('ERROR  layout: still red.\n→ Stop and tell the owner what is left.');
	process.exit(1);
}
// The name goes into a command line.
const odd = targets.find(({ entry }) => !/^[\w./()[\]@$-]+$/.test(entry ?? ''));
if (odd) notChecked(`target ${odd.name}: entry is not a file path`, 'fix harness/layout.json');
// harness/layout.json is one for all branches: a page of another branch is not here. A renamed page is caught as an uncovered file.
const present = targets.filter(({ entry }) => existsSync(join(top, entry)));
const absent = targets.filter((target) => !present.includes(target));
if (absent.length) console.log(`!  layout: no such file here, skipped: ${absent.map(({ name, entry }) => `${name} (${entry})`).join(', ')}`);
if (!existsSync(join(top, dir))) notChecked(`there is no folder ${dir}`, 'fix "dir" in harness/layout.json');
if (existsSync(join(top, dir, 'stretchproof.config.json'))) notChecked('stretchproof.config.json can switch its rules off', 'remove it: the settings are in harness/layout.json');
const affected = await select();
const { missed, needed } = await uncovered(affected);
// Too many: a target for every changed file, then in the order of layout.json.
const chosen = [...new Set([...needed, ...affected])].slice(0, Math.max(MOST, needed.length));
const part = chosen.length < affected.length ? `${chosen.length} of ${affected.length} affected targets checked, the rest is for the owner: layout.mjs --all` : '';
// A file of another subproject may have no page at all: it is named, not red.
const foreign = missed.filter((file) => unitOf(units, file) !== unitOf(units, dir ? `${dir}/x` : 'x'));
if (foreign.length) console.log(`!  layout: another subproject, not shown by any target: ${foreign.join(', ')}`);
const bare = missed.filter((file) => !foreign.includes(file));
if (bare.length || (!chosen.length && !foreign.length))
	notChecked(
		`no target of harness/layout.json shows ${bare.slice(0, 5).join(', ') || 'the changes'}${bare.length > 5 ? ` and ${bare.length - 5} more` : ''}`,
		'add the page or the dialog to "targets" (name, path, entry; for a dialog also open) and run again; a file that every page uses (a provider, a header) goes to "shared"'
	);
if (!chosen.length) process.exit(0);

// ── The project on mocked data ────────────────────────────────────────────────────────────────────────────────────────

const template = tryGitClean(top, ['config', '--get', 'harness.template']);
const modules = join(template ?? '', 'tools', 'node_modules');
if (!existsSync(join(modules, 'stretchproof'))) notChecked('stretchproof is not installed', 'the owner runs npm ci in the tools folder of the template');
const { chromium } = await import(pathToFileURL(join(modules, 'playwright', 'index.mjs')).href);

const cwd = join(top, dir);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const isUp = async () => {
	try {
		return (await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30_000) })).status < 500;
	} catch {
		return false;
	}
};

function start() {
	const log = openSync(join(temp, 'server.log'), 'w');
	// The variables from layout.json win over the project's .env.
	return spawn(process.execPath, [join(import.meta.dirname, 'layout-server.mjs'), ...server.cmd], { cwd, env: { ...toolEnv, ...server.env }, stdio: ['pipe', log, log] });
}
async function stop(child) {
	if (child.exitCode !== null) return;
	child.stdin.end();
	// Not a plain timer: it would hold this process for the whole time after the work is over.
	await once(child, 'exit', { signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

async function signIn(browser, name) {
	const { path, fill, submit, storage = {} } = logins[name];
	const context = await browser.newContext({ baseURL: url, locale: 'en-US' });
	const page = await context.newPage();
	const time = { timeout: left() };
	await page.goto(path, time);
	for (const [selector, value] of Object.entries(fill)) await page.locator(selector).first().fill(value, time);
	await page.locator(submit).first().click();
	const { pathname } = new URL(path, url);
	await page.waitForURL((to) => !to.pathname.endsWith(pathname), time);
	await page.evaluate((items) => Object.entries(items).forEach(([key, value]) => localStorage.setItem(key, value)), storage);
	const file = join(temp, `${name}.json`);
	await context.storageState({ path: file });
	await context.close();
	return file;
}

// ── Measuring ─────────────────────────────────────────────────────────────────────────────────────────────────────────

// Pages with the same login go in one run; an opened dialog is a run of its own.
function groups() {
	const pages = Object.groupBy(chosen.filter(({ open }) => !open?.length), ({ login = '' }) => login);
	return [...Object.values(pages), ...chosen.filter(({ open }) => open?.length).map((target) => [target])];
}

// Only the dialog is measured: the page under it has its own target. No commas: the tool splits the list by them.
const OUTSIDE = ['[role=dialog]', '[role=alertdialog]', 'dialog'].reduce((css, dialog) => `${css}:not(${dialog}):not(${dialog} *):not(:has(${dialog}))`, 'body *');

// The breaks of these targets and why some of them were not measured.
function scan(list, states) {
	const [{ login, open = [] }] = list;
	const args = ['--import', pathToFileURL(join(template, 'tools', 'stretchproof-ready.mjs')).href, join(modules, 'stretchproof', 'dist', 'cli.js'), 'scan', url];
	args.push('--routes', list.map(({ path }) => path).join(','), '--project', cwd, '--format', 'json', '--fail-on', 'none', '--no-save', '--no-screenshots', '--local-only');
	if (login) args.push('--storage-state', states[login]);
	if (open.length) args.push('--ignore', OUTSIDE);
	const env = { ...toolEnv, LAYOUT_READY: ready, LAYOUT_OPEN: JSON.stringify(open) };
	const { stdout, stderr, error } = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 28, timeout: left() });
	const names = list.map(({ name }) => name).join(', ');
	let result;
	try {
		result = JSON.parse(stdout);
	} catch {
		return { breaks: [], errors: [`${names}: ${error?.message ?? stderr.trim().split('\n').at(-1) ?? 'no answer'}`] };
	}
	// An open dialog is meant to cover the screen.
	const ignored = open.length ? [...IGNORED_RULES, 'fixed-coverage'] : IGNORED_RULES;
	const issues = result.issues.filter(({ severity, rule }) => severity !== 'info' && !ignored.includes(rule));
	// The tool says "no problems" about a route it could not open: the error is only here.
	const errors = result.routes.filter((route) => route.error).map(({ route, error: why }) => `${route}: ${why.split('\n')[0]}`);
	if (result.routes.length < list.length) errors.push(`${names}: a page is missing in the result`);
	// The tool could not set these widths; where it found a break anyway, the break itself is the reason.
	for (const { route, unreliableWidths = [] } of result.routes) {
		const blind = unreliableWidths.filter((width) => !issues.some((issue) => issue.route === route && issue.widths.includes(width)));
		if (blind.length) errors.push(`${route}: ${blind.length} widths could not be measured (${blind.slice(0, 3).join(', ')} px)`);
	}
	return { breaks: issues.map((issue) => ({ ...issue, id: issue.fingerprint, path: issue.route, target: list.find(({ path }) => path === issue.route)?.name ?? list[0].name })), errors };
}

// Where the tool thinks the element comes from: the React component and the most likely file.
function placeOf({ source }) {
	const list = [source ?? []].flat();
	const file = list.find((item) => item.file);
	const component = list.find((item) => item.component)?.component.split(' < ').slice(0, 2).join(' in ');
	return { file: file ? `${file.file}:${file.line}` : '', component: component ?? '' };
}

// The same break in ten cards is one entry.
const entryOf = (item) => [item.target, item.rule, placeOf(item).file || item.groupKey].join(' ');
function describe(breaks) {
	const same = Object.values(Object.groupBy(breaks, entryOf));
	const lines = same.slice(0, SHOWN).flatMap((list) => {
		const [{ target, path, rule, message, hints, id }] = list;
		const { file, component } = placeOf(list[0]);
		const widths = list.flatMap((item) => item.widths);
		return [
			`   ${target} (${path}), ${Math.min(...widths)}–${Math.max(...widths)} px: ${rule}${list.length > 1 ? ` ×${list.length}` : ''}, ${message}`,
			`      ${[component, file, hints?.[0], `id ${id}`].filter(Boolean).join('; ')}`
		];
	});
	return same.length > SHOWN ? [...lines, `   … and ${same.length - SHOWN} more`] : lines;
}

if (await isUp()) notChecked(`${url} is already taken`, 'tell the owner: this port must be free, the check starts the project itself');
const temp = mkdtempSync(join(tmpdir(), 'layout-'));
const child = start();
let found = [];
const problems = [];
const alive = () => {
	if (child.exitCode !== null) throw new Error('the project did not start or stopped');
};
try {
	for (; !(await isUp()); await pause(500)) {
		alive();
		if (Date.now() - began > BUDGET_MS / 2) throw new Error('the project did not start');
	}
	const browser = await chromium.launch();
	const states = {};
	try {
		for (const name of new Set(chosen.map(({ login }) => login).filter(Boolean))) states[name] = await signIn(browser, name);
	} finally {
		await browser.close();
	}
	// One by one: Next compiles a page on its first request and may break its own cache when several come at once.
	for (const { path } of chosen) await fetch(url + path, { redirect: 'manual', signal: AbortSignal.timeout(left()) });
	// Somebody else may have taken the port at the same moment: then our server is gone and theirs answers.
	alive();
	const scanned = groups().map((list) => scan(list, states));
	await pause(100);
	alive();
	found = scanned.flatMap(({ breaks }) => breaks);
	problems.push(...scanned.flatMap(({ errors }) => errors));
} catch (error) {
	problems.push(error.message.split('\n')[0]);
} finally {
	await stop(child);
	const log = join(temp, 'server.log');
	if (problems.length) problems.push(`the server log: ${saveLog('layout-server', existsSync(log) ? readFileSync(log, 'utf8') : '')}`);
	rmSync(temp, { recursive: true, force: true, maxRetries: 5 });
}

// ── Result ────────────────────────────────────────────────────────────────────────────────────────────────────────────

const records = found.map((item) => ({ path: item.path, id: item.id, rule: item.rule, text: item.text?.slice(0, 80), widths: [Math.min(...item.widths), Math.max(...item.widths)], entry: entryOf(item) }));
writeFileSync(lastFile, JSON.stringify(records));
const seconds = Math.round((Date.now() - began) / 1000);
const names = chosen.map(({ name }) => name).join(', ');
// A known break that has spread to clearly other widths is new again.
const SPREAD_PX = 50;
const within = (old, [from, to]) => !old.widths || (from >= old.widths[0] - SPREAD_PX && to <= old.widths[1] + SPREAD_PX);
const isKnown = (item) => known.some((old) => sameBreak(old, item) && within(old, item.widths));
const lines = problems.length ? [`ERROR  layout: not checked: ${problems.join('; ')}`, '→ fix it if the change caused it; otherwise tell the owner, do not write "task complete"'] : [];
if (mode === '--baseline') {
	const added = records.filter((item) => !isKnown(item));
	if (!problems.length) saveKnown(added.map((item) => accepted(item, 'baseline')));
	console.log(problems.length ? lines.join('\n') : `ok  layout (${seconds} s): ${added.length} breaks accepted as they are: ${names}`);
	process.exit(problems.length ? 1 : 0);
}
const fresh = found.filter((_, index) => !isKnown(records[index]));
const old = found.length - fresh.length;
if (fresh.length) lines.push(`ERROR  layout (${seconds} s): ${fresh.length} new${old ? `, ${old} known` : ''}`, ...describe(fresh), `full output: ${saveLog('layout', JSON.stringify(fresh, null, '\t'))}`);
if (part) lines.push(`!  layout: ${part}`);
if (fresh.length || problems.length) red(lines, fresh.length > 0);
remember('layout', code, 'green');
remember('layout-reds', 'green', 'green');
if (part) console.log(lines.at(-1));
console.log(`ok  layout (${seconds} s): ${names}${old ? `; ${old} known` : ''}`);
