---
type: AntiPattern
title: "Сброс общего состояния на любую ошибку"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**", "src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#9.3"
---

❌

```ts
catch { dispatch(resetDiscount()); } // снимает и при сетевой ошибке
```

✅ Мутация инвалидирует тег запроса проверки; сбрасывает обработчик ошибки этого запроса.
