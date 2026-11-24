// --force — слово владельца: агент может вызвать skill сам, но без флага от набранной команды не проходит.
import { decide, flagged, input, warnContext } from './lib.mjs';

const { tool_input: { skill = '', args = '' } = {}, transcript_path: transcript } = input();
if (/(^|\s)--force(?![-\w])/.test(args) && !flagged('force')) decide('deny', '--force набирает владелец: /task --force. Иди обычным путём, без --force');
if (skill === 'openspec-apply-change') warnContext(transcript);
