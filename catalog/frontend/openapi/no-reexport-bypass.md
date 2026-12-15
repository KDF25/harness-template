---
type: AntiPattern
title: "Bypassing the import ban through a re-export"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.6"
---

❌

```ts
// types/backend.interface.ts
export { GeneratedType } from "@/shared/api"; // for converters
```

✅ Converters take `ENUM_*_BACKEND.KEY` from their own types. The linter ban is not bypassed through a re-export.
