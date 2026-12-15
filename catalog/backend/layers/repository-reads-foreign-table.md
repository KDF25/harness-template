---
type: AntiPattern
title: "A repository of one aggregate reads another's table"
scope: stack:backend-python
paths: ["**/src/app/infrastructure/**/*.py", "**/src/app/application/**/interface.py"]
enforcement: none
status: draft
source: "next-python-app antipatterns/repository-reads-foreign-table.md (anonymized)"
---

Repositories are independent: each works only with its own tables.

❌ The repository of aggregate A delegates to the repository of aggregate B so that one protocol is enough for the use case.

✅ If a use case needs two aggregates, its `interface.py` has two protocols, the interactor gets both through the constructor and assembles the DTO itself; `bootstrap` connects them.
