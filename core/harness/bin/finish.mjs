#!/usr/bin/env node
// Финиш без нейронки, из терминала владельца: формат, быстрая проверка, коммит его сообщением.
//   node harness/bin/finish.mjs "feat: …" src/a.ts src/b.ts   — эти файлы
//   node harness/bin/finish.mjs "feat: …" --yes               — всё изменённое в рабочей папке
// --force — коммит и при красной проверке. Git-хуки (следы обвязки, секреты, соавторство) работают всегда. Не пушит.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { gitClean, inUnit, isAgent, refuse, slash, unitOf } from '../githooks/lib.mjs';
import { bin, kindOf, top, unitCwd, units } from './lib.mjs';

if (isAgent()) refuse('finish запускает владелец из своего терминала', 'агент коммитит через /commit');

const FLAGS = ['--yes', '--force'];
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const [message, ...paths] = args.filter((arg) => !FLAGS.includes(arg));
const unknown = paths.find((arg) => arg.startsWith('-'));
if (unknown) refuse(`неизвестный флаг ${unknown}`, `есть только ${FLAGS.join(' и ')}`);
if (!message || message.startsWith('-')) refuse('нет сообщения', 'node harness/bin/finish.mjs "feat: что сделано" <файлы> | --yes');

// «статус путь»; у переименования следом идёт старое имя — оно тоже в коммит.
const changed = [];
const parts = gitClean(top, ['status', '--porcelain', '-z', '--untracked-files=all']).split('\0').filter(Boolean);
for (let i = 0; i < parts.length; i += 1) {
	changed.push(parts[i].slice(3));
	if (/^(R|C|.R|.C)/.test(parts[i])) changed.push(parts[(i += 1)]);
}
if (!changed.length) refuse('нечего коммитить');

const named = paths.map((path) => slash(relative(top, isAbsolute(path) ? path : resolve(path))));
const wrong = named.filter((file) => !changed.includes(file));
if (wrong.length) refuse(`нет изменений в ${wrong.join(', ')}`, 'файлы — поимённо, без папок и масок');
const files = named.length ? named : changed;

console.log(`сообщение: ${message}`);
for (const file of files) console.log(`  ${file}`);
if (!named.length && !has('--yes')) {
	console.log('\nничего не сделано: назови файлы или добавь --yes');
	process.exit(1);
}

// Формат — по подпроектам: Node — prettier по formatPattern, commands — format.cmd по format.pattern (пути от папки подпроекта).
for (const unit of units) {
	const own = files.filter((file) => unitOf(units, file) === unit && existsSync(join(top, file))).map((file) => inUnit(unit, file));
	const commands = kindOf(unit) === 'commands';
	const pattern = commands ? unit.format?.pattern : unit.formatPattern;
	const format = pattern ? own.filter((file) => new RegExp(pattern).test(file)) : [];
	for (let i = 0; i < format.length; i += 100) {
		const list = format.slice(i, i + 100);
		const [exe, ...rest] = commands ? [...unit.format.cmd, ...list] : [process.execPath, bin(unit, 'prettier/bin/prettier.cjs'), '--write', '--log-level', 'warn', ...list];
		if (spawnSync(exe, rest, { cwd: unitCwd(unit), stdio: 'inherit' }).status !== 0) console.log('не удалось отформатировать файлы выше');
	}
}

const check = spawnSync(process.execPath, [join(top, 'harness', 'bin', 'check.mjs')], { cwd: top, stdio: 'inherit' });
if (check.status !== 0 && !has('--force')) {
	console.log('\nпроверка красная, коммита нет; коммитить всё равно — --force');
	process.exit(1);
}

// Только эти файлы: чужое, что уже лежит в индексе, в коммит не попадёт.
const git = (list) => execFileSync('git', list, { cwd: top, stdio: 'inherit' });
try {
	git(['add', '-A', '--', ...files]);
	git(['commit', '-m', message, '--', ...files]);
} catch {
	process.exit(1);
}
console.log('\nзакоммичено. Пуш — за тобой.');
