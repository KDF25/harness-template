// ESLint изменённого файла (конфиг харнеса) → в контекст агента сразу после правки.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cleanEnv, lintArgs, slash } from '../githooks/lib.mjs';
import { addContext, input, root } from './lib.mjs';

const MAX_LINES = 20;
const file = String(input().tool_input?.file_path ?? '');
const top = root();
const path = top ? slash(relative(top, file)) : '';
const eslint = top ? join(top, 'node_modules', 'eslint', 'bin', 'eslint.js') : '';

if (/^src\/.*\.tsx?$/.test(path) && existsSync(file) && existsSync(eslint)) {
	const result = spawnSync(process.execPath, [eslint, ...lintArgs(top), '--no-warn-ignored', '-f', 'json', path], {
		cwd: top,
		env: cleanEnv(),
		encoding: 'utf8',
		timeout: 50_000,
		maxBuffer: 32 * 1024 * 1024
	});
	let messages = [];
	try {
		messages = JSON.parse(result.stdout).flatMap((item) => item.messages);
	} catch {
		messages = [{ line: 0, severity: 2, message: `ESLint не отработал: ${String(result.stderr || result.error || '').slice(0, 200)}` }];
	}
	if (messages.length) {
		const lines = messages
			.sort((a, b) => b.severity - a.severity)
			.slice(0, MAX_LINES)
			.map((item) => `${path}:${item.line} ${item.severity === 2 ? 'ошибка' : 'предупреждение'} ${item.message} (${item.ruleId ?? '—'})`);
		const rest = messages.length - lines.length;
		addContext('PostToolUse', `ESLint:\n${lines.join('\n')}${rest > 0 ? `\n… ещё ${rest}` : ''}`);
	}
}
