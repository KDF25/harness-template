# 2026-12-26 · All matching knowledge records reach the agent

| | |
|---|---|
| Period | 26.12 |
| Versions | template `88e9070` → this iteration's commit |
| Measured task | none: a harness edit |
| Status | done, not run on a real project |
| Sources | running the matcher on the catalog while planning Part 5 of the article series |

## Was

- `get_rules` cut the list at 12 records before the size budget was reached: a UI file of the Next stack matched 25 and got 12, 3.4K of 12K characters (P-145).
- The tool description promised injection on file reads (P-146).
- Only project records had their `enforcement` checked (P-147).

## Decided [owner's decision]

- Fix all three before writing Part 5.

## Done

- `pick` limits by characters only.
- The description of `get_rules` asks for a call before editing or creating files.
- `checkEnforcement` takes the records folder and the rules folder; the template commit runs it for `catalog/` against `stacks/`.
- Docs: githooks README, README, system.md.

## Checked

- `tests/knowledge.test.mjs`: two new cases for the limit.
- The template pre-commit on a temporary clone: a clean index passes, a record naming a missing rule is refused.
- 25 records for one UI file: 6.6K characters; three files of one feature: 32 records, 8.8K.

## Not checked

- A real project session.

## Accepted

- About twice as many characters of rules per call for a UI file.
- A project with many records of its own can still overflow the budget; the reply says how many did not fit.
- The catalog check looks for the rule name in any stack, not in the stack of the record.
