---
type: AntiPattern
title: "Several identical summary rows in the markup"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.7"
---

❌ Three `CustomFieldPreview` in a row by hand.

✅

```ts
SUMMARY_ITEMS(data, t).map(CustomFieldPreview)
```
config in `model/config`.
