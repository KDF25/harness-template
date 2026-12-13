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

❌ `ENUM_*_BACKEND` лежит в `*-backend.interface.ts`, а все фронтовые enum сущности — в одном общем `*.types.ts`

✅ Один enum — один файл `types/<entity>-<name>.types.ts`: `ENUM_*` + `ENUM_*_BACKEND` и оба `*_TYPE`. В `*-backend.interface.ts` остаются только алиасы ответов

❌ Рядом с `xMapper = createEnumMapper(MAP_X)` объявлена `mapXToBackend = (x) => MAP_X[x]`: два способа сделать один перевод

✅ Если маппер есть, на бэкенд переводить через него: `xMapper.to(value)!`. Отдельная `mapXToBackend` нужна, только если маппера нет совсем (`from` не используется)
