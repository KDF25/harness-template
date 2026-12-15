---
type: AntiPattern
title: "Enum labels as `string` + an `as` cast"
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
in the entity's `constants`; options through a shared "value → label" hook.
