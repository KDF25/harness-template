// git commit-msg: Co-Authored-By and tool signatures → refuse (all repos); harness markers → refuse (project).
// Format "<type>: …", blocks "Title:" + "- what — path" (fix: Where/Cause/Fix) — agent only; the owner writes as they like.
import { readFileSync } from 'node:fs';
import { COMMIT_TYPES as TYPES, findMarker, git, hasFlag, isAgent, readManifest, readUnits, refuse, role, toplevel, tryGit } from './lib.mjs';

const MAX_HEADER = 72;
// "Title:", bullets right under it; a long bullet wraps with a two-space indent.
const BLOCK = /^[A-Z][^:\n]*:\n(- \S[^\n]*(?:\n(?:- \S|  \S)[^\n]*)*)$/;
// Bullet: "- what changed — path". Split on the last dash: the text may contain one too.
const BULLET = /^- \S.* — (\S.*)$/;
const FIX = /^Where: ([^\n]+)\nCause: \S[^\n]*\nFix: \S[^\n]*$/;

const message = readFileSync(process.argv[2], 'utf8')
	.split(/^# -+ >8 -+\r?$/m)[0]
	.split(/\r?\n/)
	.filter((line) => !line.startsWith('#'))
	.join('\n')
	.trim();

if (/^co-authored-by:/im.test(message)) refuse('Co-Authored-By in the commit message', 'remove the line');
if (/generated with|noreply@anthropic\.com|🤖/i.test(message)) refuse('tool signature in the commit message', 'remove the line');

const isProject = role() === 'project';
if (isProject) {
	const marker = findMarker(message, readManifest());
	if (marker) refuse(`harness trace in the commit message: ${marker}`, 'rewrite the message without it');
}

// A path is a file or folder with changes in this commit: invented paths do not exist.
// From src/ without src/ itself; for a subproject in a folder, with its folder: frontend/features/x = frontend/src/features/x.
function checkPaths(list) {
	const files = git(['diff', '--cached', '--name-only', '-z', '--no-renames']).split('\0').filter(Boolean);
	const dirs = readUnits(toplevel() ?? '.').map((unit) => unit.dir).filter(Boolean);
	const roots = (path) => [path, `src/${path}`, ...dirs.filter((dir) => path.startsWith(`${dir}/`)).map((dir) => `${dir}/src/${path.slice(dir.length + 1)}`)];
	const changed = (path) => files.some((file) => roots(path).some((root) => file === root || file.startsWith(`${root}/`)));
	const unknown = list
		.split(',')
		.map((path) => path.trim().replace(/\/$/, ''))
		.filter((path) => !path || !changed(path));
	if (files.length && unknown.length) refuse(`the commit has no changes under the path: ${unknown.join(', ')}`, 'name a changed file: from src/ without src/ itself, for a subproject with its folder');
}

function checkBullets(list) {
	for (const bullet of list.replace(/\n {2}/g, ' ').split('\n')) {
		const path = BULLET.exec(bullet)?.[1];
		if (!path) refuse(`the bullet has no file: "${bullet}"`, '"- what changed — path/to/file", separator " — "');
		checkPaths(path);
	}
}

function checkBody(type, body) {
	const parts = body ? body.split(/\n\s*\n/) : [];
	let seen = 0;
	parts.forEach((part, index) => {
		const fix = index === 0 && FIX.exec(part);
		const block = !fix && BLOCK.exec(part);
		if (fix || block) {
			seen += 1;
			if (fix) checkPaths(fix[1]);
			else checkBullets(block[1]);
			return;
		}
		// The "why" line only comes first and only once; bullets and a "Title:" without a block do not pass here.
		const isWhy = index === 0 && type !== 'fix' && !part.includes('\n') && !/^- |:\s*$/.test(part);
		if (!isWhy) refuse(`not a block: "${part.split('\n')[0]}"`, '"Title:" and bullets "- what — path" right under it; for fix, the Where, Cause, Fix lines');
	});
	if (!seen) refuse('no blocks with changes', '"Title:" and under it bullets "- what — path"; for fix, the Where, Cause, Fix lines');
	if (type === 'fix' && !FIX.test(parts[0])) refuse('fix without a cause', 'the Where, Cause, Fix lines come first');
}

// The merge message is written by git itself: the block format does not apply to it.
const isMerge = message.startsWith('Merge ') && hasFlag('merge') && Boolean(tryGit(['rev-parse', '-q', '--verify', 'MERGE_HEAD']));

// The format is mandatory for the agent. The owner writes their own commits as they like.
if (isAgent() && !isMerge) {
	const [header, blank, ...rest] = message.split('\n');
	const type = new RegExp(`^(${TYPES.join('|')}): [^A-Z\\s].*[^.]$`).exec(header)?.[1];
	if (!type) refuse(`header does not match the format: "${header}"`, `<type>: <what was done>, lowercase, no scope, no period; types: ${TYPES.join(', ')}`);
	if (header.length > MAX_HEADER) refuse(`header is ${header.length} characters, limit ${MAX_HEADER}`, 'shorten it, details go into blocks');
	if (isProject) {
		if (blank) refuse('no blank line after the header', 'header, blank line, blocks');
		checkBody(type, rest.join('\n').trim());
	}
}
