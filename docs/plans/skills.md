# Plan: skills that are described but not built

**Status: postponed, 30.11.** `core/.agents/skills/` held empty folders (only `.gitkeep`) `task-triage`, `gather-context`, `learn`, `harness-init`; system.md listed them among the skills. The folders were removed on 30.11, the idea is here. Problems: P-120 in `history/problems.md`.

| Skill | Idea | What exists now |
|---|---|---|
| `task-triage` | task size S0–S3 | a step of the `task` skill (size, context, plan) |
| `gather-context` | collecting context before the plan | a step of the `task` skill + `get_rules`, CodeGraph, zvec-grep |
| `learn` | the agent records a finding in `harness/knowledge/_drafts/` | the agent writes drafts itself by the law; review is in `/commit` |
| `harness-init` | filling in the law at install | the filling rules are in `SETUP.md` §4; done by the agent at the owner's request |

For the owner to decide: make `learn` and `harness-init` separate skills or drop the idea.

## harness-init (from system.md, verbatim)

Runs once at install, in `$P`. Invents nothing (per ETH, LLM-generated context makes results worse):

- commands in `AGENTS.md` are only those the agent ran itself and that worked; typecheck is the command that really checks the project's code (verify on a deliberate type error);
- stack and structure are only facts from `package.json`, `tsconfig*` and folders;
- rules, patterns, antipatterns come **only** from the owner's sources (antipatterns.md, engineering.md, decisions.md, catalog), all into `_drafts/`;
- general phrases ("follow best practices") are forbidden.

## Knowledge drafts (from system.md, verbatim)

- The agent writes findings (review, the owner's corrections, pitfalls, `harness-init`) only to `harness/knowledge/_drafts/`, `status: draft`.
- `_drafts/` is excluded from search and `get_rules`: the agent sees only verified. The agent shows a finding right away; the owner's "yes" moves it without waiting for `/commit`.
- Review is in `/commit`: a list (title + the gist in one line), for each: confirm / fix / delete; and "this project only, or common to the stack?". Common → `template/catalog/` (`scope: stack:<name>` or `core`), **only with an anonymized example**: no names, domains or business terms of the customer, because the catalog is injected into other projects. Project-specific → `harness/knowledge/`.
- Confirm = move the file to the right folder (`antipatterns/`, `gotchas/`…) + `status: verified` + zvec-grep reindex. Reject = delete.
- Safety net: the project's pre-commit prints "N drafts in _drafts" (does not block).
