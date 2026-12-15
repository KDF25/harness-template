// The installer on temporary repos: link picks up sandbox edits (P-098), update --prune
// deletes extra shared files (P-074). node tests/install.test.mjs does not touch your own projects.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INSTALL = join(TEMPLATE, 'scripts', 'install.mjs');
const root = mkdtempSync(join(tmpdir(), 'install-test-'));
const project = join(root, 'project');
const harness = join(root, 'harness');

const env = { ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com' };
for (const key of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE)$/.test(key)) delete env[key];
const git = (args, cwd) => execFileSync('git', args, { cwd, env, encoding: 'utf8' });
const install = (command, ...extra) =>
	execFileSync(process.execPath, [INSTALL, command, '--project', project, '--harness', harness, '--stack', 'frontend-vite-fsd', ...extra], { env, encoding: 'utf8' });

let bad = 0;
const check = (name, ok) => {
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}`);
	if (!ok) bad += 1;
};

try {
	for (const dir of [project, harness]) {
		mkdirSync(dir, { recursive: true });
		git(['init', '-q', '-b', 'main'], dir);
	}
	writeFileSync(join(project, 'README.md'), '# project\n');
	git(['add', '-A'], project);
	git(['-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init'], project);

	install('prepare');
	// Sandbox edits after prepare: a changed file and a new one
	appendFileSync(join(harness, 'harness', 'INVARIANTS.md'), '\n- sandbox edit\n');
	mkdirSync(join(harness, 'harness', 'knowledge', 'patterns'), { recursive: true });
	writeFileSync(join(harness, 'harness', 'knowledge', 'patterns', 'sandbox.md'), '---\ntitle: x\n---\n');

	const linked = install('link');
	check('link names the picked-up edits', linked.includes('sandbox edits outside the index'));
	check('the changed sandbox file reached the project', readFileSync(join(project, 'harness', 'INVARIANTS.md'), 'utf8').includes('sandbox edit'));
	check('the new sandbox file reached the project', existsSync(join(project, 'harness', 'knowledge', 'patterns', 'sandbox.md')));
	check('the project git does not see the harness', git(['status', '--porcelain'], project).trim() === '');

	const harnessGit = (args) => git([`--git-dir=${join(harness, '.git')}`, ...args], project);
	writeFileSync(join(project, 'harness', 'bin', 'old-tool.mjs'), '// removed from the template\n');
	harnessGit(['add', '--', 'harness/bin/old-tool.mjs']);
	mkdirSync(join(project, '.agents', 'skills', 'own-skill'), { recursive: true });
	writeFileSync(join(project, '.agents', 'skills', 'own-skill', 'SKILL.md'), '# project skill\n');

	const listed = install('update');
	check('update without --prune only names the extra', listed.includes('not in the template: harness/bin/old-tool.mjs') && existsSync(join(project, 'harness', 'bin', 'old-tool.mjs')));

	const dry = install('update', '--prune', '--dry-run');
	check('--dry-run deletes nothing', dry.includes('deleted  harness/bin/old-tool.mjs') && existsSync(join(project, 'harness', 'bin', 'old-tool.mjs')));

	const pruned = install('update', '--prune');
	check('--prune deletes a file from the template folder', !existsSync(join(project, 'harness', 'bin', 'old-tool.mjs')));
	check('the deletion is at once in the harness index', harnessGit(['ls-files', '--', 'harness/bin/old-tool.mjs']).trim() === '');
	check('the project skill is not deleted', existsSync(join(project, '.agents', 'skills', 'own-skill', 'SKILL.md')) && pruned.includes('(project file, not deleting)'));
} finally {
	rmSync(root, { recursive: true, force: true });
}

console.log(`mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
