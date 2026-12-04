# Web Interface Craft Checklist

Authoritative criteria for web-interface craft: interaction correctness, runtime safety, content handling, locale, and copy micro-detail — the rules that decide whether a web surface *behaves* correctly, distinct from whether it is accessible (`checklists/accessibility.md`), slop-free (`checklists/design-slop.md`), or on-brand (`design_system.md`). Read by the `ux-design` skill (build web patterns to this bar) and the `design-consistency-checker` agent (review against it).

This checklist is **web-dialect scoped**: apply it when the declared modality is `web` (or undeclared — web is the default). Rules tagged **[generalizable]** apply to every modality; their per-modality analogues are listed in *Modality analogues* at the bottom. Nothing here repeats another checklist: labels/autocomplete/focus/contrast live in `accessibility.md`, motion timing/easing in the motion-design guide, copy voice in the UX writing guide, slop in `design-slop.md`. Distilled from [vercel-labs/web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines) (MIT).

## How to apply

- **Severity mapping.** Data loss (unguarded unsaved-work navigation) and render-breaking runtime errors (hydration/locale crashes) are **critical**. Broken back/deep-link, layout shift from unsized media, scroll hijacking, double submission, and unvirtualized large lists are **major**. Typography micro-detail, preconnect hints, and truncation polish are **minor**.
- **Craft, not style.** These are behavior contracts, not aesthetic preferences — a deliberate design-system choice cannot waive them the way it can waive a slop-shape flag.

## State in the URL

- [ ] View state a user would share or return to — filters, sort, selected tab, pagination, open panel — lives in the URL (search params or route), not only in component state
- [ ] Every URL the app can produce renders the state it names when loaded cold (deep links work; no blank or default state on refresh)
- [ ] Browser back/forward produce the state the history entry implies; client-side route changes push history entries instead of replacing them when the user could want to go back
- [ ] Scroll position is restored on back navigation for scrollable lists and feeds
- [ ] **[generalizable]** The same state survives an app switch or process death on mobile (restoration APIs) and terminal detach on tui (session/pane state)

## Unsaved-Work Protection **[generalizable]**

- [ ] Navigating away from, closing, or discarding a surface with unsaved user input warns first (`beforeunload` on web) or autosaves
- [ ] Destructive navigation (route change with a dirty form) keeps the entered data if the user cancels — returning to the form restores what was typed
- [ ] Long-running user work (compose boxes, editors, multi-step forms) autosaves drafts at a sane interval rather than relying on the warning alone
- [ ] Modality analogues: mobile — back gesture/button confirm or autosave; tui — quit with modified buffers prompts

## Forms & Inputs (beyond labels)

Labels, autocomplete, validation timing, and error display live in `accessibility.md` and the interaction guides. What they don't cover:

- [ ] Every input declares the right `type` (`email`, `tel`, `url`, `number`, `date`) and mobile keyboard hint (`inputmode`, `enterkeyhint`) — a numeric field must not raise the alphanumeric keyboard
- [ ] A pending submission disables or ignores re-submission (double-click on "Pay" must not double-charge) and shows its in-flight state
- [ ] Masked/formatted inputs (phone, card, currency) store the machine value, not the display string
- [ ] Client-side length limits mirror server limits; `maxlength` appears only where a real limit exists, and near the limit a remaining-count is shown rather than silent truncation

## Touch & Scrolling

- [ ] Custom horizontal carousels and drag surfaces set `touch-action` correctly (`pan-y` for horizontal carousels, `none` only where the gesture is fully claimed) — the page must not hijack or stutter under native scroll
- [ ] Independent scrollers (modals, drawers, side panels, code blocks) set `overscroll-behavior: contain` so scrolling them never chains to the page behind
- [ ] Pull-to-refresh still works on pages that use custom scroll effects — no global `overscroll-behavior: none` without a product reason
- [ ] Tappable elements don't rely on double-tap-zoom timing (use `touch-action: manipulation` on dense tap targets)

## Images & Media

- [ ] Every image declares intrinsic dimensions (`width`/`height` attributes or an `aspect-ratio`) — no layout shift when media loads
- [ ] Below-the-fold images lazy-load (`loading="lazy"`); the largest contentful image does the opposite (`fetchpriority="high"` / framework priority prop) — lazy-loading the hero is a fail
- [ ] Media served in modern formats (AVIF/WebP) with a raster fallback where supported
- [ ] **[generalizable]** Media decodes off the critical path where the platform allows (`decoding="async"`; Android bitmap downsampling)

## Runtime & Hydration Safety

- [ ] Server-rendered components never read `window`, `document`, `localStorage`, or media queries during render — browser-only reads happen in effects or client-only components
- [ ] Render output is deterministic: no `Math.random()`, `Date.now()`, or iteration-order-dependent values rendered on both server and client (hydration mismatch)
- [ ] Locale- and timezone-dependent output (formatted dates, currency, relative times) is either suppressed until mounted or rendered deterministically (fixed locale/timezone props) — never computed divergently across server and client
- [ ] Third-party scripts load with an explicit strategy (`next/script`, `partytown`, deferred) and never block first paint
- [ ] **[generalizable]** The surface survives its environment's cold start: web — no crash when localStorage is unavailable (private mode, storage quota); mobile — cold launch restores state; tui — `TERM`/`NO_COLOR` fallbacks (owned by the tui guide)

## Content Handling **[generalizable]**

- [ ] Truncated text has a strategy: single-line ellipsis pairs with `title`/tooltip or an expandable detail; multi-line clamps (`-webkit-line-clamp`) have a documented line count and a way to read the whole thing
- [ ] Values that grow (counts, prices, scores) don't break their container — tabular figures and an overflow plan (scale, abbreviate with `Intl.NumberFormat` notation, or truncate with full value available)
- [ ] Unbreakable strings (URLs, hashes, IDs, code) get `overflow-wrap: anywhere` / break opportunities — one long paste must not blow out the layout
- [ ] Empty, loading, error, and *zero-result* states are all designed — a search with zero matches is content, not an error (pattern ownership lives in `design_system.md` §3.4)

## Locale & Formatting **[generalizable]**

- [ ] Dates, times, numbers, currency, units, lists, and plurals format via `Intl.*` (`DateTimeFormat`, `NumberFormat`, `ListFormat`, `PluralRules`, `RelativeTimeFormat`) — never hand-rolled string assembly
- [ ] Formatted display strings are never parsed back into data — storage is ISO 8601 / machine format, conversion happens only at the display edge
- [ ] Currency shows its code or symbol unambiguously; relative times ("2 hours ago") carry the absolute time in a `title` or adjacent detail
- [ ] First-day-of-week, 12/24-hour clock, and digit separators come from the locale, not hard-coded
- [ ] The app has an answer for untranslated content (fallback language declared, `lang` attribute per region of mixed content)

## Typography Micro-Detail

- [ ] Final copy uses the ellipsis character (…) not three periods, and curly quotes (‘ ’ “ ”) not straight ones — straight quotes remain correct in code, attributes, and UI identifiers
- [ ] Non-breaking spaces bind units and references to their numbers ("10 kB", "§ 3.2", "Dr. Chen") and prevent orphaned single words at line ends where the layout calls for it
- [ ] Tabular figures (`font-variant-numeric: tabular-nums`) anywhere numbers align in a column or tick rapidly (tables, timers, prices, stats) — per `typography-examples.md`
- [ ] En dashes for ranges (10–20), em dashes for breaks — hyphens are for compounds

## CSS Hygiene

- [ ] Never `transition: all` / `transition-property: all` — enumerate the transitioned properties (it animates layout properties by accident and defeats compositor-only discipline)
- [ ] Shorthand `transition`/`animation` declarations that imply `all` (e.g. bare `transition: 200ms`) are written explicitly

## Modality analogues

| Rule | web | tui | mobile |
|---|---|---|---|
| State in the URL | search params / routes | session + pane state, scrollback | state restoration APIs |
| Unsaved-work protection | `beforeunload`, draft autosave | quit prompt with modified buffers | back-gesture confirm, autosave |
| Touch & scrolling | `touch-action`, `overscroll-behavior` | key-driven scroll, no hijack concern | native scroll + gesture conflicts (owned by mobile guide) |
| Runtime & hydration | SSR mismatch, storage availability | `TERM`/`NO_COLOR`/piped output | cold-launch restore, low-memory eviction |
| Locale & formatting | `Intl.*` | `Intl.*` in rendered text | `Intl.*` + system locale settings |
| Content handling | clamp + overflow-wrap | width degradation ladder (owned by tui guide) | Dynamic Type survival (owned by mobile guide) |
