---
type: Gotcha
title: "A background refetch error unmounts a form with long-lived state"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/*.tsx", "src/pages/**/ui/*.tsx"]
enforcement: none
status: verified
source: "frontend project review, 2026-12-22; confirmed by the owner 2026-12-22"
---

❌ A form with a send queue or long input renders inside the data state component of a query that the form's own mutations invalidate. The component checks `isError` before data: a failed background refetch replaces the form with an error, and the queue, statuses and typed values are lost.

✅ For such a form show the error only when there is no data yet (`isError && !currentData`), or load the data once without subscribing to invalidation. A form's mutations should not invalidate the tag of the query that holds the form itself unless it is needed.
