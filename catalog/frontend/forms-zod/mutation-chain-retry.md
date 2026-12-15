---
type: AntiPattern
title: "Retrying a mutation chain runs the already completed steps again"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/features/**/model/**"]
enforcement: none
status: verified
source: "frontend project review, 2026-11-26; confirmed by the owner 2026-11-26"
---

❌ A "create → configure" chain failed on the second step, and the retry calls the first again. The backend answers "already exists" and the user is stuck.

✅ Completed irreversible steps are remembered (`useRef`), and on retry only the remaining ones run. Or a partial success counts as success, and the rest continues with a hint.
