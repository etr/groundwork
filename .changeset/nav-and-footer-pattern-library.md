---
"groundwork": minor
---

**`ux-design`**: navigation and footer pattern libraries — the two decision surfaces that had no pattern backing (Step 7a asked for a Navigation recommendation with only sidebar/bottom-tab and six expressive behaviors documented; footers existed only as a slop flag with no alternatives).

**New** (`references/design-system/pattern-examples.md`)

- **Navigation Patterns gains the web base types**: static top bar, dropdown, mega menu, full-screen overlay, announcement bar, search-led navigation, breadcrumbs — each with ASCII structure, behavior/keyboard contract, and an explicit decision boundary (mega menus are earned by ≥2-level depth and multiple groups; search-led needs ~50+ unlabeled destinations; breadcrumbs need 3+ levels). Taxonomy and real-world base rates distilled from the navigation/footer/CTA galleries (navbar.gallery, footer.design, cta.gallery); all judgment text authored, no scraped assets.
- **New Footer Strategies section**: minimal legal line, sitemap grid (the earned form of the footer the slop checklist flags), typographic bookend, newsletter-led, and the omitted utility-line footer for product surfaces.

**Changed**

- `ux-design` Step 7a now points the Navigation decision at the base types (plus layout guide §3 for expressive behavior) and adds a **Footer** line to the pattern proposal (web marketing/docs surfaces only — tui/mobile skip it).
- `design-slop.md`'s 4-column-footer flag now points at Footer Strategies for the positive vocabulary, completing the flag→alternative path.
