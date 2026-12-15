# 2026-11-23 · Knowledge, references, commits, structure rules

| | |
|---|---|
| Period | 23.11 14:20 – 17:26 MSK |
| Versions | before: no git; after: template `3c067a7`, admin harness `6443135` (first commits, 17:25) |
| Measured task | none |
| Status | accepted; injection on Read was cancelled on 24.11 |
| Sources | `author/c6be2273` (11:20–14:26 UTC), probes `probes/g2-p`, `probes/mdl`; the [journal](sources/journal-2026-11.md): "steps 3–4", "commit format", "reference for the reviewer", "structure rules" |

## Was

A catalog of 53 unchecked records, an architecture reviewer without a reference (P-060), commit messages without a format, and nobody catches bloated files and empty wrappers.

## Problems [fact]

- Of the 53 records, 34 verified ones fit the admin; 8 are disputed (P-057).
- The reviewer referred to an empty `harness/knowledge/`.
- References chosen by the author by formal features from fresh code were rejected by the owner (P-058, 13:31 UTC).
- The commit rule lay in three places (12:54).
- Size thresholds by a single line count do not work: a second feature is needed.

## Decided [owner's decision]

- References come only from the project's early history (projects, orders, user-groups); for states, `DataState`, but where the toast goes and where it does not is undecided (P-056).
- Commits: types without scope, without co-authorship, blocks by meaning, **every bullet has its own file**; the message is written by Sonnet.
- `void` in props is forbidden; decomposition by meaning; `shared` is excluded; a ternary counts only if it selects JSX, not a value in a config (14:07).
- Backend enums: new code uses generated ones, old code is not touched.

## Rejected

- A scope at the start of a bullet; blocks by FSD layer; paths in a block title: three formats in a row, unclear what goes with what.
- The references `channel-tag`, `entities/content`, `ban-channel` (backend codes by hand, a converter export, an error text not shown).

## Done

- The catalog is sorted: 37 `verified`, 16 `draft`; the `knowledge` MCP with `get_rules`; injection on Read (up to 3 records and 4000 characters).
- 8 admin references; the reviewer calls `get_rules` and does not count neighboring code as a reference.
- `commit-msg` checks the format and paths; `commit-writer` on Sonnet.
- `structure.rules.mjs`: `no-void-in-props`, `no-pass-through`, `file-size`, `jsx-complexity`; a list of old violations that can only shrink.
- The first commits and remotes of both repos, the owner's push (14:24–14:29).

## Became

| | Number |
|---|---|
| structure rules on the admin's 3317 files | 16 `void`, 11 files by size, 4 overloaded components, 14 close ones, 0 empty wrappers |
| samples in the rule tests | 57 (`tests/structure-rules.test.mjs`) |
| the admin's ESLint with the harness | 0 errors, 83 warnings, 93 s |
| `no-generated-enum-value` after excluding mocks | 177 → 3 |

## Price of the change

48 min active, weight 7.25 M, 22 owner messages; the author's context grew 540 → 826 K (`metrics.csv`: author / 2026-11-23-knowledge-rules).

## Quality and the owner's reaction

The references after the replacement were accepted ("all fine"); the commit format was accepted on the fourth attempt.

## Caveats and not checked

- Injection was tested by asking the agent directly to use Read (P-095); on a live task it never fired (P-050).
- The benefit of the structure rules on a live task is not measured.

## The author's lessons

- Pick a reference by history, not by formal features.
- Check a mechanism in the mode the owner works in (auto, reading through Bash).

## Next

OpenSpec and the first task → [2026-11-23-openspec-first-task](2026-11-23-openspec-first-task.md).
