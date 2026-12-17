// The command guard refuses everything but reads while core.hooksPath does not point at the harness githooks (P-132).
// In its own temporary folder. node tests/guard-shell.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const template = resolve(fileURLToPath(import.meta.url), '..', '..');
const hook = join(template, 'core', 'harness', 'hooks', 'guard-shell.mjs');
const top = mkdtempSync(join(tmpdir(), 'harness-shell-'));
const home = mkdtempSync(join(tmpdir(), 'harness-home-'));
const git = (...args) => execFileSync('git', ['-C', top, ...args], { encoding: 'utf8' });
git('init', '-q');
const hooks = join(top, 'harness', 'githooks');
mkdirSync(hooks, { recursive: true });
for (const name of ['pre-commit', 'reference-transaction']) writeFileSync(join(hooks, name), '#!/bin/sh\n');
const decision = (command) => {
	const result = spawnSync(process.execPath, [hook], { input: JSON.stringify({ tool_input: { command } }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: top, HOME: home, USERPROFILE: home } });
	return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : null;
};
let bad = 0;
let count = 0;
const check = (want, command, state) => {
	count += 1;
	const got = decision(command);
	if (got !== want) { bad += 1; console.log('BAD', state, command, 'expected', want, 'got', got); }
};
git('config', 'core.hooksPath', hooks.replaceAll('\\', '/'));
check(null, 'rm config', 'hooks on');
check(null, 'npx vitest run src/a.test.ts', 'hooks on');
git('config', '--unset', 'core.hooksPath');
check('deny', 'rm config', 'hooks off');
check('deny', 'git commit -m t', 'hooks off');
check(null, 'cat config', 'hooks off');
check(null, 'git status', 'hooks off');
git('config', 'core.hooksPath', join(top, 'elsewhere').replaceAll('\\', '/'));
check('deny', 'git commit -m t', 'hooks elsewhere');
mkdirSync(join(top, 'fake', 'harness', 'githooks'), { recursive: true });
git('config', 'core.hooksPath', join(top, 'fake', 'harness', 'githooks').replaceAll('\\', '/'));
check('deny', 'git commit -m t', 'hooks folder without hooks');
rmSync(top, { recursive: true, force: true });
rmSync(home, { recursive: true, force: true });
console.log(`commands ${count}, mismatches ${bad}`);
