---
type: AntiPattern
title: "A slice imports its own barrel, and tests mock the module to break the cycle"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/shared/**", "src/app/test/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.17"
---

❌ `vi.mock` with a copy of the whole route map in setup: it drifts at the first edit.

✅ Inside a `shared/*` slice imports are relative; a slice's own barrel is not imported from inside.
