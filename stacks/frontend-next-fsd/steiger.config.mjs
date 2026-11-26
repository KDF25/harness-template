import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Плагин живёт в tools шаблона: зависимости проекта не трогаем. Путь даёт check.mjs.
const { default: fsd } = await import(pathToFileURL(join(process.env.HARNESS_TOOLS, 'steiger-plugin.mjs')).href);

// Только структура FSD; импорты — у ESLint boundaries. Новые правила — warn, после чистки error.
// Слой страниц в Next называется page (src/pages занят роутером Next), а steiger знает только pages:
// слайсы внутри src/page он не проверяет. «Опечатку» он ищет по всему src сразу — ограничить её
// одной папкой через files нельзя, поэтому правило выключено; неизвестный слой ловит ESLint boundaries.
const RULES = {
	'fsd/insignificant-slice': 'warn',
	'fsd/excessive-slicing': 'warn',
	'fsd/public-api': 'warn',
	'fsd/segments-by-purpose': 'warn',
	'fsd/typo-in-layer-name': 'off',
	'fsd/ambiguous-slice-names': 'warn'
};

const plugins = fsd.configs.recommended.filter((item) => !item.rules);
export default [...plugins, { rules: RULES }];
