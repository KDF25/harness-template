---
type: AntiPattern
title: "`void` в пропсе-обработчике"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx"]
enforcement: eslint:harness/no-void-in-props
status: verified
source: "владелец, 2026-11-23"
---

❌ `onClick={() => void handle()}`

✅ `onClick={handle}`; с аргументом — `onClick={() => remove(id)}`. Async-функция подходит под `() => void` без всякого `void`.
