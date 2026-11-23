---
type: AntiPattern
title: "Конфиг меню — обёртка `map` без данных"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/model/**config*"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#1.3"
---

❌

```ts
export const MENU_ITEMS = TAB_IDS.map((tab) => ({ tab }));
```

✅ Явный статический список: `label`, `path`, `icon`. Конфиг без своих данных не создаётся.
