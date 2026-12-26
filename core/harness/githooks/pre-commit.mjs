// git pre-commit, role by git config harness.role. Everywhere: agent without the commit flag → refuse.
// Project: harness leak guard, harness ESLint, fast check on main. Harness: manifest paths,
// law limits, exclude lists, enforcement, knowledge record headers, gitleaks, lint. Template: commit types,
// gitleaks, catalog records and their enforcement, docs (scripts/check-docs.mjs).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkRecord } from '../hooks/knowledge.mjs';
import {
	addedLines,
	COMMIT_TYPES,
	cleanEnv,
	findMarker,
	git,
	inUnit,
	lintArgs,
	lintDir,
	readManifest,
	readUnits,
	refuse,
	refuseAgentCommit,
	role,
	runCheck,
	templateDir,
	toplevel,
	tryGit,
	tryGitClean,
	underRoots,
	unitOf
} from './lib.mjs';

const ESLINT = join('node_modules', 'eslint', 'bin', 'eslint.js');
const top = toplevel();

const staged = (filter = 'ACMR') =>
	git(['diff', '--cached', '--name-only', '-z', '--no-renames', `--diff-filter=${filter}`])
		.split('\0')
		.filter(Boolean);

// cwd is the subproject folder (from the root, '' is the root): ESLint, its config and file paths are relative to it.
function eslint(files, config, cwd = '') {
	if (!existsSync(join(top, cwd, ESLINT))) refuse(`no eslint in ${cwd ? `${cwd}/` : ''}node_modules`, 'install the project dependencies');
	for (let i = 0; i < files.length; i += 100) {
		try {
			execFileSync(process.execPath, [ESLINT, ...config, '--no-warn-ignored', '--quiet', ...files.slice(i, i + 100)], {
				cwd: join(top, cwd),
				env: cleanEnv(),
				stdio: 'inherit'
			});
		} catch {
			refuse('ESLint found errors in the commit', 'fix the errors above');
		}
	}
}

// A utility without which the secret check cannot happen is mandatory.
function gitleaks() {
	try {
		execFileSync('gitleaks', ['git', '--staged', '--pre-commit', '--no-banner', '--redact', '--log-level', 'error', top], {
			stdio: ['ignore', 'inherit', 'inherit']
		});
	} catch (error) {
		if (error.code === 'ENOENT') refuse('gitleaks not found', 'install it (SETUP step 0) or restart the terminal');
		refuse('gitleaks found a secret in the commit', 'remove the secret; tokens only through env');
	}
}

// A record with a header error is silently not injected for the agent: refuse right away. The text comes from the index, as it will go into the commit.
function checkRecords(dir, { stacksDir, projectFiles = null }) {
	const stacks = existsSync(stacksDir) ? readdirSync(stacksDir) : [];
	const errors = git(['ls-files', '-z', '--', dir])
		.split('\0')
		.filter((file) => file.endsWith('.md'))
		.flatMap((file) => checkRecord(stagedText(file) ?? '', { stacks, projectFiles }).map((error) => `${file}: ${error}`));
	if (!errors.length) return;
	for (const error of errors.slice(0, 20)) console.error(`  ${error}`);
	refuse(`knowledge records with errors: ${errors.length}`, 'fix the record headers above');
}

function guardLeaks() {
	const manifest = readManifest();
	const files = staged();
	const own = [...manifest.roots, ...manifest.projectOnly, ...manifest.foreignRoots];
	const leaked = files.filter((file) => underRoots(file, own));
	if (leaked.length) refuse(`harness files got into the project commit: ${leaked.join(', ')}`, 'git restore --staged <file>');

	const named = files.filter((file) => findMarker(file, manifest));
	if (named.length) refuse(`harness trace in a file name: ${named.join(', ')}`, 'rename the file');

	const diff = git(['diff', '--cached', '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--text']);
	const hits = addedLines(diff)
		.map((added) => ({ ...added, marker: findMarker(added.text, manifest) }))
		.filter((added) => added.marker);
	if (!hits.length) return;
	for (const hit of hits.slice(0, 10)) console.error(`  ${hit.file}:${hit.line} — «${hit.marker}»`);
	refuse(`harness traces in added lines: ${hits.length}`, 'remove them; for legitimate code, fix the markers in the manifest');
}

function commitProject() {
	guardLeaks();

	// The harness ESLint runs per Node subproject: its own config in harness/lint[/<folder>], started from the subproject folder.
	const code = staged().filter((file) => /\.(ts|tsx)$/.test(file));
	const units = readUnits(top);
	if (code.length && !units.length) console.error('harness: no harness in this folder, the harness ESLint was not run');
	for (const unit of units.filter((item) => (item.kind ?? 'node') === 'node')) {
		const own = code.filter((file) => unitOf(units, file) === unit).map((file) => inUnit(unit, file));
		if (!own.length) continue;
		if (existsSync(join(top, lintDir(unit), 'eslint.harness.js'))) eslint(own, lintArgs(top, unit), unit.dir);
		else console.error(`harness: no ${lintDir(unit)}/eslint.harness.js, the harness ESLint was not run`);
	}

	// The full suite runs on a push to main; a commit gets the fast check.
	if (tryGit(['symbolic-ref', '--short', '-q', 'HEAD']) === 'main') runCheck(top, { full: false });

	const drafts = join(top, 'harness', 'knowledge', '_drafts');
	const count = existsSync(drafts) ? readdirSync(drafts).filter((name) => name.endsWith('.md')).length : 0;
	if (count) console.error(`harness: ${count} drafts in _drafts`);
}

const stagedText = (file) => tryGit(['show', `:${file}`]);

function checkLimits() {
	for (const [file, limit] of [['AGENTS.md', 100], ['harness/INVARIANTS.md', 80]]) {
		const text = stagedText(file);
		const lines = text ? text.split('\n').length : 0;
		if (lines > limit) refuse(`${file}: ${lines} lines, limit ${limit}`, 'shorten it: the law is short');
	}
}

async function checkLists(manifest) {
	const dir = templateDir();
	const lists = await import(pathToFileURL(join(dir, 'scripts', 'lists.mjs')).href);
	const projectDir = tryGitClean(top, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
	const harnessDir = tryGit(['rev-parse', '--path-format=absolute', '--git-common-dir']);
	for (const [path, expected] of [
		[projectDir, lists.projectExclude(manifest)],
		[harnessDir, lists.harnessWhitelist(manifest)]
	]) {
		const file = join(path, 'info', 'exclude');
		const actual = existsSync(file) ? lists.readBlock(readFileSync(file, 'utf8')) : null;
		if (!actual || actual.join('\n') !== expected.join('\n')) {
			refuse(`${file} differs from the manifest`, 'rerun install.mjs link');
		}
	}
}

// A rule that a verified record refers to must exist. lintRoot is where the repo keeps its ESLint rules.
function checkEnforcement(recordsDir, lintRoot) {
	const list = (dir) => git(['ls-files', '-z', '--', dir]).split('\0').filter(Boolean);
	const lint = list(lintRoot)
		.filter((file) => /\.m?js$/.test(file))
		.map((file) => stagedText(file) ?? '')
		.join('\n');
	const records = list(recordsDir).filter((file) => file.endsWith('.md'));
	for (const file of records) {
		const text = stagedText(file) ?? '';
		const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
		if (!/^status:\s*verified\s*$/m.test(head)) continue;
		const value = /^enforcement:\s*(\S+)/m.exec(head)?.[1] ?? 'none';
		const [kind, name] = value.split(':');
		const exists =
			kind === 'eslint' ? lint.includes(`"${name.replace(/^harness\//, '')}"`) || lint.includes(`'${name.replace(/^harness\//, '')}'`) :
			kind === 'aegis' ? Boolean(git(['ls-files', '--', `.aegis/rules/**/${name}.*`, `.aegis/rules/${name}.*`]).trim()) :
			true;
		if (!exists) refuse(`${file}: rule ${value} does not exist`, 'add the rule or set enforcement: none');
	}
}

async function commitHarness() {
	const manifest = readManifest();
	const outside = staged('ACMRD').filter(
		(file) => !underRoots(file, manifest.roots) || manifest.harnessExclude.some((path) => `/${file}`.startsWith(path))
	);
	const added = outside.filter((file) => stagedText(file) !== null);
	if (added.length) refuse(`foreign files in the harness commit: ${added.join(', ')}`, 'add only through harness/bin/stage.mjs');
	checkLimits();
	await checkLists(manifest);
	checkEnforcement('harness/knowledge', 'harness/lint');
	gitleaks();
	const projectFiles = (tryGitClean(top, ['ls-files']) ?? '').split('\n').filter(Boolean);
	checkRecords('harness/knowledge', { stacksDir: join(templateDir() ?? '', 'stacks'), projectFiles });
	const code = staged().filter((file) => /^harness\/.*\.(mjs|js)$/.test(file) && existsSync(join(top, file)));
	// The harness code goes through the project's lint: its `eslint .` sees harness/. Subprojects in folders under the root
	// harness/ are not linted, and there is nothing to check it with: the root has neither eslint nor a config.
	const units = readUnits(top);
	const nested = units.length > 0 && units.every((unit) => unit.dir);
	if (code.length && nested && !existsSync(join(top, ESLINT))) console.error('harness: subprojects in folders, lint of the harness code is not needed');
	else if (code.length) eslint(code, []);
}

// Commit types are written twice: in the hook (checks) and at the subagent (explains).
function checkCommitTypes() {
	const file = 'core/.claude/agents/commit-writer.md';
	const text = stagedText(file);
	if (text === null) return;
	const rows = text.split('\n').filter((line) => /^\| `[a-z]+`/.test(line));
	const documented = rows.flatMap((line) => [...line.split('|')[1].matchAll(/`([a-z]+)`/g)].map(([, type]) => type));
	if ([...documented].sort().join() !== [...COMMIT_TYPES].sort().join()) {
		refuse(`commit types differ: ${file} — ${documented.join(', ')}; hook — ${COMMIT_TYPES.join(', ')}`, 'bring the table and COMMIT_TYPES in lib.mjs to one list');
	}
}

// Template docs against the code (paths, links, mechanics README, system.md limit) — by the index: what goes into the commit.
// The checking script itself loads from the working folder.
async function checkDocs() {
	const docs = await import(pathToFileURL(join(top, 'scripts', 'check-docs.mjs')).href);
	const errors = docs.checkDocs(top, { source: docs.indexSource(top) });
	if (!errors.length) return;
	for (const error of errors.slice(0, 20)) console.error(`  ${error}`);
	refuse(`docs differ from the code: ${errors.length}`, 'fix the docs or the mechanics README; node scripts/check-docs.mjs');
}

async function commitTemplate() {
	checkCommitTypes();
	gitleaks();
	checkRecords('catalog', { stacksDir: join(top, 'stacks') });
	checkEnforcement('catalog', 'stacks');
	await checkDocs();
}

refuseAgentCommit();
if (!top) refuse('could not determine the repo root');
const kind = role();
if (kind === 'harness') await commitHarness();
else if (kind === 'template') await commitTemplate();
else commitProject();
