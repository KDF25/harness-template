---
type: AntiPattern
title: "Действие лежит не в домене меняемой сущности"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**", "src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.2, 7.3"
---

❌ `features/a/create-b` с мутацией из `entities/b`; форма с запросом и тостами — прямо в виджете.

✅ `features/b/create-b`; действие пользователя — фича, а не виджет.
