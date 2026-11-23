// Агент прочитал файл → записи знания под этот файл в контекст. Каждая запись — один раз на контекст:
// у основного агента и у каждого субагента учёт свой, потому что и контекст у каждого свой.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { slash } from '../githooks/lib.mjs';
import { loadRecords, matchRecords, pick, render } from './knowledge.mjs';
import { addContext, injectedFile, input, root } from './lib.mjs';

const LIMIT = 3;
const MAX_CHARS = 4000;

const { tool_input: tool, session_id: session, agent_id: agent } = input();
const top = root();
const path = top && tool?.file_path ? slash(relative(top, tool.file_path)) : '';

if (path && !path.startsWith('..') && !path.startsWith('harness/')) {
	const file = injectedFile(top, session, agent);
	const given = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
	const matched = matchRecords(loadRecords(top), path).filter((record) => !given.includes(record.id));
	const chosen = pick(matched, LIMIT, MAX_CHARS);
	if (chosen.length) {
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, JSON.stringify([...given, ...chosen.map((record) => record.id)]));
		addContext('PostToolUse', `Правила проекта для ${path}:\n\n${chosen.map(render).join('\n\n')}`);
	}
}
