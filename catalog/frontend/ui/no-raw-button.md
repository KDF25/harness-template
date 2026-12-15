---
type: AntiPattern
title: "A raw `<button>` instead of a component"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**"]
enforcement: eslint:harness/no-raw-button
status: verified
source: "next-app docs/antipatterns.md#8.5"
---

❌ `<button className="…">` for tabs, "Back", selection cards.

✅ `Button` / `LoaderButton` with `variant` and colors through `className`; the choice of variant is `CustomSelectableCard`.
