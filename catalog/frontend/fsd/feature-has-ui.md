---
type: AntiPattern
title: "Фича — одноразовый хук без UI"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.2"
---

❌ `features/*/hooks/use-toggle-x.ts` с мутациями и тостами, вызван в одном месте.

✅ UI-фича в домене сущности, которую она меняет; мутация внутри компонента.
