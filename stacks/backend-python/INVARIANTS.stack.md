## Stack: Python, clean architecture

- An import against the layers (`domain` ← `application` ← `infrastructure` | `presentation` ← `bootstrap`) is a violation, not an exception: import-linter catches it.
- `domain` and `application` do not import frameworks, drivers, polars, HTTP clients and do no I/O.
- `presentation` imports only `use_case.py`, the use cases' `dto.py` and the `application` errors (`application/common/errors.py`): not `domain`, not `infrastructure`, not `interface.py` (ruff TID251 for `domain` and `infrastructure`). Use case errors are exceptions from `application`, and `presentation` turns them into a response.
- A use case sees the outside world only through its own `interface.py`; there is no shared interfaces file for the project.
- `application` hands out DTOs, not `domain` entities.
