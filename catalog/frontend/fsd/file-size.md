---
type: AntiPattern
title: "A file split or bloated for the wrong reason"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/types/**", "src/**/converters/**", "src/**/hooks/**", "src/**/lib/**"]
enforcement: eslint:harness/file-size
status: verified
source: "owner, 2026-11; confirmed by the owner 2026-11-25"
---

❌ splitting a file only because it is long; putting different topics into one file

✅ lines alone are not enough: lib and hooks mean >100 lines and ≥4 functions, or one function >150 lines; frontend types mean >100 lines and >10 types; converters mean >200 lines and ≥10 functions. Backend types, generated code, services, mocks, configs and `shared` are not split.
