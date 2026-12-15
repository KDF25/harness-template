# Invariants

- Do not install dependencies: write to the owner as a blocker.
- Commit only through `/commit`; `commit-writer` writes the message. No Co-Authored-By and no tool signatures. Only the owner pushes.
- Do not mention the harness in project code and commits: no paths, no rule names, no `eslint-disable` of its rules.
- Do not change the project's linter configs, tsconfig and CI without the owner's command.
- Edit only the code of the current task, with no "while I'm here" refactoring.
- Do not hand-edit generated code.
- Knowledge becomes `status: verified` only after the owner's "yes" to the shown text.

## Mechanically forbidden

<!-- forbidden:begin — generated, do not edit by hand -->
<!-- forbidden:end -->
