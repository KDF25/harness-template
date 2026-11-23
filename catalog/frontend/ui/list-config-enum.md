---
type: AntiPattern
title: "Список полей или опций — с сырыми строками вместо ENUM"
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

✅ ENUM и тип элемента — в `entities/*/types`, массив `*_LIST` — в `model/config` слайса:
```ts
export const ITEMS_LIST: TItem[] = [{ key: ENUM_ITEM.X, label: "a.x" }];
```
