---
type: AntiPattern
title: "Сегмент `model` разросся без папок"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/model/**"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-25"
---

❌ пятый файл в корне `model` или папка `config/` ради одного файла

✅ до трёх файлов — в корне `model` (`config.ts`, `schemes.ts`, `types.ts`); четыре и больше — папки `config/`, `schemes/`, `types/`, файлы в них `<смысл>.<тип>.ts` (`user.config.ts`)
