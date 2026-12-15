// Shared by the Claude Code hooks.
import { closeSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hasFlag, stateDir, tryGitClean } from '../githooks/lib.mjs';

export const input = () => JSON.parse(readFileSync(0, 'utf8'));
// Harness code the agent does not edit: it comes from the template (install.mjs update) and acts at once, without a commit.
// Paths relative to the project root. The same list is in shell-rules.mjs (PROTECTED_PATH) for shell commands.
export const PROTECTED = /^(harness\/(hooks|githooks|bin|lint)\/|\.claude\/(settings[\w.]*\.json|agents\/|skills\/)|\.agents\/skills\/)/;
export const projectDir = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();
// Flags are tied to the session root, not the agent's current folder: it may have run cd.
export const root = () => tryGitClean(projectDir(), ['rev-parse', '--show-toplevel']);

const config = (dir, key) => tryGitClean(dir, ['config', '--get', key]);
export const harnessDir = (top) => config(top, 'harness.dir');
export const templatePath = (top) => config(top, 'harness.template');

// /commit commits three repos, and each repo's hook looks for the flag under its own folder key.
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

// How much context went into the last request: from the transcript tail. The format is undocumented: if unreadable, stay silent.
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
					// The first line of the tail is truncated.
				}
			}
		} finally {
			closeSync(file);
		}
	} catch {
		// No transcript.
	}
	return 0;
}

// Warning only: the owner decides.
export function warnContext(transcript) {
	const size = contextSize(transcript);
	if (size <= CONTEXT_LIMIT) return;
	const text = `context ${Math.round(size / 1000)}k tokens, implementation with it is expensive: better /clear and "continue", the plan is in openspec/changes`;
	console.log(JSON.stringify({ systemMessage: `harness: ${text}` }));
}
