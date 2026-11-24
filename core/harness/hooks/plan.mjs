// План OpenSpec текущей ветки: сколько закрыто и осталась ли только последняя группа (формат и проверки).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tryGitClean } from '../githooks/lib.mjs';

function readChange(dir, name) {
	const file = join(dir, name, 'tasks.md');
	const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
	const groups = text
		.split(/^## /m)
		.map((group) => [...group.matchAll(/^\s*- \[([ xX])\]/gm)].map(([, mark]) => mark !== ' '))
		.filter((boxes) => boxes.length);
	const boxes = groups.flat();
	return {
		name,
		total: boxes.length,
		done: boxes.filter(Boolean).length,
		// Последняя группа — сама проверка: остальные должны быть закрыты.
		readyForCheck: groups.length > 1 && groups.slice(0, -1).flat().every(Boolean)
	};
}

// Имя изменения = имя ветки без префикса; нет такого — единственное незакрытое.
export function readPlan(top) {
	const dir = join(top, 'openspec', 'changes');
	if (!existsSync(dir)) return { all: [], current: null };
	const branch = (tryGitClean(top, ['symbolic-ref', '--short', '-q', 'HEAD']) ?? '').split('/').at(-1);
	const all = readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name !== 'archive')
		.map(({ name }) => readChange(dir, name));
	const open = all.filter(({ total, done }) => !total || done < total);
	return { all, current: all.find(({ name }) => name === branch) ?? (open.length === 1 ? open[0] : null) };
}
