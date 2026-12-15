---
type: AntiPattern
title: "A success toast although no request was sent"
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

✅ An early `return` if there is nothing to execute. The error is `getApiErrorDetail(error) ?? t("toasts.error")`.
