---
type: AntiPattern
title: "A custom viewport hook instead of CSS"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**", "src/**/hooks/**"]
enforcement: eslint:harness/no-match-media
status: verified
source: "next-app docs/antipatterns.md#6.14"
---

❌ A `matchMedia` hook with `getServerSnapshot = () => true`: after hydration the layout jumps.

✅ `hidden lg:block` / `lg:hidden`. If JS is unavoidable, the shared `useIsMobile`.
