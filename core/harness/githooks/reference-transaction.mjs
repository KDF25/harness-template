// The agent without the commit flag does not move or delete existing branches. A merge comes after the owner's "yes": guard-shell sets the flag.
import { readFileSync } from 'node:fs';
import { hasFlag, isAgent, refuse, tryGit } from './lib.mjs';

// git supplies the operation name itself: a foreign command with a merge flag will not move a branch.
const merging = () => /^merge\b/.test(process.env.GIT_REFLOG_ACTION ?? '') && hasFlag('merge');

if (isAgent() && !hasFlag('commit') && !merging()) {
	const moved = readFileSync(0, 'utf8')
		.split('\n')
		.map((line) => line.split(' '))
		.filter(([, , ref]) => ref?.startsWith('refs/heads/'))
		.filter(([, next, ref]) => {
			// The old value from stdin is unusable: with -f, -D and update-ref git passes zeros.
			const current = tryGit(['rev-parse', '-q', '--verify', ref]);
			return current && current !== next;
		})
		.map(([, , ref]) => ref.slice('refs/heads/'.length));
	if (moved.length) refuse(`the agent moves a branch outside /commit: ${moved.join(', ')}`, 'the owner moves branches');
}
