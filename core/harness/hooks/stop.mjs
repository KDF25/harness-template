// Ничего не проверяет, только снимает флаги и счётчики повторов: остановка и есть «сообщил владельцу».
// /commit может идти несколько ответов: его флаг живёт до последнего коммита
// (коммит харнеса позже флага и catalog без правок) или 30 минут.
import { existsSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stateDir, tryGitClean } from '../githooks/lib.mjs';
import { clearFlag, harnessDir, root, templatePath } from './lib.mjs';

const top = root();
if (top) {
	for (const name of ['check', 'e2e', 'review', 'force', 'merge']) clearFlag(name, top);
	rmSync(join(stateDir(top), 'loop.json'), { force: true });

	const flag = join(stateDir(top), 'commit');
	const harness = harnessDir(top);
	if (existsSync(flag) && harness) {
		const committed = Number(tryGitClean(harness, ['log', '-1', '--format=%ct']) ?? 0) * 1000;
		const template = templatePath(top);
		const pending = template ? tryGitClean(template, ['status', '--porcelain', '--', 'catalog']) : '';
		// Время коммита — с точностью до секунды.
		if (committed >= Math.floor(statSync(flag).mtimeMs / 1000) * 1000 && !pending) clearFlag('commit', top);
	}
}
