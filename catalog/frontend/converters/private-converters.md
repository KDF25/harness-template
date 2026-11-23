---
type: AntiPattern
title: "Конвертеры и коды бэкенда видны снаружи entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/index.ts", "src/entities/*/converters/**", "src/widgets/**", "src/features/**"]
enforcement: eslint:harness/no-converters-reexport
status: verified
source: "next-app docs/antipatterns.md#6.4"
---

❌ `export * from "./converters"` в `index.ts`; виджет сам маппит язык в код бэкенда.

✅ Converters не экспортируются. Виджет передаёт фронтовое значение, код бэкенда получает `api`.
