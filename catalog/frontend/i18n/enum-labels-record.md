---
type: AntiPattern
title: "Подписи enum — `string` + приведение `as`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/constants/**", "src/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.7"
---

❌

```ts
{ value: X; label: string }[]
t(item.label as TKeys)
```

✅

```ts
export const X_LABELS: Record<ENUM_X_TYPE, TOptionsKeys> = { /* … */ };
```
в `constants` entity; опции — общим хуком «значение → подпись».
