---
type: AntiPattern
title: "Page reset through JSON.stringify of filters in an effect"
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

✅ `DEFAULT_VALUES` in the component file. Reset in the filter handler (`setValue("page", 1)`) or by subscription:
```ts
useEffect(() => {
	const s = watch((_, { name }) => {
		if (name && name !== "page" && name !== "limit") setValue("page", 1);
	});
	return () => s.unsubscribe();
}, [watch, setValue]);
```
