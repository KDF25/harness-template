import { decide, flagged, input } from './lib.mjs';

const type = String(input().tool_input?.subagent_type ?? '');
if (type.startsWith('reviewer-') && !flagged('review')) decide('deny', 'ревью запускает владелец: /review');
if (type === 'commit-writer' && !flagged('commit')) decide('deny', 'коммит запускает владелец: /commit');
