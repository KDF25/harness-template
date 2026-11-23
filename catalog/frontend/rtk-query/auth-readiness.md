---
type: AntiPattern
title: "Авторизация через `Boolean(account)` в каждом компоненте"
scope: stack:frontend-next-fsd
paths: ["src/widgets/**", "src/features/**", "src/entities/*/hooks/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.10"
---

❌ Пока грузится профиль, `isAuth = false` — у залогиненного уходят гостевые запросы. Ветка повторена в нескольких компонентах.

✅ Один хук отдаёт `{ isAuth, guestId, isReady }`; оба запроса `skip`, пока `!isReady`.
