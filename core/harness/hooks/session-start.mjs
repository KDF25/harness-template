// Закон грузится через @ в CLAUDE.md; здесь только текущее состояние. Обычный вывод становится контекстом сессии.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stateDir, tryGitClean } from '../githooks/lib.mjs';
import { projectDir, root } from './lib.mjs';
import { readPlan } from './plan.mjs';

const status = join(projectDir(), 'harness', 'status.md');
if (existsSync(status)) console.log(readFileSync(status, 'utf8'));

function describe({ name, total, done }, isCurrent) {
	if (!total) return 'план не дописан: задач ещё нет';
	if (done === total) return `закрыты все задачи (${total}); мерж и архив делает владелец`;
	const progress = `закрыто задач ${done} из ${total}`;
	if (!isCurrent) return progress;
	return `${progress}. Продолжить — \`/openspec-apply-change ${name}\`. Ответы владельца и правила уже в openspec/changes/${name}: повторно не спрашивать`;
}

// После /clear это единственная нить к плану.
function printChanges(top) {
	const { all, current } = readPlan(top);
	for (const change of all) console.log(`- Изменение \`${change.name}\`: ${describe(change, change === current)}`);
}

// Индекс поиска по смыслу: по устаревшему поиск молча врёт.
function printIndex(top) {
	const file = join(stateDir(top), 'reindex.json');
	if (!existsSync(file)) return;
	try {
		const { at, commit } = JSON.parse(readFileSync(file, 'utf8'));
		const changed = commit ? tryGitClean(top, ['diff', '--name-only', commit, '--', 'src']) : '';
		const count = (changed ?? '').split('\n').filter(Boolean).length;
		console.log(`- Индекс zvec-grep: ${at.slice(0, 16).replace('T', ' ')} UTC${count ? `, с тех пор изменено файлов в src: ${count}` : ''}`);
	} catch {
		// Битый журнал старту сессии не мешает.
	}
}

const top = root();
if (top) {
	printChanges(top);
	printIndex(top);
}
