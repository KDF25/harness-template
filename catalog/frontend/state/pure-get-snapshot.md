---
type: AntiPattern
title: "A side effect in `getSnapshot`"
scope: stack:frontend-next-fsd
paths: ["src/**/hooks/**", "src/**/lib/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.13"
---

❌ `useSyncExternalStore(sub, () => ensureCookie())`: render writes a cookie and creates a uuid.

✅ Writing goes in `useEffect`, render is pure.
