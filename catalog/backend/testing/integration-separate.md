---
type: Pattern
title: "Integration tests separate from the fast gate"
scope: stack:backend-node
paths: ["**/vitest.config.ts", "**/package.json"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md"
---

❌ Tests that need Docker are part of the main gate.

✅ The gate (typecheck, lint, unit, contract) runs without Docker; integration runs as a separate command.
