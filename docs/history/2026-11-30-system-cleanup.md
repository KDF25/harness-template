# 2026-11-30 · Доки шаблона: карта вместо 521 строки, проверка доков; okf убран; `.zvec-grep` в знании

| | |
|---|---|
| Период | 30.11 |
| Версии | шаблон `9cf90cd` → коммит этой итерации |
| Задача-замер | нет: правка обвязки |
| Статус | **сделано, не закоммичено** — коммит по слову владельца |
| Источники | `author/c6be2273`; два ревьюера-субагента (план и критика плана) |

## Было

- `docs/system.md` — 521 строка, грузится через `@` в каждую сессию шаблона. Смешаны устройство и план/история. Расходился с кодом: скиллы `task-triage`, `gather-context`, `learn`, `harness-init` — пустые папки; `scripts/orca-setup.mjs`, `scripts/experiment.mjs` — нет; ручная таблица «Запрещено механически» ≠ `scripts/forbidden.mjs`; дубли с SETUP. `check-docs.mjs` на старте: 17 расхождений.
- okf не установлен с 23.11: записи знаний на коммите не проверялись (P-075).
- В индексе обвязки next-app — 177 файлов `harness/knowledge/.zvec-grep/` (P-105).

## Решили [решение владельца]

- okf убрать, свою проверку шапок записей — да («1а»).
- `.zvec-grep` в знании — убрать («если не должен находиться»).
- Доки: карта + README механики рядом с кодом + проверка на коммите шаблона; без сборщика (критика ревьюеров); сначала тест, потом перенос («все норм»).
- «Оценка эффекта» — **отложена, не отвергнута** («не до экспериментов было»): поправка к P-080.
- Копия для чата нужна — отдельной командой с путём в аргументе.
- Без потери контекста: уходящее из system.md переносится.

## Отвергли

Сборщик `reference.md` из шапок (лишний код на одного владельца, любая правка шапки блокирует коммит до пересборки); проверки доков в общем `pre-commit` без отдельного скрипта (уехали бы во все проекты).

## Куда перенесено из system.md

| Раздел | Куда |
|---|---|
| Оценка эффекта, sha в `proposal.md` «зачем», `experiments/` | `docs/plans/effect-evaluation.md` |
| Orca worktree (+ SETUP §7) | `docs/plans/orca.md` |
| harness-init, черновики знаний, пустые скиллы | `docs/plans/skills.md`, P-120 |
| Открытые вопросы, «Позже» | `problems.md` P-106…P-119 |
| Полный набор проверок, тесты задачи, флаги, хуки Claude Code, таблица git-хуков | `core/harness/{bin,hooks,githooks}/README.md` |
| Порядок сборки, источники для наполнения, ручная таблица «Запрещено механически» | ниже, дословно |

### Порядок сборки (дословно из system.md)

**Заморозка (с 2026-11-23):** этот файл меняется только по фактам с установки; каждый факт — в [историю](history/README.md).

0. Проба фундамента на временном репо: флаги команд, маркер агента, `reference-transaction`, junction, ESLint flat config. **Сделано 2026-11-23**, результаты в журнале; остаток — в «Открытых вопросах».
1. core + catalog из next-app, analytics и MCP; `scripts/manifest.json` + `scripts/install.mjs`; zvec-grep и CodeGraph — сразу, индексация при установке (поиск нужен с первой задачи).
2. Охранник: `harness/lint/` (eslint.harness + steiger) для антипаттернов, ловимых машиной; git-хуки харнеса (проект, `$H`, `$T`) с защитой коммитов по маркеру агента и охраной от утечек.
3. MCP отдаёт catalog по `paths`.
4. Подстановка знания хуком PostToolUse (Read).
5. Остальные хуки Claude Code + `settings.json` (permissions, env, autoMemory off) + skills `/check`, `/e2e`, `/review`, `/commit` + ревьюеры.
6. OpenSpec; проверка записей знания — свой `checkRecord` (okf отменён 30.11).
   **Порядок с 2026-11-23 (решение владельца):** 1 → 2 → `update` → 5 → прокинуть в админку → 3 → 4 → остальное. MCP и подстановку строим уже на живой админке.
7. `scripts/orca-setup.mjs` (junction + `git clean` проверены в пробе).
8. `scripts/experiment.mjs` + `scripts/metrics.mjs` → серия прогонов по «Оценке эффекта». Только после шагов 1–6: без них нечего сравнивать.

На каждом шаге — пара реальных задач в vite-admin, чтобы шаг не ломал работу; эффект меряем на шаге 8.

### Источники для наполнения (дословно из system.md)

- `D:\projects\main\<group>\next-app\docs\antipatterns.md` (≈60 пунктов, формат ❌/✅), `engineering.md` (таблица паттернов с образцами), `decisions.md` (D1–D55), `audit/` — главный источник catalog/frontend (в catalog — обезличивать).
- `D:\projects\main\<group>\analytics-service` — конституция, иерархические AGENTS.md, dependency-cruiser, red→green, два ревьюера → core и backend.
- `D:\projects\main\self-project\react-rules-mcp\src\entities\rules\config\` — 5 доменов, 12 паттернов JSON, 17 md (переносить в catalog; расхождения с <group> решает владелец, например тост ошибки в `rtk-query-pattern.md` против antipatterns §6.15). i18n зависит от стека: next-intl — Next (next-app), react-i18next — Vite (vite-admin); это не расхождение, а `scope: stack:<имя>`.
- Не найдено: `../old-admin/.claude/CLAUDE.md` (антипаттерны эталона) и `../old-admin/docs/architecture/` (индекс эталонов).

Не использовать черновик `templatez.zip` из начала чата — устарел.

Расположение: шаблон — `D:\projects\harness\template`; репо обвязки проектов — `D:\projects\harness\<группа>\<проект>` (первый: `<group>\vite-admin` для `D:\projects\main\<group>\vite-admin`).

### Ручная таблица «Запрещено механически» (дословно; действующая — генерирует `scripts/forbidden.mjs` в `harness/INVARIANTS.md`)

| Действие | Механизм | Где снять |
|---|---|---|
| npm/pnpm install, add | `permissions.deny` | `settings.json` → permissions |
| коммит вне `/commit` (любая форма) | git `pre-commit`: маркер агента без флага | `harness/githooks/` |
| сдвиг веток вне `/commit` (`rebase`, `reset`, `cherry-pick`, `branch -f`…) | PreToolUse до запуска + git `reference-transaction`: маркер агента без флага | `harness/hooks/`, `harness/githooks/` |
| `reset --hard`, `checkout -- <пути>`, `restore`, `clean`, `stash drop/clear` | `permissions.ask` | `settings.json` → permissions |
| пуш (любая форма) | `permissions.deny` + git `pre-push`: маркер агента | `settings.json` + `harness/githooks/` |
| обход git-хуков (`--no-verify`, `core.hooksPath`, `CLAUDECODE`, `HARNESS_AGENT`) | хук PreToolUse | `harness/hooks/` |
| `build`, `format`, `--fix`, `--write` чужих файлов | хук PreToolUse | `harness/hooks/` |
| `git merge` | хук PreToolUse: вопрос владельцу | `harness/hooks/`, `harness/githooks/` |
| `--force`, который владелец не набирал | хук PreToolUse (Skill) | `harness/hooks/` |
| полный прогон тестов до закрытия плана и вне `/check full`, e2e вне `/e2e` | хук PreToolUse | `harness/hooks/` |
| субагенты `reviewer-*` вне `/review` | хук PreToolUse | `harness/hooks/` |
| подделка флагов (`.harness-state`) | хук PreToolUse | `harness/hooks/` |
| следы харнеса в коде и коммитах проекта | git `pre-commit` + `commit-msg` проекта | `harness/githooks/` |
| Co-Authored-By в коммите | attribution off + хук `commit-msg` | `settings.json` / `harness/githooks/` |
| Edit/Write у ревьюеров | `tools` во frontmatter агента | `.claude/agents/reviewer-*.md` |
| агент сам вызывает `/check`, `/e2e`, `/review`, `/commit` | `disable-model-invocation: true` | `.agents/skills/<имя>/SKILL.md` |
| автопамять Claude Code | `autoMemoryEnabled: false` | `settings.json` |


SETUP §3.1–3.2 (списки exclude) и §5.2 (реализация git-хуков) убраны: списки один в один = `scripts/manifest.json` через `scripts/lists.mjs`; реализация — дословно в `core/harness/githooks/README.md`. SETUP §7 — в `docs/plans/orca.md`.

## Сделали

- `scripts/check-docs.mjs` + `tests/docs.test.mjs`: пути в доках, ссылки «system.md → «раздел»», шапка и строка в README у каждого файла механики, `SKILL.md` у каждой папки скилла, ссылки `[…](путь)`, предел system.md 250. На коммите шаблона — из `pre-commit`, по индексу (что уходит в коммит). `--copy <папка>` — копия для чата.
- README механики: `core/harness/{hooks,githooks,bin}/README.md`; шапки в 6 файлах.
- Удалены пустые папки скиллов (4) и `integrations/` (8).
- Второй круг ревью субагентами: в README механики дубли и противоречие от дословного переноса — свёрнуты по одной таблице, имена проектов убраны; неточности от старого текста — `eslint_d` (P-122), пустой `backend-node` (P-123), `forbidden.mjs` вместо `install.mjs`; проверка читала рабочую папку — теперь индекс; пропуски сужены (карта файлов стека `STACK_FILES` — в `scripts/lists.mjs`).
- okf → `checkRecord` (P-075); `.zvec-grep` знания в `harnessExclude`, `update` пишет списки (P-105).

## Стало

| | До | После |
|---|---|---|
| `docs/system.md` | 521 строка | 241 |
| `SETUP.md` | 440 | 391 |
| Расхождений доков с кодом (`check-docs.mjs`) | 17 | 0 |
| Открытое | в system.md «Открытые вопросы» | `problems.md` P-106…P-123 |
