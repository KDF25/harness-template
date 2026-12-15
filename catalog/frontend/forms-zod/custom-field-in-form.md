---
type: AntiPattern
title: "`CustomField` without `<Form>`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.4"
---

❌ `useFormContext()` = `null` → the page crashes.

✅ Any `CustomField` goes inside `<Form {...form}>`. A screen without a component test is not verified.
