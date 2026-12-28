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
// The project's MCP servers; the claude CLI writes the same file and the user-level list. The same rule is in lib.mjs (MCP_CONFIG).
const MCP_CONFIG_PATH = /(^|[/\\=:])\.mcp\.json$/i;
const MCP_CLI = /\bclaude(?:\.cmd|\.exe)?\s+mcp\s+(?:add|remove|reset)/;
const KNOWLEDGE_PATH = /(^|[\s'"=:/\\])harness[/\\]knowledge[/\\]/;
// git internals: core.hooksPath lives in .git/config; in a worktree .git is a file that points to the git dir.
// Windows paths are case-insensitive, so .GIT counts. Edit and Write are covered by guard-edit.mjs.
// String parsing cannot close .git alone: a path can be computed at run time, and Bash keeps its folder between calls. So
// guard-shell also checks core.hooksPath before every command, and after-shell.mjs catches a commit that went through
// without the git hooks inside one command; the rules here catch what one command spells (P-132, P-136).
const GIT_INTERNALS = /(^|[\s'"=:/\\(<>])\.git([/\\]|(?=[\s'");&|]|$))/i;
// A runtime that can execute a file or a module.
const RUNTIME =
	/(^|[\s;&|(`'"/\\])(node|nodejs|bun|bunx|deno|tsx|ts-node|vite-node|esno|zx|jiti|npx|pnpx|python3?|py)(\.exe)?(?=[\s"'`)]|$)/i;
// The harness hook modules: set-flag.mjs sets an owner flag from a made-up command, lib.mjs exports setFlag and clearFlag.
const HOOK_MODULE = /harness[/\\]+(git)?hooks\b|\bset-flag\b|\b(setFlag|clearFlag)\b/i;
// A word with quotes or backslashes inside (hoo''ksPath, core.hooks\Path, CLAUDE""CODE) is the same word to the shell.
const unescaped = (command) => command.replace(/['"\\]/g, '');
// Long options that exclude a path name .git without touching it (--exclude, --ignore-pattern, --ignore); find -path and
// fd -E are covered by the pure-read check instead, since short options mean other things elsewhere (rm -I, rsync -E).
// `--git-dir=<harness>/.git` is how /commit commits the harness: a pointer to a repo, not a write into .git.
const dropExcludes = (command) =>
	command.replace(/(--exclude(-dir)?|--ignore-pattern|--ignore|--git-dir)(=|\s+)("[^"]*"|'[^']*'|\S+)/g, ' ');
// Simple commands joined by ; && || & or a newline; a pipeline (|) stays one command, since `cat x | node` runs x.
const commands = (command) =>
	command
		.replace(/\d?>&\d|&>/g, ' ')
		.split(/\|\||&&|[;&\n]/)
		.map((part) => part.trim())
		.filter(Boolean);
// A command made only of reads: every segment starts with a read-only word, no substitution ($(…), backticks, <(…))
// could run something else, and nothing writes a file (no redirect except 2>/dev/null and 2>&1, no --output).
const READ_WORD =
	/^(grep|egrep|fgrep|rg|findstr|Select-String|sls|echo|printenv|Write-Output|cat|type|Get-Content|gc|head|tail|wc|cut|tr|ls|dir|Get-ChildItem|stat|file|du|tree|fd|find|test|\[|cd|Set-Location|Select-Object|Measure-Object|git\s+(grep|log|show|diff|status|blame|rev-parse|ls-files|cat-file|count-objects|config\s+(--get|--get-all|--get-regexp|--list|-l)))(?=\s|$)/i;
const readsOnly = (command) => {
	const clean = command.replace(/\d?>\s*(\/dev\/null|\$null|&\d)/g, '');
	return (
		!/\$\(|`|<\(/.test(clean) &&
		!/>/.test(clean) &&
		!/--output\b/.test(clean) &&
		// find and fd run commands or delete with these; rg --pre runs a command on each file
		!/\s(-delete|-exec|-execdir|-ok|-okdir|-fprint\w*|-fls|-x|-X|--exec|--exec-batch|--pre)(?=[\s=]|$)/.test(clean) &&
		// tree -o writes its output, git grep -O opens files in a pager command
		!/\btree\b[^|;&\n]*\s-o(?=\s|$)|\bgit\s+grep\b[^|;&\n]*\s(-O|--open-files-in-pager)/.test(clean) &&
		clean.split(/\|\||&&|[|;&\n]/).every((segment) => !segment.trim() || READ_WORD.test(segment.trim()))
	);
};
// Commands that write their arguments; for a copy only the last argument (the destination) is written.
const WRITERS = /^(tee|mv|rm|rmdir|ln|touch|truncate|chmod|install|Set-Content|Add-Content|Out-File|Move-Item|Remove-Item|New-Item|Rename-Item|del|move|sc|ac|ni|ri)$/i;
const COPIERS = /^(cp|rsync|Copy-Item|copy|cpi|uniq)$/i;

// What each simple command writes: redirect targets, the arguments of a writer, the destination of a copy, the file of
// sed -i / perl -i, the file of sort -o / less -o and of any --output.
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
			if (/^(sed|perl)$/.test(name) && parts.some((word) => /^-[a-zA-Z]*i|^--in-place/.test(word))) targets.push(...args);
			if (/^(sort|less)$/.test(name)) targets.push(...[...segment.matchAll(/\s-o\s*(\S+)/g)].map((match) => match[1]));
			targets.push(...[...segment.matchAll(/--output(?:=|\s+)(\S+)/g)].map((match) => match[1]));
			return targets.map((target) => ({ target, segment }));
		});
}
const writesProtected = (command) => writeTargets(command).some(({ target }) => PROTECTED_PATH.test(target));
// Brace expansion ({.git,x}, .{g,}it), capped: past the cap the word counts as reaching the name, since a guard that runs
// out of memory or time lets the command through. null = over the cap.
const MAX_WORDS = 256;
const expandBraces = (word) => {
	let words = [word];
	for (let changed = true; changed; ) {
		changed = false;
		const next = [];
		for (const item of words) {
			const match = /\{([^{}]*,[^{}]*)\}/.exec(item);
			if (!match) {
				next.push(item);
				continue;
			}
			changed = true;
			for (const alt of match[1].split(',')) next.push(item.slice(0, match.index) + alt + item.slice(match.index + match[0].length));
			if (next.length > MAX_WORDS) return null;
		}
		words = next;
	}
	return words;
};
const POSIX_CLASS = { alpha: 'a-zA-Z', alnum: 'a-zA-Z0-9', lower: 'a-z', upper: 'A-Z', digit: '0-9', xdigit: '0-9A-Fa-f', word: '\\w', space: '\\s', punct: '!-/:-@\\[-`{-~' };
// Does a glob match the name: * ? [...] ([!...] or [^...] negated, ] first is literal, [:alpha:] and the like), \x literal.
// An unclosed [ is literal. A pattern that still does not compile counts as a match: the guard fails closed.
function globMatches(glob, name) {
	let out = '';
	for (let i = 0; i < glob.length; i += 1) {
		const ch = glob[i];
		if (ch === '*') out += '.*';
		else if (ch === '?') out += '.';
		else if (ch === '\\' && i + 1 < glob.length) {
			i += 1;
			out += glob[i].replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
		} else if (ch === '[') {
			let j = i + 1;
			let cls = '';
			if (glob[j] === '!' || glob[j] === '^') {
				cls += '^';
				j += 1;
			}
			if (glob[j] === ']') {
				cls += '\\]';
				j += 1;
			}
			let closed = false;
			while (j < glob.length) {
				const posix = /^\[:(\w+):\]/.exec(glob.slice(j));
				if (posix) {
					cls += POSIX_CLASS[posix[1]] ?? '\\s\\S';
					j += posix[0].length;
				} else if (glob[j] === ']') {
					closed = true;
					break;
				} else {
					cls += /[\\[\]^/]/.test(glob[j]) ? `\\${glob[j]}` : glob[j];
					j += 1;
				}
			}
			if (closed) {
				out += `[${cls}]`;
				i = j;
			} else out += '\\[';
		} else out += ch.replace(/[.+^$(){}|\\/]/g, '\\$&');
	}
	try {
		return new RegExp(`^${out}$`, 'i').test(name);
	} catch {
		return true;
	}
}
// Text the shell globs: a quoted span with *, ?, [ or { is literal to Bash, so it is dropped; other quoted text stays
// (`'.g'?t` is .git). A double-quoted span with $( or a backtick runs a command and stays as it is.
const globbable = (command) =>
	command.replace(/'([^']*)'|"([^"$`]*)"/g, (all, single, double) => {
		const inner = single ?? double;
		return /[*?[{]/.test(inner) ? ' ' : inner;
	});
// A word that reaches a hidden name (.git, .harness-state) without spelling it: a glob (.g?t, .gi*, .[g]it, .*) or a brace
// expansion. Bash matches a leading dot only literally, so only a path segment that starts with a dot counts; PowerShell
// paths take the same wildcards. Backslash escapes (.g\it) are read both ways, since Windows paths use backslashes.
const reaches = (text, name) =>
	[text, text.replace(/\\(?=[^\\/])/g, '')].some((variant) =>
		variant
			.replace(/['"]/g, '')
			.split(/[\s;&|()<>=]+/)
			.some((word) => {
				const words = expandBraces(word);
				if (!words) return true;
				return words.some((one) =>
					one
						.split(/[/\\]/)
						// a long pattern counts as a match without matching it: an unclosed [ makes the matcher quadratic
						.some((part) => part.toLowerCase() === name || (part.startsWith('.') && /[*?[]/.test(part) && (part.length > 64 || globMatches(part, name))))
				);
			})
	);
const CD = /(^|[\s;&|(])(cd|pushd|chdir|Set-Location|sl|Push-Location)((?:\s+[^\s;&|)]+)+)/gi;
// The folder a cd goes to, options skipped (cd -- x, cd -P x, Set-Location -Path x); quoted words count, since
// Set-Location takes wildcards even in quotes.
const cdReaches = (command, name) =>
	[...command.matchAll(CD)].some((match) =>
		match[3]
			.trim()
			.split(/\s+/)
			.filter((arg) => !/^-/.test(arg))
			.some((arg) => reaches(arg, name))
	);
// git prints the path of its folder: `cd "$(git rev-parse --git-dir)"` reaches .git without naming it; checked with quotes
// and backslashes removed (--git-'dir'). GIT_DIR points git elsewhere; single-quoted text is not expanded, so it does not count.
const GIT_DIR_QUERY = (command) =>
	/\brev-parse\b[^|;&\n]*\s--(absolute-git-dir|git-dir|git-common-dir|git-path)\b/.test(unescaped(command)) ||
	/\bGIT_(DIR|COMMON_DIR)\b/.test(command.replace(/'[^']*'/g, ' '));
// Plumbing that writes commits or refs past the git hooks: commit-tree and stash create make a commit without a hook, and
// reference-transaction guards only refs/heads, so a commit kept under a tag or a remote ref would not count as moved. A fetch
// from a local path or bundle, or into a named ref (src:dst), writes such a ref; so does a remote the agent adds or points elsewhere.
const FETCH_FROM_HERE = /^(\.|\.\.|[/\\~$]|file:|[A-Za-z]:|.*\.bundle$)/;
const fetchArgs = (plain) =>
	[...plain.matchAll(new RegExp(`${GIT}fetch\\b([^|;&\\n]*)`, 'g'))].map((match) =>
		match[1]
			.trim()
			.split(/\s+/)
			.filter((word) => word && !word.startsWith('-'))
	);
// A refspec that writes a ref other than a new local branch (pull/12/head:pr-12 is how GitHub checks out a pull request).
const writesRef = (spec) => spec.includes(':') && !/^\w+:\/\//.test(spec) && !/^\+?[^:]+:(?!refs\/)[\w.\/-]+$/.test(spec);
// Config that changes where a remote fetches from or what runs to reach it: the remote's own keys, url.<base>.insteadOf,
// include and includeIf files, the ssh command, proxies and allowed protocols; in .git/config, ~/.gitconfig or for one command
// (git -c). The environment twins (GIT_SSH, GIT_SSH_COMMAND, GIT_PROXY_COMMAND) are refused like GIT_CONFIG_*.
const REDIRECTS_REMOTE =
	/(^|[\s.])(remote\.\S+\.(url|fetch|pushurl|uploadpack|receivepack|proxy)|url\.\S+\.(insteadof|pushinsteadof)|include\.path|includeif\.\S+|core\.(sshcommand|gitproxy)|http\.(\S+\.)?proxy|protocol\.\S*allow)\b/i;
const WRITES_PAST_HOOKS = (plain) =>
	new RegExp(`${GIT}(commit-tree|update-ref|mktag|replace|stash\\s+(create|store))\\b`).test(plain) ||
	new RegExp(`${GIT}remote\\s+(add|set-url|rename|set-branches)\\b`).test(plain) ||
	commands(plain).some(
		(part) =>
			REDIRECTS_REMOTE.test(part) &&
			(/\s-c\s/.test(part) || (/\bconfig\b/.test(part) && !/--(get|get-all|get-regexp|get-urlmatch|list)\b|\s-l\b/.test(part)))
	) ||
	(/(^|[\s'"=/\\~])\.gitconfig\b|\.config[/\\]git[/\\]/i.test(plain) && !readsOnly(plain)) ||
	fetchArgs(plain).some(([remote = '', ...refspecs]) => FETCH_FROM_HERE.test(remote) || [remote, ...refspecs].some(writesRef));
// Commands that are plain fetches and reads: what the fetch brings is known, not agent commits (a release tag can point at a
// commit on no branch). guard-shell also checks that the remote's URL, after insteadOf and includes, is not a local path.
export const onlyFetch = (command) =>
	/\bgit\s+fetch\b/.test(command) &&
	!WRITES_PAST_HOOKS(command) &&
	commands(command).every((part) => /^git\s+fetch(\s+[^\s;&|<>`$()]+)*$/.test(part) || readsOnly(part));
export const fetchRemotes = (command) =>
	commands(command)
		.filter((part) => /^git\s+fetch\b/.test(part))
		.map((part) => part.split(/\s+/).slice(2).find((word) => !word.startsWith('-')) ?? 'origin');
export const localUrl = (url) => FETCH_FROM_HERE.test(url);
// One command that can change .git: names a .git path and is not a pure read (a list of writers is never complete:
// dd of=, find -delete, xargs rm, Clear-Content, [IO.File]::Delete), enters .git, or opens git config in an editor.
const touchesGitInternals = (command) =>
	((GIT_INTERNALS.test(dropExcludes(command)) ||
		reaches(globbable(dropExcludes(command)), '.git') ||
		GIT_DIR_QUERY(command)) &&
		!readsOnly(command)) ||
	/(^|[\s;&|(])(cd|pushd|chdir|Set-Location|sl|Push-Location)\s+["']?[^\s;&|"']*\.git(?![\w-])/i.test(command) ||
	cdReaches(command, '.git') ||
	/\bconfig\s+(--edit|-e|edit)(?![-\w])/.test(command);
// A command that runs a hook module: a runtime and a hook path in one command (a pipeline counts as one), a copy of a
// hook module somewhere else, a cd into the hook folders, or the flag names outside a pure read.
const copiesHookModule = (part) => HOOK_MODULE.test(part) && (/^(cp|copy|Copy-Item|cpi|rsync)(\.exe)?\s/i.test(part) || />/.test(part.replace(/\d?>\s*(\/dev\/null|\$null)/g, '')));
const runsHookModule = (command) =>
	commands(command).some((part) => (RUNTIME.test(part) && HOOK_MODULE.test(part)) || copiesHookModule(part)) ||
	/(^|[\s;&|(])(cd|pushd|chdir|Set-Location|sl|Push-Location)\s+["']?[^\s;&|"']*harness[/\\]+(git)?hooks/i.test(command) ||
	(/\b(set-flag|setFlag|clearFlag)\b/.test(unescaped(command)) && !readsOnly(command));
// Making knowledge verified is the owner's step: in /commit, where the commit flag is set.
const writesVerified = (command) =>
	writeTargets(command).some(({ target, segment }) => KNOWLEDGE_PATH.test(target) && /\bverified\b/.test(segment));

// [condition(command, command without quotes, flag, own file), reason, what to do instead]
const DENY = [
	// git accepts an unambiguous prefix of a long option: --no-verif, --no-ver
	[(c) => /--no-ver(i(fy?)?)?(?![-\w])/.test(unescaped(c)), 'git hook bypass (--no-verify)'],
	[(c, plain) => new RegExp(`${GIT}commit\\b[^|;&\\n]*\\s-[a-zA-Z]*n[a-zA-Z]*(?![-\\w])`).test(plain), 'git hook bypass (commit -n)'],
	[(c) => /core\.hookspath/i.test(unescaped(c)), 'core.hooksPath must not be touched'],
	[(c) => /GIT_CONFIG_(COUNT|KEY|VALUE|PARAMETERS|GLOBAL|SYSTEM)|\bGIT_(SSH|SSH_COMMAND|PROXY_COMMAND)\b/.test(c), 'git config override through the environment'],
	[
		(c) =>
			/\bconfig\b[^|;&\n]*(--(unset|unset-all|add|replace-all|edit|remove-section)|\s(set|unset)\s)[^|;&\n]*\bharness\./.test(c) ||
			/\bconfig\b[^|;&\n]*\bharness\.\w+["']?[ \t]+(?![|;&)"'`<>]|$)\S/.test(c),
		'git config harness.* must not be changed'
	],
	// `git config remove-section core` (git 2.46+) and `--remove-section core` alike
	[(c) => /\bconfig\b[^|;&\n]*\s(--)?(remove|rename)-section\s+core\b/i.test(unescaped(c)), 'the git config core section must not be removed or renamed'],
	[(c) => touchesGitInternals(c), 'git internals are closed to the agent: core.hooksPath lives in .git/config'],
	[(c, plain) => WRITES_PAST_HOOKS(plain), 'git plumbing that writes commits or refs past the git hooks (commit-tree, update-ref, stash create, a fetch from a local path or into a named ref, a remote the agent adds or changes)'],
	// $'\x2e' and the like spell any name, so a check by name sees nothing
	[(c) => /\$'[^']*\\(x[0-9a-fA-F]|[0-7]{1,3}|u[0-9a-fA-F]|U[0-9a-fA-F])/.test(c) && !readsOnly(c), 'escaped characters ($\'\\x..\') hide what a command names'],
	// Any mention of the marker outside a pure read: a command has no reason to touch it, and a check of the forms
	// (VAR=, unset, env -u) missed `delete process.env.CLAUDECODE` inside node -e.
	[
		(c) =>
			((/\b(CLAUDECODE|HARNESS_AGENT)\b/.test(unescaped(c)) || /\$\{![A-Za-z_]\w*[*@]\}/.test(c)) && !readsOnly(c)) ||
			/\benv\s+(-i|--ignore-environment)(?![-\w])/.test(c),
		'agent marker spoofing'
	],
	// also reached by a glob (~/.harness-stat?): a forged flag would let the git hooks through, a deleted snapshot would hide a commit
	[
		(c) =>
			/\.harness-state/i.test(c.replace(/['"]/g, '')) ||
			cdReaches(c, '.harness-state') ||
			((reaches(globbable(c), '.harness-state') || /harness-st/i.test(unescaped(c))) && !readsOnly(c)),
		'the flag folder is closed to the agent'
	],
	// Running a hook module forges the owner (P-037). Reading the files stays allowed.
	[
		(c) => runsHookModule(c),
		'harness hook modules run only from Claude Code and git, not from a command (they set and clear the owner flags)'
	],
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
		(c, plain) => writeTargets(c).some(({ target }) => MCP_CONFIG_PATH.test(target)) || MCP_CLI.test(plain),
		'only the owner adds or changes MCP servers (.mcp.json, claude mcp add)',
		'tell the owner what to change'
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
		(c, plain, flag) => /\b(?:node|bun|deno|tsx)(?:\.exe)?["']?\s[^|;&\n]*\b(?:check|verify)\.mjs["']?\s[^|;&\n]*--full\b/.test(c) && !flag('check') && !flag('plan'),
		'the full suite when all groups except the last are closed in tasks.md; earlier only /check full',
		'fast: node harness/bin/verify.mjs <changed files>'
	],
	[
		(c) => /\b(?:HOME|USERPROFILE)["']?\s*=[\s\S]*\b(?:node|bun|deno|tsx)\b[^\n]*\b(?:check|test|layout|verify)\.mjs/.test(c),
		'another home folder resets the counters of the checks',
		'run the check as is; if it says stop, tell the owner what is left'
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
export { readsOnly };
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
