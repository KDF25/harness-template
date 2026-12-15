#!/usr/bin/env node
// State at task start: a block for proposal.md. Needed to repeat the task later with the same harness.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tryGitClean } from '../githooks/lib.mjs';

const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);
if (!top) {
	console.error('task-start: not a git repo');
	process.exit(1);
}
const config = (key) => tryGitClean(top, ['config', '--get', key]);
const state = (dir) => {
	if (!dir || !existsSync(join(dir, '.git'))) return 'none';
	const sha = tryGitClean(dir, ['rev-parse', 'HEAD']) ?? 'no commits';
	// The harness repo's working folder is the project itself: uncommitted work there is visible through the same index.
	const dirty = tryGitClean(dir, ['status', '--porcelain', '--untracked-files=no']);
	return dirty ? `${sha} (uncommitted changes)` : sha;
};

console.log('```');
console.log(`branch: ${tryGitClean(top, ['symbolic-ref', '--short', '-q', 'HEAD']) ?? 'detached'}`);
console.log(`base: ${state(top)}`);
console.log(`harness: ${state(config('harness.dir'))}`);
console.log(`template: ${state(config('harness.template'))}`);
console.log('```');
