---
type: AntiPattern
title: "Экран настроек разложен по фичам с табами-обёртками"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#2.1"
---

❌ Форма с запросами — целиком в `features`, таб виджета только рендерит её; `features` импортируются в `model/config` виджета.

✅ Экран целиком в виджете: поля — `model/config`, UI и логика — `ui/tabs/*`, entity — только API и схемы.
