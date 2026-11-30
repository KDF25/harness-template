# Установка системы в проект

Порядок настройки harness для одного проекта. Решения и «почему» — [docs/system.md](docs/system.md).

Харнес полностью приватный: всё, что ставится по этому файлу, живёт в личном репо обвязки и не видно в репо проекта. Основной агент — Claude Code; Codex получает только `AGENTS.md` и skills.

**Порядок важен:** сначала файлы харнеса попадают в проект и прячутся от его git (шаг 3), потом закон и инструменты (шаги 4–5). Инструменты работают в папке проекта — до шага 3 им там нечего найти, а созданное ими (`openspec/`) было бы видно git проекта.

Обозначения в командах:

```powershell
$T = "D:\projects\harness\template"                  # этот репозиторий
$P = "D:\projects\main\<группа>\<проект>"            # проект (репо команды)
$H = "D:\projects\harness\<группа>\<проект>"         # репо обвязки проекта (личный)
```

---

## 0. Что нужно на машине

| Что | Зачем | Проверка |
|---|---|---|
| git (Git for Windows) ≥ 2.28 | все репозитории, хуки (sh из Git for Windows), хук `reference-transaction` | `git --version` |
| eslint_d | тёплый ESLint для проверки каждой правки (глобально, не в проект) | `eslint_d --version` |
| Node.js 24 | скрипты и хуки (.mjs), OpenSpec, CodeGraph, zvec-grep (нужен ≥22), MCP, steiger через npx | `node -v` |
| Python 3.9+ и pipx | Aegis-Guardrails | `pipx --version` |
| бинарник `okf` | проверка базы знаний | `okf --help` |
| gitleaks | секреты при коммите харнеса и шаблона | `gitleaks version` |
| Claude Code (основной), Codex (по желанию) | агенты | `claude --version`, `codex --version` |

Шаблон `$T` тоже под хуками (один раз): `git -C $T config core.hooksPath $T/core/harness/githooks; git -C $T config harness.role template`.

Версии инструментов фиксируются в таблице «Версии» внизу. Обновлять по одному и прогонять «Чек-лист: всё живо».

---

## 1. Репо обвязки проекта

```powershell
mkdir $H; git -C $H init -b main
git -C $H remote add origin git@github.com:<ты>/<проект>-harness.git   # приватный репо
```

Структура `$H` повторяет корень проекта — файлы лягут в проект один в один:

```
$H/
├── AGENTS.md                 # закон: как работать (первая строка — напоминание прочитать INVARIANTS)
├── CLAUDE.md                 # @AGENTS.md + @harness/INVARIANTS.md
├── .ignore                   # видимость harness/ для ripgrep/zvec-grep
├── .mcp.json                 # все MCP харнеса: knowledge, zvec-grep, CodeGraph (токены — через env)
├── .claude/{settings.json,agents/}   # .claude/skills — junction на .agents/skills, в репо не хранится
├── .agents/skills/           # единственный источник skills
├── .aegis/{config.json,rules/}
├── openspec/                 # создаёт openspec init (шаг 5.6)
└── harness/                  # код — только .mjs/.json/.md, kebab-case
    ├── README.md             # что за репо, как прокинуть
    ├── INVARIANTS.md         # что нельзя нарушать + таблица «Запрещено механически» (генерируется)
    ├── status.md
    ├── knowledge/{_drafts,decisions,patterns,antipatterns,gotchas}/
    ├── lint/                 # eslint.harness.js, steiger.config.mjs
    ├── check.json            # команды проверок, предел времени тестов, общие файлы (из стека, уточняет harness-init)
    ├── bin/                  # check.mjs — проверки; test.mjs — тесты задачи; finish.mjs — коммит без нейронки; reindex.mjs — индекс; stage.mjs — git add по манифесту
    ├── hooks/                # хуки Claude Code
    └── githooks/             # pre-commit, pre-push, commit-msg
```

---

## 2. Скопировать core и стек в `$H`

```powershell
node $T\scripts\install.mjs prepare --project $P --harness $H --stack frontend-vite-fsd   # сначала можно с --dry-run
```

Копирует core и дописывает части стека; существующие в `$H` файлы не трогает.

Стек выбрать один:

| Стек | Проект-образец | Что даёт |
|---|---|---|
| `stacks/frontend-next-fsd` | next-app | Next.js App Router, next-intl, boundaries + steiger |
| `stacks/frontend-vite-fsd` | vite-admin, vite-platform | Vite, react-router, react-i18next, boundaries + steiger |
| `stacks/backend-node` | analytics-service | слои http → application → ports, dependency-cruiser |

Из стека:
- `AGENTS.stack.md` → дописать в `$H\AGENTS.md`;
- `INVARIANTS.stack.md` → дописать в `$H\harness\INVARIANTS.md`;
- `eslint.rules.mjs` → основа `$H\harness\lint\eslint.harness.js`;
- `steiger.config.mjs` → `$H\harness\lint\steiger.config.mjs`;
- `.dependency-cruiser.json` (бэк) → `$H\harness\lint\`.

Конфиги линтеров проекта (`eslint.config.js` и т. п.) **не трогать**: доп. правила живут только в `harness/lint/`.

Закоммитить в `$H`:

```powershell
git -C $H add -A; git -C $H commit -m "feat: harness init"   # посмотреть до коммита; здесь add -A безопасен — кода проекта рядом нет
```

---

## 3. Прокинуть обвязку в проект

```powershell
node $T\scripts\install.mjs link --project $P --harness $H --stack frontend-vite-fsd
```

Делает 3.1–3.4 целиком и проверяет, что git проекта обвязку не видит; ниже — что именно. Повторный запуск безопасен: он же восстанавливает файлы. После прокидывания файлы в харнес добавлять только через `node harness/bin/stage.mjs` (обычный `h add -A` протащит файлы проекта, на которые в его `.gitignore` стоит `!`).

Шаги 3.1–3.2 — **до** появления файлов в `$P`, иначе git проекта успеет их увидеть. Оба списка генерируются `install.mjs` из `scripts/manifest.json` — руками не править.

**3.1. Спрятать от git проекта** — `$P\.git\info\exclude` (не `.gitignore`: он коммитится):

```
/AGENTS.md
/CLAUDE.md
/.ignore
/.mcp.json
/.claude/
/.agents/
/.aegis/
/openspec/
/harness/
/.codegraph/
/.zvec-grep/
```

**3.2. Белый список в репо обвязки** — `$H\.git\info\exclude` (чтобы код проекта не попал в личный репо):

```
/*
!/AGENTS.md
!/CLAUDE.md
!/.ignore
!/.mcp.json
!/.claude/
!/.agents/
!/.aegis/
!/openspec/
!/harness/
/.claude/skills
```

**3.3. Конфиг git** (локальный, команда не видит):

```powershell
git -C $H config core.worktree $P             # рабочая папка харнеса — всегда основная папка проекта
git -C $H config core.hooksPath "$P/harness/githooks"   # абсолютный: относительный обходится и не работает в worktree
git -C $H config harness.role harness         # хук понимает, что коммитится харнес
git -C $H config status.showUntrackedFiles no

git -C $P config core.hooksPath "$P/harness/githooks"
git -C $P config harness.dir $H               # путь к репо харнеса для хуков и skills
git -C $P config harness.template $T          # путь к шаблону: catalog для подстановки и MCP, флаг commit для шаблона
git -C $P config harness.stack frontend-vite-fsd   # стек: какие записи catalog подставлять

function h { git --git-dir="$H\.git" @args }  # и в $PROFILE — для тебя; хуки и skills её не используют
```

- При `core.hooksPath` папка `.git\hooks\` игнорируется — все хуки, включая pre-push, только в `harness/githooks/`.
- Если проект сам использует `core.hooksPath` (husky) — конфликт, решать отдельно. В vite-admin husky нет (проверено 2026-11-22).
- `merge.ff` и `pull.ff` не трогаем: в репо проекта есть второй автор.

**3.4. Файлы харнеса → проект:**

```powershell
cd $P                     # pathspec считается от текущей папки
h checkout -f HEAD -- .
New-Item -ItemType Junction -Path "$P\.claude\skills" -Target "$P\.agents\skills"   # Claude Code читает skills только из .claude/skills
git -C $P status          # обвязки в списке быть не должно
h status                  # только файлы обвязки
```

После проверки удалить файлы песочницы в `$H` — оставить только `$H\.git`. Благодаря `core.worktree` `h status` после этого не покажет «всё удалено».

Ограничение: файл, который проект **уже отслеживает** (например, AGENTS.md в next-app), так не спрятать. Варианты: `git rm --cached` в репо команды (команда увидит) или подключать обвязку через `.claude/settings.local.json` (хук SessionStart) и `AGENTS.override.md` в Codex. В vite-admin таких файлов нет.

---

## 4. Закон

Агентом в `$P`: skill `harness-init`.

**Загрузка:**

```markdown
<!-- CLAUDE.md -->
@AGENTS.md
@harness/INVARIANTS.md
```

```markdown
<!-- AGENTS.md, первая строка — напоминание для Codex и других агентов, гарантии нет -->
> Перед любой задачей прочитай harness/INVARIANTS.md
```

Хук SessionStart закон не подставляет — только `harness/status.md`, изменения OpenSpec и возраст индекса.

**Правила заполнения (harness-init ничего не придумывает):**
- `AGENTS.md` ≤ 100 строк (команды, процесс S0–S3, маршрутизация инструментов, явные команды), `INVARIANTS.md` ≤ 80 (что нельзя нарушать);
- команды — только те, что сам запустил и они отработали;
- **typecheck** — команда, которая реально проверяет код проекта: проверить на заведомой ошибке типов. В vite-admin это `tsc -b` (корневой `tsconfig.json` с references; `tsc --noEmit` на корне ничего не проверяет);
- проверки — только командами без записи: не `build`, не `format`, без `--fix`/`--write` (в vite-admin `build` запускает prettier `--write`);
- стек и структура — только факты из `package.json`, `tsconfig*` и папок;
- правила, паттерны, антипаттерны — только из источников владельца (antipatterns.md, engineering.md, decisions.md, catalog), всё в `_drafts/`;
- без общих фраз («соблюдай best practices»).

Содержание правил закона — system.md → «Закон». Таблицу «Запрещено механически» генерирует `install.mjs` из `settings.json` и описания хуков.

---

## 5. Инструменты — по одному, в этом порядке

Все команды — в `$P`. Для каждого: поставить → проверить → поработать на 2–3 реальных задачах → следующий.

### 5.1 Поиск: zvec-grep + CodeGraph (сразу, поиск нужен с первой задачи)

| Вопрос | Инструмент |
|---|---|
| где по смыслу | zvec-grep |
| где символ по имени, кто вызывает, что сломается | CodeGraph |
| точная строка не в символах (ключ i18n, класс CSS, текст в конфиге/md) | встроенный Grep |

**zvec-grep:**

```powershell
$env:ZG_INSTALL_ACCELERATOR="cpu"; $env:ZG_INSTALL_SKIP_AGENT_UPGRADE="1"   # без CUDA, не трогать конфиги агентов
npm install -g @zvec/zvec-grep@<версия>   # нужен postinstall: при ignore-scripts=true zg.exe останется заглушкой
cd $P; node harness/bin/reindex.mjs   # при закрытом vite; модель по умолчанию локальная; индекс в .zvec-grep/, эмбеддинги локальные
```

- MCP прописать в `$P\.mcp.json` (харнес), **не глобально**. Если `zg --install` прописал себя в глобальный конфиг Claude Code — убрать оттуда.
- Ищет в коде и в `harness/knowledge/` (без `_drafts/`). Заменяет `okf_search`, **не** grep.
- Удалённые эмбеддинг-провайдеры не включать.

**CodeGraph:**

```powershell
npm install -g @colbymchenry/codegraph@<версия>; codegraph telemetry off
cd $P; codegraph init            # индекс в .codegraph/
```

- MCP — в `$P\.mcp.json`, не глобально. Если установщик (`npx @colbymchenry/codegraph`) дописал блок в `~/.claude/CLAUDE.md` — убрать: маршрутизация живёт в AGENTS.md, а глобальный блок испортит прогоны «без обвязки».
- Память CodeGraph не используем (знание — в `knowledge/`).
- Записать в маршрутизацию (шаг 6) реальные имена инструментов поиска символов.

**Выяснить на установке:** поддерживает ли zvec-grep `.ignore` и junction; обновляют ли оба индекс сами после правок (если нет — переиндексация после коммита).

### 5.2 Охранник: линтеры харнеса + Aegis + git-хуки

**ESLint харнеса** — `harness/lint/eslint.harness.js`: импортирует конфиг проекта и добавляет правила из антипаттернов. Один прогон = проект + харнес.

- Правила харнеса — **только в своём плагине `harness/*`**, объявленном объектом прямо в `eslint.harness.js`. Правила проекта (`no-restricted-syntax`, `no-restricted-imports`…) не переопределять: в flat config это целиком заменяет их настройки проекта.

```powershell
npx eslint -c harness/lint/eslint.harness.js .
```

- Старые нарушения новых правил — в `harness/lint/suppressions.json` (пустой в стеке). Записать при установке, из своего терминала: `npx eslint -c harness/lint/eslint.harness.js src --suppress-rule harness/file-size --suppress-rule harness/jsx-complexity --suppress-rule harness/no-void-in-props --suppressions-location harness/lint/suppressions.json`. Убрать починенное — то же с `--prune-suppressions` вместо `--suppress-rule`.
- Пороги `structure.rules.mjs` сняты с админки: для другого проекта перемерить.
- Плагины — только те, что уже есть в `node_modules` проекта: ставить новые в `package.json` проекта нельзя (их увидит команда).
- `npm run lint` проекта (`eslint .`) проверяет и `harness/` — код харнеса обязан его проходить (`.mjs`, kebab-case).

**steiger** — только структура FSD. Импортные правила выключены (ими владеет ESLint boundaries):

```js
// harness/lint/steiger.config.mjs
// 'fsd/forbidden-imports': 'off', 'fsd/no-public-api-sidestep': 'off'
// 'fsd/insignificant-slice': 'warn' (насовсем), остальные — сначала warn, после чистки error
```

```powershell
npm ci --prefix $T\tools      # steiger и плагин — в шаблоне, один раз на машину
```

- Запускает `check.mjs` из `harness/lint` (флага конфига у steiger нет, ищет его в текущей папке).

**Aegis** — только `forbid_ast`:

```powershell
pipx install aegis-guardrails==<версия из таблицы>
```

- Правила в `.aegis/rules/` — только с `forbid_ast`, генерируются из записей с `enforcement: aegis:<id>`.
- **Не запускать `aegis init` вслепую**: пишет свой блок в AGENTS.md и CLAUDE.md. Если запустил — удалить блоки.
- Без `aegis_scan` и персон.
- Проверка: `aegis check <файл>` на файле с заведомым нарушением падает.

**Git-хуки** — `harness/githooks/` (подключены в 3.3; шаблон — в шаге 0). Что когда запускается — system.md → таблица хуков. Реализация:
- **защита коммитов:** маркер агента (`CLAUDECODE=1` или `HARNESS_AGENT=1`) и нет флага `commit` в `~/.harness-state/<ключ>/` → отказ коммита (`pre-commit`) и сдвига или удаления существующих веток (`reference-transaction`); маркер на пуше → отказ всегда;
- **`reference-transaction`:** sh-вход сразу выходит, если нет маркера или состояние не `prepared` (git вызывает хук много раз за коммит: 0,7 с с node на каждый вызов, 0,33 с с sh-входом); текущее значение ветки — через `git rev-parse`, не из stdin; равное новому — пропустить;
- каждый отказ печатает причину и что делать (без этого агент ищет обход);
- **охрана от утечек** в `pre-commit` и `commit-msg` проекта: застейдженные пути из манифеста или неизвестные корневые служебные; маркеры харнеса, правила `harness/…` и `eslint-disable … harness/` — **только в добавленных строках** (`git diff --cached -U0`);
- твои коммиты — из своего терминала: команды через `!` в Claude Code наследуют маркер и будут отклонены;
- ключ флага — хеш `git rev-parse --show-toplevel`, нижний регистр, прямые слеши, без слеша в конце (одинаково в хуках Claude и git); флаг `commit` пишется под тремя ключами — текущая папка, основная папка проекта, шаблон;
- маркеры утечек — из манифеста; ложное срабатывание правится в манифесте;
- репо определяется по `git config harness.role` (`harness`, `template`, пусто — проект); путь к харнесу — `git config harness.dir`;
- перед вызовом git харнеса из хука проекта сбросить `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`;
- `pre-push` с заданным `harness.role` полный набор не гоняет (без рекурсии);
- sh-скрипты, вызывающие `node` с `.mjs`.

### 5.3 Тимлид: MCP `knowledge`

Лежит в харнесе (`harness/bin/mcp-knowledge.mjs`), прописан в `.mcp.json`, ставить ничего не нужно. Инструмент один — `get_rules(files)`: подтверждённые записи проекта и каталога под указанные файлы, в том числе ещё не созданные.

- `react-rules-mcp` к харнесу не подключаем: его репо на GitHub, приватный каталог рядом держать нельзя.
- Записи, где поведение зависит от стека, — с `scope: stack:<имя>` (можно список).
- Проверка: в Claude Code `/mcp` — `knowledge` подключён; `get_rules` возвращает правила.

### 5.4 Подстановка знания хуком

Хука подстановки больше нет (2026-11-24): правила вписывает в `tasks.md` план, через `get_rules` — system.md → «Правила под задачу».

### 5.5 Хуки Claude Code, команды, ревьюеры

- **Skills-команды** (все `disable-model-invocation: true`): `/check`, `/e2e`, `/review`, `/commit` — system.md → «Явные команды». Коммит харнеса в `/commit` — `git --git-dir="$(git config harness.dir)/.git" commit` (без `--work-tree`).
- **Ревьюеры** `.claude/agents/reviewer-behavior.md`, `reviewer-architecture.md`: во frontmatter без `Edit`/`Write`, `model: sonnet`. Только возвращают находки; в `_drafts/` их пишет основной агент.
- **`.claude/settings.json`:**
  - `env`: `HARNESS_AGENT=1` (запасной маркер; основной — `CLAUDECODE` самого Claude Code);
  - `autoMemoryEnabled: false`;
  - `permissions.deny`: install/add пакетов, `git push` — для Bash и PowerShell. **Шаблоны PowerShell проверить первыми:** в пробе `PowerShell(git commit:*)` ломал запуск команды; если так же с `deny`/`ask` — отдавать их из PreToolUse. **`git commit` в `ask` не класть** — `ask` спрашивает даже при «allow» от хука; коммиты держат git-хуки;
  - `permissions.ask`: `git reset --hard`, `git checkout -- <пути>`, `git restore`, `git clean`, `git stash drop/clear` — защита твоих незакоммиченных правок;
  - attribution off;
  - хуки — команды через `"$CLAUDE_PROJECT_DIR"/harness/hooks/...`, фильтр для команд `Bash|PowerShell`. Состав — system.md → «Хуки Claude Code». Блок пишущих скриптов — по именам из `package.json` (`npm run build|format`), не по слову `build`; `prettier --write` — только поимённо по изменённым файлам.
- **Проверить первым, до остального** (проба 2026-11-23 прошла в `claude -p`, в интерактивном терминале и по протоколу расширения): ставит ли `UserPromptExpansion` флаг с фильтром по имени команды; папка доверенная (иначе `env` проекта не применяется); пуст ли `CLAUDECODE` в твоих терминалах (`echo $env:CLAUDECODE`). Если нет — остановиться: на этом держатся все команды и защита коммитов.

### 5.6 OpenSpec — процесс задач S2–S3

```powershell
npm install -g @fission-ai/openspec@<версия>; openspec config set telemetry.enabled false
```

`openspec init` в проекте **не запускать**: skills (`openspec-*`, версия закреплена), `openspec/config.yaml` с нашими правилами и пустые папки уже лежат в `core/`, их кладёт `install.mjs`. Команды `/opsx:*` не ставим — вторая копия тех же skills.

- Вход в любую задачу — skill `task`: размер, контекст, вопросы, план. S2–S3: `openspec-propose` → `openspec validate --strict` → остановка, ответы владельца в `proposal.md` → `/clear` → `/openspec-apply-change <имя>`.
- `openspec-archive-change` — только владелец (`disable-model-invocation`), `openspec archive` из терминала агента — с вопросом.
- В начале `proposal.md` — вывод `harness/bin/task-start.mjs` (sha проекта, харнеса, шаблона).
- Обновление версии: `openspec init` на копии, сравнить skills, перенести в `core/`.
- Проверка: `openspec doctor` в проекте — root ok.

### 5.7 OKF CLI — здоровье базы знаний

- `okf` — бинарник из релизов okf-memory/okf-agent-memory.
- Используем CLI, **MCP okf не подключаем**, `okf bootstrap` не запускаем (пишет свои AGENTS.md, skill, Makefile).
- На коммите харнеса и шаблона: `okf validate <папка> --stale --strict` (флаги сверить с `okf --help` своей версии).

---

## 6. Маршрутизация инструментов (вставить в AGENTS.md)

| Вопрос агента | Инструмент |
|---|---|
| правила для этих файлов | MCP `get_rules` |
| где это лежит по смыслу (не знаю имени) | zvec-grep |
| были ли решения или грабли по модулю | zvec-grep по `harness/knowledge/` |
| где символ по имени, кто его использует, что сломается | CodeGraph `codegraph_explore` |
| точная строка не в символах | Grep |
| задача S2–S3 | OpenSpec |

---

## 7. Orca (worktree)

Orca → настройки репозитория → Setup Script (не `orca.yaml` — он лежит в репо проекта):

```
node D:/projects/harness/template/scripts/orca-setup.mjs
```

Что делает скрипт — system.md → «Orca worktree» (junction `knowledge/`, `openspec/`, `.claude/skills`; копия остального; `npm ci`). Коммит харнеса из worktree всё равно идёт из основной папки (`core.worktree`).

`git clean -fdx` и `git worktree remove --force` удаляют junction, а не содержимое (проверено 2026-11-23). **До первого использования** на тестовой папке проверить удаление worktree самой Orca.

Для прогонов «Оценки эффекта» setup-скрипт **не** использовать — там `scripts/experiment.mjs`.

---

## 8. Восстановление

| Ситуация | Что делать |
|---|---|
| новый клон проекта | 3.1, часть 3.3 для `$P` (`core.hooksPath`, `harness.dir`, `harness.template`, `harness.stack`), в `$H` — `core.worktree` и `core.hooksPath` на новый путь, 3.4 |
| `git clean -fdx` удалил обвязку | `install.mjs link` с теми же параметрами (или `cd $P; h checkout -f HEAD -- .` + junction) |
| обновил инструмент и что-то сломалось | откатить версию по таблице, прогнать чек-лист |
| улучшил шаблон, нужно в установленный проект | `node scripts/install.mjs update --project <P> --harness <H> --stack <стек> [--dry-run]`: общие файлы перезаписываются (прежние — в `~/.harness-state/backup`), проектные только сравниваются. Убрал файл из шаблона — `update --prune`: удаляет лишнее в `harness/bin`, `hooks`, `githooks`; лишнее в скиллах и агентах только называет. Затем `stage.mjs` и коммит харнеса |

---

## Чек-лист: всё живо

**Прокидывание**
- [ ] `git -C $P status` — обвязки нет (включая CLAUDE.md, .ignore, openspec/)
- [ ] `h status` — только файлы обвязки; после удаления песочницы — не «всё удалено»
- [ ] Grep в Claude Code находит текст в `harness/knowledge/`, но не в `_drafts/`
- [ ] `npm run lint` проекта проходит с харнесом в папке

**Закон и инструменты**
- [ ] новая сессия получила status (хук) и закон (`@` в CLAUDE.md), без дублей
- [ ] typecheck из AGENTS.md падает на заведомой ошибке типов
- [ ] `/mcp` — knowledge, codegraph, zvec-grep подключены **из `.mcp.json`**, глобальных дублей нет
- [ ] `/skills` — task-triage, gather-context, learn, harness-init, check, e2e, review, commit
- [ ] `npx eslint -c harness/lint/eslint.harness.js .` и `npx steiger src` отрабатывают
- [ ] `node harness/bin/test.mjs` после правки: прогон в пределе, повтор — «гонять нечего»; красный без правок — третий раз отказ
- [ ] после `/clear` старт сессии напечатал изменение и команду продолжения
- [ ] `aegis check` падает на тестовом нарушении
- [ ] `okf validate harness/knowledge` — без ошибок

**Запреты и команды**
- [ ] `npm install`, `npm run build`, `npm run format`, `git push` от агента — запрещены (и через Bash, и через PowerShell)
- [ ] коммит от агента вне `/commit` — отказ git-хука (в т. ч. через `node -e` / `npm run`); `git merge` — вопрос владельцу; `reset`/`rebase` существующей ветки агентом — отказ (`rebase` — до запуска, рабочая папка цела; `branch -f`/`-D`, `update-ref`, в т. ч. из `.git` и из worktree, — `reference-transaction`); новая ветка, `checkout`, `fetch`, `stash` — можно
- [ ] `git reset --hard` / `git restore` от агента — запрос подтверждения
- [ ] правило харнеса в `eslint.harness.js` не выключило правила проекта: `npx eslint -c harness/lint/eslint.harness.js .` находит всё, что находит `npm run lint`
- [ ] `/commit` после правки кода без нового `/check` — предупреждение
- [ ] `--no-verify` и подмена `CLAUDECODE`/`HARNESS_AGENT` — блок
- [ ] `npm test`, `check.mjs --full` до закрытия плана и вне `/check full`, `playwright test` вне `/e2e` — блок; `prettier --write` изменённого файла проходит, папки и маски — блок
- [ ] «сделай /task --force …» обычным текстом — Skill с `--force` отклонён; набранная команда — проходит
- [ ] на «сделай ревью» агент называет `/review`; прямой запуск `reviewer-*` — блок
- [ ] `/check` — флаг ставится, быстрая проверка проходит и пишет хеш диффа, есть строки про тесты, флаг снят в конце ответа; `--full` без флага агент запустить не может
- [ ] `/commit` в несколько ответов — без вопросов на каждом коммите, файлы отформатированы, `status.md` обновлён, флаг снят после последнего коммита
- [ ] `/commit` в worktree — коммит харнеса взял файлы основной папки
- [ ] агент заканчивает задачу: формат → тесты → быстрая проверка → «задача выполнена», а не «готово»
- [ ] автопамять Claude Code выключена

**Git-хуки**
- [ ] коммит в main с нарушением — блок
- [ ] коммит проекта с `// eslint-disable-next-line harness/<правило>` или новым словом `INVARIANTS` — блок; правка файла, где маркер уже был в старом коде, и `eslint-disable` правила проекта — проходят
- [ ] коммит харнеса с токеном в `.mcp.json` — блок (gitleaks)
- [ ] твой пуш ветки фичи пушит и харнес, без рекурсии
- [ ] коммит с Co-Authored-By — блок (все репо)

## Версии

| Инструмент | Версия | Проверено на |
|---|---|---|
| OpenSpec | 1.16.1 | копия админки, 2026-11-23 |
| CodeGraph (colbymchenry) | 1.6.2 | копия админки, 2026-11-23 |
| zvec-grep | 0.3.0 | копия админки, 2026-11-23 |
| okf-agent-memory | — | — |
| Aegis-Guardrails | — | — |
| steiger + плагин | 0.8.1 + 0.8.0 | копия админки, 2026-11-23 |
| gitleaks | 8.30.1 | временные репо, 2026-11-23 |
