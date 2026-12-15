---
type: AntiPattern
title: "`form.reset` in an effect on query data"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**", "src/**/hooks/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#9.1"
---

❌ An effect resets the form on every refetch; a mutation invalidates tags and the user's input disappears.

✅ The form is filled once per entity (`initializedId`); the async part goes inside `getDefaultValues`.
