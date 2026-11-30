// Установщик, подпроекты в папках (--unit): одна обвязка в корне, файлы стеков — по подпроектам.
// node tests/install-units.test.mjs — на временных репо, свои проекты не трогает.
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
	check('--stack вместе с --unit — отказ', both.status === 1 && both.stderr.includes('либо --stack'), both.stderr);
	const escape = install('prepare', '--unit', '../x=backend-python');
	check('папка подпроекта вне проекта — отказ', escape.status === 1, escape.stderr);
	const missing = install('prepare', '--unit', 'mobile=frontend-next-fsd');
	check('нет папки подпроекта — отказ', missing.status === 1 && missing.stderr.includes('нет папки подпроекта mobile'), missing.stderr);

	const prepared = install('prepare', ...UNITS);
	check('prepare с двумя подпроектами', prepared.status === 0, `${prepared.stdout}${prepared.stderr}`);
	const linked = install('link', ...UNITS);
	check('link с двумя подпроектами', linked.status === 0 && linked.stdout.includes('git проекта обвязку не видит'), `${linked.stdout}${linked.stderr}`);

	const config = JSON.parse(read('harness/check.json'));
	check('check.json — подпроекты с папкой и стеком', config.units?.map((unit) => `${unit.dir}=${unit.stack}:${unit.kind ?? 'node'}`).join(',') === 'frontend=frontend-next-fsd:node,backend=backend-python:commands', JSON.stringify(config.units?.map((unit) => unit.dir)));
	check('ESLint обвязки — в папке подпроекта', existsSync(join(project, 'harness/lint/frontend/eslint.harness.js')) && !existsSync(join(project, 'harness/lint/eslint.harness.js')));
	check('ESLint обвязки импортирует конфиг из папки подпроекта', read('harness/lint/frontend/eslint.harness.js').includes('from "../../../frontend/eslint.config.mjs"'));
	check('steiger и правила структуры — рядом', existsSync(join(project, 'harness/lint/frontend/steiger.config.mjs')) && existsSync(join(project, 'harness/lint/frontend/structure.rules.mjs')));
	check('контракт import-linter — в папке бэкенда', existsSync(join(project, 'harness/lint/backend/importlinter.ini')));
	const agents = read('AGENTS.md');
	check('AGENTS.md — раздел на каждый подпроект', agents.includes('## Подпроект `frontend/` — стек frontend-next-fsd') && agents.includes('## Подпроект `backend/` — стек backend-python'));
	check('INVARIANTS.md — раздел на каждый подпроект', read('harness/INVARIANTS.md').includes('## Подпроект `backend/` — стек backend-python'));
	check('git config harness.units', git(['config', '--get', 'harness.units'], project).trim() === 'frontend=frontend-next-fsd,backend=backend-python');
	check('harness.stack не задан', spawnSync('git', ['config', '--get', 'harness.stack'], { cwd: project, env }).status === 1);
	check('git проекта обвязку не видит', git(['status', '--porcelain'], project).trim() === '');

	const updated = install('update', ...UNITS);
	check('update не видит отличий от стеков', updated.status === 0 && !updated.stdout.includes('отличается'), `${updated.stdout}${updated.stderr}`);
} finally {
	rmSync(root, { recursive: true, force: true });
}

console.log(`расхождений ${bad}`);
process.exitCode = bad ? 1 : 0;
