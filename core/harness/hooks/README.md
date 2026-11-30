# Хуки Claude Code

Подключены в `.claude/settings.json` командами `"$CLAUDE_PROJECT_DIR"/harness/hooks/...`: агент мог сделать `cd`, и относительный путь не найдётся. Фильтр для команд — `Bash|PowerShell`: на Windows у Claude Code отдельный инструмент PowerShell, `Bash` его не ловит. Почему защита держится на git-хуках, а здесь только остаток — `docs/system.md` шаблона, «Защита: флаги и git-хуки».

| Файл | Событие | Что делает |
|---|---|---|
| `session-start.mjs` | SessionStart | подставляет `harness/status.md` (закон грузится через `@`, не дублировать), изменения OpenSpec с числом закрытых задач и командой продолжения, возраст индекса zvec-grep |
| `set-flag.mjs` | UserPromptExpansion | владелец набрал команду → флаг с временем; `--force` у `task` и `commit` → флаг `force`. Имя команды сверяет сам хук; команда внутри обычного текста его не вызывает (проба). Запасной — `UserPromptSubmit` (получает `/check` как набрано) |
| `guard-shell.mjs` | PreToolUse (Bash\|PowerShell) | правила `shell-rules.mjs` → отказ или вопрос владельцу (список ниже) |
| `shell-rules.mjs` | — | разбор команды агента; причины отказов — источник таблицы «Запрещено механически» (`scripts/forbidden.mjs` шаблона) |
| `guard-agent.mjs` | PreToolUse (Agent) | `reviewer-*` без флага `review`, `commit-writer` без флага `commit` → отказ |
| `guard-skill.mjs` | PreToolUse (Skill) | `--force` без флага → отказ; на `openspec-apply-change` при контексте больше 150 тыс. — предупреждение |
| `guard-edit.mjs` | PreToolUse (Edit\|Write\|NotebookEdit) | запись в `.harness-state` (подделка флагов) и в `suppressions.json` (старые нарушения пополняет владелец) → отказ |
| `stop.mjs` | Stop | ничего не проверяет. Снимает флаги `check`, `e2e`, `review`, `force`, `merge` и счётчики повторов в конце ответа. Флаг `commit` — когда в этом ответе прошёл последний коммит `/commit` (коммит харнеса и нет незакоммиченного в `catalog/` шаблона); иначе он живёт 30 минут |
| `plan.mjs` | — | состояние плана OpenSpec ветки: сколько закрыто, осталась ли последняя группа (для `session-start.mjs` и допуска к полному набору) |
| `knowledge.mjs` | — | записи знания: подбор под файлы (`get_rules`), проверка шапок (`checkRecord`, вызывает pre-commit) |
| `lib.mjs` | — | общее для хуков |

## Что ловит `guard-shell.mjs`

Только то, что обходит git-хуки или флаги, и команды, которые портят проект:

- обход: `--no-verify`, `-c core.hooksPath`/изменение `core.hooksPath`, `harness.*` в git config, снятие/подмена `CLAUDECODE` и `HARNESS_AGENT`, упоминание `.harness-state`;
- ветки: `git rebase|cherry-pick|revert|pull|am` без флага `commit` — до запуска, потому что отказ git-хука рабочую папку не откатывает; `git merge` — вопрос владельцу (хук ставит флаг `merge` до конца ответа);
- запись по всему проекту: скрипты `npm run build|format` (по именам из `package.json`, не по слову `build` — иначе попадёт `tsc --build`), `--fix`, `--write` — кроме `prettier --write` поимённо по изменённым файлам (без масок и папок);
- прогоны: полный прогон тестов (`npm test`, `vitest run` без файлов) и `harness/bin/check.mjs --full` без флага `check` и до закрытия плана; `playwright test` без флага `e2e`.

Это разбор строки: обход через скрипт возможен, остаточный риск принят — задача не дать нарушить правило случайно.

## Флаги команд

Флаги — файлы вне проекта: `~/.harness-state/<ключ>/{check,e2e,review,commit,force,merge}`.

- **Ключ** = хеш `git rev-parse --show-toplevel`, приведённого к одному виду: нижний регистр, прямые слеши, без слеша в конце. Один и тот же путь Git Bash, node и `CLAUDE_PROJECT_DIR` пишут по-разному (`D:/…`, `D:\…`, `d:\…`) — без нормализации хук Claude ставит флаг под одним ключом, а git-хук ищет под другим. `--show-toplevel`, а не `harness.dir`: флаг основной папки не должен разрешать коммит в worktree и наоборот.
- Флаг `commit` ставится сразу под тремя ключами: текущая папка (основная или worktree), основная папка проекта (`core.worktree` репо харнеса) и шаблон (`harness.template`). Иначе `/commit` из worktree не сможет закоммитить харнес и шаблон: их хуки ищут флаг под ключом своей рабочей папки. Снимаются все три вместе.
- Две сессии в одной папке видят один флаг — для одного разработчика допустимо.
