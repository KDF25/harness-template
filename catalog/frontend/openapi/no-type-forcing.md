---
type: AntiPattern
title: "Подгонка типов через `!` и `as`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**", "src/features/**"]
enforcement: eslint:harness/no-double-cast
status: verified
source: "next-app docs/antipatterns.md#6.19"
---

❌

```ts
format: format!,
format: x.format as Format
```

✅ Один тип на все варианты запроса; обязательное по контракту обязательно в типе.
