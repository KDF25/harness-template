---
type: AntiPattern
title: "Мок модуля в тестах ради цикла импортов"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/shared/**", "src/app/test/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.17"
---

❌ `vi.mock` с копией всей карты роутов в setup — разойдётся при первой правке.

✅ Внутри слайса `shared/*` импорты относительные; свой barrel изнутри не импортируется.
