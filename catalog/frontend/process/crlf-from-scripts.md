---
type: Gotcha
title: "Скрипт на Windows записал CRLF"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**"]
enforcement: none
status: verified
source: "документы проекта, 2026-11; подтвердил владелец 2026-11-26"
---

❌ правка файлов скриптом (Python в текстовом режиме, `>` в PowerShell) на Windows: переводы строк становятся CRLF, prettier ругается на весь файл, дифф показывает его целиком

✅ правки — инструментом редактирования; скрипт — с явным `\n` (Python: `newline="\n"`); после — `prettier --check` по изменённым файлам
