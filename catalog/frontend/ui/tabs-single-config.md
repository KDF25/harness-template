---
type: AntiPattern
title: "Табы: подписи в странице, контент — отдельным if/switch"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#1.2"
---

❌ `Record` подписей в компоненте + перечисление триггеров и контента руками.

✅ Один массив в `model/config`, UI только мапит:
```ts
export const TABS: TTab[] = [{ value: ENUM_TAB.MAIN, labelKey: "tabs.main", Content: MainTab }];
```
