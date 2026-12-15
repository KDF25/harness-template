---
type: Gotcha
title: "Vitest from Git Bash: a lowercase drive letter breaks the run"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/*.test.ts", "src/**/*.test.tsx"]
enforcement: none
status: verified
source: "owner, 2026-11; confirmed by the owner 2026-11-25"
---

❌ `cd /d/projects/...` in Git Bash: Node sees the cwd as `d:\...`, vitest prints `RUN … d:/projects/…`, and every test fails before running: "Vitest failed to find the runner" on `beforeAll` in `src/app/test/setup.ts`. `--root "D:/…"` and `--isolate` do not help.

✅ `node harness/bin/test.mjs` sets the path itself. A direct run: `cd "D:/…"` (uppercase drive letter) before `npx vitest`: the output shows `RUN … D:/projects/…` and the tests run. Check: `node -e "console.log(process.cwd())"` must print `D:\`.
