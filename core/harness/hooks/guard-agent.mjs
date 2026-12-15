// PreToolUse (Agent): reviewer-* subagents only via /review, commit-writer only via /commit.
// The flag is set by set-flag.mjs when the owner typed the command; words in chat do not set it.
import { decide, flagged, input } from './lib.mjs';

const type = String(input().tool_input?.subagent_type ?? '');
if (type.startsWith('reviewer-') && !flagged('review')) decide('deny', 'the owner starts a review: /review');
if (type === 'commit-writer' && !flagged('commit')) decide('deny', 'the owner starts a commit: /commit');
