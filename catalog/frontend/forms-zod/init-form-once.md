---
type: AntiPattern
title: "`form.reset` в эффекте по данным query"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**", "src/widgets/**/ui/**", "src/**/hooks/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#9.1"
---

❌ Эффект сбрасывает форму при каждом рефетче; мутация инвалидирует теги — ввод пользователя пропадает.

✅ Форма заполняется один раз на сущность (`initializedId`); асинхронная часть — внутри `getDefaultValues`.
