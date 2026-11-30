## Стек: Python, чистая архитектура

- Импорт против слоёв (`domain` ← `application` ← `infrastructure` | `presentation` ← `bootstrap`) — нарушение, а не исключение: его ловит import-linter.
- `domain` и `application` не импортируют фреймворки, драйверы, polars, HTTP-клиенты и не делают ввод-вывод.
- `presentation` не обращается к `infrastructure` напрямую — только через сценарии `application`.
