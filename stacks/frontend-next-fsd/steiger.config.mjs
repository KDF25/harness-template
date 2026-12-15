import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The plugin lives in the template's tools: the project's dependencies are not touched. check.mjs provides the path.
const { default: fsd } = await import(pathToFileURL(join(process.env.HARNESS_TOOLS, 'steiger-plugin.mjs')).href);

// Only the FSD structure; imports belong to ESLint boundaries. New rules are warn, error after the code is cleaned up.
// The page layer in Next is called page (src/pages is taken by the Next router), while steiger knows only pages:
// it does not check the slices inside src/page. It looks for a "typo" across the whole src at once; it cannot be limited
// to one folder through files, so the rule is turned off; an unknown layer is caught by ESLint boundaries.
const RULES = {
	'fsd/insignificant-slice': 'warn',
	'fsd/excessive-slicing': 'warn',
	'fsd/public-api': 'warn',
	'fsd/segments-by-purpose': 'warn',
	'fsd/typo-in-layer-name': 'off',
	'fsd/ambiguous-slice-names': 'warn'
};

const plugins = fsd.configs.recommended.filter((item) => !item.rules);
export default [...plugins, { rules: RULES }];
