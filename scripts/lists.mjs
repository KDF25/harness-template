// Списки, которые генерируются из манифеста. Нужны install.mjs и pre-commit харнеса.
export const BEGIN = '# >>> private';
export const END = '# <<< private';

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
