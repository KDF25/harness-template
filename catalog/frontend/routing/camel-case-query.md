---
type: AntiPattern
title: "snake_case в query"
scope: stack:frontend-next-fsd
paths: ["src/shared/config/routes/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#8.3"
---

❌ `item_id`, `save_item`.

✅ camelCase и в коде, и в URL: `itemId`, `saveItem`.
