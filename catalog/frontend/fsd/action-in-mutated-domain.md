---
type: AntiPattern
title: "An action is not in the domain of the entity it changes"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**", "src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#7.2, 7.3"
---

❌ `features/a/create-b` with a mutation from `entities/b`; a form with a request and toasts right in the widget.

✅ `features/b/create-b`; a user action is a feature, not a widget.
