---
type: AntiPattern
title: "A browser API at module level or in initialState"
scope: stack:frontend-next-fsd
paths: ["src/**/model/**","src/**/hooks/**","src/shared/**/index.ts"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-26"
---

❌ `document`, `window` and cookies are read at module import or in a slice's `initialState`: Next prerenders on the server, so it crashes or hydration mismatches; a module with hooks is re-exported from a `shared/*` barrel without `"use client"`, so a server component pulls in client code

✅ browser code goes inside an effect, a handler or under `typeof document !== "undefined"`; a module with hooks that a barrel re-exports starts with `"use client"`
