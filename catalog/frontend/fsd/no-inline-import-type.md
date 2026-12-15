---
type: AntiPattern
title: "Inline `import(\"pkg\").Type` in types"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.ts", "src/**/*.tsx"]
enforcement: eslint:harness/no-inline-import-type
status: verified
source: "next-app docs/antipatterns.md#4.2"
---

❌

```ts
type T = { country?: import("pkg").Country };
```

✅

```ts
import type { Country } from "pkg";
type T = { country?: Country };
```
