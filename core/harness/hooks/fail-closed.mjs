// Runs a guard hook so that it fails closed. Claude Code treats a hook that crashes (exit 1) or does not load as a
// non-blocking error and lets the action through; here a crash refuses the action (PreToolUse) or tells the agent to stop
// (PostToolUse, PostToolUseFailure). A hang, or this file not loading, is covered by onFailure: "block" and timeout in
// settings.json (Claude Code 2.1.295+); this file stays for the reason it prints. node fail-closed.mjs <hook file> [event]
const [file = '', event = 'PreToolUse'] = process.argv.slice(2);
try {
	if (!/^[\w-]+\.mjs$/.test(file)) throw new Error(`not a hook file: ${file}`);
	await import(new URL(file, import.meta.url).href);
} catch (error) {
	const why = `harness: the ${file} hook failed (${String(error?.message ?? error).split('\n')[0].slice(0, 200)}). Do not bypass: tell the owner and stop`;
	console.log(
		JSON.stringify(
			event === 'PreToolUse'
				? { hookSpecificOutput: { hookEventName: event, permissionDecision: 'deny', permissionDecisionReason: why } }
				: { hookSpecificOutput: { hookEventName: event, additionalContext: why } }
		)
	);
	process.exit(0);
}
