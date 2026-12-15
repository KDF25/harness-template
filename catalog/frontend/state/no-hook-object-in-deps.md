---
type: AntiPattern
title: "A hook's object in an effect's deps"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx", "src/**/hooks/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.2"
---

❌ `useEffect(..., [data, steps])`: the hook returns a new object on every render.

✅ A function without state goes outside the component; a one-time action is a flag in `useRef`.
