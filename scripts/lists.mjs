// Списки, которые генерируются из манифеста. Нужны install.mjs и pre-commit харнеса.
export const BEGIN = '# >>> private';
export const END = '# <<< private';

// Файлы стека, которые кладутся целиком: источник → место в харнесе.
export const STACK_FILES = [
	['eslint.rules.mjs', 'harness/lint/eslint.harness.js'],
	['structure.rules.mjs', 'harness/lint/structure.rules.mjs'],
	['suppressions.json', 'harness/lint/suppressions.json'],
	['steiger.config.mjs', 'harness/lint/steiger.config.mjs'],
	['check.json', 'harness/check.json'],
	['importlinter.ini', 'harness/lint/importlinter.ini']
];

export const projectExclude = (manifest) => [...manifest.roots, ...manifest.projectOnly];
export const harnessWhitelist = (manifest) => [
	'/*',
	...manifest.roots.map((root) => `!${root}`),
	...manifest.harnessExclude
];
// sh-хуки с CRLF не запускаются: переводы строк не зависят от core.autocrlf.
export const harnessAttributes = () => ['/harness/githooks/* text eol=lf'];

export function readBlock(text) {
	const lines = text.replaceAll('\r\n', '\n').split('\n');
	const start = lines.indexOf(BEGIN);
	const end = lines.indexOf(END);
	return start === -1 || end < start ? null : lines.slice(start + 1, end);
}
