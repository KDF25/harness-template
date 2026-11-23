---
type: AntiPattern
title: "Сброс страницы через JSON.stringify фильтров в эффекте"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.9"
---

❌

```ts
const key = JSON.stringify(filter);
useEffect(() => setValue("page", 1), [key, sort]);
```

✅ `DEFAULT_VALUES` — в файле компонента. Сброс — в обработчике фильтра (`setValue("page", 1)`) или подпиской:
```ts
useEffect(() => {
	const s = watch((_, { name }) => {
		if (name && name !== "page" && name !== "limit") setValue("page", 1);
	});
	return () => s.unsubscribe();
}, [watch, setValue]);
```
