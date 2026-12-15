---
type: AntiPattern
title: "Two independent blocks in one component of hundreds of lines"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#2.2"
---

❌ Unrelated screen blocks (with their own requests) in one file.

✅ A file per block + a composition component that only lays them out.
