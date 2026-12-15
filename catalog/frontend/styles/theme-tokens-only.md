---
type: AntiPattern
title: "A Tailwind color outside the theme"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/*.tsx"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-25"
---

❌ `bg-slate-200`, `text-blue-500`, your own hex: it does not change when the theme changes

✅ only the design system variables (`bg-background`, `text-primary`, `border-border`), defined for `:root` and `.dark` in `theme.css`; classes go through `cn`
