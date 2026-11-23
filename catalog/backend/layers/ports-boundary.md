---
type: Pattern
title: "Библиотеки ввода-вывода — только в infrastructure"
scope: stack:backend-node
paths: ["**/src/**/*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md, apps/*/AGENTS.md"
---

❌ `http/` или `application/` импортирует `infrastructure/`, клиент БД или брокера.

✅ `application/` зависит от своих портов (и чистого `domain/`), реализации — в `infrastructure/`, сборка — в `main.ts`. Границы проверяет dependency-cruiser.
