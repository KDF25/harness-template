---
type: AntiPattern
title: "Объект хука в deps эффекта"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx", "src/**/hooks/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.2"
---

❌ `useEffect(..., [data, steps])` — хук отдаёт новый объект на каждом рендере.

✅ Функция без состояния — вне компонента; разовое действие — флаг в `useRef`.
