---
type: AntiPattern
title: "Тост успеха, хотя запрос не ушёл"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**", "src/widgets/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.11"
---

❌

```ts
if (a) await mutA().unwrap();
else if (b) await mutB().unwrap();
toast.success(t("added"));
```

✅ Ранний `return`, если выполнять нечего. Ошибка — `getApiErrorDetail(error) ?? t("toasts.error")`.
