---
type: AntiPattern
title: "The field config of a screen's card lives in the entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/constants/**", "src/widgets/**/model/config/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.3"
---

❌ `entities/*/constants/*-preview-items.config.tsx` assembles the card fields of one particular screen.

✅ The config lives in `widgets/<domain>/model/config`, with the `t` type right in the signature.
