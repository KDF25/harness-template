---
type: AntiPattern
title: "Фильтры: строковые ключи, флаги и приведение `control`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.8"
---

❌

```ts
{ name: "filter.field", authOnly: true }
control as unknown as Control<Record<string, unknown>>
```

✅ `ENUM_FORM_*` + `*_LIST()`; ключи формы = поля запроса (плоско); условия показа — в компоненте через `.filter`.
