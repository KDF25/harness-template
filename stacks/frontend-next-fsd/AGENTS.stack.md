## Стек

Next (App Router), React, next-intl, FSD: `app → page → widgets → features → entities → shared`. В `src/app` — файлы маршрутов Next и слой app: маршрут только отдаёт компонент слоя `page`. Импорты между слоями проверяет ESLint (boundaries), структуру — steiger.

Компонент серверный по умолчанию; `'use client'` — только на границе, где нужны состояние, эффекты или браузер. Серверный код entity — в `server.ts` с `import "server-only"`. Тексты — в `messages/` (next-intl).

Перед новой entity, таблицей, формой, диалогом — найти в проекте образец и повторить. Образца нет или нужно отступить — спросить владельца.
