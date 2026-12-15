---
type: AntiPattern
title: "A flag derived from a side field"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/converters/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.12"
---

❌ `Boolean(data.selectedOption)` as "added"; `useState(initial)` is not updated after a refetch.

✅ An explicit `isAdded` in the converter; the default value is one function in `lib`; state is synchronized from `data`.
