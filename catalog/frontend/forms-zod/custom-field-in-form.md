---
type: AntiPattern
title: "`CustomField` без `<Form>`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.4"
---

❌ `useFormContext()` = `null` → страница падает.

✅ Любой `CustomField` — внутри `<Form {...form}>`. Экран без компонентного теста не проверен.
