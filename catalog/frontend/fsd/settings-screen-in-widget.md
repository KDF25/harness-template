---
type: AntiPattern
title: "A settings screen split into features with wrapper tabs"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**", "src/features/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#2.1"
---

❌ A form with requests lives entirely in `features`, the widget's tab only renders it; `features` are imported into the widget's `model/config`.

✅ The whole screen lives in the widget: fields in `model/config`, UI and logic in `ui/tabs/*`, the entity holds only the API and schemas.
