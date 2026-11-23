---
type: Pattern
title: "Ключи переводов формы — в её блоке"
scope: stack:frontend-next-fsd
paths: ["messages/**", "public/locales/**", "src/**/schema/**", "src/**/model/config/**"]
enforcement: eslint:harness/no-template-i18n-key
status: verified
source: "next-app docs/forms-i18n.md#2"
---

❌ Плоские общие `fields` / `errors`; шаблонные ключи `` t(`x.${v}`) ``; тексты домена в `common`.

✅ `form.<form>.fields.<field>.{label,placeholder,errors.<rule>}`, `buttons`, `toasts`; ключи snake_case, полные.
