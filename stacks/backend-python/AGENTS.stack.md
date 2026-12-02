## Стек

Python, uv, чистая архитектура в классическом виде. Пакет — `src/app`, слои — его подпакеты: `domain` (сущности и правила) → `application` (сценарии и порты-интерфейсы) → `infrastructure` (адаптеры: БД, файлы, внешние API) и `presentation` (HTTP, MCP — только вызывают сценарии) → `bootstrap` (сборка зависимостей, точка входа). Зависимости — только внутрь; контракт проверяет import-linter.

Внешняя библиотека (фреймворк, драйвер БД, polars, HTTP-клиент) — только в `infrastructure` и `presentation`; в `domain` и `application` — стандартная библиотека и свой код. Порт объявляется в `application`, реализация — в `infrastructure`, связывает их `bootstrap`.

Раскладка — папка на роль, один модуль — одна ответственность (порты и DTO в одном файле — нарушение):

- `domain/entities/` — сущности с идентичностью; `domain/value_objects/` — неизменяемые значения (`@dataclass(frozen=True)`); `domain/services/` — правила над несколькими сущностями; `domain/errors.py`.
- `application/use_cases/` — один сценарий = один класс: порты через конструктор, `execute(<вход>) -> <выход>`; `application/dto/` — вход и выход сценариев (frozen dataclass, сущности domain наружу не отдаются, переводит сам сценарий); `application/ports/` — `Protocol` репозиториев и источников; `application/errors.py`.
- `infrastructure/<технология>/` — адаптеры, реализующие порты: `persistence/duckdb_<что>.py`, `sources/<источник>.py`.
- `presentation/<канал>/` (`cli/`, `http/`, `mcp/`) — разбор ввода → входной DTO → use case → вывод выходного DTO. Импортирует только `application.use_cases` и `application.dto` (ruff TID251, `presentation/ruff.toml`).
- `bootstrap/` — `container.py` (сборка) и точки входа.

Команды — из папки подпроекта: `uv run ruff check <файлы>`, `uv run ruff format <файлы>`, `uv run python -m mypy src`, `uv run python -m pytest <файлы>`. Инструменты Python — через `python -m`, не через `.exe` из `.venv/Scripts`: Windows App Control блокирует эти лаунчеры. Тесты — в `tests/` зеркалом `src/app`: `src/app/domain/x.py` → `tests/domain/test_x.py`. Зависимости ставит владелец.
