// Общее для хуков Claude Code.
import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasFlag, stateDir, tryGitClean } from '../githooks/lib.mjs';

export const input = () => JSON.parse(readFileSync(0, 'utf8'));
export const projectDir = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();
// Флаги привязаны к корню сессии, а не к текущей папке агента: он мог сделать cd.
export const root = () => tryGitClean(projectDir(), ['rev-parse', '--show-toplevel']);

const config = (dir, key) => tryGitClean(dir, ['config', '--get', key]);
export const harnessDir = (top) => config(top, 'harness.dir');
export const templatePath = (top) => config(top, 'harness.template');

// /commit коммитит три репо, и хук каждого ищет флаг под ключом своей папки.
export function flagKeys(name, top) {
	if (name !== 'commit') return [top];
	const harness = harnessDir(top);
	const main = harness ? config(harness, 'core.worktree') : null;
	return [...new Set([top, main, templatePath(top)].filter(Boolean))];
}

export function setFlag(name, top) {
	for (const key of flagKeys(name, top)) {
		const dir = stateDir(key);
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, name), new Date().toISOString());
	}
}

export function clearFlag(name, top) {
	for (const key of flagKeys(name, top)) rmSync(join(stateDir(key), name), { force: true });
}

export const flagged = (name) => {
	const top = root();
	return Boolean(top) && hasFlag(name, top);
};

export function decide(permissionDecision, reason) {
	console.log(
		JSON.stringify({
			hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason: `harness: ${reason}` }
		})
	);
	process.exit(0);
}

const CONTEXT_LIMIT = 150_000;
const TAIL = 512 * 1024;

// Сколько контекста ушло в последний запрос: по хвосту транскрипта. Формат не документирован — не прочитали, молчим.
function contextSize(transcript) {
	try {
		const file = openSync(transcript, 'r');
		try {
			const { size } = fstatSync(file);
			const buffer = Buffer.alloc(Math.min(size, TAIL));
			readSync(file, buffer, 0, buffer.length, size - buffer.length);
			for (const line of buffer.toString('utf8').split('\n').reverse()) {
				if (!line.includes('"usage"')) continue;
				try {
					const { isSidechain, message } = JSON.parse(line);
					const usage = !isSidechain && message?.usage;
					if (usage) return (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
				} catch {
					// Первая строка хвоста обрезана.
				}
			}
		} finally {
			closeSync(file);
		}
	} catch {
		// Нет транскрипта.
	}
	return 0;
}

// Только предупреждение: решает владелец.
export function warnContext(transcript) {
	const size = contextSize(transcript);
	if (size <= CONTEXT_LIMIT) return;
	const text = `контекст ${Math.round(size / 1000)} тыс., реализация с ним дорогая: лучше /clear и «продолжай» — план лежит в openspec/changes`;
	console.log(JSON.stringify({ systemMessage: `harness: ${text}` }));
}
