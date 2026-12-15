# 2026-12-15 · Audit fixes, English, neutral project names, frontend README

| | |
|---|---|
| Period | 15.12 |
| Versions | template `5bbffa6` → this iteration's commits |
| Measured task | none: a harness edit |
| Status | done |
| Sources | the owner's audit note of 15.12 (13 items, P1–P4); the author's chat of 15.12 |

## Was

- The template text was in Russian, and the law told the agent to answer in Russian.
- Docs and catalog named the real projects.
- The audit found that several claims were stronger than the code: `enforcement: eslint:` on `warn` rules, a `verified` gate held only by agreement, no shipped FSD import barrier, harness code the agent could rewrite, metric columns read as counts instead of minutes.

## Decided [owner's decision]

- The whole template is in English; the reply-language rule is gone.
- Real project names are replaced by neutral ones (`vite-admin`, `vite-platform`, `next-app`, `next-python-app`, `analytics-service`, `react-rules-mcp`); the README says the catalog and the rule settings come from the owner's projects and are a sample to replace.
- The 8 harness rules stay `warn` on purpose, for convenience; the docs say what `enforcement` means (P-131).
- Fix the rest without changing the shape of the system.

## Rejected

- A git-level `verified` check: the agent commits only with the `commit` flag, which `/commit` itself needs to confirm drafts, so the check would block `/commit` and protect nothing.
- Shipping a boundaries config in the stack: the harness never overrides project rules.
- Editing the upstream `openspec-*` texts: it complicates a version update.

## Done

- `guard-edit` and the shell rules: harness code (`harness/hooks|githooks|bin|lint`, `.claude/settings*.json`, `.claude/agents`, `.agents/skills`) is read-only for the agent (P-078); `status: verified` in `harness/knowledge/` only with the `commit` flag (P-127).
- `session-start` names harness code that differs from the last harness commit.
- `check.mjs` warns when an FSD subproject has no `eslint-plugin-boundaries` (P-128).
- Project permissions and `env` go to `.claude/settings.local.json` (P-129); `AGENTS.md` says that `/opsx:*` commands are not installed (P-130).
- Catalog: `no-silent-deviation` moved to `catalog/core/`, the title of `no-self-barrel` matches its rule, `new-namespace-checklist` only for the Vite stack.
- Docs: metric columns explained, Aegis marked as idle, OpenSpec-only noted; P-057 count updated, P-125 not confirmed.
- Tests: `tests/guard-edit.test.mjs` (16 cases), 14 new shell cases in `tests/shell-rules2.test.mjs`.

## Not checked

- The new guards in a live Claude Code session on Windows (tested by tables and a temporary repo in Linux).
- `tests/structure-rules.test.mjs`: needs a project folder with `node_modules`.
- The template history was rewritten on 15.12 to drop the real project names: template shas named in earlier iterations point to the old history and no longer exist. Shas of projects and harnesses are unchanged.

## Next

Install into next-python-app, then the first task in vite-platform as a measurement.
