---
type: Pattern
title: "Режим окружения без значения по умолчанию"
scope: stack:backend-node
paths: ["**/src/**/*env*.ts"]
enforcement: none
status: draft
source: "analytics-service AGENTS.md, apps/*/AGENTS.md"
---

❌ `APP_ENV` по умолчанию `dev` — в проде тихо включается не тот режим.

✅ Env разбирается zod при старте; `APP_ENV` — только перечисленные значения, без него процесс не стартует.
