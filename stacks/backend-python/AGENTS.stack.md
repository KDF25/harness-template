## Стек

Python, uv, чистая архитектура в классическом виде. Пакет — `src/app`, слои — его подпакеты: `domain` (сущности и правила) → `application` (сценарии и порты-интерфейсы) → `infrastructure` (адаптеры: БД, файлы, внешние API) и `presentation` (HTTP, MCP — только вызывают сценарии) → `bootstrap` (сборка зависимостей, точка входа). Зависимости — только внутрь; контракт проверяет import-linter.

Внешняя библиотека (фреймворк, драйвер БД, polars, HTTP-клиент) — только в `infrastructure` и `presentation`; в `domain` и `application` — стандартная библиотека и свой код. Порт объявляется в `application`, реализация — в `infrastructure`, связывает их `bootstrap`.

Команды — из папки подпроекта: `uv run ruff check <файлы>`, `uv run ruff format <файлы>`, `uv run python -m mypy src`, `uv run python -m pytest <файлы>`. Инструменты Python — через `python -m`, не через `.exe` из `.venv/Scripts`: Windows App Control блокирует эти лаунчеры. Тесты — в `tests/` зеркалом `src/app`: `src/app/domain/x.py` → `tests/domain/test_x.py`. Зависимости ставит владелец.
