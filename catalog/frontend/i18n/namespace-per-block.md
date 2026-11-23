---
type: AntiPattern
title: "Один namespace переводов на меню, шапку и страницу"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/ui/**", "messages/**", "public/locales/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#3.3"
---

❌ Меню и шапка берут `t("tabs.main")` из namespace страницы.

✅ У каждого блока свой namespace; общий между ними только id (в entity).
