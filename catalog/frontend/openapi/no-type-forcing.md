---
type: AntiPattern
title: "Forcing types with `!` and `as`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/api/**", "src/features/**"]
enforcement: eslint:harness/no-double-cast
status: verified
source: "next-app docs/antipatterns.md#6.19"
---

❌

```ts
format: format!,
format: x.format as Format
```

✅ One type for all request variants; what the contract makes required is required in the type.
