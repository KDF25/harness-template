---
type: AntiPattern
title: "Обход запрета импорта через реэкспорт"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/types/**", "src/entities/*/converters/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.6"
---

❌

```ts
// types/backend.interface.ts
export { GeneratedType } from "@/shared/api"; // ради converters
```

✅ Converters берут `ENUM_*_BACKEND.KEY` из своих types. Запрет линтера не обходится реэкспортом.
