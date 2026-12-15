---
type: Decision
title: "Load error: toast or DataState, undecided"
scope: [stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**"]
enforcement: none
status: verified
source: "owner, 2026-11; confirmed by the owner 2026-11-25"
---

**An open question for the owner.** Projects have a toast on `isError`, `DataState`, and `ErrorState` right in the widget.

❌ a new `ErrorState` in a widget or feature: it may be used only inside `DataState`. The owner has not yet named the list of allowed places

❌ choosing between a toast and `DataState` yourself, or redoing existing places "while here"

✅ in an existing file, as it is already done there; in a new one, ask the owner before coding
