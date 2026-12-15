#!/usr/bin/env node
// Semantic search index (zvec-grep) with a log. Run after a merge. Does not kill processes: says what to close.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { slash, tryGitClean } from '../githooks/lib.mjs';
import { state, top, unitCwd, units } from './lib.mjs';

// While a file watcher (vite, vitest) runs in the project, updating the index fails.
function watchers() {
	if (process.platform !== 'win32') return [];
	const script =
		"Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine } | ForEach-Object { '' + $_.ProcessId + '|' + $_.CommandLine }";
	const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
	// node_modules of each subproject: in a repo with several subprojects vite may run in any of them.
	const roots = units.map((unit) => `${slash(unitCwd(unit)).toLowerCase().replace(/\/+$/, '')}/node_modules/`);
	return out
		.split(/\r?\n/)
		.map((line) => slash(line).toLowerCase())
		.filter((line) => roots.some((root) => line.includes(root) && /\/vite(st)?(\/|\.|\b)/.test(line.slice(line.indexOf(root)))))
		.map((line) => line.split('|')[0]);
}

const open = watchers();
if (open.length) {
	console.log(`vite or vitest is running in the project (PID ${open.join(', ')}): close it and run again`);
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
// A failed run leaves the previous index working: the previous entry is not lost.
if (ok) writeFileSync(join(state, 'reindex.json'), JSON.stringify(entry));
console.log(output.split('\n').slice(-15).join('\n'));
console.log(ok ? `index updated in ${entry.seconds} s` : 'index not updated, the previous one stays');
process.exit(ok ? 0 : 1);
