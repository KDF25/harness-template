## Стек: Python, чистая архитектура

- Импорт против слоёв (`domain` ← `application` ← `infrastructure` | `presentation` ← `bootstrap`) — нарушение, а не исключение: его ловит import-linter.
- `domain` и `application` не импортируют фреймворки, драйверы, polars, HTTP-клиенты и не делают ввод-вывод.
- `presentation` импортирует только `use_case.py`, `dto.py` сценариев и ошибки `application` (`application/common/errors.py`): не `domain`, не `infrastructure`, не `interface.py` (ruff TID251 для `domain` и `infrastructure`). Ошибки сценария — исключения из `application`, их переводит в ответ `presentation`.
- Сценарий видит внешний мир только через свой `interface.py`; общего файла интерфейсов на проект нет.
- Наружу из `application` уходят DTO, а не сущности `domain`.
