// Lists generated from the manifest. Needed by install.mjs and the harness pre-commit.
export const BEGIN = '# >>> private';
export const END = '# <<< private';

// Stack files that are placed whole: source → place in the harness.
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
// sh hooks with CRLF do not run: line endings do not depend on core.autocrlf.
export const harnessAttributes = () => ['/harness/githooks/* text eol=lf'];

export function readBlock(text) {
	const lines = text.replaceAll('\r\n', '\n').split('\n');
	const start = lines.indexOf(BEGIN);
	const end = lines.indexOf(END);
	return start === -1 || end < start ? null : lines.slice(start + 1, end);
}
