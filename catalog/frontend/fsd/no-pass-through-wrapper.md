---
type: AntiPattern
title: "A wrapper that only passes props"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/**/*.tsx"]
enforcement: eslint:harness/no-pass-through
status: verified
source: "owner, 2026-11-23"
---

❌ a component returns one other component and passes it its own props: no values, no logic, no conditions

✅ use the inner component directly. Exception: a page, a thin wrapper over a widget.
