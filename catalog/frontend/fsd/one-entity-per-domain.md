---
type: AntiPattern
title: "Несколько entity на один и тот же объект"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#6.1"
---

❌ Две entity на один объект (список и избранное этого объекта); мутации одной инвалидируют теги другой.

✅ Одна entity, внутри сегментов (кроме плоского `api/`) — подпапки по контексту, общее — в корне сегмента.
