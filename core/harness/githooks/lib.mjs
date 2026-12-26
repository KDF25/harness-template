// Shared by the git hooks, check.mjs and the Claude Code hooks.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const FLAG_TTL_MS = 30 * 60 * 1000;
// Commit types are checked by commit-msg; the subagent's table is commit-writer.md (the template commit verifies they match).
export const COMMIT_TYPES = ['feat', 'fix', 'refactor', 'perf', 'style', 'test', 'docs', 'build', 'ci', 'chore', 'revert'];
const LOCAL_ENV = [
	'GIT_ALTERNATE_OBJECT_DIRECTORIES',
	'GIT_CONFIG',
	'GIT_CONFIG_PARAMETERS',
	'GIT_CONFIG_COUNT',
	'GIT_OBJECT_DIRECTORY',
	'GIT_DIR',
	'GIT_WORK_TREE',
	'GIT_IMPLICIT_WORK_TREE',
	'GIT_GRAFT_FILE',
	'GIT_INDEX_FILE',
	'GIT_NO_REPLACE_OBJECTS',
	'GIT_REPLACE_REF_BASE',
	'GIT_PREFIX',
	'GIT_SHALLOW_FILE',
	'GIT_COMMON_DIR',
	'GIT_QUARANTINE_PATH'
];

export const slash = (path) => path.replaceAll('\\', '/');

// Repo subprojects: harness/check.json — { "units": [{ name, dir, stack, …stack commands }] }.
// The old format (commands without units) is a single subproject at the root, stack from git config harness.stack.
// dir is the folder from the root via "/", '' is the root. Paths inside subproject settings are relative to its folder.
export function readUnits(top) {
	const file = join(top, 'harness', 'check.json');
	if (!existsSync(file)) return [];
	const config = JSON.parse(readFileSync(file, 'utf8'));
	if (!Array.isArray(config.units)) {
		return [{ ...config, name: config.name ?? '', dir: '', stack: config.stack ?? tryGitClean(top, ['config', '--get', 'harness.stack']) ?? '' }];
	}
	return config.units.map((unit) => {
		const dir = slash(unit.dir ?? '').replace(/^\.\/?|\/+$/g, '');
		return { ...unit, dir, name: unit.name ?? dir };
	});
}

// The subproject of a file (path from the root): the longest matching folder, the root one if there are no others.
export function unitOf(units, file) {
	return (
		units
			.filter((unit) => !unit.dir || file === unit.dir || file.startsWith(`${unit.dir}/`))
			.sort((a, b) => b.dir.length - a.dir.length)[0] ?? null
	);
}

// Path relative to the subproject folder.
export const inUnit = (unit, file) => (unit.dir ? file.slice(unit.dir.length + 1) : file);

// From the subproject folder to the repo root: '' for the root, '../' for frontend, '../../' for apps/web.
export const upFrom = (unit) => (unit.dir ? `${unit.dir.split('/').map(() => '..').join('/')}/` : '');

// The subproject's linter rules folder from the root: harness/lint or harness/lint/<dir>.
export const lintDir = (unit) => (unit.dir ? `harness/lint/${unit.dir}` : 'harness/lint');

// The harness ESLint: config and the legacy-violations list. A fixed legacy violation is not an error.
// Without the list it is stricter: complain about everything (ESLint crashes with the flag on a missing file).
// Paths are relative to the subproject folder: ESLint runs from it.
export function lintArgs(top, unit = { dir: '' }) {
	const dir = lintDir(unit);
	const up = upFrom(unit);
	const list = `${dir}/suppressions.json`;
	const known = existsSync(join(top, list)) ? ['--suppressions-location', `${up}${list}`, '--pass-on-unpruned-suppressions'] : [];
	return ['-c', `${up}${dir}/eslint.harness.js`, ...known];
}

// For a foreign repo and running tools: git puts its own repo's paths into the hook environment.
export function cleanEnv() {
	const env = { ...process.env };
	for (const key of LOCAL_ENV) delete env[key];
	return env;
}

// The hook's own repo: do not clean the environment (GIT_INDEX_FILE in partial commits points to a temporary index).
export const git = (args, options = {}) =>
	execFileSync('git', args, {
		encoding: 'utf8',
		maxBuffer: 256 * 1024 * 1024,
		stdio: ['ignore', 'pipe', 'pipe'],
		...options
	});
export const tryGit = (args, options) => {
	try {
		return git(args, options).trim();
	} catch {
		return null;
	}
};
export const gitClean = (cwd, args) => git(args, { cwd, env: cleanEnv() });
export const tryGitClean = (cwd, args) => tryGit(args, { cwd, env: cleanEnv() });

export const isAgent = () => Boolean(process.env.CLAUDECODE || process.env.HARNESS_AGENT);
export const role = () => tryGit(['config', '--get', 'harness.role']) || 'project';
export const toplevel = () => tryGit(['rev-parse', '--show-toplevel']);

export const normalize = (path) => slash(path).toLowerCase().replace(/\/+$/, '');
export const stateDir = (path) =>
	join(homedir(), '.harness-state', createHash('sha256').update(normalize(path)).digest('hex').slice(0, 16));

// The root was not determined, so there is no flag: in doubt, refuse.
export function hasFlag(name, path = toplevel()) {
	if (!path) return false;
	const file = join(stateDir(path), name);
	return existsSync(file) && Date.now() - statSync(file).mtimeMs < FLAG_TTL_MS;
}

export function templateDir() {
	const own = tryGit(['config', '--get', 'harness.template']);
	if (own) return own;
	const top = toplevel();
	if (!top) return null;
	return role() === 'template' ? top : tryGitClean(top, ['config', '--get', 'harness.template']);
}

export function readManifest() {
	const dir = templateDir();
	const file = dir && join(dir, 'scripts', 'manifest.json');
	if (!file || !existsSync(file)) refuse('template manifest not found', 'check git config harness.template');
	return JSON.parse(readFileSync(file, 'utf8'));
}

// The reason and what to do are always given: on a silent refusal the agent looks for a bypass.
export function refuse(reason, action) {
	console.error(`harness: ${reason}`);
	if (action) console.error(`  → ${action}`);
	if (isAgent()) console.error('  → Do not bypass. Tell the owner and stop.');
	process.exit(1);
}

export function refuseAgentCommit() {
	if (isAgent() && !hasFlag('commit')) refuse('the agent commits only through /commit', 'ask the owner to type /commit');
}

// Output of git diff -U0: "+" lines are counted by the @@ headers, otherwise an added line "++ x" looks like a file header.
export function addedLines(diff) {
	const result = [];
	let file = null;
	let left = { old: 0, new: 0 };
	let line = 0;
	for (const text of diff.split('\n')) {
		if (left.old > 0 && text.startsWith('-')) {
			left.old -= 1;
		} else if (left.new > 0 && text.startsWith('+')) {
			result.push({ file, line, text: text.slice(1) });
			left.new -= 1;
			line += 1;
		} else if (text.startsWith('+++ ')) {
			file = text.slice(4).replace(/\t$/, '').replace(/^"?b\//, '').replace(/"$/, '');
		} else {
			const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(text);
			if (!hunk) continue;
			left = { old: Number(hunk[1] ?? 1), new: Number(hunk[3] ?? 1) };
			line = Number(hunk[2]);
		}
	}
	return result;
}

export function findMarker(text, manifest) {
	const lower = text.toLowerCase();
	const literal = manifest.markers.find((marker) => lower.includes(marker.toLowerCase()));
	if (literal) return literal;
	const pattern = manifest.patterns.map((source) => new RegExp(source, 'i').exec(text)).find(Boolean);
	return pattern ? pattern[0] : null;
}

export function underRoots(file, roots) {
	return roots
		.map((root) => root.replace(/^\//, ''))
		.some((root) => (root.endsWith('/') ? file.startsWith(root) : file === root));
}

// Files that must never be in the project: the harness's own and other agents' folders.
export const leakedFiles = (files, manifest) => files.filter((file) => underRoots(file, [...manifest.roots, ...manifest.projectOnly, ...manifest.foreignRoots]));
// Added lines of a git diff -U0 with a harness trace in them.
export const markedLines = (diff, manifest) =>
	addedLines(diff)
		.map((added) => ({ ...added, marker: findMarker(added.text, manifest) }))
		.filter((added) => added.marker);

// A commit to main gets the fast check; a push to main gets the full suite (green on the same code is not repeated).
export function runCheck(cwd, { full = true } = {}) {
	const what = full ? 'full suite' : 'fast check';
	const script = join(cwd, 'harness', 'bin', 'check.mjs');
	if (!existsSync(script)) refuse(`no harness/bin/check.mjs, cannot run the ${what}`, 'link the harness (install.mjs link)');
	try {
		execFileSync(process.execPath, [script, ...(full ? ['--full'] : [])], { cwd, env: cleanEnv(), stdio: 'inherit' });
	} catch {
		refuse(full ? 'the full suite failed' : 'the fast check failed', 'fix the errors above; only checked code reaches main');
	}
}

// The full suite's key is the content of project files, not the diff from HEAD: it is the same
// before and after the commit, so a push after a green run does not repeat it.
export function contentHash(top) {
	const files = gitClean(top, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
	const hash = createHash('sha256');
	for (const file of [...new Set(files)].sort()) {
		const path = resolve(top, file);
		if (!existsSync(path) || statSync(path).isDirectory()) continue;
		hash.update(file).update('\0').update(readFileSync(path)).update('\0');
	}
	return hash.digest('hex');
}

// Changed in the working folder and already committed in the branch: at push time the working folder is clean.
export function changedFiles(top) {
	const lists = [
		['diff', '--name-only', '-z', '--diff-filter=ACMR', 'HEAD'],
		['ls-files', '--others', '--exclude-standard', '-z']
	];
	const base = tryGitClean(top, ['merge-base', 'HEAD', 'origin/main']);
	if (base) lists.push(['diff', '--name-only', '-z', '--diff-filter=ACMR', base, 'HEAD']);
	const files = lists.flatMap((args) => gitClean(top, args).split('\0').filter(Boolean));
	return [...new Set(files)].map(slash).filter((file) => existsSync(join(top, file)));
}

// Hash of the current changes: /commit compares it with the last green /check.
export function diffHash(top) {
	const hash = createHash('sha256').update(gitClean(top, ['diff', 'HEAD', '--binary', '--no-ext-diff', '--no-color']));
	const untracked = gitClean(top, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean).sort();
	for (const file of untracked) {
		hash.update(file).update('\0').update(readFileSync(resolve(top, file)));
	}
	return hash.digest('hex');
}
