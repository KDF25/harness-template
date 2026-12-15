---
type: AntiPattern
title: "Authorization through `Boolean(account)` in every component"
scope: stack:frontend-next-fsd
paths: ["src/widgets/**", "src/features/**", "src/entities/*/hooks/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.10"
---

❌ While the profile loads, `isAuth = false`: a logged-in user sends guest requests. The branch is repeated in several components.

✅ One hook returns `{ isAuth, guestId, isReady }`; both requests are `skip` while `!isReady`.
