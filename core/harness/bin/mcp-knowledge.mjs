#!/usr/bin/env node
// Приватный MCP харнеса: правила под файлы по запросу агента. Без зависимостей и сети, stdio (JSON-RPC построчно).
import { createInterface } from 'node:readline';
import { isAbsolute, relative } from 'node:path';
import { slash, tryGitClean } from '../githooks/lib.mjs';
import { knowledgeUnits, loadRecords, matchRecords, pick, render } from '../hooks/knowledge.mjs';

const LIMIT = 12;
const MAX_CHARS = 12_000;
const top = tryGitClean(process.cwd(), ['rev-parse', '--show-toplevel']);

const TOOL = {
	name: 'get_rules',
	description:
		'Подтверждённые правила и антипаттерны проекта и стека для указанных файлов. Вызывать перед созданием новых файлов: при чтении существующих правила подставляются сами.',
	inputSchema: {
		type: 'object',
		properties: { files: { type: 'array', items: { type: 'string' }, description: 'Пути от корня проекта, в том числе ещё не созданные' } },
		required: ['files']
	}
};

function getRules(files) {
	const units = knowledgeUnits(top);
	const records = loadRecords(top, units);
	const found = new Map();
	for (const file of files) {
		const path = slash(isAbsolute(file) ? relative(top, file) : file).replace(/^\.\//, '');
		for (const record of matchRecords(records, path, units)) found.set(record.id, record);
	}
	const all = [...found.values()];
	const chosen = pick(all, LIMIT, MAX_CHARS);
	if (!chosen.length) return 'Правил для этих файлов нет.';
	const rest = all.length - chosen.length;
	return chosen.map(render).join('\n\n') + (rest > 0 ? `\n\nНе поместилось: ${rest}. Запроси меньше файлов.` : '');
}

function handle({ method, params }) {
	if (method === 'initialize') {
		return { protocolVersion: params?.protocolVersion ?? '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'knowledge', version: '1.0.0' } };
	}
	if (method === 'ping') return {};
	if (method === 'tools/list') return { tools: [TOOL] };
	if (method === 'tools/call' && params?.name === TOOL.name) {
		const files = params.arguments?.files;
		if (!Array.isArray(files) || !files.every((file) => typeof file === 'string')) {
			return { isError: true, content: [{ type: 'text', text: 'files — массив строк' }] };
		}
		return { content: [{ type: 'text', text: getRules(files) }] };
	}
	return null;
}

createInterface({ input: process.stdin }).on('line', (line) => {
	let message;
	try {
		message = JSON.parse(line);
	} catch {
		return;
	}
	// Уведомления (без id) ответа не требуют.
	if (message.id === undefined) return;
	let reply;
	try {
		const result = handle(message);
		reply = result ? { result } : { error: { code: -32601, message: `нет метода ${message.method}` } };
	} catch (error) {
		reply = { error: { code: -32603, message: String(error.message) } };
	}
	process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, ...reply })}\n`);
});
