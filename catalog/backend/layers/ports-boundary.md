---
type: Pattern
title: "I/O libraries only in infrastructure"
scope: stack:backend-node
paths: ["**/src/**/*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md, apps/*/AGENTS.md"
---

❌ `http/` or `application/` imports `infrastructure/`, a DB client or a broker.

✅ `application/` depends on its own ports (and a pure `domain/`), the implementations live in `infrastructure/`, wiring is in `main.ts`. The boundaries are checked by dependency-cruiser.
