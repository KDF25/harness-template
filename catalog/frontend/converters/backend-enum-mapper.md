---
type: AntiPattern
title: "Самописная копия enum бэкенда или голые значения generated"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**", "src/**/model/config/**"]
enforcement: eslint:harness/no-generated-enum-value
status: verified
source: "next-app docs/antipatterns.md#6.5"
---

❌

```ts
export const ENUM_TAG = { A: 1, B: 2 } as const; // коды переписаны руками
{ value: GeneratedType.Value1 }
```

✅ Фронтовый `ENUM_*` + `ENUM_*_BACKEND` из generated + маппер своим файлом:
```ts
export const ENUM_TAG_BACKEND = { A: GeneratedTag.Value1 } as const;
export const tagMapper = createEnumMapper(MAP_TAG);
```
