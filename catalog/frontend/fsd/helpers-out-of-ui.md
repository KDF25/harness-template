---
type: AntiPattern
title: "Labels, hooks and helpers inside an entity's UI file"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.8"
---

❌ Label constants, a hook and a function next to the component.

✅ Labels go in `constants`, functions in `lib` (one per file), hooks in `hooks`; a composite UI is a folder in `ui/`.
