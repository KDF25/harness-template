---
type: AntiPattern
title: "`void` in a handler prop"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx"]
enforcement: eslint:harness/no-void-in-props
status: verified
source: "owner, 2026-11-23"
---

❌ `onClick={() => void handle()}`

✅ `onClick={handle}`; with an argument `onClick={() => remove(id)}`. An async function fits `() => void` without any `void`.
