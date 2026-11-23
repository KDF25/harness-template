---
type: AntiPattern
title: "Имя файла переводов не совпадает с ключом namespace"
scope: stack:frontend-next-fsd
paths: ["messages/**", "src/shared/config/i18n/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#4.1"
---

❌ Ключ `user_menu`, файл `user-menu.json` → MODULE_NOT_FOUND.

✅ Файл `user_menu.json` во всех языках + регистрация в конфиге, проверке i18n и тестовом i18n.
