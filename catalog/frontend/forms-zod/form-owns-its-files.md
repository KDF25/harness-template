---
type: Pattern
title: "У каждой формы свои типы, схема и конфиг"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/schema/**", "src/features/**"]
enforcement: none
status: verified
source: "next-app docs/forms-i18n.md#1"
---

❌ Общие поля, схема или файл типов на несколько форм домена.

✅ `ENUM_FORM_*` и типы — `entities/*/types/<form>-form.types.ts`; схема — `schema/<form>.schema.ts`; поля — `features/*/model/config`; `DEFAULT_VALUES` — в файле компонента.
