// Checks nothing, only clears flags and retry counters: stopping is itself "reported to the owner".
// /commit may span several replies: its flag lives until the last commit
// (a harness commit later than the flag and a catalog without changes) or 30 minutes.
import { existsSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stateDir, tryGitClean } from '../githooks/lib.mjs';
import { clearFlag, harnessDir, root, templatePath } from './lib.mjs';

const top = root();
if (top) {
	for (const name of ['check', 'e2e', 'review', 'force', 'merge']) clearFlag(name, top);
	rmSync(join(stateDir(top), 'loop.json'), { force: true });

	const flag = join(stateDir(top), 'commit');
	const harness = harnessDir(top);
	if (existsSync(flag) && harness) {
		const committed = Number(tryGitClean(harness, ['log', '-1', '--format=%ct']) ?? 0) * 1000;
		const template = templatePath(top);
		const pending = template ? tryGitClean(template, ['status', '--porcelain', '--', 'catalog']) : '';
		// Commit time is accurate to the second.
		if (committed >= Math.floor(statSync(flag).mtimeMs / 1000) * 1000 && !pending) clearFlag('commit', top);
	}
}
