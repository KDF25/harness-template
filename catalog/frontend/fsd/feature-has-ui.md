---
type: AntiPattern
title: "A feature that is a one-off hook without UI"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.2"
---

❌ `features/*/hooks/use-toggle-x.ts` with mutations and toasts, called in one place.

✅ A UI feature in the domain of the entity it changes; the mutation is inside the component.
