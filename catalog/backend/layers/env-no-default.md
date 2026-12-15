---
type: Pattern
title: "Environment mode without a default value"
scope: stack:backend-node
paths: ["**/src/**/*env*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md, apps/*/AGENTS.md"
---

❌ `APP_ENV` defaults to `dev`: in production the wrong mode is silently enabled.

✅ Env is parsed by zod at startup; `APP_ENV` accepts only the listed values, and without it the process does not start.
