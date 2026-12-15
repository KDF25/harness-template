---
type: AntiPattern
title: "A list of fields or options with raw strings instead of ENUM"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/model/config/**", "src/entities/*/types/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#1.1"
---

❌

```ts
const KEYS: { key: keyof IUser; labelKey: "a.x" | "a.y" }[] = [{ key: "x", labelKey: "a.x" }];
```

✅ The ENUM and the item type go in `entities/*/types`, the `*_LIST` array in the slice's `model/config`:
```ts
export const ITEMS_LIST: TItem[] = [{ key: ENUM_ITEM.X, label: "a.x" }];
```
