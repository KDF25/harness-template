---
type: AntiPattern
title: "Описание под заголовком страницы"
scope: [stack:frontend-vite-fsd]
paths: ["src/pages/**", "src/widgets/**/ui/**"]
enforcement: none
status: verified
source: "владелец, 2026-11; подтвердил владелец 2026-11-25"
---

❌ Под заголовком нового экрана — абзац-пояснение от себя (`t("description")` и ключ в локалях), хотя в задаче такого текста нет.

✅ Только `<h1>`. Описание — если его текст дал владелец или ТЗ.
