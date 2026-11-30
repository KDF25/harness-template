# template

Личный шаблон harness — обвязки AI-агента для своих проектов. Основной агент — Claude Code; Codex получает только `AGENTS.md` и skills. Харнес полностью приватный: в репо проекта ничего не попадает.

- Как ставить в проект — [SETUP.md](SETUP.md)
- Устройство и почему так — [docs/system.md](docs/system.md); отложенное — [docs/plans/](docs/plans/)

| Папка | Что |
|---|---|
| `core/` | ставится в любой проект: закон, каркас знаний, skills, ревьюеры, хуки Claude Code и git |
| `stacks/` | добавки под стек: frontend-next-fsd, frontend-vite-fsd, backend-node (в т. ч. `harness/lint/`) |
| `catalog/` | межпроектное знание (OKF): паттерны и антипаттерны стека |
| `scripts/` | install.mjs (prepare, link, update), check-docs.mjs (доки против кода), metrics.mjs (учёт стоимости сессий) |
| `docs/history/` | история улучшений: что было, что стало, проблемы, метрики. Начинать с README.md |
| `tests/` | таблицы тестов правил обвязки |
| `experiments/` | прогоны «с обвязкой / без» — оценка эффекта, отложена ([план](docs/plans/effect-evaluation.md)) |

Где мы сейчас — [docs/history/README.md](docs/history/README.md).
