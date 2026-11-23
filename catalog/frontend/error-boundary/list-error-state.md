---
type: AntiPattern
title: "Ошибка списка — только тостом"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#6.15"
---

❌

```ts
useEffect(() => { if (isError) toast.error(t("error")); }, [isError]);
```

✅ `DataState` с `error={{ onRetry: refetch }}`; `ErrorState` в виджете напрямую не пишем. Виджет в `withErrorBoundary`.
