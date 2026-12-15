---
type: AntiPattern
title: "Tabs: labels in the page, content as a separate if/switch"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#1.2"
---

❌ A `Record` of labels in the component + triggers and content listed by hand.

✅ One array in `model/config`, the UI only maps it:
```ts
export const TABS: TTab[] = [{ value: ENUM_TAB.MAIN, labelKey: "tabs.main", Content: MainTab }];
```
