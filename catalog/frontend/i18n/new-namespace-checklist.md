---
type: Pattern
title: "A new translation namespace"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/shared/config/i18n/**","public/locales/**"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-25"
---

❌ JSON in only one language or without registration: the keys are not typed, and in the other language it is empty

✅ a file in all languages `public/locales/<language>/…`, the namespace in the `i18n.blocks.ts` block, the type and resource in `i18n.config.ts` (`TNestedKeyOf`), the key check in `i18n.checker.ts`
