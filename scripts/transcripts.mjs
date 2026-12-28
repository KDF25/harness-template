// Reading Claude Code transcripts: shared by metrics.mjs and collect.mjs. Reads only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const template = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOTS = [join(template, '..', 'transcripts'), join(homedir(), '.claude', 'projects')];

export const readLines = (file) =>
	readFileSync(file, 'utf8')
		.split('\n')
		.filter(Boolean)
		.flatMap((line) => {
			try {
				return [JSON.parse(line)];
			} catch {
				return [];
			}
		});

let files;
// The session transcripts of all roots, without subagents.
export const listTranscripts = () =>
	(files ??= ROOTS.filter(existsSync).flatMap((root) =>
		readdirSync(root, { recursive: true })
			.map(String)
			.filter((name) => name.endsWith('.jsonl') && !name.includes('subagents'))
			.map((name) => join(root, name))
	));

// A session continued after it was copied is longer in one of the places. A transcript only grows, so the largest file is the fullest.
export function findTranscript(id) {
	const [fullest] = listTranscripts()
		.filter((file) => basename(file) === `${id}.jsonl`)
		.map((file) => ({ file, size: statSync(file).size }))
		.toSorted((a, b) => b.size - a.size);
	if (!fullest) throw new Error(`no transcript ${id} in ${ROOTS.join(', ')}`);
	return fullest.file;
}

export const at = (row) => Date.parse(row.timestamp);
export const content = (row) => (Array.isArray(row.message?.content) ? row.message.content : []);
export const textOf = (row) => (typeof row.message?.content === 'string' ? row.message.content : content(row).filter((part) => part.type === 'text').map((part) => part.text).join('\n'));
export const isNotice = (row) => /<task-notification>/.test(textOf(row));
// A command's output and a notification are also "user": the owner's words are only text without them.
export const isOwner = (row) => row.type === 'user' && !row.isMeta && !row.isCompactSummary && !isNotice(row) && textOf(row).trim() !== '';
