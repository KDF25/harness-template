---
type: AntiPattern
title: "Resetting shared state on any error"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**", "src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.3"
---

❌

```ts
catch { dispatch(resetDiscount()); } // also resets on a network error
```

✅ A mutation invalidates the tag of the check query; the error handler of that query does the reset.
