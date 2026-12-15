## Stack

Next (App Router), React, next-intl, FSD: `app → page → widgets → features → entities → shared`. `src/app` holds the Next route files and the app layer: a route only returns a component of the `page` layer. Imports between layers are checked by ESLint (boundaries), structure by steiger.

A component is a server component by default; `'use client'` only at the boundary where state, effects or the browser are needed. An entity's server code lives in `server.ts` with `import "server-only"`. Texts live in `messages/` (next-intl).

Before a new entity, table, form or dialog, find a reference in the project and repeat it. If there is no reference or you must deviate, ask the owner.
