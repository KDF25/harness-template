---
type: Pattern
title: "Тест до кода"
scope: stack:backend-node
paths: ["**/*.test.ts", "**/src/**/*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md#правила"
---

❌ Тест пишется после кода или правится в фазе green.

✅ Сначала red (падение по assertion) показан, затем код; в green тест не меняется.
