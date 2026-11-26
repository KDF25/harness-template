---
type: Gotcha
title: "Vitest из Git Bash: маленькая буква диска ломает запуск"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/*.test.ts", "src/**/*.test.tsx"]
enforcement: none
status: verified
source: "владелец, 2026-11; подтвердил владелец 2026-11-25"
---

❌ `cd /d/projects/...` в Git Bash: Node видит cwd как `d:\...`, vitest пишет `RUN … d:/projects/…`, и любой тест падает до запуска: «Vitest failed to find the runner» на `beforeAll` в `src/app/test/setup.ts`. `--root "D:/…"` и `--isolate` не помогают.

✅ `node harness/bin/test.mjs` — путь ставит сам. Прямой запуск: `cd "D:/…"` (буква диска заглавная) перед `npx vitest`: в выводе `RUN … D:/projects/…`, тесты идут. Проверка: `node -e "console.log(process.cwd())"` должен печатать `D:\`.
