---
type: AntiPattern
title: "Цвет Tailwind мимо темы"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/*.tsx"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-25"
---

❌ `bg-slate-200`, `text-blue-500`, свой hex — не меняется при смене темы

✅ только переменные дизайн-системы (`bg-background`, `text-primary`, `border-border`), заданные для `:root` и `.dark` в `theme.css`; классы — через `cn`
