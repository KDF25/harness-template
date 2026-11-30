// Разбор команды агента. Настоящая защита — git-хуки; здесь то, что их обходит, и то, что портит рабочую папку.
// Это разбор строки: обход через скрипт возможен, задача — не дать нарушить правило случайно.
const GIT = String.raw`\bgit(?:\.exe)?(?:\s+(?:-[cC]\s+\S+|--(?:git-dir|work-tree|namespace)(?:=|\s+)\S+|-\S+))*\s+`;
const PM = String.raw`\b(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+`;
// Зависимости Python: uv add/remove, pip install, poetry add. uv sync (из lock) — как npm ci, можно.
const PY_DEPS = /\b(?:uv(?:\.exe)?\s+(?:add|remove|pip\s+(?:install|uninstall))|pip3?(?:\.exe)?\s+(?:install|uninstall)|python3?(?:\.exe)?\s+-m\s+pip\s+(?:install|uninstall)|poetry\s+(?:add|remove))(?![-\w])/;
const git = (names) => new RegExp(`${GIT}(?:${names})(?![-\\w])`);

// Тело heredoc, которое cat или tee пишет в файл, — текст, а не команды. Только с кавычками у метки (без подстановок) и без конвейера дальше.
const HEREDOC = /(^|[\n;&(]\s*)((?:cat|tee)\b[^\n|]*<<-?[ \t]*(['"])(\w+)\3[^\n|]*\n)[\s\S]*?\n[ \t]*\4(?=[ \t]*(?:\n|$))/g;
const dropText = (command) => command.replace(HEREDOC, '$1$2');

const unquote = (command) => command.replace(/'[^']*'|"[^"]*"/g, '""');
// Аргументы команды до конца простой команды (до |, ;, &, перевода строки).
const tail = (command, pattern) => {
	const match = pattern.exec(command);
	return match ? /^[^|;&\n]*/.exec(command.slice(match.index + match[0].length))[0] : null;
};

// Слова-аргументы: без флагов, перенаправлений и пустых кавычек.
const words = (args) => args.split(/\s+/).filter((word) => word && !word.startsWith('-') && !/^\d*>/.test(word) && word !== '""');

function runsAllTests(command) {
	const script = tail(command, new RegExp(`${PM}(?:run\\s+)?(?:test|t)(?![-:\\w])`));
	if (script !== null && !/\s--\s+\S*[./\\]/.test(script)) return true;
	// pytest без файлов (uv run pytest, python -m pytest) — весь набор.
	const pytest = tail(command, /\bpytest(?:\.exe)?(?![-\w./\\])/);
	if (pytest !== null && !/--(help|version)\b/.test(pytest) && !words(pytest).length) return true;
	const args = tail(command, /\bvitest(?:\.mjs)?(?![-\w./\\])/);
	if (args === null || /--(help|version)\b/.test(args)) return false;
	const files = args
		.split(/\s+/)
		.filter((word) => word && !word.startsWith('-') && !['run', 'watch', 'dev', 'related', 'bench', 'list'].includes(word))
		.filter((word) => !/^\d*>/.test(word) && word !== '""');
	return files.length === 0;
}

// Запись разрешена только prettier и только в поимённо названные файлы задачи: без масок, папок и подстановок.
function writesOnlyOwn(command, isOwn) {
	const calls = [...command.matchAll(/\bprettier\b[^|;&\n]*/g)].map(([text]) => text);
	const rest = calls.reduce((text, call) => text.replace(call, ' '), command);
	if (/(^|\s)--write(?![-\w])/.test(unquote(rest))) return false;
	return calls
		.filter((call) => /\s--write(?![-\w])/.test(call))
		.every((call) => {
			const words = (call.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((word) => word.replace(/^["']|["']$/g, ''));
			const files = words.slice(1).filter((word) => word && !word.startsWith('-') && !/^\d*>/.test(word) && !/prettier\.c?js$/.test(word));
			return files.length > 0 && files.every((file) => !/[*?{}$`]/.test(file) && isOwn(file));
		});
}

// ruff format пишет без --write: разрешено только поимённо и только в свои файлы; --check и --diff ничего не пишут.
function ruffFormatsOther(command, isOwn) {
	return [...command.matchAll(/\bruff(?:\.exe)?\s+format\b[^|;&\n]*/g)].some(([call]) => {
		if (/\s--(check|diff)(?![-\w])/.test(call)) return false;
		const files = (call.match(/"[^"]*"|'[^']*'|\S+/g) ?? [])
			.slice(2)
			.map((word) => word.replace(/^["']|["']$/g, ''))
			.filter((word) => word && !word.startsWith('-') && !/^\d*>/.test(word));
		return !files.length || !files.every((file) => /\.pyi?$/.test(file) && !/[*?{}$`]/.test(file) && isOwn(file));
	});
}

// [условие(команда, команда без кавычек, флаг, свой файл), причина, что делать вместо]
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
		(c, plain, flag) => git('rebase|cherry-pick|revert|pull|am').test(plain) && !/--(abort|quit)\b/.test(plain) && !flag('commit'),
		'ветки двигает владелец (rebase, cherry-pick, revert, pull, am)'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:install|i|add|uninstall|remove|rm|update|upgrade|link)(?![-\\w:])`).test(plain) || PY_DEPS.test(plain),
		'зависимости не ставить — напиши владельцу в блокеры'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:run(?:-script)?\\s+)?(?:build(?::[\\w:-]+)?|format)(?![-\\w:])`).test(plain),
		'скрипт меняет весь проект (build, format)',
		'свои файлы форматируй поимённо: npx prettier --write <файлы>'
	],
	[
		(c, plain, flag, isOwn) => ruffFormatsOther(c, isOwn),
		'ruff format — только изменённые файлы задачи, поимённо (без папок и масок)',
		'перечисли файлы из git status: uv run ruff format <файлы>'
	],
	[
		(c, plain, flag, isOwn) => /(^|\s)--(fix|write)(?![-\w])/.test(plain) && (/(^|\s)--fix(?![-\w])/.test(plain) || !writesOnlyOwn(c, isOwn)),
		'запись только prettier и только в изменённые файлы задачи, поимённо (без --fix, масок и папок)',
		'перечисли файлы из git status: npx prettier --write <файлы>'
	],
	[
		(c, plain, flag) => /\bnode(?:\.exe)?["']?\s[^|;&\n]*harness[/\\]bin[/\\]check\.mjs["']?[^|;&\n]*\s--full\b/.test(c) && !flag('check') && !flag('plan'),
		'полный набор — когда в tasks.md закрыты все группы, кроме последней; раньше — только /check full',
		'быстрая проверка: node harness/bin/check.mjs'
	],
	[(c, plain, flag) => runsAllTests(plain) && !flag('check'), 'все тесты — только в /check full',
		'тесты тронутых файлов: node harness/bin/test.mjs'],
	[
		(c, plain, flag) => (/\bplaywright\s+test\b/.test(plain) || new RegExp(`${PM}(?:run\\s+)?test:e2e`).test(plain)) && !flag('e2e'),
		'e2e запускает владелец: /e2e'
	]
];

// Третье — флаг, который нужен разрешённой команде дальше (git-хук).
const ASK = [
	[(c, plain) => git('merge').test(plain) && !/--(abort|quit)\b/.test(plain), 'git merge двигает ветку', 'merge'],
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

export function judge(text, flag, isOwn = () => false) {
	const command = dropText(text.replaceAll('\r\n', '\n')).replace(/\\\n/g, ' ');
	const plain = unquote(command);
	const denied = DENY.find(([test]) => test(command, plain, flag, isOwn));
	if (denied) return { decision: 'deny', reason: `${denied[1]}. ${denied[2] ? `Вместо этого — ${denied[2]}` : 'Не обходить: сообщи владельцу и остановись'}` };
	const asked = ASK.find(([test]) => test(command, plain, flag));
	return asked ? { decision: 'ask', reason: asked[1], flag: asked[2] } : null;
}
