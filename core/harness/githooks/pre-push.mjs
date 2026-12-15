// git pre-push: agent → always refuse (the owner pushes). Project: also pushes the harness to origin main (backup, failure
// does not block), a push to main → the full suite. Harness and template: nothing more: no recursion and no repeated suite.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gitClean, isAgent, refuse, role, runCheck, toplevel, tryGit, tryGitClean } from './lib.mjs';

if (isAgent()) refuse('the agent does not push', 'the owner pushes from their own terminal');

// The harness and the template have no further checks: otherwise recursion and a repeated full suite.
if (role() === 'project') {
	const refs = readFileSync(0, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => line.split(' '));
	const isMain = refs.some(([, local, remote]) => remote === 'refs/heads/main' && !/^0+$/.test(local));
	if (isMain) runCheck(toplevel());

	const harness = tryGit(['config', '--get', 'harness.dir']);
	const warn = (reason) => console.error(`\n!!! harness NOT saved: ${reason}. The project push was not stopped.\n`);
	if (!harness || !existsSync(join(harness, '.git'))) {
		warn('no harness.dir');
	} else if (!tryGitClean(harness, ['remote', 'get-url', 'origin'])) {
		warn('the harness repo has no origin');
	} else {
		try {
			gitClean(harness, ['push', '-q', 'origin', 'main']);
		} catch (error) {
			warn(String(error.stderr || error.message).trim().split('\n')[0]);
		}
	}
}
