---
type: AntiPattern
title: "Converters and backend codes visible outside the entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/index.ts", "src/entities/*/converters/**", "src/widgets/**", "src/features/**"]
enforcement: eslint:harness/no-converters-reexport
status: verified
source: "next-app docs/antipatterns.md#6.4"
---

❌ `export * from "./converters"` in `index.ts`; the widget maps the language to a backend code itself.

✅ Converters are not exported. The widget passes the frontend value, and `api` gets the backend code.
