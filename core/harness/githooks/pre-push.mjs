// git pre-push: agent → always refuse (the owner pushes). Project: harness traces in the pushed commits → refuse; a push to
// main → the full suite, skipped by the owner's fast push (git pushf); then the harness goes to origin main (backup, failure
// does not block). Harness and template: nothing more: no recursion and no repeated suite.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findMarker, git, gitClean, isAgent, leakedFiles, markedLines, readManifest, refuse, role, runCheck, toplevel, tryGit, tryGitClean } from './lib.mjs';

if (isAgent()) refuse('the agent does not push', 'the owner pushes from their own terminal');

const isZero = (sha) => /^0+$/.test(sha);

// The output of git log --format=%x01%H…, one entry per commit. Diff lines start with + - @ or a letter, never with \x01.
const perCommit = (args, range) =>
	git(['-c', 'core.quotePath=false', 'log', ...args, ...range])
		.split(/^\x01(?=[0-9a-f]{40,64}$)/m)
		.slice(1)
		.map((entry) => ({ sha: entry.slice(0, entry.indexOf('\n')), text: entry.slice(entry.indexOf('\n') + 1) }));

// The same traces as in pre-commit and commit-msg, for commits that got past them (--no-verify, no harness in the folder).
// Only commits no remote has yet: the published history cannot be fixed by a refusal.
function guardPushed(refs) {
	const tips = refs.map(([, local]) => local).filter((sha) => !isZero(sha));
	if (!tips.length) return;
	const manifest = readManifest();
	const range = [...tips, '--not', '--remotes', '--'];
	const at = ({ sha }) => sha.slice(0, 8);
	const found = [
		...perCommit(['--format=%x01%H', '--name-only', '--no-renames', '--diff-filter=ACMR'], range).flatMap((commit) => {
			const files = commit.text.split('\n').filter(Boolean);
			const bad = new Set([...leakedFiles(files, manifest), ...files.filter((file) => findMarker(file, manifest))]);
			return [...bad].map((file) => `${at(commit)} file ${file}`);
		}),
		...perCommit(['--format=%x01%H', '-p', '-U0', '--no-color', '--no-ext-diff', '--no-renames', '--text'], range).flatMap((commit) =>
			markedLines(commit.text, manifest).map((hit) => `${at(commit)} ${hit.file}:${hit.line} — «${hit.marker}»`)
		),
		...perCommit(['--format=%x01%H%n%B'], range).flatMap((commit) => {
			const marker = findMarker(commit.text, manifest);
			return marker ? [`${at(commit)} message — «${marker}»`] : [];
		})
	];
	if (!found.length) return;
	for (const line of found.slice(0, 10)) console.error(`  ${line}`);
	refuse(`harness traces in the commits being pushed: ${found.length}`, 'rewrite these commits (amend or rebase): a later commit that removes the trace leaves it in the history');
}

// git pushf = git -c harness.fast=true push. Only from the command line: a value left in a config would switch the suite off for good.
const isFast = () => /^command\s+true$/.test(tryGit(['config', '--show-scope', '--type=bool', '--get', 'harness.fast']) ?? '');

// The harness and the template have no further checks: otherwise recursion and a repeated full suite.
if (role() === 'project') {
	const refs = readFileSync(0, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => line.split(' '));
	guardPushed(refs);
	const isMain = refs.some(([, local, remote]) => remote === 'refs/heads/main' && !isZero(local));
	if (isMain && isFast()) console.error('harness: fast push, the full suite was NOT run');
	else if (isMain) runCheck(toplevel());

	const harness = tryGit(['config', '--get', 'harness.dir']);
	const warn = (reason) => console.error(`\n!!! harness NOT saved: ${reason}. The project push was not stopped.\n`);
	if (!harness || !existsSync(join(harness, '.git'))) {
		warn('no harness.dir');
	} else if (!tryGitClean(harness, ['remote', 'get-url', 'origin'])) {
		warn('the harness repo has no origin');
	} else {
		try {
			gitClean(harness, ['push', '-q', 'origin', 'main']);
		} catch (error) {
			warn(String(error.stderr || error.message).trim().split('\n')[0]);
		}
	}
}
