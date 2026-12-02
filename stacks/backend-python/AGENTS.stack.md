## Стек

Python, uv, чистая архитектура в классическом виде. Пакет — `src/app`, слои — его подпакеты: `domain` (сущности и правила) → `application` (сценарии и порты-интерфейсы) → `infrastructure` (адаптеры: БД, файлы, внешние API) и `presentation` (HTTP, MCP — только вызывают сценарии) → `bootstrap` (сборка зависимостей, точка входа). Зависимости — только внутрь; контракт проверяет import-linter.

Внешняя библиотека (фреймворк, драйвер БД, polars, HTTP-клиент) — только в `infrastructure` и `presentation`; в `domain` и `application` — стандартная библиотека и свой код. Порт объявляется в `application`, реализация — в `infrastructure`, связывает их `bootstrap`.

Раскладка — срез на сценарий, один модуль — одна ответственность:

- `domain/<агрегат>/` (`securities/`, `index_membership/`) — `entities.py`, `value_objects.py` (`@dataclass(frozen=True)`), `services.py` (правила над несколькими сущностями), `errors.py`; при росте файл становится папкой. Без деления на read/record.
- `application/common/use_case.py` — базовый `UseCase[In, Out]`; общие порты (`UnitOfWork`), `errors.py`.
- `application/<контекст>/<сценарий>/` (`constituents/load_constituents/`) — `use_case.py` (класс `<Сценарий>Interactor`, зависимости через конструктор, `__call__(<Сценарий>DtoInput) -> <Сценарий>DtoOutput`), `dto.py` (frozen dataclass; сущности domain наружу не отдаются), `interface.py` (`Protocol` — только методы, нужные этому сценарию; общего файла интерфейсов на весь проект нет).
- `infrastructure/<технология>/` — `persistence/duckdb/<агрегат>_repository.py` (один репозиторий реализует протоколы многих сценариев; файл на агрегат), `sources/<источник>.py`.
- `presentation/<канал>/<контекст>.py` (`cli/`, `http/`, `mcp/`) — разбор ввода → `DtoInput` → интерактор → вывод `DtoOutput`; импортирует только `use_case`, `dto` сценариев и ошибки `application`, не `domain` и не `infrastructure`; ошибки сценария — исключения, в ответ их переводит `presentation` (ruff TID251, `presentation/ruff.toml`).
- `bootstrap/` — `container.py` (сборка) и точки входа.
- Транзакции и соединения — порт `UnitOfWork` и область жизни в `bootstrap`/`presentation`; интерактор не закрывает соединения и не ловит ошибки драйвера.
- Файл больше ~400 строк — сигнал делить (по агрегату, по сценарию), а не дописывать.

Команды — из папки подпроекта: `uv run ruff check <файлы>`, `uv run ruff format <файлы>`, `uv run python -m mypy src`, `uv run python -m pytest <файлы>`. Инструменты Python — через `python -m`, не через `.exe` из `.venv/Scripts`: Windows App Control блокирует эти лаунчеры. Тесты — в `tests/` зеркалом `src/app`: `src/app/domain/x.py` → `tests/domain/test_x.py`. Зависимости ставит владелец.
