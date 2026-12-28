#!/usr/bin/env node
// The end of a task in one command: format → tests → static checks → layout. For the agent it is one request to the model instead of
// three or four: every request reads the whole context again, whatever the command costs. Every red step is shown at once.
//   node harness/bin/verify.mjs <changed files>          S0, S1: tests next to the changes, the fast check
//   node harness/bin/verify.mjs --full <changed files>   S2–S3: the full suite (all tests inside), in the background
// Files of harness/ and openspec/ (layout.json, tasks.md) are not the project's: they are skipped.
// The files are only for the format step, by name: other people's edits in the working folder stay as they are.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { changedFiles, refuse, slash, tryGitClean } from '../githooks/lib.mjs';
import { formatFiles, top } from './lib.mjs';

const args = process.argv.slice(2);
const full = args.includes('--full');
const unknown = args.find((arg) => arg.startsWith('-') && arg !== '--full');
if (unknown) refuse(`verify: unknown flag ${unknown}`, 'only --full exists');
const files = args.filter((arg) => arg !== '--full').map((path) => slash(relative(top, isAbsolute(path) ? path : resolve(path)))).filter((file) => !/^(harness|openspec)\//.test(file));
const changed = changedFiles(top);
// A file deleted in the task has nothing to format, but naming it is not a mistake.
const deleted = (file) => !existsSync(join(top, file)) && tryGitClean(top, ['ls-tree', 'HEAD', '--', file]);
const wrong = files.filter((file) => !changed.includes(file) && !deleted(file));
if (wrong.length) {
	console.log(`verify: no changes in ${wrong.join(', ')}: changed files by name, no folders or globs`);
	process.exit(1);
}

const run = (script, ...rest) => spawnSync(process.execPath, [join(top, 'harness', 'bin', script), ...rest], { cwd: top, stdio: 'inherit' }).status === 0;
const red = [];
const step = (name, ok) => {
	if (!ok) red.push(name);
};

if (files.length) {
	const failed = formatFiles(files.filter((file) => existsSync(join(top, file))));
	console.log(failed ? 'ERROR  format: could not format the files above' : `ok  format: ${files.length} files`);
	step('format', !failed);
}
if (!full) step('tests', run('test.mjs'));
step('check', run('check.mjs', ...(full ? ['--full'] : [])));
// A browser run costs a minute: only on code that is otherwise green.
if (red.length) console.log('–  layout: not run, fix the errors above first');
else step('layout', run('layout.mjs'));

console.log(red.length ? `\nverify is red: ${red.join(', ')}` : '\nverify is green');
process.exit(red.length ? 1 : 0);
