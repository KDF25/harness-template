// --force is the owner's word: the agent may call the skill itself, but without the flag from a typed command it does not pass.
import { decide, flagged, input, warnContext } from './lib.mjs';

const { tool_input: { skill = '', args = '' } = {}, transcript_path: transcript } = input();
if (/(^|\s)--force(?![-\w])/.test(args) && !flagged('force')) decide('deny', 'the owner types --force: /task --force. Take the normal path, without --force');
if (skill === 'openspec-apply-change') warnContext(transcript);
