## Stack

Python, uv, classic clean architecture. The package is `src/app`, the layers are its subpackages: `domain` (entities and rules) → `application` (use cases and port interfaces) → `infrastructure` (adapters: DB, files, external APIs) and `presentation` (HTTP, MCP; they only call use cases) → `bootstrap` (dependency wiring, entry point). Dependencies point inward only; the contract is checked by import-linter.

An external library (framework, DB driver, polars, HTTP client) lives only in `infrastructure` and `presentation`; `domain` and `application` use the standard library and their own code. A port is declared in `application`, the implementation is in `infrastructure`, and `bootstrap` connects them.

Layout is a slice per use case, one module, one responsibility:

- `domain/<aggregate>/` (`securities/`, `index_membership/`): `entities.py`, `value_objects.py` (`@dataclass(frozen=True)`), `services.py` (rules over several entities), `errors.py`; as it grows a file becomes a folder. No read/record split.
- `application/common/use_case.py`: the base `UseCase[In, Out]`; shared ports (`UnitOfWork`), `errors.py`.
- `application/<context>/<use_case>/` (`constituents/load_constituents/`): `use_case.py` (class `<UseCase>Interactor`, dependencies through the constructor, `__call__(<UseCase>DtoInput) -> <UseCase>DtoOutput`), `dto.py` (frozen dataclass; domain entities are not exposed), `interface.py` (a `Protocol` with only the methods this use case needs; there is no shared interfaces file for the whole project).
- `infrastructure/<technology>/`: `persistence/duckdb/<aggregate>_repository.py` (one repository implements the protocols of many use cases; one file per aggregate), `sources/<source>.py`.
- `presentation/<channel>/<context>.py` (`cli/`, `http/`, `mcp/`): parse input → `DtoInput` → interactor → output `DtoOutput`; imports only the use cases' `use_case`, `dto` and the `application` errors, not `domain` or `infrastructure`; use case errors are exceptions, `presentation` turns them into a response (ruff TID251, `presentation/ruff.toml`).
- `bootstrap/`: `container.py` (wiring) and entry points.
- Transactions and connections: the `UnitOfWork` port and the scope lifetime live in `bootstrap`/`presentation`; an interactor does not close connections and does not catch driver errors.
- A file over ~400 lines is a signal to split (by aggregate, by use case), not to extend.

Commands run from the subproject folder: `uv run ruff check <files>`, `uv run ruff format <files>`, `uv run python -m mypy src`, `uv run python -m pytest <files>`. Python tools run through `python -m`, not through `.exe` from `.venv/Scripts`: Windows App Control blocks those launchers. Tests live in `tests/` mirroring `src/app`: `src/app/domain/x.py` → `tests/domain/test_x.py`. The owner installs dependencies.
