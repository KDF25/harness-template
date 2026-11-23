---
type: AntiPattern
title: "Сырой `<button>` вместо компонента"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**"]
enforcement: eslint:harness/no-raw-button
status: verified
source: "next-app docs/antipatterns.md#8.5"
---

❌ `<button className="…">` для табов, «Назад», карточек выбора.

✅ `Button` / `LoaderButton` с `variant` и цветами через `className`; выбор варианта — `CustomSelectableCard`.
