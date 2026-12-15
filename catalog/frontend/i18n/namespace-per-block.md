---
type: AntiPattern
title: "One translation namespace for the menu, the header and the page"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**", "messages/**", "public/locales/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#3.3"
---

❌ The menu and the header take `t("tabs.main")` from the page's namespace.

✅ Each block has its own namespace; only the id is shared between them (in the entity).
