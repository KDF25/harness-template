---
type: AntiPattern
title: "Splitting a file just for line count"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**", "src/pages/**"]
enforcement: eslint:harness/jsx-complexity
status: verified
source: "owner, 2026-11; confirmed by the owner 2026-11-25"
---

❌ extracting a piece of JSX into `Content`, `Wrapper`, `Part` to fit under a threshold; identical logic in two halves of a file

✅ extract if at least one holds: its own data, state or conditions; use in two or more places; a finished screen block with a name from the interface (header, filters, footer). If none holds, do not extract even if the component is long: write to the owner.

✅ overloaded means three signs out of five: >150 lines, >20 JSX elements, >4 render conditions, >7 levels, >3 `useState`. A condition inside an object or array is config, in a prop value is not rendering. Do not rework old overloaded code without a task.
