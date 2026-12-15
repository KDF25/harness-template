// The project config + its own harness/* plugin. Do not override project rules: in a flat config
// a rule of the same name replaces the project's settings entirely, and its bans are silently turned off.
// New rules are warn, error after the code is cleaned up.
// Difference from the Vite stack: the project config is eslint.config.mjs (that is how create-next-app creates it).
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
		"Raw <button>: use Button or LoaderButton from shared/ui.",
		(context) =>
			inside(context, /\/src\/shared\/ui\//)
				? {}
				: {
						"JSXOpeningElement[name.name='button']": (node) =>
							report(context, node)
					}
	),
	"no-inline-import-type": rule(
		"Inline import() in a type: move it into an import type.",
		(context) => ({ TSImportType: (node) => report(context, node) })
	),
	"no-double-cast": rule(
		"as unknown as: fix the type, do not force it.",
		(context) => ({
			TSAsExpression: (node) => {
				if (isLineBreakingCast(node)) report(context, node);
			}
		})
	),
	"no-converters-reexport": rule(
		"Converters are private: do not re-export them from the entity's index.ts.",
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
		"Bare generated-enum value (ValueN): use ENUM_*_BACKEND from the entity's types.",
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
		"Template translation key: full keys only.",
		(context) => ({
			"CallExpression[callee.name=/^t([A-Z]\\w*)?$/] > TemplateLiteral.arguments:first-child":
				(node) => {
					if (node.expressions.length) report(context, node);
				}
		})
	),
	"one-inject-endpoints-per-file": rule(
		"A second injectEndpoints in a file: one service, one file.",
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
		"matchMedia: do responsive layout with classes, no JS: useIsMobile.",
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
