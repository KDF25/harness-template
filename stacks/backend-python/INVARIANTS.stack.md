## Стек: Python, чистая архитектура

- Импорт против слоёв (`domain` ← `application` ← `infrastructure` | `presentation` ← `bootstrap`) — нарушение, а не исключение: его ловит import-linter.
- `domain` и `application` не импортируют фреймворки, драйверы, polars, HTTP-клиенты и не делают ввод-вывод.
- `presentation` импортирует только `application.use_cases` и `application.dto`: не `domain`, не `application.ports`, не `infrastructure` (ruff TID251).
- Наружу из `application` уходят DTO, а не сущности `domain`.
