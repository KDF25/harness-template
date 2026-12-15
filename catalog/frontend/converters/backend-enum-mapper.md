---
type: AntiPattern
title: "A hand-written copy of a backend enum or bare generated values"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**", "src/**/model/config/**"]
enforcement: eslint:harness/no-generated-enum-value
status: verified
source: "next-app docs/antipatterns.md#6.5"
---

❌

```ts
export const ENUM_TAG = { A: 1, B: 2 } as const; // codes retyped by hand
{ value: GeneratedType.Value1 }
```

✅ A frontend `ENUM_*` + `ENUM_*_BACKEND` from generated + a mapper in its own file:
```ts
export const ENUM_TAG_BACKEND = { A: GeneratedTag.Value1 } as const;
export const tagMapper = createEnumMapper(MAP_TAG);
```

❌ `ENUM_*_BACKEND` lives in `*-backend.interface.ts`, and all of the entity's frontend enums sit in one shared `*.types.ts`

✅ One enum, one file `types/<entity>-<name>.types.ts`: `ENUM_*` + `ENUM_*_BACKEND` and both `*_TYPE`. Only response aliases stay in `*-backend.interface.ts`

❌ Next to `xMapper = createEnumMapper(MAP_X)` there is `mapXToBackend = (x) => MAP_X[x]`: two ways to do one translation

✅ If a mapper exists, translate to the backend through it: `xMapper.to(value)!`. A separate `mapXToBackend` is needed only when there is no mapper at all (`from` is not used)
