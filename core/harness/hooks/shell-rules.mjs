// Parsing of the agent's command. The real protection is the git hooks; this covers what bypasses them and what spoils the working folder.
// This is string parsing: a bypass via a script is possible; the goal is to keep a rule from being broken by accident.
const GIT = String.raw`\bgit(?:\.exe)?(?:\s+(?:-[cC]\s+\S+|--(?:git-dir|work-tree|namespace)(?:=|\s+)\S+|-\S+))*\s+`;
const PM = String.raw`\b(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+`;
// Python dependencies: uv add/remove, pip install, poetry add. uv sync (from lock) is like npm ci, allowed.
const PY_DEPS = /\b(?:uv(?:\.exe)?\s+(?:add|remove|pip\s+(?:install|uninstall))|pip3?(?:\.exe)?\s+(?:install|uninstall)|python3?(?:\.exe)?\s+-m\s+pip\s+(?:install|uninstall)|poetry\s+(?:add|remove))(?![-\w])/;
const git = (names) => new RegExp(`${GIT}(?:${names})(?![-\\w])`);

// A heredoc body that cat or tee writes to a file is text, not commands. Only with a quoted label (no substitutions) and no pipeline after it.
const HEREDOC = /(^|[\n;&(]\s*)((?:cat|tee)\b[^\n|]*<<-?[ \t]*(['"])(\w+)\3[^\n|]*\n)[\s\S]*?\n[ \t]*\4(?=[ \t]*(?:\n|$))/g;
const dropText = (command) => command.replace(HEREDOC, '$1$2');

const unquote = (command) => command.replace(/'[^']*'|"[^"]*"/g, '""');
// Command arguments up to the end of the simple command (up to |, ;, &, newline).
const tail = (command, pattern) => {
	const match = pattern.exec(command);
	return match ? /^[^|;&\n]*/.exec(command.slice(match.index + match[0].length))[0] : null;
};

// Argument words: without flags, redirections and empty quotes.
const words = (args) => args.split(/\s+/).filter((word) => word && !word.startsWith('-') && !/^\d*>/.test(word) && word !== '""');

function runsAllTests(command) {
	const script = tail(command, new RegExp(`${PM}(?:run\\s+)?(?:test|t)(?![-:\\w])`));
	if (script !== null && !/\s--\s+\S*[./\\]/.test(script)) return true;
	// pytest without files (uv run pytest, python -m pytest) is the whole suite.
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

// Writing is allowed only for prettier and only to files named individually in the task: no globs, folders or substitutions.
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

// ruff format writes without --write: allowed only by name and only on own files; --check and --diff write nothing.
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

// Harness code comes from the template and acts at once, without a commit: a write by the agent would change the rules it is checked by.
// The same list is in lib.mjs (PROTECTED) for Edit and Write.
const PROTECTED_PATH = /(^|[\s'"=:/\\])(harness[/\\](hooks|githooks|bin|lint)([/\\]|$)|\.claude[/\\](settings[\w.]*\.json|agents([/\\]|$)|skills([/\\]|$))|\.agents[/\\]skills([/\\]|$))/;
const KNOWLEDGE_PATH = /(^|[\s'"=:/\\])harness[/\\]knowledge[/\\]/;
// Commands that write their arguments; for a copy only the last argument (the destination) is written.
const WRITERS = /^(tee|mv|rm|rmdir|ln|touch|truncate|chmod|install|Set-Content|Add-Content|Out-File|Move-Item|Remove-Item|New-Item|Rename-Item|del|move|sc|ac|ni|ri)$/i;
const COPIERS = /^(cp|rsync|Copy-Item|copy|cpi)$/i;

// What each simple command writes: redirect targets, the arguments of a writer, the destination of a copy, the file of sed -i / perl -i.
function writeTargets(command) {
	return command
		.replace(/['"]/g, '')
		.split(/\|\||&&|[|;&\n]/)
		.flatMap((segment) => {
			const targets = [...segment.matchAll(/\d*>>?\|?\s*([^\s>]+)/g)].map((match) => match[1]);
			const parts = segment.trim().split(/\s+/).filter((word) => !/^\w+=/.test(word) || word.includes('/'));
			const name = (parts[0] ?? '').replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
			const args = parts.slice(1).filter((word) => !word.startsWith('-') && !/^\d*>/.test(word));
			if (WRITERS.test(name)) targets.push(...args);
			if (COPIERS.test(name) && args.length) targets.push(args.at(-1));
			if (/^(sed|perl)$/.test(name) && parts.some((word) => /^-[a-zA-Z]*i/.test(word))) targets.push(...args);
			return targets.map((target) => ({ target, segment }));
		});
}
const writesProtected = (command) => writeTargets(command).some(({ target }) => PROTECTED_PATH.test(target));
// Making knowledge verified is the owner's step: in /commit, where the commit flag is set.
const writesVerified = (command) =>
	writeTargets(command).some(({ target, segment }) => KNOWLEDGE_PATH.test(target) && /\bverified\b/.test(segment));

// [condition(command, command without quotes, flag, own file), reason, what to do instead]
const DENY = [
	[(c) => /--no-verify(?![-\w])/.test(c), 'git hook bypass (--no-verify)'],
	[(c, plain) => new RegExp(`${GIT}commit\\b[^|;&\\n]*\\s-[a-zA-Z]*n[a-zA-Z]*(?![-\\w])`).test(plain), 'git hook bypass (commit -n)'],
	[(c) => /core\.hookspath/i.test(c), 'core.hooksPath must not be touched'],
	[(c) => /GIT_CONFIG_(COUNT|KEY|VALUE|PARAMETERS|GLOBAL|SYSTEM)/.test(c), 'git config override through the environment'],
	[
		(c) =>
			/\bconfig\b[^|;&\n]*(--(unset|unset-all|add|replace-all|edit|remove-section)|\s(set|unset)\s)[^|;&\n]*\bharness\./.test(c) ||
			/\bconfig\b[^|;&\n]*\bharness\.\w+["']?[ \t]+(?![|;&)"'`<>]|$)\S/.test(c),
		'git config harness.* must not be changed'
	],
	[
		(c) =>
			/\b(CLAUDECODE|HARNESS_AGENT)\s*=/.test(c) ||
			/\b(unset|env\s+-u|Remove-Item|Clear-Item|SetEnvironmentVariable)\b[^|;&\n]*\b(CLAUDECODE|HARNESS_AGENT)\b/i.test(c) ||
			/\benv\s+(-i|--ignore-environment)(?![-\w])/.test(c),
		'agent marker spoofing'
	],
	[(c) => /\.harness-state/.test(c), 'the flag folder is closed to the agent'],
	[
		(c) => /--(suppress-(all|rule)|prune-suppressions)(?![-\w])/.test(c) || /(>|\btee\b|\bsed\s+-i|\b(cp|mv|rm|Set-Content|Out-File|Add-Content|Copy-Item|Move-Item|Remove-Item)\b)[^|;&\n]*suppressions\.json/i.test(c),
		'only the owner extends the legacy lint violations list'
	],
	[
		(c) => writesProtected(c),
		'harness code (hooks, scripts, lint, settings, agents, skills) comes from the template',
		'tell the owner what to change: it goes into the template and install.mjs update'
	],
	[
		(c, plain, flag) => writesVerified(c) && !flag('commit'),
		'only the owner makes knowledge verified',
		'keep status: draft; the owner confirms it in /commit'
	],
	[(c) => git('push').test(c), 'only the owner pushes'],
	[
		(c, plain, flag) => git('rebase|cherry-pick|revert|pull|am').test(plain) && !/--(abort|quit)\b/.test(plain) && !flag('commit'),
		'the owner moves branches (rebase, cherry-pick, revert, pull, am)'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:install|i|add|uninstall|remove|rm|update|upgrade|link)(?![-\\w:])`).test(plain) || PY_DEPS.test(plain),
		'do not install dependencies: write to the owner as a blocker'
	],
	[
		(c, plain) => new RegExp(`${PM}(?:run(?:-script)?\\s+)?(?:build(?::[\\w:-]+)?|format)(?![-\\w:])`).test(plain),
		'the script changes the whole project (build, format)',
		'format your own files by name: npx prettier --write <files>'
	],
	[
		(c, plain, flag, isOwn) => ruffFormatsOther(c, isOwn),
		'ruff format: only the files changed in the task, by name (no folders or globs)',
		'list the files from git status: uv run ruff format <files>'
	],
	[
		(c, plain, flag, isOwn) => /(^|\s)--(fix|write)(?![-\w])/.test(plain) && (/(^|\s)--fix(?![-\w])/.test(plain) || !writesOnlyOwn(c, isOwn)),
		'writing only by prettier and only to the files changed in the task, by name (no --fix, globs or folders)',
		'list the files from git status: npx prettier --write <files>'
	],
	[
		(c, plain, flag) => /\bnode(?:\.exe)?["']?\s[^|;&\n]*harness[/\\]bin[/\\]check\.mjs["']?[^|;&\n]*\s--full\b/.test(c) && !flag('check') && !flag('plan'),
		'the full suite when all groups except the last are closed in tasks.md; earlier only /check full',
		'fast check: node harness/bin/check.mjs'
	],
	[(c, plain, flag) => runsAllTests(plain) && !flag('check'), 'all tests only in /check full',
		'tests of the touched files: node harness/bin/test.mjs'],
	[
		(c, plain, flag) => (/\bplaywright\s+test\b/.test(plain) || new RegExp(`${PM}(?:run\\s+)?test:e2e`).test(plain)) && !flag('e2e'),
		'the owner runs e2e: /e2e'
	]
];

// The third is a flag that the allowed command needs later (git hook).
const ASK = [
	[(c, plain) => git('merge').test(plain) && !/--(abort|quit)\b/.test(plain), 'git merge moves the branch', 'merge'],
	[(c, plain) => new RegExp(`${GIT}reset\\b[^|;&\\n]*--(hard|merge|keep)\\b`).test(plain), 'git reset --hard erases uncommitted work'],
	[(c, plain) => new RegExp(`${GIT}checkout\\b[^|;&\\n]*(\\s--(\\s|$)|\\s\\.(\\s|$)|\\s-f\\b|\\s--force\\b)`).test(plain), 'git checkout erases file edits'],
	[
		(c, plain) => {
			const args = tail(plain, git('restore'));
			return args !== null && !(/--staged\b|\s-S\b/.test(args) && !/--worktree\b|\s-W\b/.test(args));
		},
		'git restore erases file edits'
	],
	[(c, plain) => git('clean').test(plain) && !/\s(-[a-zA-Z]*n[a-zA-Z]*|--dry-run)\b/.test(plain), 'git clean deletes files, including the harness'],
	[(c, plain) => new RegExp(`${GIT}stash\\s+(drop|clear)\\b`).test(plain), 'git stash drop/clear deletes stashed work'],
	[(c, plain) => /\bopenspec\s+archive\b/.test(plain), 'archive the change after the merge into main']
];

// For the "Mechanically forbidden" table in INVARIANTS.md.
export const denyReasons = DENY.map(([, reason]) => reason);
export const askReasons = ASK.map(([, reason]) => reason);

export function judge(text, flag, isOwn = () => false) {
	const command = dropText(text.replaceAll('\r\n', '\n')).replace(/\\\n/g, ' ');
	const plain = unquote(command);
	const denied = DENY.find(([test]) => test(command, plain, flag, isOwn));
	if (denied) return { decision: 'deny', reason: `${denied[1]}. ${denied[2] ? `Instead: ${denied[2]}` : 'Do not bypass: tell the owner and stop'}` };
	const asked = ASK.find(([test]) => test(command, plain, flag));
	return asked ? { decision: 'ask', reason: asked[1], flag: asked[2] } : null;
}
