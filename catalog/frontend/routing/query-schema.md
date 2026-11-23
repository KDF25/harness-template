---
type: AntiPattern
title: "Разбор и проверка query в компоненте"
scope: stack:frontend-next-fsd
paths: ["src/widgets/**", "src/features/**", "src/shared/config/routes/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#8.2"
---

❌ Ключ-константа и `safeParse` в каждом виджете.

✅ Схема маршрута в `QUERY_PARAMS_SCHEMA`; значения приходят проверенными:
```ts
const { itemId } = parseQueryByRoute(ENUM_PATH.X, useSearchParams());
```
