// git commit-msg: Co-Authored-By и подписи инструментов → отказ (все репо); маркеры обвязки → отказ (проект).
// Формат «<тип>: …», блоки «Название:» + «- что — путь» (fix: Where/Cause/Fix) — только у агента; владелец пишет как хочет.
import { readFileSync } from 'node:fs';
import { COMMIT_TYPES as TYPES, findMarker, git, hasFlag, isAgent, readManifest, readUnits, refuse, role, toplevel, tryGit } from './lib.mjs';

const MAX_HEADER = 72;
// «Название:», сразу под ним буллеты; перенос длинного буллета — с отступом в два пробела.
const BLOCK = /^[A-Z][^:\n]*:\n(- \S[^\n]*(?:\n(?:- \S|  \S)[^\n]*)*)$/;
// Буллет: «- что изменилось — путь». Делим по последнему тире: в тексте оно тоже бывает.
const BULLET = /^- \S.* — (\S.*)$/;
const FIX = /^Where: ([^\n]+)\nCause: \S[^\n]*\nFix: \S[^\n]*$/;

const message = readFileSync(process.argv[2], 'utf8')
	.split(/^# -+ >8 -+\r?$/m)[0]
	.split(/\r?\n/)
	.filter((line) => !line.startsWith('#'))
	.join('\n')
	.trim();

if (/^co-authored-by:/im.test(message)) refuse('Co-Authored-By в сообщении коммита', 'убери строку');
if (/generated with|noreply@anthropic\.com|🤖/i.test(message)) refuse('подпись инструмента в сообщении коммита', 'убери строку');

const isProject = role() === 'project';
if (isProject) {
	const marker = findMarker(message, readManifest());
	if (marker) refuse(`след обвязки в сообщении коммита: ${marker}`, 'перепиши сообщение без него');
}

// Путь — файл или папка, где в этом коммите есть изменения: выдуманных путей не бывает.
// От src/ без самого src/; у подпроекта в папке — с его папкой: frontend/features/x = frontend/src/features/x.
function checkPaths(list) {
	const files = git(['diff', '--cached', '--name-only', '-z', '--no-renames']).split('\0').filter(Boolean);
	const dirs = readUnits(toplevel() ?? '.').map((unit) => unit.dir).filter(Boolean);
	const roots = (path) => [path, `src/${path}`, ...dirs.filter((dir) => path.startsWith(`${dir}/`)).map((dir) => `${dir}/src/${path.slice(dir.length + 1)}`)];
	const changed = (path) => files.some((file) => roots(path).some((root) => file === root || file.startsWith(`${root}/`)));
	const unknown = list
		.split(',')
		.map((path) => path.trim().replace(/\/$/, ''))
		.filter((path) => !path || !changed(path));
	if (files.length && unknown.length) refuse(`в коммите нет изменений по пути: ${unknown.join(', ')}`, 'укажи изменённый файл: от src/ без самого src/, у подпроекта — с его папкой');
}

function checkBullets(list) {
	for (const bullet of list.replace(/\n {2}/g, ' ').split('\n')) {
		const path = BULLET.exec(bullet)?.[1];
		if (!path) refuse(`у буллета нет файла: «${bullet}»`, '«- что изменилось — путь/к/файлу», разделитель « — »');
		checkPaths(path);
	}
}

function checkBody(type, body) {
	const parts = body ? body.split(/\n\s*\n/) : [];
	let seen = 0;
	parts.forEach((part, index) => {
		const fix = index === 0 && FIX.exec(part);
		const block = !fix && BLOCK.exec(part);
		if (fix || block) {
			seen += 1;
			if (fix) checkPaths(fix[1]);
			else checkBullets(block[1]);
			return;
		}
		// Строка «зачем» — только первой и одна; буллеты и «Название:» без блока сюда не проходят.
		const isWhy = index === 0 && type !== 'fix' && !part.includes('\n') && !/^- |:\s*$/.test(part);
		if (!isWhy) refuse(`не блок: «${part.split('\n')[0]}»`, '«Название:» и сразу под ним буллеты «- что — путь»; для fix — строки Where, Cause, Fix');
	});
	if (!seen) refuse('нет блоков с изменениями', '«Название:» и под ним буллеты «- что — путь»; для fix — строки Where, Cause, Fix');
	if (type === 'fix' && !FIX.test(parts[0])) refuse('fix без причины', 'первыми идут строки Where, Cause, Fix');
}

// Сообщение мержа пишет сам git: формат блоков к нему не относится.
const isMerge = message.startsWith('Merge ') && hasFlag('merge') && Boolean(tryGit(['rev-parse', '-q', '--verify', 'MERGE_HEAD']));

// Формат обязателен для агента. Свои коммиты владелец пишет как хочет.
if (isAgent() && !isMerge) {
	const [header, blank, ...rest] = message.split('\n');
	const type = new RegExp(`^(${TYPES.join('|')}): [^A-Z\\s].*[^.]$`).exec(header)?.[1];
	if (!type) refuse(`заголовок не по формату: «${header}»`, `<тип>: <что сделано> — с маленькой буквы, без scope и точки; типы: ${TYPES.join(', ')}`);
	if (header.length > MAX_HEADER) refuse(`заголовок ${header.length} символов, предел ${MAX_HEADER}`, 'сократи, подробности — в блоки');
	if (isProject) {
		if (blank) refuse('нет пустой строки после заголовка', 'заголовок, пустая строка, блоки');
		checkBody(type, rest.join('\n').trim());
	}
}
