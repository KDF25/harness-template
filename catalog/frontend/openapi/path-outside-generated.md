---
type: AntiPattern
title: "A path outside generated is duplicated"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**", "src/entities/*/mock/**", "src/entities/*/constants/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.9"
---

❌ `{ url, method }` separately in the service and in the mock.

✅ One `*_PATH` constant (`url`, `method`, `_types`) in `entities/*/constants` for both.
