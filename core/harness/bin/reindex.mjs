#!/usr/bin/env node
// Индекс поиска по смыслу (zvec-grep) с журналом. Место — после мержа. Процессы не убивает: говорит, что закрыть.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slash, tryGitClean } from '../githooks/lib.mjs';
import { state, top, unitCwd, units } from './lib.mjs';

// Пока в проекте работает наблюдатель файлов (vite, vitest), обновление индекса падает.
function watchers() {
	if (process.platform !== 'win32') return [];
	const script =
		"Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine } | ForEach-Object { '' + $_.ProcessId + '|' + $_.CommandLine }";
	const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
	// node_modules каждого подпроекта: в репо из нескольких подпроектов vite может работать в любом.
	const roots = units.map((unit) => `${slash(unitCwd(unit)).toLowerCase().replace(/\/+$/, '')}/node_modules/`);
	return out
		.split(/\r?\n/)
		.map((line) => slash(line).toLowerCase())
		.filter((line) => roots.some((root) => line.includes(root) && /\/vite(st)?(\/|\.|\b)/.test(line.slice(line.indexOf(root)))))
		.map((line) => line.split('|')[0]);
}

const open = watchers();
if (open.length) {
	console.log(`в проекте работает vite или vitest (PID ${open.join(', ')}): закрой и запусти снова`);
	process.exit(1);
}

const began = Date.now();
const result = spawnSync('zg --index --mode direct', { cwd: top, encoding: 'utf8', shell: true });
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
const ok = result.status === 0;
const entry = {
	at: new Date().toISOString(),
	commit: tryGitClean(top, ['rev-parse', 'HEAD']),
	files: Number(/(\d+)\s+(?:text\s+)?files?\b/i.exec(output)?.[1]) || null,
	seconds: Math.round((Date.now() - began) / 1000)
};
// Неудачный прогон оставляет прежний индекс рабочим — прежнюю запись не теряем.
if (ok) writeFileSync(join(state, 'reindex.json'), JSON.stringify(entry));
console.log(output.split('\n').slice(-15).join('\n'));
console.log(ok ? `индекс обновлён за ${entry.seconds} с` : 'индекс не обновлён, прежний остался');
process.exit(ok ? 0 : 1);
