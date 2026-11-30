# План: Orca worktree

**Статус: отложено, 30.11.** Скрипта `scripts/orca-setup.mjs` нет (шаг 7 «Порядка сборки», см. [history/2026-11-30-system-cleanup.md](../history/2026-11-30-system-cleanup.md)). Перенесено дословно из `docs/system.md` («Orca worktree») и `SETUP.md` (§7). Junction и `git clean` проверены в пробе 2026-11-23.

## Orca worktree

Orca → настройки репозитория → Setup Script: `node D:/projects/harness/template/scripts/orca-setup.mjs` (не `orca.yaml` — он в репо проекта). Скрипт берёт `ORCA_ROOT_PATH`:

| Что | Как |
|---|---|
| `harness/knowledge/` | junction на основную папку |
| `openspec/` | junction на основную папку (у каждой ветки своя подпапка в `changes/`) |
| AGENTS.md, CLAUDE.md, .ignore, .mcp.json, .claude (без skills), .agents, .aegis, остальной harness | копия |
| `.claude/skills` | junction на `.agents/skills` этого worktree |
| `node_modules` | `npm ci` — зависимости проекта, без них проверки не работают (это не «ставить зависимости»: состав не меняется) |
| индекс кода (zvec-grep, CodeGraph) | `codegraph init` (админка: ~20 с, 75 МБ); zvec-grep `zg --index` (админка: 11 с, 57 МБ; первый раз +30 с на модель) |

`.git/info/exclude` и конфиг git общие для всех worktree. Флаги — по ключу пути worktree, не основной папки. Коммит харнеса всегда идёт из основной папки (`core.worktree` репо харнеса): правки обвязки, кроме `knowledge/` и `openspec/` (junction — те же файлы), делать только в основной папке; копии в worktree харнес не коммитит.

## Из SETUP.md (§7)

Orca → настройки репозитория → Setup Script (не `orca.yaml` — он лежит в репо проекта):

```
node D:/projects/harness/template/scripts/orca-setup.mjs
```

Что делает скрипт — раздел «Orca worktree» выше (junction `knowledge/`, `openspec/`, `.claude/skills`; копия остального; `npm ci`). Коммит харнеса из worktree всё равно идёт из основной папки (`core.worktree`).

`git clean -fdx` и `git worktree remove --force` удаляют junction, а не содержимое (проверено 2026-11-23). **До первого использования** на тестовой папке проверить удаление worktree самой Orca.

Для прогонов «Оценки эффекта» setup-скрипт **не** использовать — там `scripts/experiment.mjs`.
