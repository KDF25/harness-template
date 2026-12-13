---
type: AntiPattern
title: "Репозиторий одного агрегата читает таблицу другого"
scope: stack:backend-python
paths: ["**/src/app/infrastructure/**/*.py", "**/src/app/application/**/interface.py"]
enforcement: none
status: draft
source: "next-python-app antipatterns/repository-reads-foreign-table.md (обезличено)"
---

Репозитории независимы: каждый работает только со своими таблицами.

❌ Репозиторий агрегата A делегирует в репозиторий агрегата B, чтобы сценарию хватило одного протокола.

✅ Сценарию нужны два агрегата — в его `interface.py` два протокола, интерактор получает оба через конструктор и сам собирает DTO; связывает `bootstrap`.
