---
type: AntiPattern
title: "Признак выводится из побочного поля"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/*/converters/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#6.12"
---

❌ `Boolean(data.selectedOption)` как «добавлено»; `useState(initial)` не обновляется после рефетча.

✅ Явный `isAdded` в конвертере; значение по умолчанию — одна функция в `lib`; состояние синхронизируется по `data`.
