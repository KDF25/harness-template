---
type: AntiPattern
title: "Свой хук viewport вместо CSS"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**", "src/**/hooks/**"]
enforcement: eslint:harness/no-match-media
status: verified
source: "next-app docs/antipatterns.md#6.14"
---

❌ Хук на `matchMedia` с `getServerSnapshot = () => true` — после гидрации вёрстка прыгает.

✅ `hidden lg:block` / `lg:hidden`. Без JS не обойтись — общий `useIsMobile`.
