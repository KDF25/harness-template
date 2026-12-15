// The law is loaded via @ in CLAUDE.md; here only the current state. Plain output becomes session context.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readUnits, stateDir, tryGitClean } from '../githooks/lib.mjs';
import { harnessDir, projectDir, root } from './lib.mjs';
import { readPlan } from './plan.mjs';

const status = join(projectDir(), 'harness', 'status.md');
if (existsSync(status)) console.log(readFileSync(status, 'utf8'));

function describe({ name, total, done }, isCurrent) {
	if (!total) return 'plan not finished: no tasks yet';
	if (done === total) return `all tasks closed (${total}); merge and archive are done by the owner`;
	const progress = `${done} of ${total} tasks closed`;
	if (!isCurrent) return progress;
	return `${progress}. To continue: \`/openspec-apply-change ${name}\`. The owner's answers and rules are already in openspec/changes/${name}: do not ask again`;
}

// After /clear this is the only thread back to the plan.
function printChanges(top) {
	const { all, current } = readPlan(top);
	for (const change of all) console.log(`- Change \`${change.name}\`: ${describe(change, change === current)}`);
}

// Semantic search index: a stale one silently lies.
function printIndex(top) {
	const file = join(stateDir(top), 'reindex.json');
	if (!existsSync(file)) return;
	try {
		const { at, commit } = JSON.parse(readFileSync(file, 'utf8'));
		// Code is the root subproject's src or the subproject folders.
		const roots = readUnits(top).map((unit) => unit.dir || 'src');
		const changed = commit ? tryGitClean(top, ['diff', '--name-only', commit, '--', ...(roots.length ? roots : ['src'])]) : '';
		const count = (changed ?? '').split('\n').filter(Boolean).length;
		console.log(`- zvec-grep index: ${at.slice(0, 16).replace('T', ' ')} UTC${count ? `, files changed in code since then (${roots.join(', ') || 'src'}): ${count}` : ''}`);
	} catch {
		// A corrupt log does not block session start.
	}
}

// Harness code changed since the last harness commit: the edit acts at once. If it is not the owner's, it is a bypass.
function printHarnessEdits(top) {
	const harness = harnessDir(top);
	if (!harness) return;
	const paths = ['harness/hooks', 'harness/githooks', 'harness/bin', 'harness/lint', '.claude/settings.json', '.claude/settings.local.json', '.claude/agents', '.agents/skills'];
	const changed = (tryGitClean(top, ['--git-dir', join(harness, '.git'), 'diff', '--name-only', 'HEAD', '--', ...paths]) ?? '').split('\n').filter(Boolean);
	if (changed.length)
		console.log(`- Harness code differs from the last harness commit: ${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ` and ${changed.length - 5} more` : ''}. Tell the owner: these files come from the template`);
}

const top = root();
if (top) {
	printChanges(top);
	printIndex(top);
	printHarnessEdits(top);
}
