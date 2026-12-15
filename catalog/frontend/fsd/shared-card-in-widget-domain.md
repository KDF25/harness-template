---
type: AntiPattern
title: "A card for two screens moved into an entity"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/ui/**", "src/widgets/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#7.1"
---

❌ A card with configs sits in `entities/*/ui`, the feature button is a render-prop, widgets re-export the config.

✅ One widget domain: screens as subfolders, the card's shared `ui/` and `model/` in the domain root.
