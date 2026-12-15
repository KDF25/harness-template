// PreToolUse (Edit|Write|NotebookEdit): the agent does not write to the .harness-state flag folder (it would forge a command)
// or to the legacy-violations list suppressions.json (only the owner extends it).
import { decide, input } from './lib.mjs';

const { file_path: path = '', notebook_path: notebook = '' } = input().tool_input ?? {};
if (`${path}${notebook}`.includes('.harness-state')) decide('deny', 'the flag folder is closed to the agent');
if (path.endsWith('suppressions.json')) decide('deny', 'only the owner extends the legacy-violations list');
