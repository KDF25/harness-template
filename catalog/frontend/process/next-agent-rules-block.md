---
type: Gotcha
title: "next dev under an agent appends its own block to AGENTS.md / CLAUDE.md"
scope: stack:frontend-next-fsd
paths: ["AGENTS.md","CLAUDE.md","next.config.ts"]
enforcement: none
status: verified
source: "node_modules/next/dist/server/lib/generate-agent-files.js, Next 16, 2026-11; confirmed by the owner 2026-11-26"
---

❌ the agent runs `next dev` (e2e, a manual check): Next sees the agent and inserts a `<!-- BEGIN:nextjs-agent-rules -->` block into `AGENTS.md` or `CLAUDE.md`, and if they are missing it creates both files. The block cannot be removed from the diff: dev puts it back

✅ the block is already in the current version's `AGENTS.md`, so Next leaves the file alone; or `agentRules: false` in `next.config`. A change to `AGENTS.md` after a Next update is a new block, not an agent's edit
