// Конфиг проекта + свой плагин harness/*. Правила проекта не переопределять: во flat config
// одноимённое правило целиком заменяет настройки проекта, и его запреты молча выключаются.
// Новые правила — warn, после чистки кода — error.
// Отличие от Vite-стека: конфиг проекта — eslint.config.mjs (так его создаёт create-next-app).
import project from "../../eslint.config.mjs";
import { structureLevels, structureRules } from "./structure.rules.mjs";

const path = (context) => context.filename.replaceAll("\\", "/");
const inside = (context, pattern) => pattern.test(path(context));
const rule = (message, create) => ({
	meta: { type: "problem", schema: [], messages: { found: message } },
	create
});
const report = (context, node) => context.report({ node, messageId: "found" });

const isLineBreakingCast = (node) =>
	node.expression.type === "TSAsExpression" &&
	node.expression.typeAnnotation.type === "TSUnknownKeyword";

const rules = {
	"no-raw-button": rule(
		"Сырой <button>: используй Button или LoaderButton из shared/ui.",
		(context) =>
			inside(context, /\/src\/shared\/ui\//)
				? {}
				: {
						"JSXOpeningElement[name.name='button']": (node) =>
							report(context, node)
					}
	),
	"no-inline-import-type": rule(
		"Inline import() в типе: вынеси в import type.",
		(context) => ({ TSImportType: (node) => report(context, node) })
	),
	"no-double-cast": rule(
		"as unknown as: исправь тип, а не подгоняй его.",
		(context) => ({
			TSAsExpression: (node) => {
				if (isLineBreakingCast(node)) report(context, node);
			}
		})
	),
	"no-converters-reexport": rule(
		"Converters приватны: не реэкспортировать из index.ts entity.",
		(context) =>
			inside(context, /\/src\/entities\/[^/]+\/index\.ts$/)
				? {
						"ExportAllDeclaration[source.value=/^\\.\\u002Fconverters/]":
							(node) => report(context, node),
						"ExportNamedDeclaration[source.value=/^\\.\\u002Fconverters/]":
							(node) => report(context, node)
					}
				: {}
	),
	"no-generated-enum-value": rule(
		"Голое значение generated-enum (ValueN): используй ENUM_*_BACKEND из types entity.",
		(context) =>
			inside(
				context,
				/\/src\/(entities\/[^/]+\/(types|mock|handlers)|shared\/api)\/|\.test\.tsx?$/
			)
				? {}
				: {
						"MemberExpression[computed=false][property.name=/^Value\\d+$/]":
							(node) => report(context, node)
					}
	),
	"no-template-i18n-key": rule(
		"Шаблонный ключ перевода: только полные ключи.",
		(context) => ({
			"CallExpression[callee.name=/^t([A-Z]\\w*)?$/] > TemplateLiteral.arguments:first-child":
				(node) => {
					if (node.expressions.length) report(context, node);
				}
		})
	),
	"one-inject-endpoints-per-file": rule(
		"Второй injectEndpoints в файле: один сервис — один файл.",
		(context) => {
			let seen = false;
			return {
				"CallExpression[callee.property.name='injectEndpoints']": (
					node
				) => {
					if (seen) report(context, node);
					seen = true;
				}
			};
		}
	),
	"no-match-media": rule(
		"matchMedia: адаптив делай классами, без JS — useIsMobile.",
		(context) =>
			inside(context, /\/src\/(shared\/hooks|app\/test)\//)
				? {}
				: {
						"CallExpression[callee.name='matchMedia'], CallExpression[callee.property.name='matchMedia']":
							(node) => report(context, node)
					}
	)
};

export default [
	...project,
	{
		files: ["src/**/*.{ts,tsx}"],
		plugins: { harness: { rules: { ...rules, ...structureRules } } },
		rules: {
			...structureLevels,
			"harness/no-raw-button": "warn",
			"harness/no-inline-import-type": "warn",
			"harness/no-double-cast": "warn",
			"harness/no-converters-reexport": "warn",
			"harness/no-generated-enum-value": "warn",
			"harness/no-template-i18n-key": "warn",
			"harness/one-inject-endpoints-per-file": "warn",
			"harness/no-match-media": "warn"
		}
	}
];
