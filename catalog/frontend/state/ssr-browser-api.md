---
type: AntiPattern
title: "Браузерный API на уровне модуля или в initialState"
scope: stack:frontend-next-fsd
paths: ["src/**/model/**","src/**/hooks/**","src/shared/**/index.ts"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-26"
---

❌ `document`, `window`, cookie читаются при импорте модуля или в `initialState` слайса: Next пререндерит на сервере — падение или расхождение гидрации; модуль с хуками реэкспортирован из barrel `shared/*` без `"use client"` — серверный компонент тянет клиентский код

✅ браузерное — внутри эффекта, обработчика или под `typeof document !== "undefined"`; модуль с хуками, который реэкспортирует barrel, — с `"use client"` в начале
