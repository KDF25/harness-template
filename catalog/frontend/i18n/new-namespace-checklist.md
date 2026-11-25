---
type: Pattern
title: "Новый namespace переводов"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/shared/config/i18n/**","public/locales/**"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-25"
---

❌ JSON только на одном языке или без регистрации: ключи не типизированы, на другом языке пусто

✅ файл во всех языках `public/locales/<язык>/…`, namespace — в блок `i18n.blocks.ts`, тип и ресурс — в `i18n.config.ts` (`TNestedKeyOf`), проверка ключей — `i18n.checker.ts`
