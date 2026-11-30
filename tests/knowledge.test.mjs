// Записи знания и MCP get_rules: в своей временной папке, проект не трогает. node tests/knowledge.test.mjs
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const template = resolve(fileURLToPath(import.meta.url), '..', '..');
const top = mkdtempSync(join(tmpdir(), 'harness-knowledge-'));
const git = (...args) => execFileSync('git', ['-C', top, ...args], { stdio: 'ignore' });
git('init', '-q');
git('config', 'harness.template', template.replaceAll('\\', '/'));
git('config', 'harness.stack', 'frontend-vite-fsd');
cpSync(join(template, 'core', 'harness'), join(top, 'harness'), { recursive: true });
for (const name of ['antipatterns', 'gotchas', '_drafts']) mkdirSync(join(top, 'harness', 'knowledge', name), { recursive: true });
const K = await import(pathToFileURL(join(top, 'harness/hooks/knowledge.mjs')).href);
let bad = 0;
const ok = (name, cond, extra = '') => { if (!cond) bad += 1; console.log(cond ? 'ok ' : 'BAD', name, extra); };
const G = [
  ['src/**/ui/**', 'src/a/b/ui/x.tsx', true], ['src/**/ui/**', 'src/ui/x.tsx', true], ['src/**/*.ts', 'src/a.ts', true], ['src/**/*.ts', 'src/a/b.tsx', false],
  ['src/entities/*/api/**', 'src/entities/user/api/a.ts', true], ['src/entities/*/api/**', 'src/entities/user/x/api/a.ts', false], ['src/{app,pages}/**', 'src/pages/x.ts', true], ['src/{app,pages}/**', 'src/widgets/x.ts', false],
  ['**', 'any/file.md', true], ['src/**/*sidebar*/**', 'src/shared/ui/custom-sidebar/ui/a.tsx', true], ['**/*.test.ts', 'src/a.test.ts', true], ['src/a.b/*.ts', 'src/aXb/c.ts', false], ['src/entities/*/index.ts', 'src/entities/user/index.ts', true]
];
for (const [g, p, w] of G) ok(`glob ${g} ~ ${p}`, K.globToRegExp(g).test(p) === w);
const recs = K.loadRecords(top);
ok('все verified и с путями', recs.length > 0, `записей ${recs.length}`);
ok('нет записей только для Next и backend', !recs.some((r) => /route-helpers|query-schema|ports-boundary|form-keys|auth-readiness/.test(r.id)));
ok('нет draft', !recs.some((r) => r.status !== 'verified'));
for (const p of ['src/entities/user/api/user.service.ts', 'src/entities/user/index.ts', 'src/features/order/publish-order/ui/publish-order.tsx', 'src/widgets/channels/channels/ui/channels.tsx', 'src/shared/lib/x.ts', 'package.json']) {
  const m = K.matchRecords(recs, p); const c = K.pick(m, 3, 4000);
  console.log(`   ${p}: подходит ${m.length}, подставится ${c.length}, символов ${c.map(K.render).join('\n\n').length} → ${c.map((r) => r.name.replace('.md', '')).join(', ')}`);
}
// проект главнее каталога, _drafts не берётся
const dir = join(top, 'harness/knowledge');
const rec = (status, title) => `---\ntype: AntiPattern\ntitle: "${title}"\nscope: project\npaths: ["src/**/ui/**"]\nenforcement: none\nstatus: ${status}\nsource: x\n---\n\n❌ а\n\n✅ б\n`;
mkdirSync(join(dir, '_drafts'), { recursive: true });
writeFileSync(join(dir, 'antipatterns/no-raw-button.md'), rec('verified', 'Проектная версия'));
writeFileSync(join(dir, '_drafts/z.md'), rec('verified', 'Черновик'));
writeFileSync(join(dir, 'gotchas/d.md'), rec('draft', 'Не подтверждено'));
const r2 = K.matchRecords(K.loadRecords(top), 'src/features/a/ui/b.tsx');
ok('проектная запись заменяет каталожную', r2[0].title === 'Проектная версия' && r2.filter((r) => r.name === 'no-raw-button.md').length === 1);
ok('_drafts и draft не подставляются', !r2.some((r) => ['Черновик', 'Не подтверждено'].includes(r.title)));
// проверка шапки на коммите (вместо okf)
const stacks = ['frontend-vite-fsd', 'frontend-next-fsd'];
const projectFiles = ['src/features/a/ui/b.tsx', 'package.json'];
const check = (text) => K.checkRecord(text, { stacks, projectFiles }).join('; ');
ok('шапка: верная запись без ошибок', check(rec('verified', 'Верная')) === '', check(rec('verified', 'Верная')));
ok('шапка: нет шапки', /нет шапки/.test(check('❌ а\n✅ б\n')));
ok('шапка: нет поля paths', /нет поля paths/.test(check(rec('verified', 'Т').replace(/^paths:.*\n/m, ''))));
ok('шапка: опечатка в status', /status «verifed»/.test(check(rec('verifed', 'Т'))));
ok('шапка: неизвестный type', /type «Antipattern»/.test(check(rec('verified', 'Т').replace('AntiPattern', 'Antipattern'))));
ok('шапка: несуществующий стек', /scope «stack:frontend-vite»/.test(check(rec('verified', 'Т').replace('scope: project', 'scope: [stack:frontend-vite]'))));
ok('шапка: кривой enforcement', /enforcement «eslint»/.test(check(rec('verified', 'Т').replace('enforcement: none', 'enforcement: eslint'))));
ok('шапка: paths мимо проекта', /не ловят/.test(check(rec('verified', 'Т').replace('src/**/ui/**', 'app/**/*.vue'))));
ok('шапка: draft мимо проекта — не ошибка', check(rec('draft', 'Т').replace('src/**/ui/**', 'app/**/*.vue')) === '');
ok('шапка: каталог без файлов проекта', K.checkRecord(rec('verified', 'Т').replace('src/**/ui/**', 'app/**'), { stacks }).length === 0);
// MCP
const c = spawn(process.execPath, ['harness/bin/mcp-knowledge.mjs'], { cwd: top, stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; c.stdout.on('data', (d) => { buf += d; });
for (const m of [{ id: 1, method: 'initialize', params: {} }, { method: 'notifications/initialized' }, { id: 2, method: 'tools/list' }, { id: 3, method: 'tools/call', params: { name: 'get_rules', arguments: { files: ['src/entities/new/api/new.service.ts'] } } }, { id: 4, method: 'tools/call', params: { name: 'get_rules', arguments: { files: 'x' } } }, { id: 5, method: 'nope' }]) c.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
c.stdin.write('мусор\n');
await new Promise((r) => setTimeout(r, 2500)); c.stdin.end();
const L = buf.trim().split('\n').map((l) => JSON.parse(l));
ok('MCP: 5 ответов', L.length === 5); ok('MCP: get_rules отдаёт записи', L[2].result.content[0].text.startsWith('### '), L[2].result.content[0].text.length + ' символов'); ok('MCP: ошибка ввода', L[3].result.isError === true); ok('MCP: неизвестный метод', L[4].error.code === -32601);
await new Promise((done) => setTimeout(done, 500));
rmSync(top, { recursive: true, force: true, maxRetries: 5 });
console.log('расхождений:', bad);
