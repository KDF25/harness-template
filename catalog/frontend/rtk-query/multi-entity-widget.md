---
type: Pattern
title: "A widget over several entities: data from their hooks, a subcomponent per request"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**"]
enforcement: none
status: draft
source: "next-python-app patterns/multi-entity-widget.md (anonymized)"
---

✅ The widget takes data from the hooks of several entities; the RTK Query cache is shared, so there is no repeated request.

✅ Each request is its own subcomponent with its own states (loading, 404 → no block, error); the rest of the widget stays visible independently.

✅ `currentData`, not `data`: when a parameter changes, do not show the previous value.

❌ A new endpoint that glues the data of two entities together for one widget.
