---
type: AntiPattern
title: "UI data in mutation arguments"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.5"
---

❌ Ids that do not go to the backend are passed into a mutation to fix up the cache.

✅ For a rare operation use `invalidatesTags`, with no extra arguments.
