---
type: AntiPattern
title: "Форма-монолит"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/ui/**"]
enforcement: none
status: verified
source: "next-app docs/antipatterns.md#8.6"
---

❌ 270 строк: шапка, вкладки, поля, подвал в одном файле.

✅ Форма — `useForm`, сабмит, раскладка; блоки — соседние файлы в `ui/`, получают `control` пропсами; URL и классы — `model/config`.
