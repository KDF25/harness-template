// Общее для хуков Claude Code.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

// Какие записи знания уже выданы в этом контексте: основному агенту или субагенту.
export const injectedFile = (top, session, agent) => {
	const name = [session, agent].filter(Boolean).map((part) => String(part).replace(/[^\w-]/g, '')).join('--');
	return join(stateDir(top), 'injected', `${name}.json`);
};

export function decide(permissionDecision, reason) {
	console.log(
		JSON.stringify({
			hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason: `harness: ${reason}` }
		})
	);
	process.exit(0);
}

export function addContext(hookEventName, additionalContext) {
	console.log(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));
}
