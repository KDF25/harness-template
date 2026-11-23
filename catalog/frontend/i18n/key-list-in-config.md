---
type: AntiPattern
title: "Список ключей переводов в компоненте"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.4"
---

❌

```ts
const KEYS = ["block.first", "block.second"] as const; // в ui-файле
```

✅ `*_LIST: T<Ns>Keys[]` — в `model/config` слайса.
