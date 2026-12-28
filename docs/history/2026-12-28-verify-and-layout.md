# 2026-12-28 · One command at the end of a task, and the layout check in it

| | |
|---|---|
| Period | 28.12 |
| Versions | template `7c06f17` → this iteration's commit |
| Measured task | none yet; the "before" numbers are below |
| Status | done, `layout.mjs` run live on two projects; the token effect is **not measured** |
| Sources | 82 sessions with the harness; a comparison of six layout checkers and a trial of two on real pages |

## Was

- The price of the check steps was not known (P-156). The tools spend no tokens, but every request to the model reads the whole context again, so even `prettier --write` costs as much as any other request.
- 82 sessions, 8505 requests, weight 389 M (formula v1), counted by `scripts/steps.mjs`:

| Step | Requests that only start it | Weight | Work after it turned red, at most |
|---|---|---|---|
| static checks | 407 | 5.2% | 5.5% |
| tests | 330 | 3.9% | 1.8% |
| format | 119 | 1.3% | 0.7% |
| total | 856 | 10.4% | 7.9% |

- The first count gave 12.7% and 9.1%, on 69 sessions: it took `cat check.mjs` and checks refused by a hook for runs.
- A broken responsive layout was found by the owner's eyes after "task complete" (P-157).

## Decided [owner's decision]

- A ready-made layout tool instead of a check of our own: ours would find only what we already know about.
- One tool for pages and dialogs: a dialog is the same page after a click.

## Done

- `harness/bin/verify.mjs`: format → tests → static checks → layout, one request instead of three or four; every red step is shown at once.
- `harness/bin/layout.mjs`: stretchproof 0.1.1 from the template's `tools/`. Pages come from `harness/layout.json`, the affected ones are chosen by CodeGraph, and every changed file needs a target; the project starts on mocked data; only new breaks are shown; what did not open is red.
- `tools/stretchproof-ready.mjs`: waits until the page is ready and does the clicks. Without it the tool measured the loading screen and said "no layout problems found".
- `scripts/steps.mjs`: the price of every step goes to `steps.csv` next to `metrics.csv`, also for old tasks.

## Found by an independent review before the commit

An agent that had not seen the work found green results on unchecked pages; all fixed, each with a case in the tests:

- one covered file hid an uncovered one; a target added after a green run was not checked; a renamed page dropped out; without CodeGraph, or over a limit of 5, only the first targets were checked (the limit is removed);
- a login page after a redirect passed for the page itself; widths the tool could not measure were ignored; styles and tokens were not interface;
- a killed run left the server on the port;
- the agent could switch rules off in `harness/layout.json` or start `--full` as `"--full"` and from `harness/bin`;
- the price of the steps was counted wrong in both directions;
- 9 of 15 deliberate breakages of the code passed the tests.

A second review of the fixes found no more blocking errors, but steps that were red with nothing to fix, and rarer green ones. Fixed:

- a CSS module asks for a page that shows its component; providers and layouts have a place (`shared`); test helpers and other subprojects are not red;
- a page of another branch is skipped with a line; "not checked" does not spend an attempt; one page that did not open does not hide the breaks of the others;
- an accepted break is recognised by its text after the markup around it changed; the page under a dialog is not measured with the dialog;
- a dialog counts as opened only if there is one more than before; the address is checked again after the page settles; a foreign server on the port is noticed;
- `min_checks` of `metrics.mjs` did not know the new commands; red Python checks were not seen by `steps.mjs`.

A third review, of the first installed project after `update`:

- the rules for `design.md` had not worked since the translation (P-158): an item with an unquoted ": " makes OpenSpec drop the whole list; `check-docs.mjs` now refuses this, in skill descriptions too;
- "not two runs at once" had turned into "not back to back" in the translation of `AGENTS.md`: the ban is back;
- a page without the ready mark says which setting to change, not only "Timeout"; `verify.mjs` skips files of `openspec/`;
- with only two pages in `harness/layout.json` the step is red on almost every interface task: list the main pages and accept what is broken today before the first task;
- 29 pages took 558 s against the agent's 360: a change of a common button would always end as "not checked". The agent now checks 10 of the affected pages and names how many are left.

## Rejected

- Starchy: found one more planted defect, but on real pages gave 338 "problems" on three pages in 6 minutes (a transparent background layer counted as covered text).
- ui-audit as a second tool for dialogs: another report and another list of known breaks; it also needed the click described.
- The tool's own agent hook: the end of a task already belongs to the harness.

## Checked

- Live on Windows, mocked data. A Vite project, 2 pages: 109 s, a real sideways scroll of a form at 320–440 px found. A Next project, 3 pages and a dialog: 106 s, clean; the first run had one false finding (the backdrop of an open dialog covers the screen), the rule `fixed-coverage` is now off for dialogs.
- `tests/layout.test.mjs` 79 cases, `tests/metrics.test.mjs` 41.

## Caveats

- `affected` of CodeGraph does not go further from a changed file that itself matches the filter: a wide filter silently answers "nothing". So it is asked once per target with the exact path.
- "Work after it turned red" is an upper bound: other work done in between is counted too.
- Not covered: Safari, a real phone, a button under a fixed bar, a menu that vanishes between breakpoints, design decisions.
- The Next dev server cannot run twice in one folder: with the owner's `next dev` running the step says "not checked".
- stretchproof is about a month old and has no users to speak of: the version is pinned.

- The attempts counter is cleared at the end of an answer, as in the other checks: it stops a loop, not intent.

## Not checked

- The fixes after the second review on real projects: they were run on test pages in a real Chromium and with a stub CodeGraph.
- How much `verify.mjs` saves: compare `steps.csv` after 5–10 tasks with the table above.
- A live agent session with `verify.mjs`; dialogs opened by two clicks.
