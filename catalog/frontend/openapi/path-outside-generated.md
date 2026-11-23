---
type: AntiPattern
title: "Путь вне generated продублирован"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**", "src/entities/*/mock/**", "src/entities/*/constants/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.9"
---

❌ `{ url, method }` отдельно в сервисе и в моке.

✅ Одна константа `*_PATH` (`url`, `method`, `_types`) в `entities/*/constants` — для обоих.
