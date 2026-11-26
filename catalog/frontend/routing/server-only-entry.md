---
type: Pattern
title: "Серверная загрузка: свой файл и отдельная точка входа entity"
scope: stack:frontend-next-fsd
paths: ["src/entities/**/server.ts","src/entities/**/api/*.server.ts","src/app/**/page.tsx"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-26"
---

❌ серверный `fetch` экспортирован из `index.ts` entity: `index.ts` тянет клиентский код, а `server-only` падает в клиентском бандле; своя копия пути и разбора ответа рядом с RTK Query

✅ функция в `entities/<e>/api/<x>.server.ts` с `import "server-only"`, те же путь и конвертеры, что у эндпоинта RTK Query; экспорт — из `entities/<e>/server.ts`, импорт только из серверных компонентов `app`. Кеш — `fetch(…, { next: { revalidate } })`. В vitest `server-only` — заглушка через alias (в jsdom нет условия `react-server`)
