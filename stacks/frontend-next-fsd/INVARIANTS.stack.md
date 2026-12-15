## Stack: Next + FSD

- Converters are private: imported only from the `api` of the same entity.
- Generated API types live only in `entities/*/types`; the outside gets frontend models.
- The generated API changes only through `codegen`.
- A server module (`server.ts`, `server-only`) is not imported into a client component.
