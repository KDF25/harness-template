// Проверка доков против кода: шаблон целиком и поломки во временной копии. node tests/docs.test.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const template = resolve(fileURLToPath(import.meta.url), '..', '..');
const D = await import(pathToFileURL(join(template, 'scripts', 'check-docs.mjs')).href);
let bad = 0;
const ok = (name, cond, extra = '') => { if (!cond) bad += 1; console.log(cond ? 'ok ' : 'BAD', name, extra); };

const real = D.checkDocs(template);
ok('шаблон: доки совпадают с кодом', real.length === 0, real.join('\n    '));

// Маленький шаблон во временной папке
const top = mkdtempSync(join(tmpdir(), 'harness-docs-'));
const put = (file, text) => { mkdirSync(dirname(join(top, file)), { recursive: true }); writeFileSync(join(top, file), text); };
const base = () => {
	rmSync(top, { recursive: true, force: true });
	put('docs/system.md', '# s\n\n## Закон\n\n### Хуки Claude Code\n\nСм. `core/harness/hooks/stop.mjs`.\n');
	put('SETUP.md', 'Правила — system.md → «Закон». Файл `harness/check.json`, правило `harness/file-size`, папка `harness/knowledge/`.\n');
	put('stacks/vite/check.json', '{}');
	put('stacks/vite/structure.rules.mjs', '"harness/file-size": "error"');
	for (const dir of D.MECHANICS) put(`${dir}/README.md`, '| `stop.mjs` | Stop |\n');
	put('core/harness/hooks/stop.mjs', '#!/usr/bin/env node\n// Снимает флаг.\n');
	put('core/harness/knowledge/patterns/.gitkeep', '');
	put('core/.agents/skills/check/SKILL.md', '---\n---\n');
};
const errors = () => D.checkDocs(top).join('; ');

base();
ok('образец без ошибок', errors() === '', errors());

base(); put('SETUP.md', 'Скрипт `scripts/nope.mjs`.\n');
ok('битый путь', /нет пути `scripts\/nope\.mjs`/.test(errors()));

base(); put('SETUP.md', 'Скрипт `scripts/<имя>.mjs` и `harness/bin/*.mjs`.\n');
ok('подстановки не проверяются', errors() === '', errors());

base(); put('SETUP.md', 'См. system.md → «Оценка эффекта».\n');
ok('нет раздела', /нет раздела «Оценка эффекта»/.test(errors()));

base(); put('core/harness/hooks/guard.mjs', 'import x from "y";\n');
ok('файл без шапки', /guard\.mjs: нет шапки/.test(errors()));
ok('файл не назван в README', /guard\.mjs: не назван в README/.test(errors()));

base(); rmSync(join(top, 'core/harness/bin/README.md'));
ok('папка без README', /core\/harness\/bin: нет README/.test(errors()));

base(); mkdirSync(join(top, 'core/.agents/skills/learn'), { recursive: true });
ok('скилл без SKILL.md', /skills\/learn: нет SKILL\.md/.test(errors()));

base(); put('SETUP.md', 'См. [план](docs/plans/nope.md) и [систему](docs/system.md#закон).\n');
ok('битая ссылка markdown', /битая ссылка \(docs\/plans\/nope\.md\)/.test(errors()) && !/docs\/system\.md\)/.test(errors()), errors());

base(); put('SETUP.md', 'Файл `harness/lint/other.json` и `$T\\scripts\\nope.mjs`, `scripts\\gone.mjs`.\n');
ok('узкий пропуск harness/lint', /нет пути `harness\/lint\/other\.json`/.test(errors()));
ok('путь с обратными слешами', /нет пути `scripts\/gone\.mjs`/.test(errors()));

base(); put('core/harness/hooks/README.md', '| `stop.mjs.bak` | — |\n');
ok('имя файла — точно, не подстрока', /stop\.mjs: не назван в README/.test(errors()));

// Индекс, а не рабочая папка: в коммит уходит битое, в папке уже починено
base();
const git = (...args) => execFileSync('git', ['-C', top, ...args], { stdio: 'ignore' });
git('init', '-q'); put('SETUP.md', 'Скрипт `scripts/nope.mjs`.\n'); git('add', '-A');
put('SETUP.md', 'Починено.\n');
ok('индекс: битое в коммите видно', /нет пути `scripts\/nope\.mjs`/.test(D.checkDocs(top, { source: D.indexSource(top) }).join('; ')));
ok('рабочая папка: уже чисто', errors() === '', errors());
rmSync(join(top, '.git'), { recursive: true, force: true });

base(); put('docs/history/2026-01-01-x.md', 'Был `scripts/old.mjs`.\n');
ok('история не проверяется', errors() === '', errors());

base();
ok('предел строк', /строк, предел 3/.test(D.checkDocs(top, { limit: 3 }).join('; ')));

base(); const out = join(top, 'out'); mkdirSync(out);
D.copyDocs(top, out);
ok('копия для чата', readFileSync(join(out, 'harness system.md'), 'utf8').includes('## Закон') && readFileSync(join(out, 'harness reference.md'), 'utf8').includes('core/harness/bin/README.md'));

rmSync(top, { recursive: true, force: true, maxRetries: 5 });
console.log('расхождений:', bad);
