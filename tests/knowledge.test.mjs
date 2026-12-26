// Knowledge records and the get_rules MCP: in its own temporary folder, does not touch the project. node tests/knowledge.test.mjs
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
ok('all verified and with paths', recs.length > 0, `records ${recs.length}`);
ok('no records only for Next and backend', !recs.some((r) => /route-helpers|query-schema|ports-boundary|form-keys|auth-readiness/.test(r.id)));
ok('no drafts', !recs.some((r) => r.status !== 'verified'));
for (const p of ['src/entities/user/api/user.service.ts', 'src/entities/user/index.ts', 'src/features/order/publish-order/ui/publish-order.tsx', 'src/widgets/channels/channels/ui/channels.tsx', 'src/shared/lib/x.ts', 'package.json']) {
  const m = K.matchRecords(recs, p); const c = K.pick(m, 4000);
  console.log(`   ${p}: matches ${m.length}, injected ${c.length}, characters ${c.map(K.render).join('\n\n').length} → ${c.map((r) => r.name.replace('.md', '')).join(', ')}`);
}
// only the size budget cuts the list: many short records all get through
const short = Array.from({ length: 30 }, (_, i) => ({ title: `t${i}`, body: 'b' }));
ok('no limit on the number of records', K.pick(short, 12_000).length === 30);
ok('the size budget holds', K.pick(short, 100).map(K.render).join('').length <= 100);
// project outranks catalog, _drafts is not taken
const dir = join(top, 'harness/knowledge');
const rec = (status, title) => `---\ntype: AntiPattern\ntitle: "${title}"\nscope: project\npaths: ["src/**/ui/**"]\nenforcement: none\nstatus: ${status}\nsource: x\n---\n\n❌ a\n\n✅ b\n`;
mkdirSync(join(dir, '_drafts'), { recursive: true });
writeFileSync(join(dir, 'antipatterns/no-raw-button.md'), rec('verified', 'Project version'));
writeFileSync(join(dir, '_drafts/z.md'), rec('verified', 'Draft'));
writeFileSync(join(dir, 'gotchas/d.md'), rec('draft', 'Not confirmed'));
const r2 = K.matchRecords(K.loadRecords(top), 'src/features/a/ui/b.tsx');
ok('a project record replaces a catalog one', r2[0].title === 'Project version' && r2.filter((r) => r.name === 'no-raw-button.md').length === 1);
ok('_drafts and draft are not injected', !r2.some((r) => ['Draft', 'Not confirmed'].includes(r.title)));
// header check at commit (instead of okf)
const stacks = ['frontend-vite-fsd', 'frontend-next-fsd'];
const projectFiles = ['src/features/a/ui/b.tsx', 'package.json'];
const check = (text) => K.checkRecord(text, { stacks, projectFiles }).join('; ');
ok('header: a correct record has no errors', check(rec('verified', 'Correct')) === '', check(rec('verified', 'Correct')));
ok('header: no header', /no --- … --- header/.test(check('❌ a\n✅ b\n')));
ok('header: no paths field', /missing field paths/.test(check(rec('verified', 'T').replace(/^paths:.*\n/m, ''))));
ok('header: typo in status', /status "verifed"/.test(check(rec('verifed', 'T'))));
ok('header: unknown type', /type "Antipattern"/.test(check(rec('verified', 'T').replace('AntiPattern', 'Antipattern'))));
ok('header: nonexistent stack', /scope "stack:frontend-vite"/.test(check(rec('verified', 'T').replace('scope: project', 'scope: [stack:frontend-vite]'))));
ok('header: malformed enforcement', /enforcement "eslint"/.test(check(rec('verified', 'T').replace('enforcement: none', 'enforcement: eslint'))));
ok('header: paths miss the project', /match no project file/.test(check(rec('verified', 'T').replace('src/**/ui/**', 'app/**/*.vue'))));
ok('header: a draft missing the project is not an error', check(rec('draft', 'T').replace('src/**/ui/**', 'app/**/*.vue')) === '');
ok('header: catalog without project files', K.checkRecord(rec('verified', 'T').replace('src/**/ui/**', 'app/**'), { stacks }).length === 0);
// MCP
const c = spawn(process.execPath, ['harness/bin/mcp-knowledge.mjs'], { cwd: top, stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; c.stdout.on('data', (d) => { buf += d; });
for (const m of [{ id: 1, method: 'initialize', params: {} }, { method: 'notifications/initialized' }, { id: 2, method: 'tools/list' }, { id: 3, method: 'tools/call', params: { name: 'get_rules', arguments: { files: ['src/entities/new/api/new.service.ts'] } } }, { id: 4, method: 'tools/call', params: { name: 'get_rules', arguments: { files: 'x' } } }, { id: 5, method: 'nope' }]) c.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
c.stdin.write('garbage\n');
await new Promise((r) => setTimeout(r, 2500)); c.stdin.end();
const L = buf.trim().split('\n').map((l) => JSON.parse(l));
ok('MCP: 5 replies', L.length === 5); ok('MCP: get_rules returns records', L[2].result.content[0].text.startsWith('### '), L[2].result.content[0].text.length + ' characters'); ok('MCP: input error', L[3].result.isError === true); ok('MCP: unknown method', L[4].error.code === -32601);
await new Promise((done) => setTimeout(done, 500));
rmSync(top, { recursive: true, force: true, maxRetries: 5 });
console.log('mismatches:', bad);
