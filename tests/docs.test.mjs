// Docs against code: the whole template and breakages in a temporary copy. node tests/docs.test.mjs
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
ok('template: docs match the code', real.length === 0, real.join('\n    '));

// A small template in a temporary folder
const top = mkdtempSync(join(tmpdir(), 'harness-docs-'));
const put = (file, text) => { mkdirSync(dirname(join(top, file)), { recursive: true }); writeFileSync(join(top, file), text); };
const base = () => {
	rmSync(top, { recursive: true, force: true });
	put('docs/system.md', '# s\n\n## Law\n\n### Claude Code hooks\n\nSee `core/harness/hooks/stop.mjs`.\n');
	put('SETUP.md', 'Rules: system.md → "Law". File `harness/check.json`, rule `harness/file-size`, folder `harness/knowledge/`.\n');
	put('stacks/vite/check.json', '{}');
	put('stacks/vite/structure.rules.mjs', '"harness/file-size": "error"');
	for (const dir of D.MECHANICS) put(`${dir}/README.md`, '| `stop.mjs` | Stop |\n');
	put('core/harness/hooks/stop.mjs', '#!/usr/bin/env node\n// Clears the flag.\n');
	put('core/harness/knowledge/patterns/.gitkeep', '');
	put('core/.agents/skills/check/SKILL.md', '---\n---\n');
};
const errors = () => D.checkDocs(top).join('; ');

base();
ok('sample without errors', errors() === '', errors());

base(); put('SETUP.md', 'Script `scripts/nope.mjs`.\n');
ok('broken path', /no path `scripts\/nope\.mjs`/.test(errors()));

base(); put('SETUP.md', 'Script `scripts/<name>.mjs` and `harness/bin/*.mjs`.\n');
ok('substitutions are not checked', errors() === '', errors());

base(); put('SETUP.md', 'See system.md → "Effect evaluation".\n');
ok('no section', /system\.md has no section "Effect evaluation"/.test(errors()));

base(); put('core/harness/hooks/guard.mjs', 'import x from "y";\n');
ok('file without a header', /guard\.mjs: no header comment/.test(errors()));
ok('file not named in README', /guard\.mjs: not named in the folder's README/.test(errors()));

base(); rmSync(join(top, 'core/harness/bin/README.md'));
ok('folder without README', /core\/harness\/bin: no README/.test(errors()));

base(); mkdirSync(join(top, 'core/.agents/skills/learn'), { recursive: true });
ok('skill without SKILL.md', /skills\/learn: no SKILL\.md/.test(errors()));

base(); put('SETUP.md', 'See [the plan](docs/plans/nope.md) and [the system](docs/system.md#law).\n');
ok('broken markdown link', /broken link \(docs\/plans\/nope\.md\)/.test(errors()) && !/docs\/system\.md\)/.test(errors()), errors());

base(); put('SETUP.md', 'File `harness/lint/other.json` and `$T\\scripts\\nope.mjs`, `scripts\\gone.mjs`.\n');
ok('narrow pass for harness/lint', /no path `harness\/lint\/other\.json`/.test(errors()));
ok('path with backslashes', /no path `scripts\/gone\.mjs`/.test(errors()));

base(); put('core/harness/hooks/README.md', '| `stop.mjs.bak` | — |\n');
ok('file name is exact, not a substring', /stop\.mjs: not named in the folder's README/.test(errors()));

// The index, not the working folder: the broken text goes into the commit, in the folder it is already fixed
base();
const git = (...args) => execFileSync('git', ['-C', top, ...args], { stdio: 'ignore' });
git('init', '-q'); put('SETUP.md', 'Script `scripts/nope.mjs`.\n'); git('add', '-A');
put('SETUP.md', 'Fixed.\n');
ok('index: the broken text in the commit is visible', /no path `scripts\/nope\.mjs`/.test(D.checkDocs(top, { source: D.indexSource(top) }).join('; ')));
ok('working folder: already clean', errors() === '', errors());
rmSync(join(top, '.git'), { recursive: true, force: true });

base(); put('docs/history/2026-01-01-x.md', 'There was `scripts/old.mjs`.\n');
ok('history is not checked', errors() === '', errors());

base(); put('core/openspec/config.yaml', 'context: |\n  - Any: text\n\nrules:\n  design:\n    - What breaks: a list\n    - "Quoted: fine"\n');
ok('an unquoted colon in the OpenSpec rules', errors().split('; ').length === 1 && /quotes are needed around "What breaks: a list/.test(errors()), errors());

base(); put('core/.agents/skills/check/SKILL.md', '---\ndescription: Check: fast\n---\nText: here\n');
ok('an unquoted colon in a skill description', /check\/SKILL\.md: quotes are needed/.test(errors()), errors());

base();
ok('line limit', /lines, limit 3/.test(D.checkDocs(top, { limit: 3 }).join('; ')));

base(); const out = join(top, 'out'); mkdirSync(out);
D.copyDocs(top, out);
ok('copy for chat', readFileSync(join(out, 'harness system.md'), 'utf8').includes('## Law') && readFileSync(join(out, 'harness reference.md'), 'utf8').includes('core/harness/bin/README.md'));

rmSync(top, { recursive: true, force: true, maxRetries: 5 });
console.log('mismatches:', bad);
