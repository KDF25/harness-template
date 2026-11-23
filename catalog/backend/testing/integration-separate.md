---
type: Pattern
title: "Интеграционные тесты — отдельно от быстрого гейта"
scope: stack:backend-node
paths: ["**/vitest.config.ts", "**/package.json"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md"
---

❌ Тесты с Docker входят в основной гейт.

✅ Гейт (typecheck, lint, unit, contract) работает без Docker; integration — отдельной командой.
