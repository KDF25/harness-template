---
type: AntiPattern
title: "Several entities for the same object"
scope: [stack:frontend-next-fsd, stack:frontend-vite-fsd]
paths: ["src/entities/**"]
enforcement: none
status: draft
source: "next-app docs/antipatterns.md#6.1"
---

❌ Two entities for one object (its list and its favorites); mutations of one invalidate the tags of the other.

✅ One entity; inside the segments (except the flat `api/`) subfolders by context, shared things in the segment root.
