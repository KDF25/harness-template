#!/usr/bin/env node
// Installing the harness into a project. SETUP steps 2–3.
//   prepare: copies core + stack into $H (does not touch existing files) and stages them. The owner commits.
//   link: exclude → whitelist → git config → files into $P (from the $H index) → junction. Does not commit and does not delete.
//   update: the template's shared files → an already linked project. Does not touch project files, only shows differences.
//             --prune: delete shared files that no longer exist in the template (only the template's folders, see PRUNABLE).
// node install.mjs prepare|link|update --project <P> --harness <H> --stack <name> [--dry-run] [--prune]
//   one subproject at the root: --stack <name>; several in folders: --unit <folder>=<stack> for each (one agent, one harness).
import { execFileSync } from 'node:child_process';
import {
	appendFileSync,
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withForbidden } from './forbidden.mjs';
import { BEGIN, END, harnessAttributes, harnessWhitelist, projectExclude, STACK_FILES } from './lists.mjs';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = JSON.parse(readFileSync(join(TEMPLATE, 'scripts/manifest.json'), 'utf8'));

// Shared files: the template owns them, update overwrites them. Everything else is the project's.
const SHARED = ['harness/githooks/', 'harness/hooks/', 'harness/bin/', '.agents/skills/', '.claude/agents/', '.claude/settings.json'];
const isShared = (file) => SHARED.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root));
// Whole template folders: update --prune deletes extras in them. Skills and agents may include project ones: those are only shown.
const PRUNABLE = ['harness/githooks/', 'harness/hooks/', 'harness/bin/'];

// The owner's push without the full suite: the leak check and the harness backup stay (githooks/pre-push.mjs).
const FAST_PUSH = ['alias.pushf', '-c harness.fast=true push'];

class InstallError extends Error {}
const fail = (message) => {
	throw new InstallError(message);
};
const slash = (path) => path.replaceAll('\\', '/');

// Git variables from a hook environment or a foreign call would send the command to another repo.
const cleanEnv = () => {
	const env = { ...process.env };
	for (const key of Object.keys(env)) {
		if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|OBJECT_DIRECTORY)$/i.test(key)) delete env[key];
	}
	return env;
};
const git = (args, cwd) =>
	execFileSync('git', args, { cwd, env: cleanEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const tryGit = (args, cwd) => {
	try {
		return git(args, cwd).trim();
	} catch {
		return null;
	}
};

function parseArgs(argv) {
	const [command, ...rest] = argv;
	const options = { command, dryRun: false, prune: false, unit: [] };
	for (let i = 0; i < rest.length; i += 1) {
		const name = rest[i];
		if (name === '--dry-run') {
			options.dryRun = true;
			continue;
		}
		if (name === '--prune') {
			options.prune = true;
			continue;
		}
		if (!['--project', '--harness', '--stack', '--unit'].includes(name)) fail(`unknown parameter: ${name}`);
		i += 1;
		if (!rest[i]) fail(`${name} has no value`);
		if (name === '--unit') options.unit.push(rest[i]);
		else options[name.slice(2)] = rest[i];
	}
	if (!['prepare', 'link', 'update'].includes(command)) fail('the first command: prepare, link or update');
	if (options.prune && command !== 'update') fail('--prune is only for update');
	for (const key of ['project', 'harness']) if (!options[key]) fail(`--${key} is required`);
	if (Boolean(options.stack) === Boolean(options.unit.length)) fail('either --stack <stack> (subproject at the root) or --unit <folder>=<stack> for each subproject is required');
	options.units = options.stack ? [{ dir: '', stack: options.stack }] : options.unit.map(parseUnit);
	const dirs = options.units.map((unit) => unit.dir);
	if (new Set(dirs).size !== dirs.length) fail('two --unit with the same folder');
	options.project = resolve(options.project);
	options.harness = resolve(options.harness);
	return options;
}

// --unit frontend=frontend-next-fsd: a folder from the project root (with "/", no ./) and a stack.
function parseUnit(value) {
	const match = /^([^=]+)=([\w-]+)$/.exec(value);
	if (!match) fail(`--unit ${value}: needs <folder>=<stack>`);
	const dir = slash(match[1]).replace(/^\.\/|\/+$/g, '');
	if (!dir || dir === '.' || dir.split('/').includes('..') || dir.startsWith('harness')) fail(`--unit ${value}: the subproject folder must be inside the project, not the root and not harness`);
	return { dir, stack: match[2] };
}

const nested = (units) => units.some((unit) => unit.dir);
// Where a stack file goes: for a subproject in a folder, linter rules go to harness/lint/<folder>; check.json is assembled from all of them.
const stackTarget = (unit, to) => (!unit.dir ? to : to === 'harness/check.json' ? null : to.replace('harness/lint/', `harness/lint/${unit.dir}/`));
// The harness ESLint config imports the project config from the root; for a subproject in a folder, from its folder.
function stackContent(unit, from, source) {
	const text = readFileSync(source, 'utf8');
	if (from !== 'eslint.rules.mjs' || !unit.dir) return text;
	const up = '../'.repeat(2 + unit.dir.split('/').length);
	return text.replace(/(["'])\.\.\/\.\.\/(eslint\.config\.[cm]?js)\1/, (all, quote, name) => `${quote}${up}${unit.dir}/${name}${quote}`);
}
// harness/check.json of subprojects: { units: [{ name, dir, stack, …the stack's check.json }] }, paths inside are relative to the subproject folder.
function unitsCheck(units) {
	const list = units.map(({ dir, stack }) => ({ name: dir, dir, stack, ...JSON.parse(readFileSync(join(TEMPLATE, 'stacks', stack, 'check.json'), 'utf8')) }));
	return `${JSON.stringify({ units: list }, null, '\t')}\n`;
}

function checkRepos({ project, harness, units }) {
	for (const [name, path] of [['project', project], ['harness', harness]]) {
		if (!existsSync(join(path, '.git'))) fail(`${name}: ${path} is not a git repo root`);
	}
	if (!lstatSync(join(project, '.git')).isDirectory()) fail('the project is a linked worktree; install into the main folder');
	if (realpathSync(project) === realpathSync(harness)) fail('project and harness are the same folder');
	for (const { dir, stack } of units) {
		if (!existsSync(join(TEMPLATE, 'stacks', stack, 'AGENTS.stack.md'))) fail(`stack ${stack} is not filled in (no AGENTS.stack.md)`);
		if (dir && !existsSync(join(project, dir))) fail(`no subproject folder ${dir} in ${slash(project)}`);
	}
}

function walk(dir, base = dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		return entry.isDirectory() ? walk(path, base) : [relative(base, path)];
	});
}

// The "Mechanically forbidden" table is the only thing update changes in a project file.
async function refreshForbidden(path, dryRun) {
	if (!existsSync(path)) return false;
	const text = readFileSync(path, 'utf8');
	const next = await withForbidden(text, TEMPLATE);
	if (next === text) return false;
	if (!dryRun) writeFileSync(path, next);
	return true;
}

async function prepare(options) {
	const { harness, units, dryRun } = options;
	if (tryGit(['config', '--get', 'core.worktree'], harness)) {
		fail('the harness is already linked (core.worktree is set): use update for template edits');
	}
	const core = join(TEMPLATE, 'core');
	const created = [];
	const kept = [];
	for (const file of walk(core)) {
		const target = join(harness, file);
		if (existsSync(target)) {
			kept.push(file);
			continue;
		}
		created.push(file);
		if (dryRun) continue;
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(join(core, file), target);
	}
	const put = (to, text) => {
		const target = join(harness, to);
		if (existsSync(target)) {
			kept.push(to);
			return;
		}
		created.push(to);
		if (dryRun) return;
		mkdirSync(dirname(target), { recursive: true });
		writeFileSync(target, text);
	};
	for (const unit of units) {
		for (const [from, to] of STACK_FILES) {
			const source = join(TEMPLATE, 'stacks', unit.stack, from);
			const target = stackTarget(unit, to);
			if (existsSync(source) && target) put(target, stackContent(unit, from, source));
		}
	}
	if (nested(units)) put('harness/check.json', unitsCheck(units));
	// Part of the stack is appended only to a freshly created file: a rerun does not double it.
	// Subprojects in folders get one section each: "Subproject `frontend/`, stack …", the stack's headings one level lower.
	for (const [from, to] of [['AGENTS.stack.md', 'AGENTS.md'], ['INVARIANTS.stack.md', 'harness/INVARIANTS.md']]) {
		if (!created.map(slash).includes(to)) continue;
		for (const { dir, stack } of units) {
			const source = join(TEMPLATE, 'stacks', stack, from);
			if (!existsSync(source)) continue;
			const text = readFileSync(source, 'utf8');
			const part = dir ? `## Subproject \`${dir}/\`, stack ${stack}\n\n${text.replace(/^## /gm, '### ')}` : text;
			if (!dryRun) appendFileSync(join(harness, to), `\n${part}`);
		}
	}
	console.log(`created: ${created.length}, kept as is: ${kept.length}`);
	for (const file of kept.filter((name) => !name.endsWith('.gitkeep'))) console.log(`  kept ${slash(file)}`);
	if (dryRun) return;
	await refreshForbidden(join(harness, 'harness/INVARIANTS.md'), dryRun);
	git(['add', '-A'], harness);
	console.log(`Files are staged in ${slash(harness)}. Next: link; the commit ("feat: harness init") is up to the owner.`);
}

function managedBlock(path, lines, dryRun) {
	const current = existsSync(path) ? readFileSync(path, 'utf8').replaceAll('\r\n', '\n') : '';
	const start = current.indexOf(BEGIN);
	const end = current.indexOf(END);
	if ((start === -1) !== (end === -1) || end < start) fail(`${path}: block ${BEGIN} is damaged`);
	const block = [BEGIN, ...lines, END].join('\n');
	const rest =
		start === -1 ? current.trimEnd() : (current.slice(0, start) + current.slice(end + END.length)).trimEnd();
	if (dryRun) return;
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${rest ? `${rest}\n` : ''}${block}\n`);
}

// Lists from the manifest: link writes them at install, update after the manifest is edited.
function writeLists({ project, harness, dryRun }) {
	const gitDir = (repo) => resolve(repo, git(['rev-parse', '--git-common-dir'], repo).trim());
	managedBlock(join(gitDir(project), 'info', 'exclude'), projectExclude(MANIFEST), dryRun);
	managedBlock(join(gitDir(harness), 'info', 'exclude'), harnessWhitelist(MANIFEST), dryRun);
	managedBlock(join(gitDir(harness), 'info', 'attributes'), harnessAttributes(), dryRun);
}

function checkLink({ project, harness }) {
	if (!git(['ls-files'], harness).trim()) fail('the harness has no files: run prepare first');
	const worktree = tryGit(['config', '--get', 'core.worktree'], harness);
	if (worktree && resolve(worktree) !== project) fail(`the harness is linked to another folder: ${worktree}`);
	const hooksPath = tryGit(['config', '--get', 'core.hooksPath'], project);
	if (hooksPath && resolve(project, hooksPath) !== join(project, 'harness', 'githooks')) {
		fail(`the project has its own core.hooksPath: ${hooksPath}`);
	}
	const tracked = tryGit(['ls-files', '--', ...MANIFEST.roots.map((root) => root.replace(/^\//, ''))], project);
	if (tracked) fail(`the project tracks harness files, they cannot be hidden:\n${tracked}`);

	const files = git(['ls-files', '-z'], harness).split('\0').filter(Boolean);
	const roots = MANIFEST.roots.map((root) => root.slice(1));
	const outside = files.filter((file) => !roots.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root)));
	if (outside.length) fail(`harness index has files outside the manifest:\n${outside.join('\n')}`);

	// checkout -f overwrites files: do not lose edits that are not in the index.
	// --no-filters is not allowed: git normalizes line endings, so the hash is compared with filters.
	const changed = files.filter((file) => {
		const path = join(project, file);
		if (!existsSync(path)) return false;
		const actual = tryGit(['hash-object', `--path=${file}`, '--', path], harness);
		return actual !== tryGit(['rev-parse', `:${file}`], harness);
	});
	if (changed.length) fail(`the project already has different versions of these files:\n${changed.join('\n')}`);
}

// prepare stages files and link lays them out from the index: sandbox edits after prepare
// would otherwise be lost (P-098). While the harness is not linked to a project, its folder is the sandbox itself.
function stageSandbox({ harness, dryRun }) {
	if (tryGit(['config', '--get', 'core.worktree'], harness)) return;
	const pending = git(['status', '--porcelain', '--untracked-files=all'], harness)
		.split('\n')
		.filter((line) => line && line[1] !== ' ');
	if (!pending.length) return;
	console.log(`sandbox edits outside the index, picking them up (${pending.length}):`);
	for (const line of pending) console.log(`  ${line.slice(3)}`);
	if (!dryRun) git(['add', '-A'], harness);
}

function link(options) {
	const { project, harness, units, dryRun } = options;
	stageSandbox(options);
	checkLink(options);
	const before = git(['status', '--porcelain'], project);

	// exclude, before the files appear in the project.
	writeLists(options);

	const hooks = slash(join(project, 'harness', 'githooks'));
	const config = [
		[harness, 'core.worktree', slash(project)],
		[harness, 'core.hooksPath', hooks],
		[harness, 'harness.role', 'harness'],
		[harness, 'status.showUntrackedFiles', 'no'],
		[project, 'core.hooksPath', hooks],
		[project, 'harness.dir', slash(harness)],
		[project, 'harness.template', slash(TEMPLATE)],
		[project, ...FAST_PUSH],
		// One subproject at the root: harness.stack; in folders: harness.units (stacks and knowledge come from harness/check.json).
		nested(units) ? [project, 'harness.units', units.map(({ dir, stack }) => `${dir}=${stack}`).join(',')] : [project, 'harness.stack', units[0].stack]
	];
	for (const [repo, key, value] of config) {
		console.log(`${slash(repo)}: ${key} = ${value}`);
		if (!dryRun) git(['config', '--local', key, value], repo);
	}
	if (dryRun) return;

	git([`--git-dir=${join(harness, '.git')}`, 'checkout', '-f', '--', '.'], project);

	const skills = join(project, '.agents', 'skills');
	const junction = join(project, '.claude', 'skills');
	mkdirSync(skills, { recursive: true });
	mkdirSync(dirname(junction), { recursive: true });
	if (!existsSync(junction)) symlinkSync(skills, junction, 'junction');
	else if (realpathSync(junction) !== realpathSync(skills)) fail(`${junction} is not a junction to .agents/skills`);

	const after = git(['status', '--porcelain'], project);
	if (after !== before) fail(`the project git sees changes:\n${after}`);
	// The second column is the difference of the working folder from the index; staged before the first commit is normal.
	const own = git([`--git-dir=${join(harness, '.git')}`, 'status', '--porcelain'], project)
		.split('\n')
		.filter((line) => line && line[1] !== ' ');
	if (own.length) fail(`the harness git sees differences:\n${own.join('\n')}`);
	console.log('done: the project git does not see the harness, the harness files are in place');
	console.log(`The sandbox files in ${slash(harness)} (everything except .git) can be deleted.`);
}

async function update(options) {
	const { project, harness, units, dryRun, prune } = options;
	const worktree = tryGit(['config', '--get', 'core.worktree'], harness);
	if (!worktree || resolve(worktree) !== project) fail('the project is not linked: run link first');
	writeLists(options);
	if (!dryRun) git(['config', '--local', ...FAST_PUSH], project);
	const same = (a, b) => readFileSync(a, 'utf8').replaceAll('\r\n', '\n') === readFileSync(b, 'utf8').replaceAll('\r\n', '\n');

	const core = join(TEMPLATE, 'core');
	const shared = walk(core).map(slash).filter((file) => isShared(file) && !file.endsWith('.gitkeep'));
	const stale = shared.filter((file) => !existsSync(join(project, file)) || !same(join(core, file), join(project, file)));
	const backup = join(homedir(), '.harness-state', 'backup', new Date().toISOString().replace(/[:.]/g, '-'));
	for (const file of stale) {
		const target = join(project, file);
		console.log(`${existsSync(target) ? 'updated' : 'new    '}  ${file}`);
		if (dryRun) continue;
		if (existsSync(target)) {
			mkdirSync(dirname(join(backup, file)), { recursive: true });
			copyFileSync(target, join(backup, file));
		}
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(join(core, file), target);
	}

	if (await refreshForbidden(join(project, 'harness/INVARIANTS.md'), dryRun)) console.log('the "Mechanically forbidden" table was updated');

	// Shared files remain in the project that no longer exist in the template. Delete only with --prune and only in PRUNABLE.
	const known = new Set(shared);
	const extra = SHARED.flatMap((root) => {
		const path = join(project, root);
		return existsSync(path) && root.endsWith('/') ? walk(path).map((file) => root + slash(file)) : [];
	}).filter((file) => !known.has(file) && !file.endsWith('.gitkeep'));
	let pruned = 0;
	const harnessGit = (args) => git([`--git-dir=${join(harness, '.git')}`, ...args], project);
	for (const file of extra) {
		const prunable = PRUNABLE.some((root) => file.startsWith(root));
		if (!prune || !prunable) {
			console.log(`not in the template: ${file}${prune ? ' (project file, not deleting)' : ''}`);
			continue;
		}
		console.log(`deleted  ${file}`);
		pruned += 1;
		if (dryRun) continue;
		mkdirSync(dirname(join(backup, file)), { recursive: true });
		copyFileSync(join(project, file), join(backup, file));
		// A tracked one: git rm -f (a copy is already in the backup; the deletion goes straight into the harness index), otherwise just the file
		if (harnessGit(['ls-files', '--', file]).trim()) harnessGit(['rm', '-q', '-f', '--', file]);
		else rmSync(join(project, file));
	}
	if (extra.some((file) => PRUNABLE.some((root) => file.startsWith(root))) && !prune) {
		console.log('extra shared files are deleted by update --prune');
	}

	const sameText = (text, path) => text.replaceAll('\r\n', '\n') === readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
	for (const unit of units) {
		for (const [from, to] of STACK_FILES) {
			const source = join(TEMPLATE, 'stacks', unit.stack, from);
			const place = stackTarget(unit, to);
			if (!place || !existsSync(source)) continue;
			const target = join(project, place);
			if (existsSync(target) && !sameText(stackContent(unit, from, source), target)) console.log(`project file differs from the stack: ${place}`);
			if (!existsSync(target)) console.log(`new project file in the stack: ${place}`);
		}
	}
	console.log(`shared files: ${shared.length}, to update: ${stale.length}${dryRun ? ' (dry run)' : ''}`);
	if ((stale.length || pruned) && !dryRun) console.log(`earlier versions: ${slash(backup)}. Look at the diff, then stage.mjs and commit.`);
}

try {
	const options = parseArgs(process.argv.slice(2));
	checkRepos(options);
	if (options.command === 'prepare') await prepare(options);
	else if (options.command === 'link') link(options);
	else await update(options);
} catch (error) {
	if (!(error instanceof InstallError)) throw error;
	console.error(`install: ${error.message}`);
	process.exitCode = 1;
}
