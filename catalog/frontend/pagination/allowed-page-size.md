---
type: AntiPattern
title: "Размер страницы, которого нет в селекте таблицы"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/shared/config/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.16"
---

❌ `limit: 30` при вариантах `[5, 10, 25, 50, 100]` → селект пустой.

✅ Значение из списка вариантов таблицы.
