---
type: AntiPattern
title: "Своя константа пустого значения в компоненте"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**", "src/shared/ui/**"]
enforcement: none
status: verified
source: "ревью владельца, 2026-12"
---

❌ Своя константа пустого значения в компоненте: `const NO_EMAIL = "—"`; `email ?? NO_EMAIL`

✅ Брать общую константу из `shared/config`: `email ?? EMPTY_VALUE`
