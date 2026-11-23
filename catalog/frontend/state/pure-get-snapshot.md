---
type: AntiPattern
title: "Побочный эффект в `getSnapshot`"
scope: stack:frontend-next-fsd
paths: ["src/**/hooks/**", "src/**/lib/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.13"
---

❌ `useSyncExternalStore(sub, () => ensureCookie())` — рендер пишет cookie и создаёт uuid.

✅ Запись — в `useEffect`, рендер чистый.
