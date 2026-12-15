---
type: AntiPattern
title: "Backend enum values guessed by the Value1/2/3 order"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.20"
---

❌ Labels assigned in the order of the generated values.

✅ The mapping is confirmed by a source (working code, the backend). With no source, ask. The `ValueN` names mean nothing.
