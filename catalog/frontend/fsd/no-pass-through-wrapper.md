---
type: AntiPattern
title: "Обёртка, которая только передаёт пропсы"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx"]
enforcement: eslint:harness/no-pass-through
status: verified
source: "владелец, 2026-11-23"
---

❌ компонент возвращает один другой компонент и передаёт ему свои пропсы: ни значений, ни логики, ни условий

✅ использовать внутренний компонент напрямую. Исключение — страница: тонкая обёртка над виджетом.
