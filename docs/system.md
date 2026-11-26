# Система harness — решения (из чата claude.ai, 2026-11-22; аудит, сквозная проверка и внешнее ревью 2026-11-22)

Это итог ресерча и обсуждения. Не пересматривать без причины; спорное — в «Открытые вопросы». Что менялось — в [истории](history/README.md). Как ставить — [SETUP.md](../SETUP.md).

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
| Тимлид | знание под задачу | MCP `knowledge` (`get_rules`) при планировании: правила и эталоны вписываются в `tasks.md` (см. «Правила под задачу»); zvec-grep по знанию — по запросу |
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

Одно определение на всю систему — **один скрипт `harness/bin/check.mjs`**, его вызывают `/check`, git-хуки main и оценка эффекта. При успехе скрипт сам пишет хеш текущего диффа в папку флагов (агенту туда писать запрещено, скрипту — можно). Два режима:

- **быстрый** (по умолчанию: `/check`, агент перед «задача выполнена», `finish.mjs`) — prettier → typecheck → ESLint изменённых → steiger; тесты не гоняет, печатает квитанцию `test.mjs`;
- **полный** (`--full`: агент в конце плана S2–S3, `/check full`, пуш в main) — ESLint всего проекта и все тесты; на том же содержимом файлов зелёный не повторяется (ключ — содержимое, не дифф от HEAD). Агенту открыт, когда в `tasks.md` закрыты все группы, кроме последней; не больше двух прогонов за час и не дважды на одном коде.

Состав:

1. typecheck — команда **проекта**, которую записал `harness-init` (в vite-admin — `tsc -b`: корневой `tsconfig.json` пустой, код подключён через references; `tsc --noEmit` на корне ничего не проверит);
2. `eslint -c harness/lint/eslint.harness.js` — конфиг харнеса импортирует конфиг проекта и добавляет **только правила своего встроенного плагина `harness/*`**, поэтому это проект + харнес одним прогоном, и правила проекта не меняются;
3. `prettier --check` по изменённым файлам (CI проекта проверяет формат — `format:check` в `ci.yml` vite-admin);
4. `steiger src` (фронт) или dependency-cruiser (бэк);
5. `aegis check` по изменённым файлам;
6. unit-тесты — только с `--full`, все. Упавшие файлы (до 10) перезапускаются по одному с лимитом 15 с: прошёл — зелёный с пометкой «нестабильный (N-й раз)», упал — красный.

**Не входит:** e2e (Playwright — медленно, нужен сервер на фиксированном порту; отдельная команда `/e2e`), `build`, `format`, `codegen` — они пишут файлы (в vite-admin `build` запускает prettier `--write`, `codegen` ходит в сеть и пишет `src/shared/api`). Проверки — только командами, которые ничего не меняют: без `--fix`, без `--write`. Форматирует агент поимённо свои файлы до тестов и `/commit` до проверки; `npm run format` по всему проекту запрещён. Codegen агент запускает сам один раз в начале задачи и показывает diff.

### Тесты задачи — `harness/bin/test.mjs`

- Без аргументов — изменённые файлы без свежего прогона; с файлом — только он. Гоняет изменённые тесты и тесты рядом с изменённым кодом, в его слайсе. Не `vitest related`: одна сущность тянет 56 файлов и 129 с, а тесты её слайса — 44 с (замер 2026-11-24). Дальние поломки — полный набор в конце плана и CI.
- Общие файлы (`sharedPattern` в `check.json`: моки, маршруты, переводы) не гоняет — CI.
- Предел `limitSeconds` (3 мин) на прогон, снимает всё дерево процессов. Процессов — по числу файлов: каждый заново грузит setup (~43 с).
- Квитанция в папке флагов: время, прошло и упало, хеш каждого файла. Защищает от случайности, не от подделки.
- Защита от цикла (только агент): тот же набор на том же коде — зелёный не повторяется, красный повторяется один раз, предел времени и ошибка окружения (ни один тест не собран) — без повтора. Счётчик снимает Stop.
- Отключённые тесты (`.skip`, `.only`, `.todo`) среди добавленных строк печатает всегда.
- Путь ставит сам: из Git Bash `/d/…` буква диска маленькая и vitest не стартует. Прямой `vitest` не заблокирован.

## Инструменты и их место

| Инструмент | Роль |
|---|---|
| OKF (okf-agent-memory) | формат и хранилище знаний (`harness/knowledge/`, `catalog/`). CLI `okf create/update`, `okf validate --stale --strict` на коммите харнеса. Его MCP не включать |
| zvec-grep | поиск по смыслу в коде и в `harness/knowledge/`. Заменяет `okf_search` (не grep). MCP — только в `.mcp.json` харнеса, не глобально. Индексация — при установке; переиндексация `knowledge/` — после разбора черновиков |
| CodeGraph | точный поиск символов и связей; `codegraph_explore` (единственный инструмент MCP, показывает и «что сломается») перед изменениями S1–S3. Индекс обновляет сам, пока MCP запущен. Телеметрия выключена. MCP — только в `.mcp.json` харнеса; глобальный блок инструкций установщика в `~/.claude/CLAUDE.md` убрать (маршрутизация — в AGENTS.md). Индексация — при установке |
| OpenSpec | процесс задач S2–S3 (proposal → tasks → apply → archive). S0–S1 — без него. Живёт в харнесе. После `openspec init` проверить diff AGENTS.md/CLAUDE.md и вычистить чужие блоки |
| ESLint | код и импорты: `harness/lint/eslint.harness.js` = конфиг проекта + правила из антипаттернов. Правила харнеса — **только в своём плагине `harness/*`**, объявленном объектом прямо в `eslint.harness.js` (ставить ничего не нужно; внутри можно использовать AST-селекторы, как в `no-restricted-syntax`). Правила проекта (`no-restricted-syntax`, `no-restricted-imports` и др.) харнес **никогда не переопределяет**: в flat config более поздний блок целиком заменяет настройку правила с тем же именем — запреты проекта для отдельных папок молча выключились бы, `/check` был бы зелёным, а CI красным. Для скорости в PostToolUse — тёплый процесс `eslint_d` (инструмент харнеса, глобально; не зависимость проекта) |
| steiger | только структура FSD (`insignificant-slice` (warn насовсем), `excessive-slicing`, `public-api`, `segments-by-purpose`, `typo-in-layer-name` (в Next-стеке выключено: слой `page`), `ambiguous-slice-names`). Импортные правила `fsd/forbidden-imports`, `fsd/no-public-api-sidestep` выключены — ими владеет ESLint boundaries. Оба фронт-стека. Новые правила — сначала warn, после чистки error. steiger и плагин лежат в `template/tools` (не в проекте и не через `npx`: плагин из конфига иначе не находится); конфиг — `harness/lint/steiger.config.mjs`, запуск из `harness/lint` — флага конфига у steiger нет |
| Aegis-Guardrails | только `forbid_ast`. Без `aegis_scan`, без персон. `aegis init` не запускать вслепую — пишет свои блоки в AGENTS.md/CLAUDE.md |
| MCP `knowledge` (`harness/bin/mcp-knowledge.mjs`) | правила под файлы по запросу: `get_rules(files)`, в том числе для ещё не созданных. Без зависимостей и сети; подбор общий с подстановкой. `react-rules-mcp` каталог **не** читает: его репо на GitHub и рассчитано на веб-деплой, приватное знание рядом держать нельзя. Его 17 документов остались у него, к харнесу не подключён |
| gitleaks | секреты в файлах харнеса и шаблона при их коммите. Токены MCP — только через переменные окружения, не в `.mcp.json` |

Все MCP-серверы харнеса (react-rules-mcp, zvec-grep, CodeGraph) объявлены **только** в `.mcp.json` харнеса. Глобальные регистрации не нужны: харнес самодостаточен, а ветка «без обвязки» в оценке эффекта не получает инструменты обвязки через глобальный конфиг.

Не берём: fuwasegu/aegis (второе хранилище знаний в SQLite, конфликт `.aegis/`), Superpowers, память CodeGraph, MCP okf, персоны Aegis, **автопамять Claude Code** (`autoMemoryEnabled: false` в `.claude/settings.json` харнеса: это второе хранилище знаний в обход draft → verified, вне `$H`).

**Код харнеса** (хуки, скрипты, конфиги в `harness/`) — только `.mjs`/`.json`/`.md` (исключение — sh-входы git-хуков без расширения, 2–3 строки, логика в `.mjs`), имена в kebab-case, без `.ts`/`.tsx`/`*.test.*` в `harness/` и `openspec/`. Причина: `eslint .` проекта не знает про exclude и проверяет `harness/` тоже; `.ts` вне tsconfig даст parse error (`parserOptions.project`), а нарушения стиля проекта — красный локальный lint. Код харнеса должен проходить lint проекта — это проверяется на коммите харнеса.

## Процесс задачи

| Размер | Пример | Процесс |
|---|---|---|
| S0 | текст, стиль | правка → конец |
| S1 | баг в модуле | причина → тест red → фикс green → конец |
| S2 | фича | OpenSpec → `/clear` → реализация по `tasks.md` → конец |
| S3 | оплата, логика прав, архитектура, миграции | полный OpenSpec + согласование владельца до кода → как S2 |

**Конец: S0, S1 — формат → `test.mjs` → `check.mjs`; S2–S3 — формат → `check.mjs --full`; затем «задача выполнена».** Слово «готово» агент не пишет: готово — когда принял владелец. Для S2–S3 «выполнена» = закрыты все пункты `tasks.md`.

OpenSpec: имя изменения = имя ветки проекта (`feature/promo-codes` → `openspec/changes/promo-codes/`). В `proposal.md` **при старте задачи** записываются:
- `base: <sha проекта>` — коммит, от которого начата работа;
- `harness: <sha $H>`, `template: <sha $T>`, `mcp: <sha react-rules-mcp>` — состояние обвязки на старте.

Нужно для оценки эффекта. `archive` — только после мержа ветки в main проекта; архив не удалять — это задачи для повторных прогонов.

Цикл: план (правила `get_rules`, эталоны, CodeGraph impact, ответы владельца — всё в `proposal.md` и `tasks.md`, 5–7 групп) → `/clear` → реализация по группам (тест до кода без запуска, red — только для бага; после группы `test.mjs`) → формат, полный набор → по желанию владельца `/review` → находки в `_drafts/`, агент показывает их сразу → `/commit` → мерж, архив, `reindex.mjs`.

После `/clear` старт сессии печатает изменение, сколько задач закрыто и команду продолжения. Контекст больше 150 тыс. на старте `openspec-apply-change` — предупреждение владельцу, без остановки.

### `--force` и работа без нейронки

- `/task --force` — без OpenSpec, вопросов и остановок; `/commit --force` — без черновиков, статуса и ожидания «да». Слово владельца: `Skill(task)` с `--force` без флага от набранной команды отклоняется.
- Не снимает: следы обвязки, секреты, соавторство, запрет пуша.
- `harness/bin/finish.mjs "<сообщение>" <файлы> | --yes` — из терминала владельца: формат, быстрая проверка, коммит только этих файлов. Агенту отказ. `--force` — коммит при красной проверке.
- `git merge` агента — подтверждение владельца (`ask`): хук ставит флаг `merge` до конца ответа, `reference-transaction` пропускает только операцию git с именем merge. На main это не запускает полный набор.

### Явные команды

Действия «по требованию» запускаются только явной командой владельца — skill с `disable-model-invocation: true` (агент сам вызвать не может). Слова в чате («сделай ревью», «проверь») командой не считаются — агент отвечает, какую команду запустить.

| Команда | Что делает |
|---|---|
| `/check` | быстрая проверка `harness/bin/check.mjs`, тесты — по квитанции; `/check full` и пуш в main — ESLint всего проекта и все тесты (`--full`). При успехе скрипт сохраняет хеш текущего диффа в папку флагов |
| `/e2e` | e2e-тесты (Playwright) |
| `/review` | два ревьюера-субагента (поведение + архитектура) по текущим изменениям. Ревьюеры только возвращают находки (Edit/Write у них нет); в `_drafts/` их записывает основной агент |
| `/commit` | разбор `_drafts/` (подтвердить / поправить / удалить; проект или стек; для стека — подтвердить, что пример обезличен) → обновить `harness/status.md` (задача, следующий шаг, блокеры; ≤ 20 строк) → `prettier --write` изменённых файлов → проверка не зелёная — быстрый `check.mjs`; красный или тесты не прогнаны — предупредить и спросить → коммит проекта → `harness/bin/stage.mjs` и коммит харнеса → коммит шаблона, если изменился `template/catalog/`. Может идти несколько ответов (вопросы по черновикам) |

Коммит харнеса в skills — `git --git-dir="$(git config harness.dir)/.git" commit` (рабочая папка берётся из `core.worktree` репо харнеса = основная папка проекта). Не `--work-tree=.` и не PowerShell-функция `h`: в worktree `.` — это сам worktree со старыми копиями файлов, а `h` в shell агента может не быть.

### Когда проверки и тесты

| Когда | Что | Кто |
|---|---|---|
| конец группы задач | `test.mjs` (тесты рядом с изменённым) | агент |
| конец S0, S1, `--force` | формат своих файлов → `test.mjs` → `check.mjs` | агент |
| закрыты все группы плана S2–S3 | формат → полный набор в фоне; красный — починить и ещё один раз | агент |
| S1, red → green | один тест на баг (`test.mjs <файл>`) | агент |
| по требованию | быстрая / полная проверка, e2e | владелец: `/check`, `/check full`, `/e2e` |
| коммит в main | быстрая проверка | git-хуки |
| пуш в main | полный набор (повтор на том же коде пропускается) | git-хуки |
| PR | полный набор проекта | CI на GitHub — последний рубеж: мерж через GitHub локальный хук не видит |

Весь набор тестов в процессе работы не гонять. Два прогона одновременно не запускать: 45 с превращаются в 265.

### Черновики знаний

- Агент пишет находки (ревью, правки владельца, грабли, `harness-init`) только в `harness/knowledge/_drafts/`, `status: draft`.
- `_drafts/` исключена из поиска и `get_rules` — агент видит только verified. Находку агент показывает сразу; «да» владельца — переносит, не дожидаясь `/commit`.
- Разбор — в `/commit`: список (заголовок + суть одной строкой), по каждому: подтвердить / поправить / удалить; и «только этот проект или общее для стека?». Общее → `template/catalog/` (`scope: stack:<имя>` или `core`), **только с обезличенным примером** — без имён, доменов и бизнес-терминов заказчика: catalog подставляется в другие проекты. Проектное → `harness/knowledge/`.
- Подтвердить = переместить файл в нужную папку (`antipatterns/`, `gotchas/`…) + `status: verified` + переиндексация zvec-grep. Отклонить = удалить.
- Страховка: pre-commit проекта печатает «в _drafts N черновиков» (не блокирует).

### Правила под задачу

Хук на Read убран 2026-11-24 (решение владельца): в режиме auto агент читает через Bash, и хук не срабатывал ни разу. Вместо него на этапе плана `get_rules` по файлам группы, правила и эталоны — строками в `tasks.md`: они переживают `/clear`.

- только verified; `_drafts/` — никогда;
- из catalog — только `scope: core` и `scope: stack:<свой стек>` (`git config harness.stack`);
- проектная запись главнее записи стека.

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
| **SessionStart** | подставляет `harness/status.md` (закон грузится через `@`, не дублировать), изменения OpenSpec с числом закрытых задач и командой продолжения, возраст индекса zvec-grep |
| **UserPromptExpansion** (имя команды сверяет сам хук) | владелец набрал команду → флаг с временем; `--force` у `task` и `commit` → флаг `force`. Проба: срабатывает, даёт `command_name` и `command_args`; команда внутри обычного текста его не вызывает. Запасной — `UserPromptSubmit` (получает `/check` как набрано) |
| **PreToolUse (Bash\|PowerShell)** | блок: `--no-verify`, `core.hooksPath`, `harness.*` в git config, подмена `CLAUDECODE`/`HARNESS_AGENT`, `.harness-state`; `git rebase\|cherry-pick\|revert\|pull\|am` без флага `commit` (`git merge` — вопрос владельцу); скрипты, которые переписывают весь проект (`npm run build\|format`), `--fix`, `--write` — кроме `prettier --write` поимённо по изменённым файлам (без масок и папок); полный прогон тестов (`npm test`, `vitest run` без файлов) и `harness/bin/check.mjs --full` без флага `check` и до закрытия плана; `playwright test` без флага `e2e`. Ловить имена скриптов, а не слово `build` — иначе попадёт `tsc --build` |
| **PreToolUse (Agent)** | субагенты `reviewer-*` без флага `review` → блок |
| **PreToolUse (Edit\|Write)** | запись в `.harness-state` → блок |
| **PreToolUse (Skill)** | `--force` без флага → блок; на `openspec-apply-change` при контексте больше 150 тыс. — предупреждение |
| **Stop** | ничего не проверяет. Снимает флаги `check`, `e2e`, `review`, `force`, `merge` и счётчики повторов в конце ответа. Флаг `commit` снимает, когда в этом ответе прошёл последний коммит `/commit` (коммит харнеса и нет незакоммиченного в `template/catalog/`); иначе флаг `commit` живёт 30 минут |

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
- Проверки и тесты — только по таблице «Когда проверки и тесты». Не `build`, не `npm run format`, без `--fix`; `--write` — только prettier по своим файлам.
- Ревью, полная проверка, e2e, коммит — только по явной команде (`/review`, `/check`, `/e2e`, `/commit`), не по словам в чате.
- «Готово» не писать: формат → проверка (S2–S3 — полная) → «задача выполнена».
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
├── docs/
│   ├── system.md          # этот файл: как устроено сейчас
│   └── history/           # что менялось, проблемы, метрики; вход — README.md
├── scripts/
│   ├── manifest.json      # ЕДИНЫЙ список корневых путей харнеса: из него генерируются exclude проекта, белый список $H, проверка утечек
│   ├── install.mjs        # prepare (шаг 2), link (шаг 3 SETUP), update (общие файлы → прокинутый проект): копирование core + stack, exclude и белый список из манифеста, конфиг git, junction .claude/skills, таблица «Запрещено механически»
│   ├── orca-setup.mjs     # Setup Script для worktree в Orca
│   ├── experiment.mjs     # подготовка прогона: папки A/B, архивы харнеса/шаблона/MCP по sha, npm ci, индексация, раскладка вслепую
│   └── metrics.mjs        # метрики сессий по docs/history/runs/*.json → metrics.csv
├── tests/                 # таблицы тестов правил обвязки
├── experiments/           # слепые прогоны «с обвязкой / без» (ещё не было)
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
│   ├── frontend-next-fsd/{AGENTS.stack.md,INVARIANTS.stack.md,eslint.rules.mjs,steiger.config.mjs}   # next-app; разница к vite: eslint.config.mjs, маршруты Next в src/app — не обёртки, typecheck tsc --noEmit
│   ├── frontend-vite-fsd/{AGENTS.stack.md,INVARIANTS.stack.md,eslint.rules.mjs,steiger.config.mjs}   # vite-admin, vite-platform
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
| коммит проекта **в main** | `pre-commit` | + быстрая проверка |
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

**Заморозка (с 2026-11-23):** этот файл меняется только по фактам с установки; каждый факт — в [историю](history/README.md).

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
- После — замеры `scripts/metrics.mjs`: описание прогона — json, расшифровки ищет в `transcripts/` рядом с шаблоном и в `~/.claude/projects`.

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
- «Задача выполнена» определяет агент — для S2–S3 это закрытые пункты `tasks.md`, а «готово» ставит владелец.

## История

Что, когда и почему менялось, проблемы и метрики — [history/README.md](history/README.md). Здесь — только как система устроена сейчас: правка этого файла сопровождается записью в истории.
