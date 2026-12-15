---
type: AntiPattern
title: "A link with query as a template string"
scope: stack:frontend-next-fsd
paths: ["src/**/*.ts", "src/**/*.tsx"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#8.1"
---

❌

```ts
router.push(`${ENUM_PATH.X}?item_id=${id}#payment`);
```

✅

```ts
router.push(buildRouteWithQuery(ENUM_PATH.X, { itemId: id }, ENUM_ROUTE_HASH.PAYMENT));
buildRoute(ENUM_PATH.Y, { id }, query);
```
