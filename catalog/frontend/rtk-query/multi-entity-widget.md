---
type: Pattern
title: "Виджет на нескольких entities — данные из их хуков, у каждого запроса свой подкомпонент"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**"]
enforcement: none
status: draft
source: "next-python-app patterns/multi-entity-widget.md (обезличено)"
---

✅ Виджет берёт данные из хуков нескольких entities; общий кэш RTK Query — повторного запроса нет.

✅ Каждый запрос — свой подкомпонент со своими состояниями (загрузка, 404 → без блока, ошибка); остальная часть виджета видна независимо.

✅ `currentData`, а не `data`: при смене параметра не показывать прежнее значение.

❌ Новый эндпоинт, склеивающий данные двух entities ради одного виджета.
