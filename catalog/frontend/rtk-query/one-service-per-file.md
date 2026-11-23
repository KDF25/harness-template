---
type: AntiPattern
title: "Два сервиса в одном файле"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**"]
enforcement: eslint:harness/one-inject-endpoints-per-file
status: verified
source: "next-app docs/antipatterns.md#8.7"
---

❌ Сервисы двух разных базовых API в одном `*.service.ts`.

✅ Один `injectEndpoints` — один файл.
