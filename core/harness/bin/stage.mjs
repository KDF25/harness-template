#!/usr/bin/env node
// git add харнеса строго по путям манифеста. Обычный `git add -A` здесь нельзя:
// .gitignore проекта сильнее белого списка — `!.env.example` протащил бы чужой файл,
// а игнор `.claude` молча потерял бы файлы харнеса.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const env = { ...process.env };
for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_PREFIX']) delete env[key];
const git = (args, cwd) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();

const harness = git(['config', '--get', 'harness.dir']);
const manifestPath = join(git(['config', '--get', 'harness.template']), 'scripts', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const gitDir = `--git-dir=${join(harness, '.git')}`;
const project = git([gitDir, 'config', '--get', 'core.worktree']);

const roots = manifest.roots
	.map((root) => root.replace(/^\/|\/$/g, ''))
	.filter((root) => existsSync(join(project, root)) || git([gitDir, 'ls-files', '--', root], project));
const excluded = manifest.harnessExclude.map((path) => `:(exclude)${path.replace(/^\//, '')}`);

git([gitDir, 'add', '-A', '-f', '--', ...roots, ...excluded], project);
console.log(git([gitDir, 'diff', '--cached', '--name-status'], project) || 'нет изменений');
