---
type: Pattern
title: "Each form has its own types, schema and config"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/schema/**", "src/features/**"]
enforcement: none
status: verified
source: "next-app docs/forms-i18n.md#1"
---

❌ Shared fields, schema or a types file for several forms of a domain.

✅ `ENUM_FORM_*` and types in `entities/*/types/<form>-form.types.ts`; the schema in `schema/<form>.schema.ts`; fields in `features/*/model/config`; `DEFAULT_VALUES` in the component file.
