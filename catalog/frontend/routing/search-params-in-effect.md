---
type: AntiPattern
title: "`searchParams` in the deps of a navigation effect"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*sidebar*/**", "src/**/*nav*"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#3.2"
---

❌ An effect that expands menu sections depends on `searchParams` and reruns on every tab change. The item's active state is computed from pathname only, so all items with the same path are highlighted.

✅ The effect depends only on `pathname`; query is compared at render time, together with the path:
```ts
if (!matchesPathname(itemPath, pathname)) return false;
return !expectedQuery || matchesQuery(expectedQuery, searchParams);
```
