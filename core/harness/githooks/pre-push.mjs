// git pre-push: агент → отказ всегда (пушит владелец). Проект: пушит и харнес в origin main (бэкап, сбой
// не блокирует), пуш main → полный набор. Харнес и шаблон — больше ничего: без рекурсии и повторного набора.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gitClean, isAgent, refuse, role, runCheck, toplevel, tryGit, tryGitClean } from './lib.mjs';

if (isAgent()) refuse('агент не пушит', 'пушит владелец из своего терминала');

// У харнеса и шаблона больше проверок нет — иначе рекурсия и повторный полный набор.
if (role() === 'project') {
	const refs = readFileSync(0, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => line.split(' '));
	const isMain = refs.some(([, local, remote]) => remote === 'refs/heads/main' && !/^0+$/.test(local));
	if (isMain) runCheck(toplevel());

	const harness = tryGit(['config', '--get', 'harness.dir']);
	const warn = (reason) => console.error(`\n!!! harness НЕ сохранён: ${reason}. Пуш проекта не остановлен.\n`);
	if (!harness || !existsSync(join(harness, '.git'))) {
		warn('нет harness.dir');
	} else if (!tryGitClean(harness, ['remote', 'get-url', 'origin'])) {
		warn('у репо обвязки нет origin');
	} else {
		try {
			gitClean(harness, ['push', '-q', 'origin', 'main']);
		} catch (error) {
			warn(String(error.stderr || error.message).trim().split('\n')[0]);
		}
	}
}
