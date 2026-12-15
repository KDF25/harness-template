---
type: AntiPattern
title: "A monolithic form"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.6"
---

❌ 270 lines: header, tabs, fields, footer in one file.

✅ The form is `useForm`, submit and layout; blocks are neighboring files in `ui/` that get `control` through props; URLs and classes go in `model/config`.
