---
type: AntiPattern
title: "snake_case in query"
scope: stack:frontend-next-fsd
paths: ["src/shared/config/routes/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#8.3"
---

❌ `item_id`, `save_item`.

✅ camelCase in both the code and the URL: `itemId`, `saveItem`.
