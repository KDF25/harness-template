# Система harness — решения (из чата claude.ai, 2026-11-22; аудит, сквозная проверка и внешнее ревью 2026-11-22)

Это итог ресерча и обсуждения. Не пересматривать без причины; спорное — в «Открытые вопросы». Что менялось — в «Журнал изменений». Как ставить — [SETUP.md](../SETUP.md).

## Цель

`D:\projects\harness\template` — личная библиотека шаблонов обвязки AI-агента для своих проектов. Основной агент — **Claude Code**; Codex — по остаточному принципу (получает только `AGENTS.md` и skills; хуков и защиты коммитов у него нет). Стеки: frontend Next.js + FSD (next-app), frontend Vite + FSD (vite-admin), backend Node (analytics-service). Минимум своей инфраструктуры: готовые инструменты + свои правила маршрутизации + один скрипт установки.

**Харнес полностью приватный.** Закон, знание, спеки, доп. правила линтинга, граф знаний — всё в личном репо обвязки, проект их не видит: ни файлы, ни следы в коде и коммитах. Цель — защитить свой метод и знания, а не код проекта.

## Главные выводы ресерча

- Общие, сгенерированные LLM контекст-файлы снижают успешность агента и дорожают на 20%+ (ETH, AGENTbench). Помогают только конкретные неочевидные инструкции. → Закон короткий, знание подтягивается по задаче.
- Спеки дают выигрыш на средних и крупных задачах; на багфиксах и рефакторинге — только накладные расходы (Uvik SDD Benchmark: OpenSpec 42/50 против 36/50 без спек, дрейф у OpenSpec 2.4%, у Spec Kit 12.5% — источник не перепроверен). → Процесс зависит от размера задачи (S0–S3).
- Много пересекающихся MCP-инструментов ухудшает выбор инструмента агентом. → У каждой возможности один владелец.
- Агент может не вызвать любой MCP/skill. Гарантию дают только проверки и хуки. → Критичное ловит охранник, а не память; знание по возможности подставляется хуком, а не ждёт вызова.
- Знание делает действующим только человек (draft → verified). Так устроены Aegis, fuwasegu/aegis, OKF v0.2.

## Роли

| Роль | Что | Владелец |
|---|---|---|
| Закон | короткие правила, верные всегда | `AGENTS.md` (≤100 строк) + `harness/INVARIANTS.md` (≤80); оба грузятся через `@` в `CLAUDE.md` |
| Тимлид | знание под задачу | **подстановка хуком** при чтении файла (verified-записи по `paths`, см. «Подстановка знания») + по запросу агента: MCP `react-rules-mcp` (catalog) и zvec-grep (knowledge). Нужен ли MCP при подстановке — решают прогоны |
| Навигатор | точный поиск по коду и связи | CodeGraph: символы (функции, компоненты, типы), кто вызывает, что сломается |
| Охранник | не пропускает плохой код и утечки харнеса | «Полный набор» + охрана от утечек в git-хуках харнеса и по `/check`. Локально; CI проекта харнес не видит |

Помощники: два ревьюера-субагента — поведение и архитектура (`model: sonnet` — дешевле; качество сверять в «Оценке эффекта»).

Поиск — у каждого вида свой владелец:

| Вопрос | Инструмент |
|---|---|
| где по смыслу («есть ли грабли по оплате», «где логика лимитов») | zvec-grep |
| где символ по имени, кто его вызывает, что сломается | CodeGraph |
| точная строка не в символах (ключ i18n, класс CSS, текст в конфиге/md) | встроенный Grep |

### Полный набор проверок

Одно определение на всю систему — **один скрипт `harness/bin/check.mjs`**, его вызывают `/check`, git-хуки main и оценка эффекта. При успехе скрипт сам пишет хеш текущего диффа в папку флагов (агенту туда писать запрещено, скрипту — можно). Запуск скрипта агентом без флага `check` блокирует PreToolUse. Состав:

1. typecheck — команда **проекта**, которую записал `harness-init` (в vite-admin — `tsc -b`: корневой `tsconfig.json` пустой, код подключён через references; `tsc --noEmit` на корне ничего не проверит);
2. `eslint -c harness/lint/eslint.harness.js` — конфиг харнеса импортирует конфиг проекта и добавляет **только правила своего встроенного плагина `harness/*`**, поэтому это проект + харнес одним прогоном, и правила проекта не меняются;
3. `prettier --check` по изменённым файлам (CI проекта проверяет формат — `format:check` в `ci.yml` vite-admin);
4. `steiger src` (фронт) или dependency-cruiser (бэк);
5. `aegis check` по изменённым файлам;
6. unit-тесты: связанные с изменениями (`vitest related`); все — с `--full` и когда менялись конфиги, зависимости, переводы, общие моки или setup. Упавшие файлы (до 10) перезапускаются по одному с лимитом 15 с: прошёл — зелёный с пометкой «нестабильный (N-й раз)», упал — красный.

**Не входит:** e2e (Playwright — медленно, нужен сервер на фиксированном порту; отдельная команда `/e2e`), `build`, `format`, `codegen` — они пишут файлы (в vite-admin `build` запускает prettier `--write`, `codegen` ходит в сеть и пишет `src/shared/api`). Проверки — только командами, которые ничего не меняют: без `--fix`, без `--write`. Форматирование изменённых файлов (`prettier --write`) делает только `/commit` перед коммитом проекта.

## Инструменты и их место

| Инструмент | Роль |
|---|---|
| OKF (okf-agent-memory) | формат и хранилище знаний (`harness/knowledge/`, `catalog/`). CLI `okf create/update`, `okf validate --stale --strict` на коммите харнеса. Его MCP не включать |
| zvec-grep | поиск по смыслу в коде и в `harness/knowledge/`. Заменяет `okf_search` (не grep). MCP — только в `.mcp.json` харнеса, не глобально. Индексация — при установке; переиндексация `knowledge/` — после разбора черновиков |
| CodeGraph | точный поиск символов и связей; `codegraph_explore` (единственный инструмент MCP, показывает и «что сломается») перед изменениями S1–S3. Индекс обновляет сам, пока MCP запущен. Телеметрия выключена. MCP — только в `.mcp.json` харнеса; глобальный блок инструкций установщика в `~/.claude/CLAUDE.md` убрать (маршрутизация — в AGENTS.md). Индексация — при установке |
| OpenSpec | процесс задач S2–S3 (proposal → tasks → apply → archive). S0–S1 — без него. Живёт в харнесе. После `openspec init` проверить diff AGENTS.md/CLAUDE.md и вычистить чужие блоки |
| ESLint | код и импорты: `harness/lint/eslint.harness.js` = конфиг проекта + правила из антипаттернов. Правила харнеса — **только в своём плагине `harness/*`**, объявленном объектом прямо в `eslint.harness.js` (ставить ничего не нужно; внутри можно использовать AST-селекторы, как в `no-restricted-syntax`). Правила проекта (`no-restricted-syntax`, `no-restricted-imports` и др.) харнес **никогда не переопределяет**: в flat config более поздний блок целиком заменяет настройку правила с тем же именем — запреты проекта для отдельных папок молча выключились бы, `/check` был бы зелёным, а CI красным. Для скорости в PostToolUse — тёплый процесс `eslint_d` (инструмент харнеса, глобально; не зависимость проекта) |
| steiger | только структура FSD (`insignificant-slice` (warn насовсем), `excessive-slicing`, `public-api`, `segments-by-purpose`, `typo-in-layer-name`, `ambiguous-slice-names`). Импортные правила `fsd/forbidden-imports`, `fsd/no-public-api-sidestep` выключены — ими владеет ESLint boundaries. Оба фронт-стека. Новые правила — сначала warn, после чистки error. steiger и плагин лежат в `template/tools` (не в проекте и не через `npx`: плагин из конфига иначе не находится); конфиг — `harness/lint/steiger.config.mjs`, запуск из `harness/lint` — флага конфига у steiger нет |
| Aegis-Guardrails | только `forbid_ast`. Без `aegis_scan`, без персон. `aegis init` не запускать вслепую — пишет свои блоки в AGENTS.md/CLAUDE.md |
| MCP `knowledge` (`harness/bin/mcp-knowledge.mjs`) | правила под файлы по запросу: `get_rules(files)`, в том числе для ещё не созданных. Без зависимостей и сети; подбор общий с подстановкой. `react-rules-mcp` каталог **не** читает: его репо на GitHub и рассчитано на веб-деплой, приватное знание рядом держать нельзя. Его 17 документов остались у него, к харнесу не подключён |
| gitleaks | секреты в файлах харнеса и шаблона при их коммите. Токены MCP — только через переменные окружения, не в `.mcp.json` |

Все MCP-серверы харнеса (react-rules-mcp, zvec-grep, CodeGraph) объявлены **только** в `.mcp.json` харнеса. Глобальные регистрации не нужны: харнес самодостаточен, а ветка «без обвязки» в оценке эффекта не получает инструменты обвязки через глобальный конфиг.

Не берём: fuwasegu/aegis (второе хранилище знаний в SQLite, конфликт `.aegis/`), Superpowers, память CodeGraph, MCP okf, персоны Aegis, **автопамять Claude Code** (`autoMemoryEnabled: false` в `.claude/settings.json` харнеса: это второе хранилище знаний в обход draft → verified, вне `$H`).

**Код харнеса** (хуки, скрипты, конфиги в `harness/`) — только `.mjs`/`.json`/`.md` (исключение — sh-входы git-хуков без расширения, 2–3 строки, логика в `.mjs`), имена в kebab-case, без `.ts`/`.tsx`/`*.test.*` в `harness/` и `openspec/`. Причина: `eslint .` проекта не знает про exclude и проверяет `harness/` тоже; `.ts` вне tsconfig даст parse error (`parserOptions.project`), а нарушения стиля проекта — красный локальный lint. Код харнеса должен проходить lint проекта — это проверяется на коммите харнеса.

## Процесс задачи

| Размер | Пример | Процесс |
|---|---|---|
| S0 | текст, стиль | правка → «выполнено, запусти `/check`» |
| S1 | баг в модуле | причина → тест red → фикс green → «выполнено, запусти `/check`» |
| S2 | фича | OpenSpec → реализация по `tasks.md` → «выполнено, запусти `/check`» |
| S3 | оплата, архитектура, миграции | полный OpenSpec + согласование владельца до кода → как S2 |

**Задача готова = зелёный `/check` владельца.** Агент слово «готово» не пишет — он заканчивает «задача выполнена → запусти `/check`». Для S2–S3 «выполнена» = закрыты все пункты `tasks.md`.

OpenSpec: имя изменения = имя ветки проекта (`feature/promo-codes` → `openspec/changes/promo-codes/`). В `proposal.md` **при старте задачи** записываются:
- `base: <sha проекта>` — коммит, от которого начата работа;
- `harness: <sha $H>`, `template: <sha $T>`, `mcp: <sha react-rules-mcp>` — состояние обвязки на старте.

Нужно для оценки эффекта. `archive` — только после мержа ветки в main проекта; архив не удалять — это задачи для повторных прогонов.

Цикл: (подстановка знания хуком при чтении файлов) + правила MCP / zvec-grep по запросу → CodeGraph impact → тест до кода → реализация (тесты только по тронутым файлам; ESLint по каждому изменённому файлу приходит в контекст сам) → «запусти `/check`» → по желанию владельца `/review` → находки в `_drafts/` → `/commit`: разбор черновиков → если ловится машиной, становится правилом охранника.

### Явные команды

Действия «по требованию» запускаются только явной командой владельца — skill с `disable-model-invocation: true` (агент сам вызвать не может). Слова в чате («сделай ревью», «проверь») командой не считаются — агент отвечает, какую команду запустить.

| Команда | Что делает |
|---|---|
| `/check` | запускает `harness/bin/check.mjs`: тесты — связанные с изменениями, остальное целиком (решение владельца 2026-11-23); `/check full` и git-хуки main — все тесты (`--full`). При успехе скрипт сохраняет хеш текущего диффа в папку флагов |
| `/e2e` | e2e-тесты (Playwright) |
| `/review` | два ревьюера-субагента (поведение + архитектура) по текущим изменениям. Ревьюеры только возвращают находки (Edit/Write у них нет); в `_drafts/` их записывает основной агент |
| `/commit` | разбор `_drafts/` (подтвердить / поправить / удалить; проект или стек; для стека — подтвердить, что пример обезличен) → обновить `harness/status.md` (задача, следующий шаг, блокеры; ≤ 20 строк) → `prettier --write` изменённых файлов → если дифф изменился после последнего зелёного `/check` (или `/check` не было) — предупредить и спросить → коммит проекта → `harness/bin/stage.mjs` и коммит харнеса → коммит шаблона, если изменился `template/catalog/`. Может идти несколько ответов (вопросы по черновикам) |

Коммит харнеса в skills — `git --git-dir="$(git config harness.dir)/.git" commit` (рабочая папка берётся из `core.worktree` репо харнеса = основная папка проекта). Не `--work-tree=.` и не PowerShell-функция `h`: в worktree `.` — это сам worktree со старыми копиями файлов, а `h` в shell агента может не быть.

### Когда проверки и тесты

Агент не запускает проверки по своей инициативе, кроме случаев из таблицы.

| Когда | Что | Кто |
|---|---|---|
| каждая правка файла | ESLint этого файла → результат в контекст агента | хук PostToolUse (Edit/Write) |
| в процессе работы, если нужно | тесты **только тронутых файлов** (`vitest related <файлы> --run`) + typecheck | агент |
| S1, red → green | один тест на баг (`vitest run <файл>`) | агент |
| задача выполнена | агент пишет «запусти `/check`» | агент |
| по требованию | полный набор / e2e | владелец: `/check` / `/e2e` |
| коммит/пуш в main | полный набор | git-хуки |

Весь набор тестов в процессе работы не гонять: другие файлы не трогались.

### Черновики знаний

- Агент пишет находки (ревью, правки владельца, грабли, `harness-init`) только в `harness/knowledge/_drafts/`, `status: draft`.
- `_drafts/` исключена из поиска и подстановки — агент видит только verified.
- Разбор — в `/commit`: список (заголовок + суть одной строкой), по каждому: подтвердить / поправить / удалить; и «только этот проект или общее для стека?». Общее → `template/catalog/` (`scope: stack:<имя>` или `core`), **только с обезличенным примером** — без имён, доменов и бизнес-терминов заказчика: catalog подставляется в другие проекты. Проектное → `harness/knowledge/`.
- Подтвердить = переместить файл в нужную папку (`antipatterns/`, `gotchas/`…) + `status: verified` + переиндексация zvec-grep. Отклонить = удалить.
- Страховка: pre-commit проекта печатает «в _drafts N черновиков» (не блокирует).

### Подстановка знания

Хук PostToolUse на **Read** (к моменту Edit код уже написан): по прочитанному файлу ищет verified-записи из `harness/knowledge/` и `template/catalog/`, у которых `paths` совпадает с файлом, и добавляет их в контекст агента (`additionalContext`).

- только verified; `_drafts/` — никогда;
- из catalog — только `scope: core` и `scope: stack:<свой стек>` (`git config harness.stack`): записи про next-intl не должны приходить в Vite-проект с react-i18next;
- проектная запись главнее записи стека: при совпадении темы подставляется проектная;
- каждая запись — один раз за сессию (учёт по `session_id` из входа хука); учёт **сбрасывается после сжатия контекста** (SessionStart с `source: compact`) — подставленное пропадает из контекста вместе со сжатием;
- учёт выданного — свой у основного агента и у каждого субагента (`agent_id`): контексты у них разные;
- за одну подстановку — не больше 3 записей и ~1,5k токенов: только заголовок + ❌/✅, без пояснений.

Отдельный шаг сборки (после MCP). Помогает ли и нужен ли тогда MCP — проверяется прогонами: вариант «только подстановка» против «только MCP».

### Флаги команд и защита коммитов

**Флаги** — файлы вне проекта: `~/.harness-state/<ключ>/{check,e2e,review,commit}`.
- **Ключ** = хеш `git rev-parse --show-toplevel`, приведённого к одному виду: нижний регистр, прямые слеши, без слеша в конце. Один и тот же путь Git Bash, node и `CLAUDE_PROJECT_DIR` пишут по-разному (`D:/…`, `D:\…`, `d:\…`) — без нормализации хук Claude ставит флаг под одним ключом, а git-хук ищет под другим. `--show-toplevel`, а не `harness.dir`: флаг основной папки не должен разрешать коммит в worktree и наоборот.
- Флаг `commit` ставится сразу под тремя ключами: текущая папка (основная или worktree), основная папка проекта (`core.worktree` репо харнеса) и шаблон `$T` (`harness.template`). Иначе `/commit` из worktree не сможет закоммитить харнес и шаблон: их хуки ищут флаг под ключом своей рабочей папки. Снимаются все три вместе.
- Две сессии в одной папке видят один флаг — для одного разработчика допустимо.

**Защита коммитов — на уровне git**, а не разбором строки команды (разбор обходится через `node -e`, `npm run`, `sh -c`, алиасы git):
- **Маркер агента** = `CLAUDECODE=1` **или** `HARNESS_AGENT=1`. `CLAUDECODE` Claude Code сам ставит в Bash и PowerShell, от настроек проекта не зависит. `HARNESS_AGENT` (`.claude/settings.json` → `env`) — запасной: доходит только в доверенной папке (проба). Ниже «агент» = есть маркер;
- `pre-commit` (оба репо и шаблон): агент и нет флага `commit` → отказ;
- `pre-push`: агент → отказ всегда (пушит только владелец);
- каждый отказ печатает причину и что делать («коммит только через `/commit`; попроси владельца, не обходи»): на молчаливый отказ агент в пробе стал разбирать хук и предложил владельцу `--no-verify`;
- `reference-transaction` (git ≥ 2.28, состояние `prepared`): агент без флага `commit` → отказ в изменении и удалении существующих `refs/heads/*`. Текущее значение брать через `git rev-parse`, не из stdin: при `-f`, `-D`, `update-ref` git передаёт нули. Новое значение = текущему → пропустить, иначе ломается `git stash`. `--show-toplevel` не определился → считать, что флага нет. `pre-commit` ловит только `git commit`, а ветки двигают и `merge`, `rebase`, `cherry-pick`, `revert`, `reset`, `branch -f`, `update-ref`. Создание новой ветки разрешено. `pack-refs` агента отклоняется, ветки целы — допустимо;
- отказ `reference-transaction` **не откатывает рабочую папку**: после `merge`/`cherry-pick` остаются изменения и незавершённая операция, после `rebase` — detached HEAD, `reset --hard <коммит>` успевает переписать файлы. Поэтому `merge`, `rebase`, `cherry-pick`, `revert`, `pull`, `am` агента без флага `commit` блокирует ещё PreToolUse, до запуска; git-хук — второй рубеж;
- разрушительные для рабочей папки команды (`reset --hard`, `checkout -- <пути>`, `restore`, `clean`, `stash drop/clear`) — `permissions.ask`: здесь хук ничего не разрешает, поэтому `ask` работает как надо;
- владелец в своём терминале переменной не имеет — его коммиты и пуши проходят обычные проверки. **Но** команды через `!` в строке ввода Claude Code наследуют маркер — свои коммиты делать из своего терминала.

PreToolUse (Bash|PowerShell) остаётся только на то, что обходит git-хуки или флаги: `--no-verify`, `-c core.hooksPath`/изменение `core.hooksPath`, `harness.*` в git config, снятие/подмену `CLAUDECODE` и `HARNESS_AGENT`, упоминание `.harness-state`. Это тоже разбор строки — остаточный риск обхода через скрипт принят: агент не враг, задача — не дать случайно нарушить правило.

### Хуки Claude Code

Команды хуков в `settings.json` — через `"$CLAUDE_PROJECT_DIR"/harness/hooks/...`: агент мог сделать `cd`, и относительный путь не найдётся. Фильтр для команд — `Bash|PowerShell`: на Windows у Claude Code отдельный инструмент PowerShell, `Bash` его не ловит.

| Хук | Что делает |
|---|---|
| **SessionStart** | подставляет `harness/status.md` (закон грузится через `@`, не дублировать); при `source: compact` — сбрасывает учёт подстановок знания |
| **UserPromptExpansion** (имя команды сверяет сам хук) | владелец набрал команду → флаг с временем. Проба: срабатывает, даёт `command_name` и `command_args`; команда внутри обычного текста его не вызывает. Запасной — `UserPromptSubmit` (получает `/check` как набрано) |
| **PreToolUse (Bash\|PowerShell)** | блок: `--no-verify`, `core.hooksPath`, `harness.*` в git config, подмена `CLAUDECODE`/`HARNESS_AGENT`, `.harness-state`; `git merge\|rebase\|cherry-pick\|revert\|pull\|am` без флага `commit`; скрипты проекта, которые пишут файлы (`npm run build\|format\|codegen*` — список из `package.json` при установке), `--fix`, `--write` — кроме `prettier --write <файлы>` при флаге `commit`; полный прогон тестов (`npm test`, `vitest run` без файлов) и `harness/bin/check.mjs` без флага `check`; `playwright test` без флага `e2e`. Ловить имена скриптов, а не слово `build` — иначе попадёт `tsc --build` |
| **PreToolUse (Agent)** | субагенты `reviewer-*` без флага `review` → блок |
| **PreToolUse (Edit\|Write)** | запись в `.harness-state` → блок |
| **PostToolUse (Edit\|Write)** | ESLint изменённого файла (конфиг харнеса; один файл ~6 с, пока без `eslint_d`) → `additionalContext`. Типовую информацию не отключать: правило проекта `naming-convention` с опцией `types` без неё не работает, и ESLint в контексте разошёлся бы с `/check` |
| **PostToolUse (Read)** | подстановка знания (выше) |
| **Stop** | ничего не проверяет. Снимает флаги `check`, `e2e`, `review` в конце ответа. Флаг `commit` снимает, когда в этом ответе прошёл последний коммит `/commit` (коммит харнеса и нет незакоммиченного в `template/catalog/`); иначе флаг `commit` живёт 30 минут |

## Закон

### Загрузка

```
CLAUDE.md
├── @AGENTS.md
└── @harness/INVARIANTS.md

AGENTS.md, первая строка:
  > Перед любой задачей прочитай harness/INVARIANTS.md
  (напоминание для Codex и других агентов; гарантии нет — пометка на будущее, когда для них появятся хуки)
```

### Правила (уже проверены в next-app и analytics-service)

- Приоритет источников: машинные проверки → инварианты → знание → код. Внутри знания: `harness/knowledge/` проекта главнее `catalog/` стека.
- Зависимости не ставить — писать в блокеры.
- Коммиты только по команде владельца (`/commit`): `<тип>: …` (feat, fix, refactor, perf, style, test, docs, build, ci, chore) без scope, по-английски, ниже строка «зачем» и блоки по смыслу (одна возможность = один блок, не слой FSD): `Название:` и буллеты `- что изменилось — файл`; в конце `Under the hood`. Для `fix` — строки `Where`, `Cause`, `Fix`. Пути хук сверяет с файлами коммита. Без Co-Authored-By и подписей инструментов. Сообщение пишет субагент `commit-writer` (Sonnet).
- Проверки и тесты — только по таблице «Когда проверки и тесты». Проверки — только командами, которые ничего не меняют (не `build`, не `format`, не `codegen`, без `--fix`/`--write`).
- Ревью, полная проверка, e2e, коммит — только по явной команде (`/review`, `/check`, `/e2e`, `/commit`), не по словам в чате.
- «Готово» не писать: задача выполнена → «запусти `/check`». Готова — когда `/check` зелёный.
- Харнес не упоминать в коде и коммитах проекта: ни путей, ни имён правил, ни `eslint-disable` правил харнеса.
- Проверка/аудит ничего не исправляет.
- Неизвестное — спросить, не угадывать.
- Отвечать по-русски.

### Запрещено механически (раздел в `harness/INVARIANTS.md`)

Таблица **генерируется** из `.claude/settings.json` и описания хуков при установке (`install.mjs`), руками не правится — так она не расходится с механизмом. Разрешил что-то — меняешь механизм и перегенерируешь.

| Действие | Механизм | Где снять |
|---|---|---|
| npm/pnpm install, add | `permissions.deny` | `settings.json` → permissions |
| коммит вне `/commit` (любая форма) | git `pre-commit`: маркер агента без флага | `harness/githooks/` |
| сдвиг веток вне `/commit` (`merge`, `rebase`, `reset`, `cherry-pick`, `branch -f`…) | PreToolUse до запуска + git `reference-transaction`: маркер агента без флага | `harness/hooks/`, `harness/githooks/` |
| `reset --hard`, `checkout -- <пути>`, `restore`, `clean`, `stash drop/clear` | `permissions.ask` | `settings.json` → permissions |
| пуш (любая форма) | `permissions.deny` + git `pre-push`: маркер агента | `settings.json` + `harness/githooks/` |
| обход git-хуков (`--no-verify`, `core.hooksPath`, `CLAUDECODE`, `HARNESS_AGENT`) | хук PreToolUse | `harness/hooks/` |
| `build`, `format`, `codegen`, `--fix`, `--write` | хук PreToolUse | `harness/hooks/` |
| полный прогон тестов вне `/check`, e2e вне `/e2e` | хук PreToolUse | `harness/hooks/` |
| субагенты `reviewer-*` вне `/review` | хук PreToolUse | `harness/hooks/` |
| подделка флагов (`.harness-state`) | хук PreToolUse | `harness/hooks/` |
| следы харнеса в коде и коммитах проекта | git `pre-commit` + `commit-msg` проекта | `harness/githooks/` |
| Co-Authored-By в коммите | attribution off + хук `commit-msg` | `settings.json` / `harness/githooks/` |
| Edit/Write у ревьюеров | `tools` во frontmatter агента | `.claude/agents/reviewer-*.md` |
| агент сам вызывает `/check`, `/e2e`, `/review`, `/commit` | `disable-model-invocation: true` | `.agents/skills/<имя>/SKILL.md` |
| автопамять Claude Code | `autoMemoryEnabled: false` | `settings.json` |

## harness-init

Запускается один раз при установке, в `$P`. Ничего не придумывает (по ETH сгенерированный LLM контекст ухудшает результат):

- команды в `AGENTS.md` — только те, что сам запустил и они отработали; typecheck — та команда, что реально проверяет код проекта (проверить на заведомой ошибке типов);
- стек и структура — только факты из `package.json`, `tsconfig*` и папок;
- правила, паттерны, антипаттерны — **только** из источников владельца (antipatterns.md, engineering.md, decisions.md, catalog), всё в `_drafts/`;
- общие фразы («соблюдай best practices») запрещены.

## Формат записи знания (OKF + свой ❌/✅)

```yaml
---
type: AntiPattern            # Pattern | AntiPattern | Decision | Gotcha
title: Сырой <button> вместо Button
scope: stack:frontend-next-fsd   # core | stack:<имя> | [stack:<имя>, …] | project
paths: ["src/**/ui/**"]      # по этому подстановка/MCP/поиск подбирает запись под файлы задачи
enforcement: eslint:no-raw-button   # none | eslint:<правило> | aegis:<id> | test
status: verified             # draft — агент (лежит в _drafts/), verified — владелец
source: next-app docs/audit/stage-03-wallet.md#5
---
❌ как писал агент ... ✅ как надо ... образец: <файл>
```

## Структура template

```
template/
├── README.md  SETUP.md  CLAUDE.md
├── versions.json          # зафиксированные версии инструментов
├── docs/system.md         # этот файл
├── scripts/
│   ├── manifest.json      # ЕДИНЫЙ список корневых путей харнеса: из него генерируются exclude проекта, белый список $H, проверка утечек
│   ├── install.mjs        # prepare (шаг 2), link (шаг 3 SETUP), update (общие файлы → прокинутый проект): копирование core + stack, exclude и белый список из манифеста, конфиг git, junction .claude/skills, таблица «Запрещено механически»
│   ├── orca-setup.mjs     # Setup Script для worktree в Orca
│   ├── experiment.mjs     # подготовка прогона: папки A/B, архивы харнеса/шаблона/MCP по sha, npm ci, индексация, раскладка вслепую
│   └── metrics.mjs        # метрики прогона из транскрипта + git (путь к транскриптам — параметр)
├── experiments/           # записи прогонов
├── core/
│   ├── AGENTS.md  CLAUDE.md  .ignore  .mcp.json
│   ├── harness/
│   │   ├── INVARIANTS.md  status.md
│   │   ├── knowledge/{_drafts,decisions,patterns,antipatterns,gotchas}/
│   │   ├── lint/          # eslint.harness.js, steiger.config.mjs (из stacks/)
│   │   ├── bin/           # check.mjs — полный набор (один для /check, git-хуков и прогонов); stage.mjs — git add харнеса по манифесту
│   │   ├── hooks/         # хуки Claude Code (.mjs)
│   │   └── githooks/      # pre-commit, pre-push, commit-msg, reference-transaction
│   ├── .agents/skills/{task-triage,gather-context,learn,harness-init,check,e2e,review,commit}/SKILL.md   # единственный источник skills; check/e2e/review/commit — disable-model-invocation
│   └── .claude/{settings.json,agents/reviewer-behavior.md,agents/reviewer-architecture.md}   # .claude/skills — junction на .agents/skills, создаёт install
├── stacks/
│   ├── frontend-next-fsd/{AGENTS.stack.md,INVARIANTS.stack.md,eslint.rules.mjs,steiger.config.mjs}
│   ├── frontend-vite-fsd/{AGENTS.stack.md,INVARIANTS.stack.md,eslint.rules.mjs,steiger.config.mjs}   # vite-admin
│   └── backend-node/{AGENTS.stack.md,INVARIANTS.stack.md,.dependency-cruiser.json}
├── integrations/{openspec,codegraph,zvec-grep,okf,aegis,react-rules-mcp,git-hooks,orca}/
└── catalog/               # межпроектное знание (OKF), только обезличенные примеры; где поведение зависит от стека — scope stack:<имя>
    ├── frontend/{fsd,rtk-query,openapi,converters,forms-zod,i18n,routing,ui,styles,state,ssr,msw,pagination,error-boundary,theme,process}/
    └── backend/{layers,testing}/
```

CI проекта шаблон не трогает: харнес работает только через локальные хуки.

## Проект после установки

```
project/
├── src/ package.json eslint.config.js .github/                       # проект (не меняется)
├── AGENTS.md  CLAUDE.md  .ignore                                     # корень обязателен
├── .claude/ .agents/ .mcp.json .aegis/ openspec/                     # фиксированные пути инструментов
├── harness/{INVARIANTS.md,status.md,knowledge/,lint/,bin/,hooks/,githooks/}   # всё остальное от AI
└── .codegraph/ .zvec-grep/                                           # индексы
```

Состояние хуков (флаги, учёт подстановок) — вне проекта, в `~/.harness-state/`.

### Видимость для поиска

ripgrep (а значит Grep/Glob Claude Code и, вероятно, zvec-grep) пропускает не только скрытые папки, но и всё из `.git/info/exclude` — а `harness/` там. Поэтому в корне лежит `.ignore` (сам он тоже в exclude). У ripgrep `.ignore` приоритетнее `info/exclude`:

```
!harness/
harness/knowledge/_drafts/
```

## Обвязка в личном git, невидимая для проекта

- Свой репо обвязки: `D:\projects\harness\<группа>\<проект>` (`$H`). У него `core.worktree = $P`: рабочая папка — всегда основная папка проекта, в `$H` остаётся только `.git`. Команда владельца `h` = `git --git-dir=$H/.git`.
- **Манифест** `scripts/manifest.json` — единый список корневых путей харнеса и слов-маркеров для охраны от утечек. Из него генерируются оба списка ниже и проверка утечек; руками списки не правятся. Расхождение списков с манифестом проверяется на коммите харнеса. Ложное срабатывание маркера на законный код проекта (например, слово `harness` в тестах) — правится в манифесте, не обходом хука.
- **exclude проекта** (`$P/.git/info/exclude`, не `.gitignore`) — пишется **до** того, как файлы харнеса появятся в `$P`:
  ```
  /AGENTS.md
  /CLAUDE.md
  /.ignore
  /harness/
  /.claude/
  /.agents/
  /.aegis/
  /.mcp.json
  /openspec/
  /.codegraph/
  /.zvec-grep/
  ```
- **Белый список харнеса** (`$H/.git/info/exclude`) — чтобы код проекта не утёк в личный репо: `/*`, затем `!/harness/ !/AGENTS.md !/CLAUDE.md !/.ignore !/.claude/ !/.agents/ !/.aegis/ !/.mcp.json !/openspec/`, в конце снова `/.claude/skills` (junction, не версионируется). **Одного белого списка мало:** `.gitignore` проекта сильнее него (`!.env.example` админки попал в коммит харнеса, а игнор `.claude` прятал новые файлы харнеса). Поэтому в харнес файлы добавляет только `harness/bin/stage.mjs` — строго по путям манифеста, с `-f`; `pre-commit` харнеса отклоняет пути вне манифеста.
- **Локальный конфиг git** (команда не видит):

| Ключ | Где | Зачем |
|---|---|---|
| `core.worktree = <$P>` | `$H` | коммит харнеса всегда из основной папки — и из worktree тоже; `git -C $H status` не показывает «всё удалено» |
| `core.hooksPath = <$P>/harness/githooks` | проект и `$H` | один набор хуков, **путь абсолютный**: с относительным хуки молча не запускаются из `.git`, при `GIT_DIR=…` извне, при `git push .` и в worktree без копии обвязки. Во всех worktree работают хуки основной папки. При нём `.git/hooks/` игнорируется |
| `harness.dir = <$H>` | проект | путь к репо харнеса для хуков и skills |
| `harness.stack = <имя стека>` | проект | какие записи catalog подставлять (`core` + `stack:<имя>`); пишет install |
| `harness.template = <$T>` | проект | путь к шаблону: catalog для подстановки знания и MCP, ключ флага `commit` для шаблона. В прогонах оценки эффекта указывает на архив шаблона нужной версии |
| `harness.role = harness` | `$H` | хук понимает, что коммитится харнес |
| `status.showUntrackedFiles = no` | `$H` | `h status` не показывает весь проект |

Шаблон `$T` — тот же набор хуков: `core.hooksPath` — абсолютный путь на `$T/core/harness/githooks`, `harness.role = template`.

- Хук, вызывающий git харнеса изнутри хука проекта, сначала сбрасывает `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` — git выставляет их в окружении хука, и вложенный вызов иначе попадёт не в тот репо/индекс.
- Если проект сам займёт `core.hooksPath` (husky) — конфликт, решать отдельно. В vite-admin husky нет.
- Мерж в main не перехватывается отдельно: последний рубеж — `pre-push` main. `merge.ff` и `pull.ff` не трогаем — в репо проекта есть второй автор, форма истории видна команде.

| Когда | Хук | Что делает |
|---|---|---|
| коммит **проекта** в любую ветку | `pre-commit` | агент (есть маркер) без флага `commit` → отказ. **Охрана от утечек:** застейдженные пути из манифеста или неизвестные корневые служебные (`.codex/`, `.cursor/`, `.vscode/mcp.json`…) → отказ; в **добавленных** строках застейдженного диффа (`git diff --cached -U0`, только строки с `+` — иначе старый код со словом `harness` блокирует любую правку файла) маркеры из манифеста, правила харнеса `harness/…` и id правил `.aegis/rules/` (слово `aegis`), `eslint-disable … harness/` → отказ. Законный `eslint-disable` правила проекта (`no-restricted-syntax` и т. п.) не трогается — у правил харнеса свой префикс. Плюс ESLint харнеса по изменённым файлам + «в _drafts N черновиков» |
| коммит проекта **в main** | `pre-commit` | + полный набор |
| сообщение коммита | `commit-msg` | Co-Authored-By и подписи инструментов → отказ (все репо); маркеры харнеса → отказ (проект); формат заголовка и блоки — только у агента, владелец пишет как хочет |
| коммит **харнеса** (`harness.role = harness`) | `pre-commit` | агент без флага → отказ; пути вне манифеста → отказ; `okf validate` + проверка `enforcement` (правило из записи существует в `harness/lint/` / `.aegis/rules/`) + `gitleaks` + лимит строк (`AGENTS.md` ≤ 100, `INVARIANTS.md` ≤ 80) + списки exclude совпадают с манифестом + код харнеса проходит lint проекта |
| коммит **шаблона** (`harness.role = template`) | `pre-commit` | агент без флага → отказ; `gitleaks` + `okf validate catalog` |
| пуш **любой** ветки проекта | `pre-push` | агент → отказ. Иначе пуш харнеса `origin main` (бэкап); сбой не блокирует пуш проекта, но выводит заметное предупреждение |
| пуш **main** проекта | `pre-push` | + полный набор (последний рубеж) |
| пуш харнеса / шаблона (`harness.role` задан) | `pre-push` | агент → отказ; иначе ничего (без рекурсии и повторного полного набора) |

- Уже отслеживаемые проектом файлы (в next-app и analytics это AGENTS.md, CLAUDE.md, .claude, .aegis) так не спрятать: либо `git rm --cached`, либо подключать обвязку через `.claude/settings.local.json` (хук SessionStart) и `AGENTS.override.md` в Codex (в той же папке читается вместо AGENTS.md).
- `git clean -fdx` удаляет обвязку → `cd $P; h checkout -f HEAD -- .` + пересоздать junction `.claude/skills`.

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

## Источники для наполнения

- `D:\projects\main\<group>\next-app\docs\antipatterns.md` (≈60 пунктов, формат ❌/✅), `engineering.md` (таблица паттернов с образцами), `decisions.md` (D1–D55), `audit/` — главный источник catalog/frontend (в catalog — обезличивать).
- `D:\projects\main\<group>\analytics-service` — конституция, иерархические AGENTS.md, dependency-cruiser, red→green, два ревьюера → core и backend.
- `D:\projects\main\self-project\react-rules-mcp\src\entities\rules\config\` — 5 доменов, 12 паттернов JSON, 17 md (переносить в catalog; расхождения с <group> решает владелец, например тост ошибки в `rtk-query-pattern.md` против antipatterns §6.15). i18n зависит от стека: next-intl — Next (next-app), react-i18next — Vite (vite-admin); это не расхождение, а `scope: stack:<имя>`.
- Не найдено: `../old-admin/.claude/CLAUDE.md` (антипаттерны эталона) и `../old-admin/docs/architecture/` (индекс эталонов).

Не использовать черновик `templatez.zip` из начала чата — устарел.

Расположение: шаблон — `D:\projects\harness\template`; репо обвязки проектов — `D:\projects\harness\<группа>\<проект>` (первый: `<group>\vite-admin` для `D:\projects\main\<group>\vite-admin`).

## Порядок сборки

**Заморозка (с 2026-11-23):** этот файл меняется только по фактам с установки; каждый факт — в «Журнал изменений».

0. Проба фундамента на временном репо: флаги команд, маркер агента, `reference-transaction`, junction, ESLint flat config. **Сделано 2026-11-23**, результаты в журнале; остаток — в «Открытых вопросах».
1. core + catalog из next-app, analytics и MCP; `scripts/manifest.json` + `scripts/install.mjs`; zvec-grep и CodeGraph — сразу, индексация при установке (поиск нужен с первой задачи).
2. Охранник: `harness/lint/` (eslint.harness + steiger) для антипаттернов, ловимых машиной; git-хуки харнеса (проект, `$H`, `$T`) с защитой коммитов по маркеру агента и охраной от утечек.
3. MCP отдаёт catalog по `paths`.
4. Подстановка знания хуком PostToolUse (Read).
5. Остальные хуки Claude Code + `settings.json` (permissions, env, autoMemory off) + skills `/check`, `/e2e`, `/review`, `/commit` + ревьюеры.
6. OpenSpec, OKF CLI.
   **Порядок с 2026-11-23 (решение владельца):** 1 → 2 → `update` → 5 → прокинуть в админку → 3 → 4 → остальное. MCP и подстановку строим уже на живой админке.
7. `scripts/orca-setup.mjs` (junction + `git clean` проверены в пробе).
8. `scripts/experiment.mjs` + `scripts/metrics.mjs` → серия прогонов по «Оценке эффекта». Только после шагов 1–6: без них нечего сравнивать.

На каждом шаге — пара реальных задач в vite-admin, чтобы шаг не ломал работу; эффект меряем на шаге 8.

## Открытые вопросы (проверяются только на установке)

- **Маркер:** `CLAUDECODE` в терминале Orca напрямую не проверен (Orca не запущена). Ошибка безопасна: коммит владельца отклонится с объяснением.
- **Правила PowerShell с шаблоном:** с разрешением `PowerShell(git commit:*)` команда в пробе упала до запуска («malformed syntax… pwsh exited with code 1»), с разрешением на весь `PowerShell` прошла. Проверить `deny`/`ask` с шаблоном; если ломаются — запреты и запросы PowerShell отдаёт PreToolUse (`deny`/`ask`).
- Как Orca удаляет worktree: `git worktree remove` содержимое junction не трогает (проверено), своё рекурсивное удаление — не проверено.
- Каким shell Orca запускает Setup Script на Windows; есть ли `ORCA_ROOT_PATH`.
- Проходит ли zvec-grep по junction (в worktree); `.ignore` он учитывает.
- Можно ли прописать zvec-grep и CodeGraph только в `.mcp.json` (без глобальной регистрации установщиками).
- Фоновый сервер zvec-grep остаётся на `127.0.0.1:7999` без пароля после закрытия MCP: нужен ли токен (`ZVEC_GREP_SERVER_TOKEN`).
- Фоновый процесс CodeGraph живёт после закрытия MCP — не мешает ли удалению worktree.
- Сколько длится ESLint одного файла через `eslint_d` (тёплый процесс) с type-aware правилами проекта. Если всё равно долго — свой node-сервер с загруженным ESLint; типовую информацию не отключать.
- Видит ли PostToolUse, что инструмент вызвал субагент, а не основной агент (для учёта подстановок).
- Пишет ли `openspec init` свои блоки в AGENTS.md/CLAUDE.md.
- Где старые `old-admin/.claude` и `docs/architecture` (старая структура `D:\Projects\web\...`)?
- Перепроверить источник Uvik SDD Benchmark.

## Оценка эффекта

Меряем, помогает ли обвязка, на реальных задачах из архива OpenSpec. Это серия прогонов, а не разовая проверка: каждый прогон записывается.

### Подготовка (`scripts/experiment.mjs`)

1. Берём заархивированное изменение (`openspec/changes/archive/<имя>/`) — в нём proposal, tasks, спеки и sha на старте: `base`, `harness`, `template`, `mcp`.
2. Две папки от `base` — **не** `git worktree add` и не клон: связанный worktree и клон видят всю историю репо, включая будущее решение задачи (`git log --all`, `git show main:<файл>`). Вместо этого `git archive base` проекта в папку + `git init` + один коммит «base», чтобы работал `git diff`. Orca setup-скрипт не использовать — он подключает текущие `knowledge/` и `openspec/`.
   - **с обвязкой** — харнес, шаблон (catalog) и MCP **ровно в состоянии на старте задачи**: `git archive <sha>` каждого репо; MCP запускается из архива; в папке прогона — тот же конфиг git, что делает install (exclude, `core.hooksPath`, `harness.dir` на временный репо харнеса из архива, `harness.template` на архив шаблона). Иначе в `knowledge/` и `catalog/` уже лежат уроки этой самой задачи — обвязка «знает ответ». Не `h checkout`: он трогает основной харнес;
   - **без обвязки** — только код проекта.
3. В обеих — `npm ci`; в «с обвязкой» — индексация zvec-grep и CodeGraph (индексы в архив не попадают; пустой индекс = инструмент «не вызывался» по ложной причине).
4. Папки называются **A** и **B**, раскладку знает только скрипт. Вслепую оценивается только **дифф, выгруженный скриптом без путей харнеса**: в самих папках сразу видно, где AGENTS.md и `harness/`.
5. **Обе** — в изолированных профилях Claude Code (свой `CLAUDE_CONFIG_DIR` на каждую), чтобы различалась только обвязка, а не глобальный CLAUDE.md, личные skills и память. MCP: «с» — `--strict-mcp-config --mcp-config .mcp.json`; «без» — `--strict-mcp-config` без серверов.

### Протокол прогона

- Одна и та же модель. Две формулировки задачи, обе прогоняются: (а) proposal + tasks (галочки сняты) — «с» через OpenSpec, «без» текстом; (б) **исходная формулировка владельца** — так видна польза харнеса в сборе контекста, которую proposal/tasks прячут, потому что уже содержат путь решения.
- До конца прогона **не вмешиваться**. Если агент не может продолжить без ответа — только заготовленный текст ответа, одинаковый для обеих папок.
- По 2–3 прогона на условие: разброс между прогонами одной модели сравним с эффектом.
- Варианты для отдельных вопросов: «только подстановка знания хуком» против «только MCP».
- После — замеры `scripts/metrics.mjs` (путь к транскриптам — из `CLAUDE_CONFIG_DIR` прогона).

### Метрики

**Главные — объективные:**

| Метрика | Откуда |
|---|---|
| **скрытые тесты решения проходят** — unit и e2e из настоящего коммита-решения (мерж ветки), которых агент не видел; скрипт кладёт их в обе папки после прогона | прогон после |
| полный набор проверок проходит | прогон после, на обеих папках одним набором |
| e2e по задаче проходят | прогон после |
| находки `/review` по серьёзности | `/review` на обеих папках |
| повторы известных антипаттернов (срабатывания правил с `enforcement`) | прогон после |

**Вспомогательные:**

| Группа | Метрика | Откуда |
|---|---|---|
| Приёмка | оценка диффа вслепую; сколько пунктов `tasks.md` выполнено без замечаний | владелец |
| Время | от старта до конца; число ходов агента | транскрипт |
| Токены | input / output / cache read; стоимость; число сжатий контекста | транскрипт |
| Инструменты | вызовы по каждому (Read, Grep, Glob, Edit, Write, Bash, PowerShell, субагенты); вызовы инструментов обвязки — **используются ли вообще**; файлов прочитано / уникальных / повторно; неудачные вызовы; подстановки знания хуком | транскрипт |
| Итерации | сколько раз падали lint / typecheck / тесты до зелёного | транскрипт |
| Объём | файлов изменено; строк +/−; файлы вне задачи | git diff от `base` |
| Чистота | предупреждения eslint (проект и харнес отдельно), steiger, prettier, ошибки typecheck; покрытие изменённых файлов | прогон после |

### Запись

```
template/experiments/
├── index.md                              # сводная таблица всех прогонов
└── <дата>-<проект>-<изменение>/
    ├── run.md                            # base, sha harness/template/mcp на старте, модель, формулировка (а/б), номер прогона, размер S2/S3
    ├── a.json  b.json  mapping.json      # вывод metrics.mjs; раскладка A/B — открыть после оценки
    └── verdict.md                        # оценка: что лучше, что сломалось, что поправить в обвязке
```

- **Версия обвязки — обязательно**: без неё не понять, какая версия харнеса дала результат.
- В `verdict.md` отмечать: время и итерации частично объясняются правилами обвязки (в «с» запрещены полные прогоны тестов, в «без» — нет), а не только знанием.
- «e2e по задаче» для старых задач может не быть — тогда опора на скрытые тесты решения.
- Серия из 3+ изменений разного размера (S2 и S3), выводы — по `index.md`, не по одному прогону.
- Инструмент обвязки, который в серии почти не вызывается **при непустом индексе**, — кандидат на удаление или на правку маршрутизации в AGENTS.md.

## Позже и принятые риски

**Позже (записано явно, не забыть):**
- **Обновление установленных проектов из шаблона.** Сейчас `install.mjs` только копирует: улучшения шаблона в уже установленные проекты не доходят, проекты расходятся с шаблоном. План — `install.mjs --update`: diff по core, обновление без затирания проектных секций. До этого — обновлять руками и сверять с шаблоном.
- **Абсолютные пути** `D:\projects\...` в MCP, setup Orca, хуках, подстановке catalog — на другой машине или диске сломаются. Вынести в одну переменную/конфиг.

**Принятые риски:**
- **В репо vite-admin есть второй автор** (8 коммитов), а `deploy.yml` деплоит на пуш в main. Мержи через GitHub и пуши других людей локальные хуки не проходят; последний рубеж для них — CI проекта, которого харнес не видит.
- **Содержимое харнеса в личном GitHub:** требования заказчика в `openspec/`, `status.md`, проектное `knowledge/`, `experiments/`. Белый список ограничивает файлы, а не содержимое. Репо — приватный; при NDA — рассмотреть шифрование `openspec/` (git-crypt).
- Защита от обхода через скрипты — частичная: git-хуки по маркеру агента ловят коммиты в любой форме, кроме `-c core.hooksPath`, но PreToolUse против `--no-verify`/подмены переменной — разбор строки.
- Общие для всех worktree `_drafts/` — `/commit` покажет черновики других веток.
- Коллизии имён черновиков и одновременная запись в индекс при параллельных агентах.
- Две сессии в одной папке видят общий флаг команды.
- Нет напоминания про `openspec archive` после мержа.
- next-app и analytics: уже отслеживаемые проектом AGENTS.md, `.claude`, `.aegis` — способ спрятать не выбран; решать при раскатке на эти проекты.
- Codex: нет хуков и маркера агента — его коммиты проходят как коммиты владельца (охрана от утечек при этом работает).
- «Задача выполнена» определяет агент — для S2–S3 это закрытые пункты `tasks.md`, а «готово» ставит только зелёный `/check` владельца.

## Журнал изменений

**2026-11-22, аудит:** харнес полностью приватный; Claude Code основной; `openspec/` в харнесе (изменение = ветка, archive после мержа); черновики в `_drafts/` вне поиска; закон — два файла через `@`; запреты в `settings.json` + таблица в INVARIANTS; доп. линтинг в `harness/lint/` (ESLint — код и импорты, steiger — структура); git-хуки харнеса через `core.hooksPath`; `.ignore` для видимости `harness/`; приоритет knowledge > catalog; проверка `enforcement`; путь knowledge → catalog; поиск: zvec-grep — смысл, CodeGraph — символы, Grep — строки; Aegis остаётся; `harness-init` — только проверенные факты; явные команды; харнес коммитится в `/commit`.

**2026-11-22, второй и третий проходы:** хуки и в репо харнеса; `/commit` коммитит и шаблон, обновляет `status.md`; пуш харнеса на пуш любой ветки; «Оценка эффекта» с метриками из транскрипта и записью в `experiments/`; «Позже» и «Принятые риски»; `.claude/skills` — junction; ревьюеры на sonnet; gitleaks и лимит строк закона.

**2026-11-22, сквозная проверка по сценариям:** «готово» = зелёный `/check`; «полный набор» в одном месте; typecheck — команда проекта (`tsc -b` в админке); `/e2e` отдельно; MCP только в `.mcp.json`; порядок установки: прокидывание до инструментов.

**2026-11-22, внешнее ревью (другая модель) + проверка по докам Claude Code и репо админки:**
- Защита коммитов перенесена в git-хуки: `HARNESS_AGENT=1` из `settings.json → env` + флаг. `git commit` убран из `permissions.ask` — по докам `ask` спрашивает даже при «allow» от хука, обещание «без повторного вопроса» было невыполнимо.
- Фильтр хуков `Bash|PowerShell` — у Claude Code на Windows отдельный инструмент PowerShell, запреты обходились через него.
- Флаги — вне проекта (`~/.harness-state/<хеш нормализованного --show-toplevel>`); ставит `UserPromptExpansion`; `harness/.state/` больше нет.
- `core.worktree = $P` в `$H`: коммит харнеса всегда из основной папки (в worktree `--work-tree=.` коммитил старые копии); после удаления песочницы `$H` не показывает «всё удалено».
- Охрана от утечек в `pre-commit` и `commit-msg` проекта: пути из манифеста, маркеры харнеса, `eslint-disable` правил харнеса (иначе CI проекта падает с «Definition for rule not found» и раскрывает харнес). Единый манифест путей.
- Stop больше ничего не проверяет (агент не видел его вывод); ESLint изменённого файла — в PostToolUse с `additionalContext`.
- Подстановка знания хуком PostToolUse (Read) по `paths` — отдельный шаг сборки.
- `prettier --check` в полном наборе (CI админки проверяет формат); `prettier --write` изменённых — в `/commit`; блок `build`/`format`/`codegen`/`--fix`/`--write`.
- Автопамять Claude Code выключена (`autoMemoryEnabled: false`).
- Код харнеса — только `.mjs`, проходит lint проекта (`eslint .` проекта проверяет `harness/`); `steiger.config.mjs`.
- `merge.ff false`, `pull.ff only`, `pre-merge-commit` убраны: в репо второй автор, последний рубеж — `pre-push` main.
- Флаг `/commit` снимается после последнего коммита (раньше — до коммита шаблона); хуки на шаблоне `$T`; catalog — только обезличенные примеры.
- Оценка эффекта: sha харнеса/шаблона/MCP на старте задачи в `proposal.md`, архивы по ним; `--mcp-config .mcp.json` (одного `--strict-mcp-config` мало); `npm ci` и индексация; A/B вслепую; без вмешательств; исходная формулировка задачи; 2–3 прогона на условие; главные метрики — объективные.
- Мелкие: `cd $P` перед `h checkout`; `pre-push` харнеса без рекурсии; `$CLAUDE_PROJECT_DIR` в командах хуков; таблица «Запрещено механически» генерируется.
- Полный набор — один скрипт `harness/bin/check.mjs`: он же пишет хеш диффа (агенту запись в папку флагов запрещена, иначе хеш некому было бы записать).
- Второе внешнее ревью: правила харнеса — только в своём плагине `harness/*` (в flat config одноимённое правило целиком заменяет настройку проекта); `reference-transaction` против сдвига веток в обход `pre-commit` + `ask` на разрушительные команды; подстановка знания — сброс учёта после сжатия, только основной агент, фильтр по `harness.stack`; `eslint_d` для PostToolUse; маркеры утечек — только в добавленных строках; `/check` сохраняет хеш диффа, `/commit` предупреждает об изменениях после него; скрытые тесты решения как главная метрика, слепая оценка — по выгруженному диффу; команды через `!` наследуют `HARNESS_AGENT`.
- Сквозная проверка после правок: `prettier --write` разрешён при флаге `commit` (иначе `/commit` блокировал сам себя); флаг `commit` — под тремя ключами (worktree, основная папка, шаблон), иначе `/commit` из worktree не коммитит харнес; блок по именам npm-скриптов, а не по слову `build` (`tsc --build`); папки прогонов — из `git archive`, а не worktree (иначе видна история с будущим решением); `harness.template` в конфиге.

**2026-11-23, проба фундамента (временный репо, git 2.56, Claude Code 2.1.318):**
- Флаги: `UserPromptExpansion` и `UserPromptSubmit` срабатывают на `/check` (в `claude -p`), первый даёт имя и аргументы команды; `/check` внутри обычного текста `UserPromptExpansion` не вызывает; skill с `disable-model-invocation` модель сама не вызвала.
- Маркер: `HARNESS_AGENT` из `env` проекта в пробе не дошёл ни до хуков, ни до `pre-commit`; через `--settings` дошёл (Bash и PowerShell). `CLAUDECODE=1` есть в Bash и PowerShell сам по себе → основной маркер — он.
- `reference-transaction`: `merge`, `reset`, `rebase`, `cherry-pick`, `revert` отклоняются; `checkout`, `fetch`, `stash`, `worktree add` проходят. Исправлено: сверка с настоящим значением ветки (при `-f`/`-D`/`update-ref` в stdin нули — первая версия их пропускала и ломала `stash`); отказ не откатывает рабочую папку → блок в PreToolUse до запуска.
- `core.hooksPath` — абсолютный: относительный молча обходился четырьмя способами, включая коммит из worktree без копии обвязки.
- `-c core.hooksPath=…` обходит всё — держит только PreToolUse (риск принят ранее).
- git-хуки: sh-вход + `.mjs`; коммит владельца 0,33 с против 0,7 с с node на каждый вызов и 0,07 с без хуков.
- junction: `git clean -fdx` и `git worktree remove --force` удаляют ссылку, содержимое цело; при exclude `git add -A` в worktree чист. `git add -f` и `add -A` без exclude проходят сквозь junction как через папку → ловит охрана от утечек.
- ESLint 9: одноимённое правило в конфиге харнеса заменило настройку проекта целиком, свой плагин — нет. Решение подтверждено.
- Интерактивная сессия в доверенной папке (режим auto): `UserPromptExpansion` сработал на `/check`; `HARNESS_AGENT` из `env` проекта дошёл до хуков Claude и до `pre-commit` (коммит через Bash), `CLAUDECODE=1` тоже.
- На молчаливый отказ `pre-commit` агент стал разбирать хук и предложил `--no-verify` → отказы git-хуков печатают причину и что делать.
- Без отключённого attribution агент сам добавил `Co-Authored-By` → настройка нужна; `commit-msg` — второй рубеж.
- Режим auto стал режимом по умолчанию. По докам `ask` и `deny` в нём действуют («Explicit ask rules still force a prompt») — схема не меняется; широкие `allow` вроде `Bash(*)`, `PowerShell(*)` и запуск скриптов пакетного менеджера в нём сбрасываются.

**2026-11-23, шаг 1 (шаблон, установщик, поиск; проверено на временной копии админки, сама админка не тронута):**
- `install.mjs` — две команды: `prepare` (копирует, существующее не трогает) и `link`. Между ними владелец смотрит и коммитит `$H`. `link` отказывает, если проект отслеживает файлы обвязки, есть чужой `core.hooksPath`, в коммите харнеса есть пути вне манифеста или в проекте лежат другие версии файлов (правки не теряются).
- `.gitignore` проекта сильнее белого списка `$H` → `harness/bin/stage.mjs` + проверка путей в `pre-commit` харнеса.
- `.ignore` проверен: Grep видит `harness/knowledge/`, `_drafts/` — нет; `openspec/` и `.agents/` — тоже нет.
- CodeGraph 1.6.2: индекс админки ~20 с, 75 МБ, git проекта его не видит; новый файл в ответе через ~2 с; один инструмент `codegraph_explore`, ответ на простой вопрос ~23 тыс. символов, инструкции сервера ~6,7 тыс. — учесть в «Оценке эффекта».
- Версии — не свежее двух недель. `--no-telemetry` в 1.6.2 нет → `CODEGRAPH_TELEMETRY=0` в `.mcp.json`.
- zvec-grep не заработал: нужен postinstall, а на машине `ignore-scripts=true`. Решение за владельцем.
- catalog: 53 записи, все `status: draft`, до проверки владельцем не подставляются. Документы MCP (17 файлов) переносятся на шаге 3 вместе с доработкой MCP, чтобы не было двух копий. Правила `old-admin/.claude` (на них ссылается антипаттерны v2) на машине не найдены.
- Флаги по протоколу расширения IDE (`stream-json`, без самого окна): `UserPromptExpansion` на `/check` сработал.
- `CLAUDECODE` у владельца: в переменных Windows нет, в настройках Cursor нет, расширение Claude кладёт в терминалы только `CLAUDE_CODE_SSE_PORT`, Cursor запущен из проводника → в терминалах Cursor маркера быть не должно (вывод по косвенным данным). IDE владельца — Cursor, не VSCode.

**2026-11-23, шаг 2 (охранник; проверено на временных репо и копии админки):**
- zvec-grep 0.3.0 работает (владелец разрешил установочный скрипт только ему). Модель скачивается один раз; при переиндексации и поиске сетевых соединений не замечено (опрос раз в ~0,1 с — короткое соединение можно пропустить). Видит `harness/` и `openspec/`, `_drafts/` — нет (учитывает `.ignore`, не учитывает `info/exclude`). Обновляется при запросе с `--refresh wait`; MCP-сервер по умолчанию обновляет фоном. Инструмент — `zvec_grep_search`, параметр `root` обязателен.
- Плагин ESLint: 8 правил, все warn. Каждое срабатывает на образце; находки проекта не потеряны (12 из 12). В админке: 231 предупреждение — `no-generated-enum-value` 177, `no-converters-reexport` 24, `no-raw-button` 22, `no-double-cast` 7, `one-inject-endpoints-per-file` 1.
- steiger: 304 предупреждения (`insignificant-slice` 183, `segments-by-purpose` 119); с полным набором правил шёл 2 мин, с выбранными — 11 с.
- git-хуки: матрица сценариев пройдена (агент, владелец, флаг и его срок, утечки, кириллица, частичный коммит, worktree, харнес, шаблон, пуш с сохранением харнеса).
- Добавлено: `harness/check.json` (команды полного набора — машине нужны не из текста `AGENTS.md`), `scripts/lists.mjs`, `template/tools`, `info/attributes` харнеса (`eol=lf` для хуков: с CRLF sh их не запускает). Список id правил Aegis заменён словом `aegis` — короткие id давали бы ложные срабатывания.
- gitleaks 8.30.1 обязателен для коммита харнеса и шаблона; `okf` пока нет (шаг 6) — хук предупреждает и пропускает. Aegis в «Порядке сборки» не назван: `check.mjs` запустит его, когда появятся правила.
- Полный набор на копии админки: ловит ошибку типов, линтера, формата и теста (проверено нарочно внесёнными). Время сильно зависит от загрузки машины (свободно 2–4 ГБ из 15,6): typecheck 154–260 с без инкремента и 0–7 с с `--incremental` без изменений или с одним новым файлом (87 с в нагруженном прогоне); eslint 31–189 с; steiger 11–79 с; тесты 125–244 с на 4 процессах. На число процессов по умолчанию не хватает памяти → `--maxWorkers=4` в `check.json`.
- Тесты админки на этой машине нестабильны: за три законченных полных прогона (один — через junction) падали разные тесты (4, 2 и 1 из 977), часть — по лимиту 5 с; отдельно они проходят не всегда. Код не изменён, правила харнеса на тесты не влияют. Решение по лимиту — за владельцем.
- `check.json` и код харнеса с обратными слешами писать не через heredoc Bash: слеши теряются.

**2026-11-23, шаг 5 и установка в админку:**
- `link` ставит из индекса `$H`, без коммита: владелец сначала ревьюит. `update` перезаписывает только общие файлы (`githooks`, `hooks`, `bin`, skills, ревьюеры, `settings.json`) и таблицу «Запрещено механически», прежние версии кладёт в `~/.harness-state/backup`; проектные файлы не трогает, показывает отличия.
- Хуки Claude Code, команды `/check`, `/e2e`, `/review`, `/commit` и ревьюеры работают в живой сессии (проверено на тестовом репо). Разбор команд — таблица из 98 случаев.
- Запреты и запросы PowerShell — только в хуке (шаблоны `PowerShell(...)` в правилах ломали запуск).
- Логи падений `check.mjs` — во временной папке: папка флагов закрыта для агента.
- В образ Docker обвязка не попадает: `COPY . /app` — в промежуточную стадию, в итоговый образ идёт только `dist`.
- Тесты: у админки `isolate: false` — вероятная причина падений в общем прогоне (не доказано). Пачки: 4 — 286 с, 8 — 308 с против 162 с без них, падений в этих прогонах не было ни разу → пачки выключены (`batches: 1`), остался перезапуск упавших.
- Проверять защиту настоящим `git commit`/`git branch -f` в рабочем проекте нельзя: если хук не сработает, проба сама нарушит запрет. Для проверки — `git hook run pre-commit`.
- Полный набор (`--full`) на копии админки впервые зелёный: 322 с (typecheck 14, eslint 115, steiger 45, тесты 148); один нестабильный файл — `publish-bot-post.test.tsx`, прошёл при отдельном перезапуске.
- `update` проверен на настоящей админке: обновил один общий файл, git проекта чистый.
- zvec-grep в админке (диск D) не завершает индекс: `move segment directory failed`, три попытки из трёх; на копии в Temp работал. Вероятно, папку держит Cursor — не доказано.

**2026-11-23, шаги 3–4 (знание; проверено на копии админки и живыми сессиями, доставлено в админку через `update`):**
- Каталог разобран владельцем: 37 `verified` (34 подходят админке), 16 `draft`: 8 спорных, 4 для Next, 4 для backend. У form-keys, auth-readiness, pure-get-snapshot Vite убран из `scope`: в админке ключи форм в camelCase, гостей нет, `useSyncExternalStore` не используется. Ошибка списка — `ErrorState` с повтором, 16 мест с тостом в админке — долг.
- Подстановка на Read: до 3 записей и 4000 символов за чтение, каждая запись основному агенту один раз за сессию, после сжатия и `clear` заново; субагенту подставляется, но не засчитывается (`agent_id`). Хук ~0,13 с. Прочитав типичный виджет до конца, агент получает ~4,7 тыс. символов.
- `scope` может быть списком; проектная запись заменяет каталожную с тем же именем файла.
- Правило `no-generated-enum-value` не проверяет `mock/` и `handlers/`: 177 → 3 предупреждения, всего от харнеса 57.

**2026-11-23, формат коммитов (решение владельца):**
- Типы Conventional Commits без scope; тело — блоками по смыслу, у каждого буллета свой файл (отклонены: область в начале буллета, блоки по слоям FSD, пути в заголовке блока — непонятно, что к чему относится), обязательно в коммите проекта от агента; язык — английский, как в истории админки. Проверяет `commit-msg`.
- Поле `model` у команды действует один ответ (проверено), а `/commit` бывает в несколько → сообщение пишет субагент `commit-writer` с `model: sonnet`; вне `/commit` он заблокирован.
- Сообщение передаётся через `git commit -F <файл>`: текст буллетов в команде ложно срабатывал бы на правила команд.
- Формат коммита убран из `INVARIANTS.md`: там остаётся кто коммитит и кто пушит, как писать — `commit-writer.md`, что отклоняется — `commit-msg`. Типы записаны дважды (хук и субагент), совпадение сверяет `pre-commit` шаблона.

**2026-11-23, эталон для ревьюера архитектуры:**
- Дыра: ревьюер ссылался на пустую `harness/knowledge/`, каталог не получал, `get_rules` ему был недоступен, а субагентам подстановка каждый раз давала одни и те же 3 записи. Исправлено: `get_rules` в `tools`, учёт выданного по `agent_id`, порядок источников (инварианты → записи → эталон `Pattern`), соседний код эталоном не считается, раздел «Нет эталона».
- Проверено на копии с реальными изменениями: ревьюер вызвал `get_rules`, сослался на записи, вынес 3 места в «Нет эталона». Один раз всё же сослался на соседние виджеты как на эталон.
- 8 эталонов админки подтверждены владельцем (`harness/knowledge/patterns/`). Брались из ранней истории (projects, orders, user-groups): свежие кандидаты, выбранные по формальным признакам, владелец отверг. Образцы из документов v2 взяты не все: `channel-tag` содержит коды бэкенда, переписанные руками, `entities/content` и `entities/channel` экспортируют конвертеры, `ban-channel` и `delete-user-group` не показывают текст ошибки бэкенда.
- Enum бэкенда: новый код — из generated, старое не трогаем (решение владельца). В админке generated-значения берут 11 файлов из 83 с `*_BACKEND`; пример долга — `channel-status` (числа руками при `ChannelStatus` в generated).
- Не решено владельцем: ошибка загрузки — тост или `DataState`; где разрешён `ErrorState`. Записано как открытый вопрос (`decisions/load-error-open.md`), каталожная list-error-state возвращена в `draft`.
- Сброс страницы: в обработчике фильтра или подпиской — оба способа.

**2026-11-23, правила структуры (решение владельца; `stacks/frontend-vite-fsd/structure.rules.mjs`):**
- `no-void-in-props`, `no-pass-through` (кроме `pages`), `file-size`, `jsx-complexity` — ошибка; `jsx-complexity-hint` — предупреждение. `shared` исключён из размера и JSX. Пороги — по замеру 3317 файлов админки; эталоны владельца не набирают ни одного признака.
- Одних строк мало: нужен второй признак по виду файла; перегруженный JSX — 3 признака из 5. Условие считается, если ветка рисует JSX и оно не внутри объекта или массива (конфиг) — 309 из 567 условий админки; 4 компонента вместо 5.
- Старые нарушения — встроенный в ESLint список (`harness/lint/suppressions.json`, ESLint ≥ 9.24): рост или новый файл — ошибка, починенное — нет. Замечание даётся за каждый шаг сверх порога, иначе рост внутри плохого файла не виден. Правит список только владелец (хук). Без файла списка ESLint с этим флагом падает с кодом 2 → флаг добавляется, только если файл есть.
- Смысл выноса линтер не проверяет: запись decompose-by-meaning и пункт ревьюера архитектуры.
- Проверено: 57 образцов, 12 команд, прогон по копии админки совпал с замером (16 / 11 / 4 / 14 / 0), храповик — 7 сценариев.
- `pre-commit` обвязки ищет правило из `enforcement` во всех файлах `harness/lint/`, а не только в `eslint.harness.js`.

**2026-11-23, OpenSpec и вход в задачу:**
- Был пробел: закон ссылался на OpenSpec, а он не стоял (шаг 6). Поставлен 1.16.1 (версии 2.x моложе двух недель и тянут skills с GitHub). Skills и `config.yaml` — в `core/`, `openspec init` в проектах не нужен; на `AGENTS.md`/`CLAUDE.md` он не пишет (проверено).
- Skill `task` — вход: размер S0–S3, `get_rules`, эталон, вопросы таблицей, план. Наши правила — в `openspec/config.yaml` (`context`, `rules`, `operations`). `task-start.mjs` пишет состояние на старте; sha MCP больше не нужен — MCP внутри харнеса.
- Проверено на копии живой задачей «фильтр промокодов по статусу»: S2, ветка, proposal + specs + design + tasks, `validate --strict` прошёл, код не тронут. План нашёл, что API не умеет фильтр по статусу, и вынес это вопросом; эталон — `projects-list`. `get_rules` агент сам не вызвал: правила пришли подстановкой.
- `.ignore`: `!openspec/` (Grep видит планы). Слово `openspec` — маркер утечки.
- zvec-grep в админке: догадка про Cursor не подтвердилась — 3600 сгенерированных файлов индексируются и в папке рабочего пространства, и вне её; в админке ошибка стабильна (5 из 5). Junction вместо `.zvec-grep` не принимает. Причина неизвестна.
