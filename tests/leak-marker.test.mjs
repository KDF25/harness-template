// Leak guard markers: what counts as a harness trace in a project commit. node tests/leak-marker.test.mjs
import { readFileSync } from 'node:fs';
import { findMarker } from '../core/harness/githooks/lib.mjs';

const manifest = JSON.parse(readFileSync(new URL('../scripts/manifest.json', import.meta.url), 'utf8'));

const TRACES = ['openspec/changes/filter', 'see the OpenSpec plan', 'fix: per openspec', '// eslint-disable-next-line harness/no-raw-button', 'HARNESS_AGENT=1'];
const CLEAN = ['export const openSpecialOffer = () => 1;', 'isOpenSpecial', 'const openSpecs = [];', 'a test harness'];

let bad = 0;
const check = (text, expected) => {
	const ok = Boolean(findMarker(text, manifest)) === expected;
	console.log(`${ok ? 'ok ' : 'BAD'} ${expected ? 'trace' : 'clean'}: ${text}`);
	if (!ok) bad += 1;
};
for (const text of TRACES) check(text, true);
for (const text of CLEAN) check(text, false);
console.log(`mismatches ${bad}`);
process.exitCode = bad ? 1 : 0;
