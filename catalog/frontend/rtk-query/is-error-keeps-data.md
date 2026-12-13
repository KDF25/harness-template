---
type: Gotcha
title: "RTK Query: isError при перезапросе не стирает data"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**"]
enforcement: none
status: verified
source: "ревью владельца, 2026-12"
---

❌ `if (!data || isError) return <NotFound />` у запроса, который перезапрашивается по тегу. Упавший перезапрос заменяет рабочий экран заглушкой, и введённое пользователем пропадает

✅ Заглушку показывать по `!data`. Если данные уже на экране, ошибку перезапроса показывать тостом или не показывать вовсе: RTK Query при ошибке оставляет прежние `data`
