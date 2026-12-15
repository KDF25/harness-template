---
type: Gotcha
title: "A script on Windows wrote CRLF"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-26"
---

❌ editing files with a script (Python in text mode, `>` in PowerShell) on Windows: line endings become CRLF, prettier complains about the whole file, and the diff shows all of it

✅ edit with the editing tool; a script uses an explicit `\n` (Python: `newline="\n"`); afterwards `prettier --check` on the changed files
