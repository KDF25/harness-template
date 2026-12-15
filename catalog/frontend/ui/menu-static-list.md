---
type: AntiPattern
title: "A menu config that is a `map` wrapper without data"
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

✅ An explicit static list: `label`, `path`, `icon`. A config without data of its own is not created.
