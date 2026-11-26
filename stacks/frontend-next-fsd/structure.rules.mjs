// Правила структуры: размер файла, перегруженный JSX, обёртки без смысла, void в пропсах.
// Замечание на каждый шаг сверх порога: список старых нарушений (suppressions.json) считает замечания,
// поэтому рост внутри уже плохого файла — новая ошибка.
// Отличие от Vite-стека: файлы маршрутов Next в src/app — тонкие обёртки над слоем page по смыслу.
const path = (context) => context.filename.replaceAll("\\", "/");
const under = (context, pattern) => pattern.test(path(context));

const TESTS = /\.(test|spec)\.tsx?$|\/src\/app\/test\//;
const SHARED = /\/src\/shared\//;
// Файлы, которые Next ищет по имени: страница, раскладка, ошибки, загрузка.
const NEXT_ROUTE =
	/\/src\/app\/(.+\/)?(page|layout|template|default|loading|error|global-error|not-found)\.tsx$/;
const NOT_YOURS =
	"Старый код не переделывай: не твоя задача — скажи владельцу.";
const BY_MEANING =
	"Дели по смыслу: свои данные или условия, повтор, именованный блок экрана. Обёртка ради строк запрещена.";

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
// Сколько шагов сверх порога: первый — сам факт, дальше каждые step.
const steps = (value, limit, step) =>
	value > limit ? 1 + Math.floor((value - limit - 1) / step) : 0;

const declarationOf = (statement) =>
	statement.type === "ExportNamedDeclaration" ||
	statement.type === "ExportDefaultDeclaration"
		? (statement.declaration ?? statement)
		: statement;

// Функции верхнего уровня: объявления, стрелки, а также memo(fn), forwardRef(fn) и подобные.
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

// Объект или массив между узлом и компонентом — это данные для маппинга, а не отрисовка.
const inConfig = (parents) =>
	parents.some(
		(node) =>
			node.type === "ObjectExpression" || node.type === "ArrayExpression"
	);

const SIGNS = [
	["lines", 150, 50, "строк"],
	["elements", 20, 10, "JSX-элементов"],
	["conditions", 4, 2, "условий отрисовки"],
	["depth", 7, 1, "уровней вложенности"],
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
		// Условие считаем, только если хотя бы одна ветка рисует JSX: значение пропса и вычисление — не отрисовка.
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
		.map(({ label, value, limit }) => `${value} ${label} (порог ${limit})`)
		.join(", ");

const meta = (message) => ({
	type: "problem",
	schema: [],
	messages: { found: message }
});

const jsxComplexity = {
	meta: meta(
		`{{name}} перегружен: {{signs}}. Шаг {{step}}: {{sign}}. ${BY_MEANING} ${NOT_YOURS}`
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
		`{{name}} близок к перегрузке: {{signs}}. Новое в него не складывай. ${NOT_YOURS}`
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

// Виды файлов, где длина — норма: данные, сгенерированное, один контракт бэкенда на файл,
// служебные файлы Next (карта сайта, robots, манифест).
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
					what: `${lines} строк и ${types} типов (порог 100 и 10)`,
					count: steps(lines, 100, 50)
				}
			: null;
	}
	if (/\/converters\//.test(file)) {
		return lines > 200 && functions.length >= 10
			? {
					what: `${lines} строк и ${functions.length} функций (порог 200 и 9)`,
					count: steps(lines, 200, 50)
				}
			: null;
	}
	const longest = Math.max(0, ...functions.map(({ node }) => linesOf(node)));
	if (longest > 150)
		return {
			what: `функция на ${longest} строк (порог 150)`,
			count: steps(longest, 150, 50)
		};
	return lines > 100 && functions.length >= 4
		? {
				what: `${lines} строк и ${functions.length} функций (порог 100 и 3)`,
				count: steps(lines, 100, 50)
			}
		: null;
}

const fileSize = {
	meta: meta(
		`Файл разросся: {{what}}. Шаг {{step}}. Раздели по теме, а не поровну. ${NOT_YOURS}`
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

// Только передаёт пропсы: своих значений, логики и условий нет.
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
		"{{name}} только передаёт пропсы в {{target}}: обёртка без смысла. Используй {{target}} напрямую."
	),
	create: (context) => ({
		Program(program) {
			// Страница слоя page и файл маршрута Next — тонкие обёртки: это эталон.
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
		"void в пропсе не нужен: передай функцию (onClick={handle}) или вызови без void (onClick={() => remove(id)})."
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

// Ошибка + список старых нарушений (suppressions.json); подсказка — предупреждение.
export const structureLevels = {
	"harness/file-size": "error",
	"harness/jsx-complexity": "error",
	"harness/jsx-complexity-hint": "warn",
	"harness/no-pass-through": "error",
	"harness/no-void-in-props": "error"
};
