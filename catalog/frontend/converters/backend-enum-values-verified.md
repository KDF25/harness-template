---
type: AntiPattern
title: "Значения enum бэкенда угаданы по порядку Value1/2/3"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.20"
---

❌ Подписи расставлены по порядку generated-значений.

✅ Соответствие подтверждается источником (действующий код, бэкенд). Нет источника — спросить. Имена `ValueN` ничего не значат.
