---
type: Pattern
title: "Test before code"
scope: stack:backend-node
paths: ["**/*.test.ts", "**/src/**/*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md#rules"
---

❌ The test is written after the code or edited in the green phase.

✅ First the red (a failing assertion) is shown, then the code; in green the test does not change.
