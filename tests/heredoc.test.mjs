// Text in a heredoc is not commands: node tests/heredoc.test.mjs
import { judge } from '../core/harness/hooks/shell-rules.mjs';
const T = [
	[null, "mkdir -p x && cat > p.md <<'E'\n# Plan\nnpx prettier --write src\ngit push\nE\n"],
	[null, "cat > \"$TEMP/a.mjs\" <<'EOF'\nnpm run build\nEOF\nnode a.mjs"],
	['deny', "cat > p.md <<'E'\ntext\nE\ngit push"],
	['deny', "cat > p.md <<'E'\ntext\nE\nnpx prettier --write src"],
	['deny', "cat <<'E' | bash\ngit push\nE"],
	['deny', "bash <<'E'\ngit push\nE"],
	['deny', 'cat > p.md <<E\n$(git push)\nE'],
	['deny', "cat > ~/.harness-state/x <<'E'\nx\nE"],
	['deny', "cat > p.md <<'E'\nx\nE\ncat > q.md <<'E'\ny\nE\nnpm install x"],
	['deny', "cat > harness/lint/suppressions.json <<'E'\n{}\nE"],
	['deny', "cat > p.md <<'E'\r\nx\r\nE\r\ngit push\r\n"]
];
let bad = 0;
for (const [want, cmd] of T) {
	const got = judge(cmd, () => false)?.decision ?? null;
	if (got !== want) { bad += 1; console.log('MISMATCH', want, got, JSON.stringify(cmd)); }
}
console.log('heredoc', T.length, 'mismatches', bad);
