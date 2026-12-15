---
type: AntiPattern
title: "The translation file name differs from the namespace key"
scope: stack:frontend-next-fsd
paths: ["messages/**", "src/shared/config/i18n/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#4.1"
---

❌ Key `user_menu`, file `user-menu.json` → MODULE_NOT_FOUND.

✅ File `user_menu.json` in all languages + registration in the config, the i18n check and the test i18n.
