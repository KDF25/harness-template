---
type: AntiPattern
title: "Файл разбит или раздут не по теме"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/types/**", "src/**/converters/**", "src/**/hooks/**", "src/**/lib/**"]
enforcement: eslint:harness/file-size
status: verified
source: "владелец, 2026-11; подтвердил владелец 2026-11-25"
---

❌ делить файл только потому, что он длинный; складывать разные темы в один файл

✅ одних строк мало: lib и хуки — >100 строк и ≥4 функций или одна функция >150 строк; типы фронта — >100 строк и >10 типов; конвертеры — >200 строк и ≥10 функций. Типы бэкенда, generated, сервисы, моки, конфиги и `shared` — не делим.
