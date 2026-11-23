import { decide, flagged, input } from './lib.mjs';
import { judge } from './shell-rules.mjs';

const verdict = judge(String(input().tool_input?.command ?? ''), flagged);
if (verdict) decide(verdict.decision, verdict.reason);
