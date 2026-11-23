#!/usr/bin/env node
// Состояние на старте задачи: блок для proposal.md. Нужен, чтобы потом повторить задачу с той же обвязкой.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tryGitClean } from '../githooks/lib.mjs';

const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);
if (!top) {
	console.error('task-start: не git-репо');
	process.exit(1);
}
const config = (key) => tryGitClean(top, ['config', '--get', key]);
const state = (dir) => {
	if (!dir || !existsSync(join(dir, '.git'))) return 'нет';
	const sha = tryGitClean(dir, ['rev-parse', 'HEAD']) ?? 'нет коммитов';
	// У репо обвязки рабочая папка — сам проект: незакоммиченное там видно через его же индекс.
	const dirty = tryGitClean(dir, ['status', '--porcelain', '--untracked-files=no']);
	return dirty ? `${sha} (есть незакоммиченное)` : sha;
};

console.log('```');
console.log(`branch: ${tryGitClean(top, ['symbolic-ref', '--short', '-q', 'HEAD']) ?? 'detached'}`);
console.log(`base: ${state(top)}`);
console.log(`harness: ${state(config('harness.dir'))}`);
console.log(`template: ${state(config('harness.template'))}`);
console.log('```');
