// Parsing of agent commands, Python subprojects: node tests/shell-rules-python.test.mjs
import { judge } from '../core/harness/hooks/shell-rules.mjs';
const none = () => false;
const only = (n) => (x) => x === n;
const own = (x) => ['src/app/domain/a.py', 'tests/domain/test_a.py'].includes(x);
// [expectation, command, flag]
const T = [
  ['deny', 'uv add polars'], ['deny', 'uv remove polars'], ['deny', 'uv pip install ruff'], ['deny', 'pip install ruff'], ['deny', 'pip3 install -r requirements.txt'],
  ['deny', 'python -m pip install x'], ['deny', 'poetry add fastapi'], ['deny', 'cd backend && uv add duckdb'],
  [null, 'uv sync'], [null, 'uv run python -c "print(1)"'], [null, 'pip list'], [null, 'uv tree'],
  ['deny', 'uv run ruff format'], ['deny', 'uv run ruff format .'], ['deny', 'uv run ruff format src'], ['deny', 'uv run ruff format src/app/domain/b.py'],
  ['deny', 'uv run ruff format "src/**/*.py"'], [null, 'uv run ruff format src/app/domain/a.py'], [null, 'uv run ruff format src/app/domain/a.py tests/domain/test_a.py'],
  [null, 'uv run ruff format --check .'], [null, 'uv run ruff format --diff src'], ['deny', 'uv run ruff check --fix src'], [null, 'uv run ruff check src/app/domain/a.py'],
  ['deny', 'uv run pytest'], ['deny', 'uv run pytest -q'], ['deny', 'python -m pytest'], ['deny', 'pytest -x 2>&1 | tail -5'],
  [null, 'uv run pytest tests/domain/test_a.py'], [null, 'uv run pytest -q tests/domain'], [null, 'uv run pytest --version'], [null, 'uv run pytest', only('check')],
  [null, 'uv run mypy src'], [null, 'uv run lint-imports --no-logo ../harness/lint/backend/importlinter.ini'], [null, 'cat pyproject.toml']
];
let bad = 0;
for (const [want, cmd, flag] of T) {
  const got = judge(cmd, flag ?? none, own)?.decision ?? null;
  if (got !== want) { bad += 1; console.log('BAD', JSON.stringify(cmd), 'expected', want, 'got', got, judge(cmd, flag ?? none, own)?.reason ?? ''); }
}
console.log(`commands: ${T.length}, mismatches: ${bad}`);
process.exitCode = bad ? 1 : 0;
