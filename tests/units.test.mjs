// Подпроекты в одном репо: check.mjs и test.mjs по папкам, знание по стеку подпроекта.
// Временный репо с двумя подпроектами commands (команды — node), свои проекты не трогает. node tests/units.test.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchRecords } from '../core/harness/hooks/knowledge.mjs';

const TEMPLATE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(join(tmpdir(), 'units-test-'));
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
for (const key of Object.keys(env)) if (/^(GIT_(DIR|WORK_TREE|INDEX_FILE)|CLAUDECODE|HARNESS_AGENT)$/.test(key)) delete env[key];
const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' });
const node = (script, ...args) => spawnSync(process.execPath, [join(root, 'harness', 'bin', script), ...args], { cwd: root, env, encoding: 'utf8' });
const put = (file, text = '') => {
	mkdirSync(dirname(join(root, file)), { recursive: true });
	writeFileSync(join(root, file), text);
};

let bad = 0;
const check = (name, ok, extra = '') => {
	console.log(`${ok ? 'ok ' : 'BAD'} ${name}${ok ? '' : `\n${extra}`}`);
	if (!ok) bad += 1;
};

// Команда-проверка: все аргументы — .py и от папки подпроекта (без префикса папки).
const relativePy = `process.exit(process.argv.slice(1).length && process.argv.slice(1).every((f) => f.endsWith('.py') && !f.startsWith('api/')) ? 0 : 1)`;
const exe = process.execPath;
const units = {
	units: [
		{
			name: 'api',
			dir: 'api',
			stack: 'backend-python',
			kind: 'commands',
			codePattern: '^(src|tests)/.*\\.py$',
			fast: [
				{ name: 'всегда', cmd: [exe, '-e', 'process.exit(0)'] },
				{ name: 'файлы', cmd: [exe, '-e', relativePy], files: true }
			],
			tests: {
				cmd: [exe, '-e', `const ok = process.argv[1] === 'tests/domain/test_x.py'; console.log(ok ? '1 passed' : '1 failed'); process.exit(ok ? 0 : 1)`],
				near: 'mirror',
				sourceRoot: 'src/app',
				testRoot: 'tests',
				testPattern: '^tests/(.*/)?test_[^/]*\\.py$'
			}
		},
		{ name: 'jobs', dir: 'jobs', stack: 'backend-python', kind: 'commands', codePattern: '\\.py$', fast: [{ name: 'красная', cmd: [exe, '-e', 'process.exit(1)'] }] }
	]
};

try {
	git('init', '-q', '-b', 'main');
	cpSync(join(TEMPLATE, 'core', 'harness'), join(root, 'harness'), { recursive: true });
	put('harness/check.json', JSON.stringify(units));
	put('README.md', '# x\n');
	put('api/tests/domain/test_x.py', 'def test_x(): pass\n');
	put('.gitignore', 'harness/\n');
	git('add', '-A');
	git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'init');

	put('api/src/app/domain/x.py', 'X = 1\n');
	const fast = node('check.mjs');
	const out = `${fast.stdout}${fast.stderr}`;
	check('быстрая проверка: тронутый подпроект зелёный', fast.status === 0, out);
	check('команда с files получает пути от папки подпроекта', out.includes('ok  api: файлы'), out);
	check('нетронутый подпроект не проверяется', !out.includes('jobs:'), out);

	const tests = node('test.mjs');
	check('test.mjs: тест зеркалом tests/ из папки подпроекта', tests.status === 0 && tests.stdout.includes('прошло 1'), `${tests.stdout}${tests.stderr}`);

	put('jobs/run.py', 'print(1)\n');
	const red = node('check.mjs');
	check('красная команда второго подпроекта валит набор', red.status === 1 && red.stdout.includes('ОШИБКА  jobs: красная'), `${red.stdout}${red.stderr}`);
} finally {
	rmSync(root, { recursive: true, force: true });
}

// Знание: запись каталога — по стеку подпроекта и путём от его папки; проектная — путём от корня.
const two = [
	{ dir: 'frontend', stack: 'frontend-next-fsd' },
	{ dir: 'backend', stack: 'backend-python' }
];
const records = [
	{ id: 'catalog:ui', own: false, scope: ['stack:frontend-next-fsd'], paths: ['src/**/ui/**'] },
	{ id: 'catalog:core', own: false, scope: ['core'], paths: ['src/**'] },
	{ id: 'project:api', own: true, scope: ['project'], paths: ['backend/src/**'] }
];
const ids = (path) => matchRecords(records, path, two).map((record) => record.id).sort().join(',');
check('каталог стека — на файл своего подпроекта', ids('frontend/src/features/a/ui/b.tsx') === 'catalog:core,catalog:ui', ids('frontend/src/features/a/ui/b.tsx'));
check('каталог чужого стека — нет', ids('backend/src/features/a/ui/b.py') === 'catalog:core,project:api', ids('backend/src/features/a/ui/b.py'));
check('вне подпроектов каталог не подставляется', ids('README.md') === '', ids('README.md'));
check('старый вызов без подпроектов — как раньше', matchRecords(records, 'src/x/ui/a.tsx').length === 2);

console.log(`расхождений ${bad}`);
process.exitCode = bad ? 1 : 0;
