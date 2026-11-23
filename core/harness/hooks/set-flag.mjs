// Владелец набрал команду → флаг с временем. Агент эту команду набрать не может.
import { input, root, setFlag } from './lib.mjs';

const { command_name: name } = input();
const top = root();
if (top && ['check', 'e2e', 'review', 'commit'].includes(name)) setFlag(name, top);
