---
type: AntiPattern
title: "`searchParams` в deps эффекта навигации"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*sidebar*/**", "src/**/*nav*"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#3.2"
---

❌ Эффект, раскрывающий секции меню, зависит от `searchParams` и пересчитывается при каждой смене таба. Активность пункта считается только по pathname — подсвечены все пункты с одним путём.

✅ Эффект — только от `pathname`; query сравнивается при рендере, вместе с путём:
```ts
if (!matchesPathname(itemPath, pathname)) return false;
return !expectedQuery || matchesQuery(expectedQuery, searchParams);
```
