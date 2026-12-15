---
type: AntiPattern
title: "Parsing and validating query in a component"
scope: stack:frontend-next-fsd
paths: ["src/widgets/**", "src/features/**", "src/shared/config/routes/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#8.2"
---

❌ A key constant and `safeParse` in every widget.

✅ The route schema in `QUERY_PARAMS_SCHEMA`; values arrive validated:
```ts
const { itemId } = parseQueryByRoute(ENUM_PATH.X, useSearchParams());
```
