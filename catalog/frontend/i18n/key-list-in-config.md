---
type: AntiPattern
title: "A list of translation keys in a component"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.4"
---

❌

```ts
const KEYS = ["block.first", "block.second"] as const; // in the ui file
```

✅ `*_LIST: T<Ns>Keys[]` lives in the slice's `model/config`.
