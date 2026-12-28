#!/usr/bin/env node
// Finish without the model, from the owner's terminal: format, fast check, commit with the owner's message.
//   node harness/bin/finish.mjs "feat: …" src/a.ts src/b.ts   — these files
//   node harness/bin/finish.mjs "feat: …" --yes               — everything changed in the working folder
// --force commits even with a red check. Git hooks (harness traces, secrets, co-authorship) always run. Does not push.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { gitClean, isAgent, refuse, slash } from '../githooks/lib.mjs';
import { formatFiles, top } from './lib.mjs';

if (isAgent()) refuse('the owner runs finish from their own terminal', 'the agent commits through /commit');

const FLAGS = ['--yes', '--force'];
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const [message, ...paths] = args.filter((arg) => !FLAGS.includes(arg));
const unknown = paths.find((arg) => arg.startsWith('-'));
if (unknown) refuse(`unknown flag ${unknown}`, `only ${FLAGS.join(' and ')} exist`);
if (!message || message.startsWith('-')) refuse('no message', 'node harness/bin/finish.mjs "feat: what was done" <files> | --yes');

// "status path"; for a rename the old name follows, it also goes into the commit.
const changed = [];
const parts = gitClean(top, ['status', '--porcelain', '-z', '--untracked-files=all']).split('\0').filter(Boolean);
for (let i = 0; i < parts.length; i += 1) {
	changed.push(parts[i].slice(3));
	if (/^(R|C|.R|.C)/.test(parts[i])) changed.push(parts[(i += 1)]);
}
if (!changed.length) refuse('nothing to commit');

const named = paths.map((path) => slash(relative(top, isAbsolute(path) ? path : resolve(path))));
const wrong = named.filter((file) => !changed.includes(file));
if (wrong.length) refuse(`no changes in ${wrong.join(', ')}`, 'files by name, no folders or globs');
const files = named.length ? named : changed;

console.log(`message: ${message}`);
for (const file of files) console.log(`  ${file}`);
if (!named.length && !has('--yes')) {
	console.log('\nnothing done: name the files or add --yes');
	process.exit(1);
}

if (formatFiles(files.filter((file) => existsSync(join(top, file))))) console.log('could not format the files above');

const check = spawnSync(process.execPath, [join(top, 'harness', 'bin', 'check.mjs')], { cwd: top, stdio: 'inherit' });
if (check.status !== 0 && !has('--force')) {
	console.log('\ncheck is red, no commit; to commit anyway: --force');
	process.exit(1);
}

// Only these files: anything else already in the index does not go into the commit.
const git = (list) => execFileSync('git', list, { cwd: top, stdio: 'inherit' });
try {
	git(['add', '-A', '--', ...files]);
	git(['commit', '-m', message, '--', ...files]);
} catch {
	process.exit(1);
}
console.log('\ncommitted. Pushing is up to you.');
