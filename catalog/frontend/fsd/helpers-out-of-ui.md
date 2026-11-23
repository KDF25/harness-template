---
type: AntiPattern
title: "Подписи, хуки и хелперы внутри UI-файла сущности"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.8"
---

❌ Константы подписей, хук и функция рядом с компонентом.

✅ Подписи — `constants`, функции — `lib` (одна на файл), хуки — `hooks`; составной UI — папка в `ui/`.
