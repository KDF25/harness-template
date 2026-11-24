// Агент без флага commit не двигает и не удаляет существующие ветки. Мерж — после «да» владельца: флаг ставит guard-shell.
import { readFileSync } from 'node:fs';
import { hasFlag, isAgent, refuse, tryGit } from './lib.mjs';

// Имя операции git кладёт сам: чужая команда с флагом merge ветку не сдвинет.
const merging = () => /^merge\b/.test(process.env.GIT_REFLOG_ACTION ?? '') && hasFlag('merge');

if (isAgent() && !hasFlag('commit') && !merging()) {
	const moved = readFileSync(0, 'utf8')
		.split('\n')
		.map((line) => line.split(' '))
		.filter(([, , ref]) => ref?.startsWith('refs/heads/'))
		.filter(([, next, ref]) => {
			// Старое значение из stdin не годится: при -f, -D и update-ref git передаёт нули.
			const current = tryGit(['rev-parse', '-q', '--verify', ref]);
			return current && current !== next;
		})
		.map(([, , ref]) => ref.slice('refs/heads/'.length));
	if (moved.length) refuse(`агент двигает ветку вне /commit: ${moved.join(', ')}`, 'ветки двигает владелец');
}
