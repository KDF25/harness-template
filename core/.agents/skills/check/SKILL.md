---
name: check
description: Fast check of changes; full runs the full suite. Run by the owner only.
disable-model-invocation: true
argument-hint: "[full]"
---

1. From the project root run `node harness/bin/check.mjs` (format, types, ESLint on changed files, steiger; it does not run tests). The argument `full` → `--full` (ESLint on the whole project and all tests): over 10 minutes, run it in the background.
2. Fix nothing and do not rerun.
3. Reply: a table "step — result — time" and separate lines about the tests: when they ran and what changed since. For a red step, what failed and where, verbatim from the output. List flaky tests separately.
4. If red, propose a fix plan and stop. If green, say so.
