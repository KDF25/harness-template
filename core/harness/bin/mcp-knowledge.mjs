#!/usr/bin/env node
// The harness's private MCP: rules for files on the agent's request. No dependencies or network, stdio (JSON-RPC line by line).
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
		'Verified project and stack rules and antipatterns for the given files. Call before creating new files: when existing files are read, the rules are injected automatically.',
	inputSchema: {
		type: 'object',
		properties: { files: { type: 'array', items: { type: 'string' }, description: 'Paths from the project root, including files not created yet' } },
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
	if (!chosen.length) return 'No rules for these files.';
	const rest = all.length - chosen.length;
	return chosen.map(render).join('\n\n') + (rest > 0 ? `\n\nDid not fit: ${rest}. Ask for fewer files.` : '');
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
			return { isError: true, content: [{ type: 'text', text: 'files must be an array of strings' }] };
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
	// Notifications (no id) need no reply.
	if (message.id === undefined) return;
	let reply;
	try {
		const result = handle(message);
		reply = result ? { result } : { error: { code: -32601, message: `no method ${message.method}` } };
	} catch (error) {
		reply = { error: { code: -32603, message: String(error.message) } };
	}
	process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: message.id, ...reply })}\n`);
});
