---
type: Pattern
title: "Server loading: its own file and a separate entity entry point"
scope: stack:frontend-next-fsd
paths: ["src/entities/**/server.ts","src/entities/**/api/*.server.ts","src/app/**/page.tsx"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-26"
---

❌ a server `fetch` exported from the entity's `index.ts`: `index.ts` pulls in client code and `server-only` fails in the client bundle; its own copy of the path and response parsing next to RTK Query

✅ a function in `entities/<e>/api/<x>.server.ts` with `import "server-only"`, the same path and converters as the RTK Query endpoint; exported from `entities/<e>/server.ts`, imported only from `app` server components. Cache: `fetch(…, { next: { revalidate } })`. In vitest `server-only` is a stub through an alias (jsdom has no `react-server` condition)
