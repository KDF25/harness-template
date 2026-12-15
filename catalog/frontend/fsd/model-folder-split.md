---
type: AntiPattern
title: "The `model` segment grew without folders"
scope: [stack:frontend-vite-fsd, stack:frontend-next-fsd]
paths: ["src/**/model/**"]
enforcement: none
status: verified
source: "project documents, 2026-11; confirmed by the owner 2026-11-25"
---

❌ a fifth file in the root of `model`, or a `config/` folder for a single file

✅ up to three files stay in the root of `model` (`config.ts`, `schemes.ts`, `types.ts`); four or more get folders `config/`, `schemes/`, `types/`, with files named `<meaning>.<type>.ts` (`user.config.ts`)
