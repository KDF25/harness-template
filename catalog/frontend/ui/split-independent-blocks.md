---
type: AntiPattern
title: "Два независимых блока в одном компоненте на сотни строк"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#2.2"
---

❌ Несвязанные блоки экрана (со своими запросами) в одном файле.

✅ Файл на блок + компонент-композиция, который только раскладывает их.
