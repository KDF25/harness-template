---
type: Gotcha
title: "A form reset from an async source overwrites data that is already synchronized"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/model/hooks/**", "src/features/**/model/**"]
enforcement: none
status: verified
source: "frontend project review, 2026-11-26; confirmed by the owner 2026-11-26"
---

❌ The form's main data and a dependent list load in parallel. The `form.reset` of the main data arrived later and overwrote the already applied list, while the "synchronized" flag stayed `true`.

✅ The dependent synchronization waits until the main data is applied: a flag in state or `skip` until ready. After `reset` the synchronization flag is cleared.
