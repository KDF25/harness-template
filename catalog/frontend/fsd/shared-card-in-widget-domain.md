---
type: AntiPattern
title: "Карточка для двух экранов уехала в entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/ui/**", "src/widgets/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#7.1"
---

❌ Карточка с конфигами — в `entities/*/ui`, кнопка фичи — render-prop, виджеты реэкспортируют конфиг.

✅ Один домен виджетов: экраны — подпапками, общие `ui/` и `model/` карточки — в корне домена.
