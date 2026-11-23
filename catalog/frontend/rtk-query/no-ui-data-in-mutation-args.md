---
type: AntiPattern
title: "UI-данные в аргументах мутации"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.5"
---

❌ В мутацию передаются id, которые не уходят на бэкенд, — ради правки кэша.

✅ Редкая операция — `invalidatesTags`, без лишних аргументов.
