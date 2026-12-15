// The owner typed a command → a flag with a timestamp. The agent cannot type this command.
import { input, root, setFlag, warnContext } from './lib.mjs';

const { command_name: name, command_args: args = '', transcript_path: transcript } = input();
const top = root();
if (top) {
	if (['check', 'e2e', 'review', 'commit'].includes(name)) setFlag(name, top);
	if (['task', 'commit'].includes(name) && /(^|\s)--force(?![-\w])/.test(args)) setFlag('force', top);
}
if (name === 'openspec-apply-change') warnContext(transcript);
