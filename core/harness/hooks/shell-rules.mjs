// Разбор команды агента. Настоящая защита — git-хуки; здесь то, что их обходит, и то, что портит рабочую папку.
// Это разбор строки: обход через скрипт возможен, задача — не дать нарушить правило случайно.
const GIT = String.raw`\bgit(?:\.exe)?(?:\s+(?:-[cC]\s+\S+|--(?:git-dir|work-tree|namespace)(?:=|\s+)\S+|-\S+))*\s+`;
const PM = String.raw`\b(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+`;
const git = (names) => new RegExp(`${GIT}(?:${names})(?![-\\w])`);

const unquote = (command) => command.replace(/'[^']*'|"[^"]*"/g, '""');
// Аргументы команды до конца простой команды (до |, ;, &, перевода строки).
const tail = (command, pattern) => {
	const match = pattern.exec(command);
	return match ? /^[^|;&\n]*/.exec(command.slice(match.index + match[0].length))[0] : null;
};

function runsAllTests(command) {
	const script = tail(command, new RegExp(`${PM}(?:run\\s+)?(?:test|t)(?![-:\\w])`));
	if (script !== null && !/\s--\s+\S*[./\\]/.test(script)) return true;
	const args = tail(command, /\bvitest(?:\.mjs)?(?![-\w./\\])/);
	if (args === null || /--(help|version)\b/.test(args)) return false;
	const files = args
		.split(/\s+/)
		.filter((word) => word && !word.startsWith('-') && !['run', 'watch', 'dev', 'related', 'bench', 'list'].includes(word))
		.filter((word) => !/^\d*>/.test(word) && word !== '""');
	return files.length === 0;
}

const isPrettierWrite = (command) => /\bprettier\b/.test(command);

// [условие(команда, команда без кавычек, флаг), причина]
const DENY = [
	[(c) => /--no-verify(?![-\w])/.test(c), 'обход git-хуков (--no-verify)'],
	[(c, plain) => new RegExp(`${GIT}commit\\b[^|;&\\n]*\\s-[a-zA-Z]*n[a-zA-Z]*(?![-\\w])`).test(plain), 'обход git-хуков (commit -n)'],
	[(c) => /core\.hookspath/i.test(c), 'core.hooksPath трогать нельзя'],
	[(c) => /GIT_CONFIG_(COUNT|KEY|VALUE|PARAMETERS|GLOBAL|SYSTEM)/.test(c), 'подмена конфига git через окружение'],
	[
		(c) =>
			/\bconfig\b[^|;&\n]*(--(unset|unset-all|add|replace-all|edit|remove-section)|\s(set|unset)\s)[^|;&\n]*\bharness\./.test(c) ||
			/\bconfig\b[^|;&\n]*\bharness\.\w+["']?[ \t]+(?![|;&)"'`<>]|$)\S/.test(c),
		'git config harness.* менять нельзя'
	],
	[
		(c) =>
			/\b(CLAUDECODE|HARNESS_AGENT)\s*=/.test(c) ||
			/\b(unset|env\s+-u|Remove-Item|Clear-Item|SetEnvironmentVariable)\b[^|;&\n]*\b(CLAUDECODE|HARNESS_AGENT)\b/i.test(c) ||
			/\benv\s+(-i|--ignore-environment)(?![-\w])/.test(c),
		'подмена маркера агента'
	],
	[(c) => /\.harness-state/.test(c), 'папка флагов закрыта для агента'],
	[
		(c) => /--(suppress-(all|rule)|prune-suppressions)(?![-\w])/.test(c) || /(>|\btee\b|\bsed\s+-i|\b(cp|mv|rm|Set-Content|Out-File|Add-Content|Copy-Item|Move-Item|Remove-Item)\b)[^|;&\n]*suppressions\.json/i.test(c),
		'список старых нарушений линтера пополняет только владелец'
	],
	[(c) => git('push').test(c), 'пушит только владелец'],
	[
		(c, plain, flag) => git('merge|rebase|cherry-pick|revert|pull|am').test(plain) && !/--(abort|quit)\b/.test(plain) && !flag('commit'),
		'ветки двигает владелец (merge, rebase, cherry-pick, revert, pull, am)'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:install|i|add|uninstall|remove|rm|update|upgrade|link)(?![-\\w:])`).test(plain),
		'зависимости не ставить — напиши владельцу в блокеры'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:run(?:-script)?\\s+)?(?:(?:build|codegen)(?::[\\w:-]+)?|format)(?![-\\w:])`).test(plain),
		'скрипт меняет файлы проекта (build, format, codegen)'
	],
	[
		(c, plain, flag) => /(^|\s)--(fix|write)(?![-\w])/.test(plain) && !(isPrettierWrite(plain) && !/--fix(?![-\w])/.test(plain) && flag('commit')),
		'проверки только без записи (--fix, --write); форматирует /commit'
	],
	[
		(c, plain, flag) => /harness[/\\]bin[/\\]check\.mjs/.test(c) && !/check\.mjs["']?\s+--status\b/.test(c) && !flag('check'),
		'набор проверок запускает владелец: /check'
	],
	[(c, plain, flag) => runsAllTests(plain) && !flag('check'), 'все тесты — только в /check; в процессе — тесты тронутых файлов'],
	[
		(c, plain, flag) => (/\bplaywright\s+test\b/.test(plain) || new RegExp(`${PM}(?:run\\s+)?test:e2e`).test(plain)) && !flag('e2e'),
		'e2e запускает владелец: /e2e'
	]
];

const ASK = [
	[(c, plain) => new RegExp(`${GIT}reset\\b[^|;&\\n]*--(hard|merge|keep)\\b`).test(plain), 'git reset --hard стирает незакоммиченное'],
	[(c, plain) => new RegExp(`${GIT}checkout\\b[^|;&\\n]*(\\s--(\\s|$)|\\s\\.(\\s|$)|\\s-f\\b|\\s--force\\b)`).test(plain), 'git checkout стирает правки файлов'],
	[
		(c, plain) => {
			const args = tail(plain, git('restore'));
			return args !== null && !(/--staged\b|\s-S\b/.test(args) && !/--worktree\b|\s-W\b/.test(args));
		},
		'git restore стирает правки файлов'
	],
	[(c, plain) => git('clean').test(plain) && !/\s(-[a-zA-Z]*n[a-zA-Z]*|--dry-run)\b/.test(plain), 'git clean удаляет файлы, в том числе обвязку'],
	[(c, plain) => new RegExp(`${GIT}stash\\s+(drop|clear)\\b`).test(plain), 'git stash drop/clear удаляет отложенное'],
	[(c, plain) => /\bopenspec\s+archive\b/.test(plain), 'архив изменения — после мержа в main']
];

// Для таблицы «Запрещено механически» в INVARIANTS.md.
export const denyReasons = DENY.map(([, reason]) => reason);
export const askReasons = ASK.map(([, reason]) => reason);

export function judge(command, flag) {
	const plain = unquote(command);
	const denied = DENY.find(([test]) => test(command, plain, flag));
	if (denied) return { decision: 'deny', reason: `${denied[1]}. Не обходить: сообщи владельцу и остановись` };
	const asked = ASK.find(([test]) => test(command, plain, flag));
	return asked ? { decision: 'ask', reason: asked[1] } : null;
}
