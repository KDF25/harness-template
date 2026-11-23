---
type: AntiPattern
title: "Состояние для следующего экрана — в `useState`"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/entities/*/model/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.4"
---

❌ Применённый код живёт в `useState` виджета и теряется при переходе.

✅ Код — в store (slice entity). Зависимое значение — запрос с аргументом-ключом кэша, без `useEffect`.
