// Structure rules: file size, overloaded JSX, meaningless wrappers, void in props.
// One remark per step beyond the threshold: the legacy-violations list (suppressions.json) counts remarks,
// so growth inside an already bad file is a new error.
// Difference from the Vite stack: Next route files in src/app are thin wrappers over the page layer by design.
const path = (context) => context.filename.replaceAll("\\", "/");
const under = (context, pattern) => pattern.test(path(context));

const TESTS = /\.(test|spec)\.tsx?$|\/src\/app\/test\//;
const SHARED = /\/src\/shared\//;
// Files that Next looks up by name: page, layout, errors, loading.
const NEXT_ROUTE =
	/\/src\/app\/(.+\/)?(page|layout|template|default|loading|error|global-error|not-found)\.tsx$/;
const NOT_YOURS =
	"Do not rework old code: it is not your task, tell the owner.";
const BY_MEANING =
	"Split by meaning: own data or conditions, repetition, a named screen block. A wrapper just to save lines is forbidden.";

const isFunction = (node) =>
	node?.type === "ArrowFunctionExpression" ||
	node?.type === "FunctionExpression" ||
	node?.type === "FunctionDeclaration";
const isJsx = (node) =>
	node?.type === "JSXElement" || node?.type === "JSXFragment";
const isComponentName = (name) =>
	/^[A-Z]/.test(name ?? "") && !/^[A-Z0-9_]+$/.test(name);
const linesOf = (node) => node.loc.end.line - node.loc.start.line + 1;
const unwrap = (node) =>
	node?.type === "TSAsExpression" || node?.type === "TSSatisfiesExpression"
		? unwrap(node.expression)
		: node;
// How many steps beyond the threshold: the first is the fact itself, then every step.
const steps = (value, limit, step) =>
	value > limit ? 1 + Math.floor((value - limit - 1) / step) : 0;

const declarationOf = (statement) =>
	statement.type === "ExportNamedDeclaration" ||
	statement.type === "ExportDefaultDeclaration"
		? (statement.declaration ?? statement)
		: statement;

// Top-level functions: declarations, arrows, and also memo(fn), forwardRef(fn) and the like.
function topFunctions(program) {
	const result = [];
	for (const statement of program.body) {
		const node = declarationOf(statement);
		if (node.type === "FunctionDeclaration" && node.body)
			result.push({ name: node.id?.name, node });
		if (node.type !== "VariableDeclaration") continue;
		for (const item of node.declarations) {
			let init = unwrap(item.init);
			if (
				init?.type === "CallExpression" &&
				isFunction(unwrap(init.arguments[0]))
			)
				init = unwrap(init.arguments[0]);
			if (isFunction(init))
				result.push({ name: item.id.name, node: init });
		}
	}
	return result;
}

function walk(context, node, visit, parents = []) {
	if (!node || typeof node.type !== "string") return;
	visit(node, parents);
	const keys = context.sourceCode.visitorKeys[node.type] ?? [];
	for (const key of keys) {
		for (const child of [node[key]].flat()) {
			if (child) walk(context, child, visit, [...parents, node]);
		}
	}
}

function drawsJsx(context, node) {
	let found = false;
	walk(context, node, (child) => {
		if (isJsx(child)) found = true;
	});
	return found;
}

// An object or array between a node and a component is mapping data, not rendering.
const inConfig = (parents) =>
	parents.some(
		(node) =>
			node.type === "ObjectExpression" || node.type === "ArrayExpression"
	);

const SIGNS = [
	["lines", 150, 50, "lines"],
	["elements", 20, 10, "JSX elements"],
	["conditions", 4, 2, "render conditions"],
	["depth", 7, 1, "nesting levels"],
	["state", 3, 1, "useState"]
];

function measure(context, node) {
	const result = {
		lines: linesOf(node),
		elements: 0,
		conditions: 0,
		depth: 0,
		state: 0
	};
	walk(context, node.body, (child, parents) => {
		const config = inConfig(parents);
		if (child.type === "JSXElement" && !config) {
			result.elements += 1;
			const depth = parents.filter(
				(item) => item.type === "JSXElement"
			).length;
			result.depth = Math.max(result.depth, depth + 1);
		}
		if (config) return;
		// A condition counts only if at least one branch renders JSX: a prop value and a computation are not rendering.
		if (
			child.type === "ConditionalExpression" &&
			(drawsJsx(context, child.consequent) ||
				drawsJsx(context, child.alternate))
		)
			result.conditions += 1;
		if (
			child.type === "LogicalExpression" &&
			child.operator === "&&" &&
			drawsJsx(context, child.right)
		)
			result.conditions += 1;
		if (
			child.type === "CallExpression" &&
			(child.callee.name === "useState" ||
				child.callee.property?.name === "useState")
		)
			result.state += 1;
	});
	return result;
}

function overloaded(context, program) {
	if (under(context, TESTS) || under(context, SHARED)) return [];
	return topFunctions(program)
		.filter(
			({ name }) => isComponentName(name) && !/Skeleton$/.test(name)
		)
		.map(({ name, node }) => {
			const values = measure(context, node);
			const over = SIGNS.map(([key, limit, step, label]) => ({
				label,
				value: values[key],
				limit,
				steps: steps(values[key], limit, step)
			})).filter((sign) => sign.steps > 0);
			return { name, node, over };
		})
		.filter(({ over }) => over.length > 0);
}

const describe = (over) =>
	over
		.map(({ label, value, limit }) => `${value} ${label} (threshold ${limit})`)
		.join(", ");

const meta = (message) => ({
	type: "problem",
	schema: [],
	messages: { found: message }
});

const jsxComplexity = {
	meta: meta(
		`{{name}} is overloaded: {{signs}}. Step {{step}}: {{sign}}. ${BY_MEANING} ${NOT_YOURS}`
	),
	create: (context) => ({
		Program(program) {
			for (const { name, node, over } of overloaded(context, program)) {
				if (over.length < 3) continue;
				for (const sign of over) {
					for (let i = 1; i <= sign.steps; i += 1) {
						context.report({
							node,
							messageId: "found",
							data: {
								name,
								signs: describe(over),
								step: String(i),
								sign: sign.label
							}
						});
					}
				}
			}
		}
	})
};

const jsxComplexityHint = {
	meta: meta(
		`{{name}} is close to overload: {{signs}}. Do not add anything new to it. ${NOT_YOURS}`
	),
	create: (context) => ({
		Program(program) {
			for (const { name, node, over } of overloaded(context, program)) {
				if (over.length === 2)
					context.report({
						node,
						messageId: "found",
						data: { name, signs: describe(over) }
					});
			}
		}
	})
};

// File kinds where length is normal: data, generated code, one backend contract per file,
// Next service files (sitemap, robots, manifest).
const ALWAYS_OK =
	/-backend\.interface\.ts$|\.d\.ts$|\/index\.ts$|\/(api|mock|handlers|config|constants|schema)\/|\/src\/app\/(.+\/)?(sitemap|robots|manifest)\.ts$/;

function sizeProblem(context, program) {
	const file = path(context);
	if (
		!/\/src\/.*\.ts$/.test(file) ||
		TESTS.test(file) ||
		SHARED.test(file) ||
		ALWAYS_OK.test(file)
	)
		return null;
	const lines = context.sourceCode.lines.length;
	const functions = topFunctions(program);

	if (/\/types\//.test(file)) {
		const types = program.body.map(declarationOf).filter(
			(node) =>
				/^TS(Interface|TypeAlias|Enum)Declaration$/.test(node.type) ||
				(node.type === "VariableDeclaration" &&
					node.declarations.some((item) =>
						/^ENUM_/.test(item.id.name ?? "")
					))
		).length;
		return lines > 100 && types > 10
			? {
					what: `${lines} lines and ${types} types (threshold 100 and 10)`,
					count: steps(lines, 100, 50)
				}
			: null;
	}
	if (/\/converters\//.test(file)) {
		return lines > 200 && functions.length >= 10
			? {
					what: `${lines} lines and ${functions.length} functions (threshold 200 and 9)`,
					count: steps(lines, 200, 50)
				}
			: null;
	}
	const longest = Math.max(0, ...functions.map(({ node }) => linesOf(node)));
	if (longest > 150)
		return {
			what: `a function of ${longest} lines (threshold 150)`,
			count: steps(longest, 150, 50)
		};
	return lines > 100 && functions.length >= 4
		? {
				what: `${lines} lines and ${functions.length} functions (threshold 100 and 3)`,
				count: steps(lines, 100, 50)
			}
		: null;
}

const fileSize = {
	meta: meta(
		`The file has grown: {{what}}. Step {{step}}. Split by topic, not evenly. ${NOT_YOURS}`
	),
	create: (context) => ({
		Program(program) {
			const problem = sizeProblem(context, program);
			for (let i = 1; i <= (problem?.count ?? 0); i += 1) {
				context.report({
					loc: { line: 1, column: 0 },
					messageId: "found",
					data: { what: problem.what, step: String(i) }
				});
			}
		}
	})
};

// Only passes props: no values, logic or conditions of its own.
function passesThrough(node) {
	const statements =
		node.body.type === "BlockStatement" ? node.body.body : null;
	if (
		statements &&
		(statements.length !== 1 || statements[0].type !== "ReturnStatement")
	)
		return null;
	const root = statements ? statements[0].argument : node.body;
	if (root?.type !== "JSXElement") return null;
	const tag = root.openingElement.name;
	const name =
		tag.type === "JSXIdentifier"
			? tag.name
			: tag.type === "JSXMemberExpression"
				? tag.property.name
				: "";
	if (!/^[A-Z]/.test(name)) return null;

	const plain = (value) =>
		value?.type === "JSXExpressionContainer" &&
		(value.expression.type === "Identifier" ||
			(value.expression.type === "MemberExpression" &&
				value.expression.object.name === "props"));
	const onlyPassed = root.openingElement.attributes.every(
		(item) => item.type === "JSXSpreadAttribute" || plain(item.value)
	);
	const onlyChildren = root.children.every(
		(child) =>
			(child.type === "JSXText" && !child.value.trim()) || plain(child)
	);
	return onlyPassed && onlyChildren ? name : null;
}

const noPassThrough = {
	meta: meta(
		"{{name}} only passes props to {{target}}: a meaningless wrapper. Use {{target}} directly."
	),
	create: (context) => ({
		Program(program) {
			// A page of the page layer and a Next route file are thin wrappers: this is the reference.
			if (
				under(context, /\/src\/pages?\//) ||
				under(context, NEXT_ROUTE) ||
				under(context, TESTS)
			)
				return;
			for (const { name, node } of topFunctions(program)) {
				if (!isComponentName(name)) continue;
				const target = passesThrough(node);
				if (target)
					context.report({
						node,
						messageId: "found",
						data: { name, target }
					});
			}
		}
	})
};

const isVoid = (node) =>
	node?.type === "UnaryExpression" && node.operator === "void";

const noVoidInProps = {
	meta: meta(
		"void in a prop is not needed: pass a function (onClick={handle}) or call without void (onClick={() => remove(id)})."
	),
	create: (context) => ({
		JSXAttribute(node) {
			const value = node.value?.expression;
			if (!isFunction(value)) return;
			const body =
				value.body.type === "BlockStatement" &&
				value.body.body.length === 1
					? value.body.body[0].expression
					: value.body;
			if (isVoid(body)) context.report({ node, messageId: "found" });
		}
	})
};

export const structureRules = {
	"file-size": fileSize,
	"jsx-complexity": jsxComplexity,
	"jsx-complexity-hint": jsxComplexityHint,
	"no-pass-through": noPassThrough,
	"no-void-in-props": noVoidInProps
};

// An error + the legacy-violations list (suppressions.json); a hint is a warning.
export const structureLevels = {
	"harness/file-size": "error",
	"harness/jsx-complexity": "error",
	"harness/jsx-complexity-hint": "warn",
	"harness/no-pass-through": "error",
	"harness/no-void-in-props": "error"
};
