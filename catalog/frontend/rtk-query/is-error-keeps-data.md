---
type: Gotcha
title: "RTK Query: isError on a refetch does not erase data"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/widgets/**/ui/**", "src/features/**/ui/**"]
enforcement: none
status: verified
source: "owner review, 2026-12"
---

❌ `if (!data || isError) return <NotFound />` on a query that is refetched by tag. A failed refetch replaces a working screen with a placeholder, and what the user typed disappears

✅ Show the placeholder on `!data`. If the data is already on screen, show a refetch error as a toast or not at all: RTK Query keeps the previous `data` on error
