---
type: AntiPattern
title: "Filters: string keys, flags and casting `control`"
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

✅ `ENUM_FORM_*` + `*_LIST()`; form keys = request fields (flat); display conditions live in the component via `.filter`.
