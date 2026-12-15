---
type: AntiPattern
title: "A component's own empty-value constant"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**", "src/shared/ui/**"]
enforcement: none
status: verified
source: "owner review, 2026-12"
---

❌ A component's own empty-value constant: `const NO_EMAIL = "—"`; `email ?? NO_EMAIL`

✅ Take the shared constant from `shared/config`: `email ?? EMPTY_VALUE`
