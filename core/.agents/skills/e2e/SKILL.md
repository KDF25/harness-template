---
name: e2e
description: E2E tests (Playwright). Run by the owner only.
disable-model-invocation: true
argument-hint: "[file or test name]"
---

1. From the project root (in a repo of subprojects, from the frontend folder) run `npx playwright test $ARGUMENTS` (with no arguments, all of them). The run is long: run it in the background.
2. Fix nothing.
3. Rerun the failed ones, one file at a time. If one passes alone, mark it "flaky" but do not hide it.
4. Reply: how many passed, what failed and at which step, which are flaky.
