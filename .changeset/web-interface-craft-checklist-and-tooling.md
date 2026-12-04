---
"groundwork": minor
---

**`ux-design`**: a third shared checklist and a mechanical gate on its generated artifacts. Patterns distilled from [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines) (MIT) and [leonxlnx/taste-skill](https://github.com/leonxlnx/taste-skill).

**New**

- **`references/checklists/web-interface.md`** — web-interface craft ruleset read by `ux-design` (build to it) and `design-consistency-checker` (review against it), covering what the accessibility and slop checklists don't: state-in-URL and deep links, unsaved-work protection, touch/scroll behavior (`touch-action`, `overscroll-behavior`), image dimensions and lazy/priority loading, hydration and locale safety (`Intl.*`), content truncation, copy micro-detail (ellipsis character, curly quotes, nbsp, tabular figures), and `transition: all` as a flagged anti-pattern. Web-scoped dialect with **[generalizable]** rules and per-modality analogues for tui/mobile, following the same producer/reviewer pattern as the accessibility checklist.
- **`lib/artifact-check.js`** — static gate for the six generated HTML artifacts, run before the user is pointed at them: self-containment (only Google Fonts links may be external), same-block contrast pairs computed with `lib/contrast-check.js` (including `var()` token resolution), explicit transition properties, and reduced-motion coverage. The build spec (`HTML-GENERATORS.md`) demanded these; nothing enforced them.
- **`lib/copy-lint.js`** — Group C copy-tell linter (banned vocabulary, chatbot artifacts, signposting, weasel attribution). Rule lists are parsed live from `design-slop.md`, so the lint cannot drift from the checklist. Hits are signal, not verdict.

**Changed**

- **`design-consistency-checker`**: new §9 (web-interface craft) with concrete code patterns, ten new finding categories (`web-state`, `web-unsaved`, `web-inputs`, `web-scroll`, `web-images`, `web-runtime`, `web-locale`, `web-content`, `css-hygiene`, `typography-micro`), severity mappings (unguarded data loss and render-breaking runtime errors are critical), the web-interface checklist added to the missing-design-system fallback, and a mechanical `copy-lint.js` pre-pass for writing checks.
- **`ux-design`**: web-interface standard wired in alongside accessibility and slop; the Navigation pattern decision (Step 7a) now records which views carry their state in the URL; artifacts are machine-checked before presentation (`Bash` pre-approved).
- **Multi-target exports**: the installer ships `artifact-check.js`, `copy-lint.js`, and `contrast-check.js` into each exported skill's `scripts/` (and the design-consistency-checker's scripts dir on non-marketplace targets) and rewrites the gate commands to the shipped copies; ZCode marketplace agents get a self-contained prose form of the copy-tell pre-pass instead of a script path.
- `contrast pairs` note: static analysis checks pairs that share a CSS block; cross-block inheritance still needs the reviewer's browser — the tool skips what it cannot compute instead of guessing.
