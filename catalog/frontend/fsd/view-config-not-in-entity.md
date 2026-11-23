---
type: AntiPattern
title: "Конфиг полей карточки экрана лежит в entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/constants/**", "src/widgets/**/model/config/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.3"
---

❌ `entities/*/constants/*-preview-items.config.tsx` собирает поля карточки конкретного экрана.

✅ Конфиг — в `widgets/<домен>/model/config`, тип `t` — прямо в сигнатуре.
