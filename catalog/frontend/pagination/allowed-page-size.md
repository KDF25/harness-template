---
type: AntiPattern
title: "A page size that is not in the table's select"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/shared/config/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.16"
---

❌ `limit: 30` with options `[5, 10, 25, 50, 100]` → the select is empty.

✅ A value from the table's list of options.
