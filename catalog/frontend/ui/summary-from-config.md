---
type: AntiPattern
title: "Несколько одинаковых строк сводки в разметке"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.7"
---

❌ Три `CustomFieldPreview` подряд руками.

✅

```ts
SUMMARY_ITEMS(data, t).map(CustomFieldPreview)
```
конфиг — в `model/config`.
