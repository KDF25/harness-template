// PreToolUse (Edit|Write|NotebookEdit): агент не пишет в папку флагов .harness-state (иначе подделает команду)
// и в список старых нарушений suppressions.json (его пополняет только владелец).
import { decide, input } from './lib.mjs';

const { file_path: path = '', notebook_path: notebook = '' } = input().tool_input ?? {};
if (`${path}${notebook}`.includes('.harness-state')) decide('deny', 'папка флагов закрыта для агента');
if (path.endsWith('suppressions.json')) decide('deny', 'список старых нарушений пополняет только владелец');
