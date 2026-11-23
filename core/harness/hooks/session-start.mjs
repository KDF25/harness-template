// Закон грузится через @ в CLAUDE.md; здесь только текущее состояние. Обычный вывод становится контекстом сессии.
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { injectedFile, input, projectDir, root } from './lib.mjs';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const { source, session_id: session } = input();
const top = root();
if (top) {
	const file = injectedFile(top, session);
	// После сжатия и очистки подставленное пропадает из контекста — выдать заново.
	if (source === 'compact' || source === 'clear') rmSync(file, { force: true });
	const dir = dirname(file);
	for (const name of existsSync(dir) ? readdirSync(dir) : []) {
		if (Date.now() - statSync(join(dir, name)).mtimeMs > WEEK_MS) rmSync(join(dir, name), { force: true });
	}
}

const status = join(projectDir(), 'harness', 'status.md');
if (existsSync(status)) console.log(readFileSync(status, 'utf8'));
