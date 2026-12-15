// The installer, subprojects in folders (--unit): one harness at the root, stack files per subproject.
// node tests/install-units.test.mjs on temporary repos, does not touch your own projects.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INSTALL = join(TEMPLATE, 'scripts', 'install.mjs');
const root = mkdtempSync(join(tmpdir(), 'install-units-'));
const project = join(root, 'project');
const harness = join(root, 'harness');
const UNITS = ['--unit', 'frontend=frontend-next-fsd', '--unit', 'backend=backend-python'];

const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
for (const key of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE)$/.test(key)) delete env[key];
const git = (args, cwd) => execFileSync('git', args, { cwd, env, encoding: 'utf8' });
const install = (command, ...extra) => spawnSync(process.execPath, [INSTALL, command, '--project', project, '--harness', harness, ...extra], { env, encoding: 'utf8' });
const read = (path) => readFileSync(join(project, path), 'utf8');

let bad = 0;
const check = (name, ok, extra = '') => {
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `\n${extra}`}`);
	if (!ok) bad += 1;
};

try {
	for (const dir of [project, harness]) {
		mkdirSync(dir, { recursive: true });
		git(['init', '-q', '-b', 'main'], dir);
	}
	for (const [file, text] of [['frontend/eslint.config.mjs', 'export default [];\n'], ['backend/pyproject.toml', '[project]\nname = "app"\n']]) {
		mkdirSync(dirname(join(project, file)), { recursive: true });
		writeFileSync(join(project, file), text);
	}
	git(['add', '-A'], project);
	git(['-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init'], project);

	const both = install('prepare', '--stack', 'frontend-next-fsd', ...UNITS);
	check('--stack together with --unit is refused', both.status === 1 && both.stderr.includes('either --stack'), both.stderr);
	const escape = install('prepare', '--unit', '../x=backend-python');
	check('a subproject folder outside the project is refused', escape.status === 1, escape.stderr);
	const missing = install('prepare', '--unit', 'mobile=frontend-next-fsd');
	check('no subproject folder is refused', missing.status === 1 && missing.stderr.includes('no subproject folder mobile'), missing.stderr);

	const prepared = install('prepare', ...UNITS);
	check('prepare with two subprojects', prepared.status === 0, `${prepared.stdout}${prepared.stderr}`);
	const linked = install('link', ...UNITS);
	check('link with two subprojects', linked.status === 0 && linked.stdout.includes('the project git does not see the harness'), `${linked.stdout}${linked.stderr}`);

	const config = JSON.parse(read('harness/check.json'));
	check('check.json: subprojects with folder and stack', config.units?.map((unit) => `${unit.dir}=${unit.stack}:${unit.kind ?? 'node'}`).join(',') === 'frontend=frontend-next-fsd:node,backend=backend-python:commands', JSON.stringify(config.units?.map((unit) => unit.dir)));
	check('the harness ESLint is in the subproject folder', existsSync(join(project, 'harness/lint/frontend/eslint.harness.js')) && !existsSync(join(project, 'harness/lint/eslint.harness.js')));
	check('the harness ESLint imports the config from the subproject folder', read('harness/lint/frontend/eslint.harness.js').includes('from "../../../frontend/eslint.config.mjs"'));
	check('steiger and structure rules are next to it', existsSync(join(project, 'harness/lint/frontend/steiger.config.mjs')) && existsSync(join(project, 'harness/lint/frontend/structure.rules.mjs')));
	check('the import-linter contract is in the backend folder', existsSync(join(project, 'harness/lint/backend/importlinter.ini')));
	const agents = read('AGENTS.md');
	check('AGENTS.md: a section per subproject', agents.includes('## Subproject `frontend/`, stack frontend-next-fsd') && agents.includes('## Subproject `backend/`, stack backend-python'));
	check('INVARIANTS.md: a section per subproject', read('harness/INVARIANTS.md').includes('## Subproject `backend/`, stack backend-python'));
	check('git config harness.units', git(['config', '--get', 'harness.units'], project).trim() === 'frontend=frontend-next-fsd,backend=backend-python');
	check('harness.stack is not set', spawnSync('git', ['config', '--get', 'harness.stack'], { cwd: project, env }).status === 1);
	check('the project git does not see the harness', git(['status', '--porcelain'], project).trim() === '');

	const updated = install('update', ...UNITS);
	check('update sees no differences from the stacks', updated.status === 0 && !updated.stdout.includes('differs'), `${updated.stdout}${updated.stderr}`);
} finally {
	rmSync(root, { recursive: true, force: true });
}

console.log(`mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
