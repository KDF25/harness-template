---
type: Gotcha
title: "next dev под агентом дописывает свой блок в AGENTS.md / CLAUDE.md"
scope: stack:frontend-next-fsd
paths: ["AGENTS.md","CLAUDE.md","next.config.ts"]
enforcement: none
status: verified
source: "node_modules/next/dist/server/lib/generate-agent-files.js, Next 16, 2026-11; подтвердил владелец 2026-11-26"
---

❌ агент запускает `next dev` (e2e, ручная проверка): Next видит агента и вставляет блок `<!-- BEGIN:nextjs-agent-rules -->` в `AGENTS.md` или `CLAUDE.md`, а если их нет — создаёт оба файла. Блок убрать из диффа нельзя — dev вернёт его снова

✅ блок уже стоит в `AGENTS.md` текущей версии — Next файл не трогает; либо `agentRules: false` в `next.config`. Изменение `AGENTS.md` после обновления Next — это новый блок, а не правка агента
