---
type: Pattern
title: "A form's translation keys live in its block"
scope: stack:frontend-next-fsd
paths: ["messages/**", "public/locales/**", "src/**/schema/**", "src/**/model/config/**"]
enforcement: eslint:harness/no-template-i18n-key
status: verified
source: "next-app docs/forms-i18n.md#2"
---

❌ Flat shared `fields` / `errors`; template keys `` t(`x.${v}`) ``; domain texts in `common`.

✅ `form.<form>.fields.<field>.{label,placeholder,errors.<rule>}`, `buttons`, `toasts`; keys are snake_case and full.
