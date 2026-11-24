# template

Личный шаблон harness — обвязки AI-агента для своих проектов. Основной агент — Claude Code; Codex получает только `AGENTS.md` и skills. Харнес полностью приватный: в репо проекта ничего не попадает.

- Как ставить в проект — [SETUP.md](SETUP.md)
- Решения и почему так — [docs/system.md](docs/system.md)

| Папка | Что |
|---|---|
| `core/` | ставится в любой проект: закон, каркас знаний, skills, ревьюеры, хуки Claude Code и git |
| `stacks/` | добавки под стек: frontend-next-fsd, frontend-vite-fsd, backend-node (в т. ч. `harness/lint/`) |
| `integrations/` | по папке на инструмент: установка, версия, что кладёт в проект |
| `catalog/` | межпроектное знание (OKF): паттерны и антипаттерны стека |
| `scripts/` | install.mjs (prepare, link, update), metrics.mjs (метрики сессий) |
| `docs/history/` | история улучшений: что было, что стало, проблемы, метрики. Начинать с README.md |
| `tests/` | таблицы тестов правил обвязки |
| `experiments/` | прогоны «с обвязкой / без» — оценка эффекта |

Статус: шаги 1, 2, 5; прокинуто в vite-admin. Есть core (закон, git-хуки, хуки Claude, команды, ревьюеры, `check.mjs`), стек frontend-vite-fsd, `install.mjs` (prepare/link/update), catalog (53 черновика). Дальше — по «Порядку сборки» в docs/system.md.
