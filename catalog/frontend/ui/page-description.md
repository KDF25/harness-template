---
type: AntiPattern
title: "A description under the page heading"
scope: [stack:frontend-vite-fsd]
paths: ["src/pages/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "owner, 2026-11; confirmed by the owner 2026-11-25"
---

❌ Under the heading of a new screen, an explanatory paragraph of your own (`t("description")` and a locale key) although the task has no such text.

✅ Only the `<h1>`. A description only if its text came from the owner or the spec.
