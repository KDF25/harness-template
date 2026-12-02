// PreToolUse (Bash|PowerShell): правила shell-rules.mjs — то, что обходит git-хуки или флаги,
// и команды, которые переписывают проект или гоняют всё подряд. Отказ или вопрос владельцу.
import { isAbsolute, relative } from 'node:path';
import { changedFiles, readUnits, slash } from '../githooks/lib.mjs';
import { decide, flagged, input, root, setFlag } from './lib.mjs';
import { readPlan } from './plan.mjs';
import { judge } from './shell-rules.mjs';

const top = root();
let own = null;
// Свои файлы считаем, только когда команда что-то пишет: git на каждую команду — лишняя задержка.
const isOwn = (file) => {
	if (!top) return false;
	own ??= new Set(changedFiles(top));
	const path = slash(isAbsolute(file) ? relative(top, file) : file).replace(/^\.\//, '');
	// Относительный путь из папки подпроекта (cd backend && uv run ruff format src/app/x.py) — от его папки.
	return own.has(path) || (!isAbsolute(file) && readUnits(top).some((unit) => unit.dir && own.has(`${unit.dir}/${path}`)));
};

// «plan» — не флаг владельца, а состояние: в плане ветки осталась только группа проверок.
const allowed = (name) => (name === 'plan' ? Boolean(top) && Boolean(readPlan(top).current?.readyForCheck) : flagged(name));

const verdict = judge(String(input().tool_input?.command ?? ''), allowed, isOwn);
if (verdict) {
	if (verdict.flag && top) setFlag(verdict.flag, top);
	decide(verdict.decision, verdict.reason);
}
