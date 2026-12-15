---
type: AntiPattern
title: "State for the next screen in `useState`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/entities/*/model/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.4"
---

❌ An applied code lives in the widget's `useState` and is lost on navigation.

✅ The code goes in the store (an entity slice). A dependent value is a query with an argument as the cache key, with no `useEffect`.
