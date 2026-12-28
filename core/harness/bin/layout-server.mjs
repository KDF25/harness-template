#!/usr/bin/env node
// Holds the project's dev server for layout.mjs: when layout.mjs ends in any way (killed too), its pipe closes and the server is stopped.
//   node harness/bin/layout-server.mjs <node arguments of the server>
import { execFileSync, spawn } from 'node:child_process';

const windows = process.platform === 'win32';
const server = spawn(process.execPath, process.argv.slice(2), { stdio: ['ignore', 'inherit', 'inherit'], detached: !windows });
function stop() {
	try {
		if (windows) execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
		else process.kill(-server.pid, 'SIGKILL');
	} catch {
		// Already stopped.
	}
	process.exit(1);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
process.stdin.on('end', stop).on('error', stop).resume();
server.on('exit', (status) => process.exit(status ?? 1));
