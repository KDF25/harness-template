---
type: AntiPattern
title: "Two services in one file"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**"]
enforcement: eslint:harness/one-inject-endpoints-per-file
status: verified
source: "next-app docs/antipatterns.md#8.7"
---

❌ Services of two different base APIs in one `*.service.ts`.

✅ One `injectEndpoints`, one file.
