# UX Pattern Examples

Reference implementations for common interaction patterns.

## Navigation Patterns

### Sidebar Navigation

```
┌─────────────────────────────────────────────────┐
│ Logo         Search...               [Avatar]   │
├────────┬────────────────────────────────────────┤
│        │                                        │
│ 🏠 Home │                                        │
│        │                                        │
│ 📊 Dash │          Main Content Area            │
│        │                                        │
│ 📁 Proj │                                        │
│  └ Proj1│                                        │
│  └ Proj2│                                        │
│        │                                        │
│ ⚙ Sett │                                        │
│        │                                        │
└────────┴────────────────────────────────────────┘
```

**Behavior:**
- Collapsible on desktop (icon-only mode)
- Slide-in drawer on mobile
- Persistent expanded on large screens

### Bottom Tab Navigation (Mobile)

```
┌──────────────────────────┐
│                          │
│                          │
│      Main Content        │
│                          │
│                          │
├────────┬────────┬────────┤
│  🏠   │  🔍   │  👤   │
│ Home  │ Search │ Profile │
└────────┴────────┴────────┘
```

**Rules:**
- Maximum 5 items
- Active item highlighted
- Labels always visible
- No nested navigation

### Static Top Bar

The default web navigation shape: logo left, 4–6 flat links, one CTA right, pinned or scrolling with the page. Everything the site offers at top level is visible without interaction — the bar is the sitemap.

```
┌──────────────────────────────────────────────────┐
│ ◆ Logo    Product  Pricing  Docs  About   [Sign up] │
└──────────────────────────────────────────────────┘
```

**Behavior:**
- One visible row, no disclosure widgets — if links don't fit at 1280px, the set is too large for this pattern, not the type size
- CTA count: one primary action; a secondary "Sign in" text link is the ceiling
- Sticky on scroll only when the page is long enough to need escape hatch access (marketing pages: usually no; app shells: usually yes)
- Mobile: collapses to a hamburger + drawer or full-screen menu — never a horizontally scrolling link strip

**When to avoid:** content hierarchies deeper than one level. Flat visibility is the entire value; once items need submenus, this silently degrades into dropdown navigation with extra chrome.

### Dropdown Navigation

Top-level items reveal a small submenu on hover or click — for sites whose structure is two levels deep but whose top level must stay scannable. The workhorse family of content-rich marketing sites; more common on the modern web than any other form.

```
┌──────────────────────────────────────┐
│ ◆ Logo   Product ▾   Solutions ▾  [CTA] │
└──────────────────────────────────────┘
                ▼
        ┌─────────────────┐
        │ Feature A       │
        │ Feature B       │
        │ Feature C       │
        └─────────────────┘
```

**Behavior:**
- Open on click (hover as an accelerator, never the only path — touch devices have no hover)
- Submenu closes on Esc, on outside click, and on focus leaving the group
- Trigger carries `aria-expanded`, submenu is labeled by its trigger; arrow keys move between items
- 5–9 submenu items is the ceiling — beyond that the structure wants a mega menu, not a longer list
- Mobile: drawers, not dropdowns — hierarchy flattens into expandable sections

**Common failure mode:** hover-only menus that flunk keyboard and touch; three-column dropdowns that are mega menus wearing a smaller costume.

### Mega Menu

A full-width disclosure panel for sites with many top-level groups and two-plus levels of depth — large commerce, enterprise products, docs-adjacent marketing. Groups links into labeled columns so the whole surface is scannable in one glance.

```
┌──────────────────────────────────────────────────┐
│ ◆ Logo    Products ▾   Solutions   Pricing  [CTA]   │
└──────────────────────────────────────────────────┘
   ▼ full-width panel
┌──────────────────────────────────────────────────┐
│ DEVELOPERS          RESOURCES          COMPANY    │
│  Documentation      Blog               About      │
│  API reference      Changelog          Careers    │
│  SDKs               Guides             Contact    │
│  Status             Support                       │
└──────────────────────────────────────────────────┘
```

**Behavior:**
- Earned by structure, not chosen for style: multiple top-level groups, each with 4+ children. A mega menu over three shallow links is decoration
- Columns group by the visitor's goal, not the org chart — labels are nouns the audience uses
- Keyboard: trigger opens with Enter, panel traps focus while open, Esc closes and returns focus to the trigger; panel is `aria-expanded`-linked to its trigger
- Optional: one featured/promoted cell per column, visually distinct — never a disguised ad row
- Mobile: replaced entirely by nested drawer sections

**When to avoid:** fewer than ~12 total links, or any site where a static bar with 5 links would do. It reads as enterprise cosplay at small scale.

### Full-Screen Overlay Menu

The navigation takes over the whole viewport as a composed page — oversized type, generous spacing, often the brand's most expressive surface. Belongs to content-light, identity-forward sites: studios, portfolios, campaigns, product launches.

```
┌──────────────────────────────────────┐
│ ◆ Logo                          [✕]  │
│                                      │
│        Work                          │
│        Studio                        │
│        Journal                       │
│        Contact                       │
│                                      │
│        hello@studio.com              │
└──────────────────────────────────────┘
```

**Behavior:**
- The overlay is a designed moment — typography-first, brand voice, occasionally an image — not a modal with a menu in it
- Focus moves into the overlay on open; background is `inert`/`aria-hidden`; Esc and the close affordance both return focus to the trigger
- Under `prefers-reduced-motion`: crossfade instead of any slide/scale choreography
- Link count stays single-digit — the format has no room for hierarchy; deep structures need drawers or mega menus
- On mobile this *is* the standard menu pattern; on desktop it is a deliberate identity statement

**When to avoid:** anything where users navigate repeatedly in a session (tools, dashboards, docs) — the takeover that delights on first visit taxes on the tenth.

### Announcement Bar

A thin, dismissible bar *above* the navigation carrying one time-bound message: a launch, a deadline, an event. It is not navigation and never replaces it.

```
┌──────────────────────────────────────────────────┐
│ ▸ Conference CFP closes Friday — submit now   [✕] │
├──────────────────────────────────────────────────┤
│ ◆ Logo    Product   Pricing   Docs        [CTA]   │
└──────────────────────────────────────────────────┘
```

**Rules:**
- One message, one link, one line — the bar height should not grow to fit the copy
- Dismissible, and the dismissal persists for the session
- Never more than one at a time; stacked announcement bars are a trust signal of chaos
- Sticky/scroll behavior matches the nav below it (if the nav is sticky, the bar scrolls away — the nav outranks the message)
- When the message expires, the bar goes — dead announcements are worse than none

### Search-Led Navigation

The search box moves into the primary nav position because the catalog is too large to label — docs sites, help centers, marketplaces, anything with hundreds of destinations. Browsing is secondary; querying is primary.

```
┌──────────────────────────────────────────────────┐
│ ◆ Logo   [ 🔍  Search docs…            ]   [CTA]  │
└──────────────────────────────────────────────────┘
```

**Behavior:**
- Search is the first tab stop and opens results inline (dropdown panel) — never navigates away to a results page for what it can answer in place
- Results are grouped and keyboard-navigable (arrow keys, Enter, Esc); recent/popular queries seed the empty state
- A small set of top-level links survives alongside it — search replaces *labeling depth*, not wayfinding entirely
- Trigger the same surface from `/` or `⌘K` where the page is keyboard-first

**When to avoid:** sites with fewer than ~50 destinations, where labeled links teach the structure and search merely hides it.

### Breadcrumbs

A location indicator — `Home / Library / Article` — that shows where the current page sits in the hierarchy. It complements primary navigation; it never substitutes for it.

```
┌──────────────────────────────────────────────────┐
│  Docs / Guides / Getting started / Installation  │
└──────────────────────────────────────────────────┘
```

**Rules:**
- Only when the hierarchy is three or more levels deep — breadcrumbs for two-level sites state the obvious
- Current page is `aria-current="page"` and not a link; ancestors are
- Truncate the middle with an ellipsis affordance when the trail exceeds one line, never the current page's name
- Sits at the top of the content column, visually subordinate to the page title
- Ordered lists (`<ol>`) with nav landmark — the semantics are the pattern

## Footer Strategies

The footer is the page's second navigation surface and its exit ramp. The same product may deserve radically different footers at different scales — the failure is not choosing one, but letting a template choose (see the design-slop checklist's 4-column default).

### Minimal Legal Line

One line, small type: copyright, privacy, terms, maybe a social icon row. The footer as a period at the end of the sentence.

```
┌──────────────────────────────────────────────────┐
│ © 2026 Studio Name · Privacy · Terms    [gh] [x] │
└──────────────────────────────────────────────────┘
```

**When it fits:** product-led sites, apps, single-page marketing sites — anything where the page above already offers every destination that matters. Adding columns to this is padding, not completeness.

### Sitemap Grid

Multi-column link groups for sites with real destination depth: docs, careers, blog, legal, several products. The legitimate form of the pattern the slop checklist flags — earned when the links are real and grouped by visitor goal.

```
┌──────────────────────────────────────────────────┐
│ PRODUCT            COMPANY         RESOURCES     │
│  Features           About           Blog          │
│  Pricing            Careers         Docs          │
│  Integrations       Contact         Status        │
├──────────────────────────────────────────────────┤
│ ◆ Logo        © 2026 · Privacy · Terms   [social] │
└──────────────────────────────────────────────────┘
```

**Rules:**
- Every link resolves — a sitemap grid of ghost links is the exact fabrication the slop checklist treats as critical
- Columns group by user goal, not org chart; 2–4 groups beats 4–5
- One visual bottom line (logo + legal + social) closes the grid — the grid is never the last thing on the page
- Product surfaces (dashboards, tools) don't get this footer; it belongs to marketing/docs sites

**When to avoid:** fewer than ~12 real destinations. The grid's mass is a promise that there's substance behind each column.

### Typographic Bookend

The footer as a brand statement: oversized wordmark or closing line, a handful of links, generous whitespace. The page's final impression is typographic, not navigational.

```
┌──────────────────────────────────────────────────┐
│                                                  │
│   Let's build something                          │
│   worth finishing.                               │
│                                                  │
│   Work · Studio · Contact         [social icons] │
│   © 2026                                         │
└──────────────────────────────────────────────────┘
```

**When it fits:** studios, agencies, campaigns, launches — identity-forward sites where a sitemap grid would read as a template. A closing line carries voice; a link farm doesn't.

### Newsletter-Led

The email capture becomes the footer's primary content, with navigation demoted to a single line below. For products whose retention loop genuinely runs through email.

```
┌──────────────────────────────────────────────────┐
│   Ship notes, monthly. No growth hacks.          │
│   [ you@domain.com            ]  [ Subscribe ]   │
├──────────────────────────────────────────────────┤
│ Product · Pricing · Docs · About · © 2026        │
└──────────────────────────────────────────────────┘
```

**Rules:**
- The promise is specific (what, how often, no what-else) — "Subscribe to our newsletter" is a dead form
- One field (email), visible privacy note, honest success and error states — the form follows the same standards as any other form
- Never the *only* footer content: the one-line nav keeps the page's exits intact
- It must be a real loop — a newsletter that shipped twice in two years shouldn't lead the footer

### Omitted Footer (Product Surfaces)

App shells, dashboards, and tools often need no footer at all — a thin utility line (version, status link, docs, account) pinned below the content is the honest equivalent. A marketing footer inside a product surface is a template leak, not thoroughness.

```
┌──────────────────────────────────────────────────┐
│                  ...app content...               │
├──────────────────────────────────────────────────┤
│ v2.4.1 · Status · Docs · Sign out                │
└──────────────────────────────────────────────────┘
```

**Rules:**
- Utility line carries what an operator might need mid-task: version, environment, status, help — not "Careers"
- If it scrolls with content (not pinned), it's still one line — never a block
- The test: every item should be plausible to click while doing the product's job


## Loading State Patterns

### Skeleton Screen

```
┌─────────────────────────────────────┐
│ ████████████████                    │  ← Title placeholder
├─────────────────────────────────────┤
│ ┌─────┐  ████████████████████████  │  ← Avatar + name
│ │     │  ██████████                 │
│ └─────┘                             │
├─────────────────────────────────────┤
│ ████████████████████████████████   │  ← Content lines
│ ████████████████████████████       │
│ █████████████████                   │
└─────────────────────────────────────┘
```

**Implementation:**
```css
.skeleton {
  background: linear-gradient(
    90deg,
    #e0e0e0 25%,
    #f0f0f0 50%,
    #e0e0e0 75%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
```

### Loading Button State

```
Before:  [  Save Changes  ]
During:  [  ⟳ Saving...   ]
After:   [  ✓ Saved       ] → returns to [Save Changes]
```

**Timing:**
- Show spinner after 100ms delay (avoid flash)
- Show success state for 1500ms
- Return to default state

## Error Handling Patterns

### Inline Field Error

```
┌─────────────────────────────────────┐
│ Email Address                       │
│ ┌─────────────────────────────────┐ │
│ │ invalid-email                   │ │  ← Red border
│ └─────────────────────────────────┘ │
│ ⚠ Please enter a valid email       │  ← Red text, icon
└─────────────────────────────────────┘
```

### Toast Notification

```
                    ┌────────────────────────────┐
                    │ ⚠ Connection lost. Retry?  │
                    │               [Retry] [×]  │
                    └────────────────────────────┘
```

**Behavior:**
- Appears from top or bottom edge
- Auto-dismisses after 5 seconds (unless actionable)
- Stackable (max 3 visible)
- Swipe to dismiss on mobile

### Error Banner

```
┌─────────────────────────────────────────────────┐
│ ⚠ Your session expired. [Sign in]        [×]  │
└─────────────────────────────────────────────────┘
│                                                 │
│              Normal page content                │
│                                                 │
```

**Behavior:**
- Pushes content down (not overlay)
- Persists until dismissed or resolved
- Supports multiple banners (stack)

## Empty State Patterns

### First-Run Empty State

```
┌─────────────────────────────────────┐
│                                     │
│           [Illustration]            │
│                                     │
│        Welcome to Projects!         │
│                                     │
│   Create your first project to      │
│   start organizing your work.       │
│                                     │
│      [+ Create Project]             │
│                                     │
│   or import from template →         │
│                                     │
└─────────────────────────────────────┘
```

### No Search Results

```
┌─────────────────────────────────────┐
│                                     │
│            🔍                        │
│   No results for "xyz123"           │
│                                     │
│   Suggestions:                      │
│   • Check your spelling             │
│   • Try different keywords          │
│   • [Clear filters]                 │
│                                     │
│   Popular searches:                 │
│   react • typescript • api          │
│                                     │
└─────────────────────────────────────┘
```

## Form Patterns

### Inline Validation

```
Password strength:
┌─────────────────────────────────────┐
│ ••••••••••                          │
└─────────────────────────────────────┘
[████████░░░░░░░░] Strong

✓ At least 8 characters
✓ Contains a number
✗ Contains a special character
```

### Multi-Step Form

```
Step 1 of 3: Account Details
[●]────────[○]────────[○]

┌─────────────────────────────────────┐
│ Email                               │
│ ┌─────────────────────────────────┐ │
│ │ user@example.com                │ │
│ └─────────────────────────────────┘ │
│                                     │
│ Password                            │
│ ┌─────────────────────────────────┐ │
│ │ ••••••••••                      │ │
│ └─────────────────────────────────┘ │
│                                     │
│           [← Back]  [Continue →]    │
└─────────────────────────────────────┘
```

**Behavior:**
- Progress indicator shows current step
- Back button available (except step 1)
- Validate current step before proceeding
- Allow skipping optional steps

## Responsive Patterns

### Data Table Adaptation

**Desktop (>1024px):**
```
┌──────┬────────────┬──────────┬────────┬─────────┐
│ Name │ Email      │ Role     │ Status │ Actions │
├──────┼────────────┼──────────┼────────┼─────────┤
│ John │ john@...   │ Admin    │ Active │ [Edit]  │
└──────┴────────────┴──────────┴────────┴─────────┘
```

**Mobile (<640px):**
```
┌─────────────────────────────────────┐
│ John Doe                      [···] │
│ john@example.com                    │
│ Admin · Active                      │
├─────────────────────────────────────┤
│ Jane Smith                    [···] │
│ jane@example.com                    │
│ Member · Active                     │
└─────────────────────────────────────┘
```

### Modal Adaptation

**Desktop:**
```
┌──────────────────────────────────────┐
│                                      │
│    ┌─────────────────────────┐       │
│    │ Confirm Delete?         │       │
│    │                         │       │
│    │ This action cannot be   │       │
│    │ undone.                 │       │
│    │                         │       │
│    │    [ Keep ] [Delete]    │       │
│    └─────────────────────────┘       │
│                                      │
└──────────────────────────────────────┘
```

**Mobile:**
```
┌─────────────────────────────────────┐
│ Confirm Delete?                 [×] │
├─────────────────────────────────────┤
│                                     │
│ This action cannot be undone.       │
│                                     │
├─────────────────────────────────────┤
│    [ Keep ]       [Delete]         │
└─────────────────────────────────────┘
```

## Animation Examples

### Button Press

```css
.button {
  transition: transform 100ms ease-out;
}

.button:active {
  transform: scale(0.97);
}
```

### Page Transition

```css
.page-enter {
  opacity: 0;
  transform: translateX(20px);
}

.page-enter-active {
  opacity: 1;
  transform: translateX(0);
  transition: opacity 200ms, transform 200ms;
}
```

### Reduced Motion Alternative

```css
@media (prefers-reduced-motion: reduce) {
  .page-enter-active {
    transform: none;
    transition: opacity 200ms;
  }
}
```

### Micro-interaction: Toggle Switch

```css
.toggle-thumb {
  transition: transform 150ms cubic-bezier(0.4, 0, 0.2, 1);
}

.toggle[aria-checked="true"] .toggle-thumb {
  transform: translateX(20px);
}
```

## Product-Shape Patterns

Patterns below are *product archetypes* rather than primitives — recurring UI shapes that have become habitual across specific categories. Each includes its canonical exemplars so a new product can choose to commit to, differentiate from, or avoid the shape with eyes open.

### Command Palette (⌘K)

The single most commoditised pattern in productivity tooling. A search-driven action launcher bound to ⌘K / Ctrl-K, surfacing navigation, actions, and search results in one box ranked by recency + frecency. It has become a dev-tool *table stake* — leaving it out is now a design statement.

**Canonical reference:** Linear's ⌘K — inline fuzzy action search, grouped by recent / actions / navigate, shows each action's own keybinding so the palette teaches its shortcuts. The single most-copied implementation.

**Structure:**

```
┌─────────────────────────────────────┐
│ ⌘  Search or run a command…         │
├─────────────────────────────────────┤
│ RECENT                              │
│  ▸  Create issue                    │
│  ▸  Switch to Design team           │
├─────────────────────────────────────┤
│ ACTIONS                             │
│  ⧉  Open inbox           ⌘ ⇧ I     │
│  +  New project          ⌘ ⇧ P     │
├─────────────────────────────────────┤
│ NAVIGATE                            │
│  →  My issues                      │
└─────────────────────────────────────┘
         Esc to close  ↵ to select
```

**Behavioral contract:**
- Opens on `⌘K` / `Ctrl+K` from anywhere, including other modals — one global keybind, never contextual.
- First keystroke narrows; arrow keys move; Enter runs; Esc closes.
- Results are grouped (recent, actions, navigate, search). Headers are labels, not interactive.
- Recency/frecency ranking inside each group — never pure alphabetical.
- Inline results (not a menu that navigates you away) for anything fast to execute.
- Shows its own keybinding next to each action so the palette teaches its own shortcuts.

**Implementation notes:**
- Use native `<dialog>` for focus trapping. Do not rebuild focus management.
- Debounce input (60ms is plenty — users feel under 80ms as instant).
- Virtualise results over ~50 items.
- Preload commands at mount, not on open — the open animation should not wait on JS.

**When to avoid:** consumer products whose audience doesn't live in keyboard shortcuts — mass-market social, rideshare, mobile-first surfaces. Adding ⌘K there is performative.

### Multi-Tenant Workspace Switcher

A top-left (or sidebar-top) switcher that scopes the entire session to one of N workspaces / orgs / projects. Ships with a team avatar, a popover list, keyboard access, and "create new" at the bottom.

**Canonical reference:** Vercel's team + project switcher at top-left — avatar + name + chevron trigger, popover list with current workspace marked, "create workspace" pinned to the bottom of the list. Most developer-facing multi-tenant products use a near-identical version.

**Structure:**

```
┌──────────────────────┐
│ [◆] Acme Inc   ▾     │  ← trigger: avatar + name + chevron
└──────────────────────┘
   ↓
┌────────────────────────────────┐
│ Switch workspace               │
├────────────────────────────────┤
│ ● Acme Inc         acme.app    │
│ ○ Side Project     sbx.app     │
│ ○ Personal         —           │
├────────────────────────────────┤
│ + Create workspace             │
│ ⚙ Workspace settings           │
└────────────────────────────────┘
```

**Behavioral contract:**
- Always in the same screen position — users reach for it reflexively.
- Shows workspace avatar (colour + initial) as identity shorthand across the app.
- Current workspace is visually marked (check, filled dot) — never relies on order.
- Switching is instant route + state swap (not a reload) to feel like changing channels, not re-logging-in.
- "Create workspace" lives at the bottom of the list, never as a separate page.
- Keyboard: trigger should be tabbable; list should support arrow-key navigation.

**Common failure mode:** Hiding the switcher on narrow viewports without a replacement. The correct fallback is a sheet, not a hidden menu.

### API Reference Layout

The three-column (sometimes two-column) documentation shape that dev-tool companies have converged on: sidebar nav on the left, prose + parameters in the middle, runnable code examples pinned right. Every language tab for the same request is available instantly.

**Canonical reference:** Stripe's API docs — the three-column archetype (left nav, centre prose, right code with language switcher). Mintlify productised the same layout as a docs platform, which is why so many dev-tool products now share this shape.

**Structure:**

```
┌────────────┬────────────────────────┬────────────────────┐
│ API        │ Create a customer      │  REQUEST           │
│   Core     │                        │  ┌──────────────┐  │
│   ▸ Balance│ POST /v1/customers     │  │ curl / node  │  │
│   ▸ Charges│                        │  │ python / go  │  │
│   ▪ Custo… │ Creates a new customer │  └──────────────┘  │
│   ▸ Events │ in your account.       │  ```curl           │
│ Connect    │                        │  curl https://…    │
│ Webhooks   │ Parameters             │    -u sk_…         │
│ Errors     │  email       string    │    -d name=…       │
│            │  name        string    │  ```               │
│            │  metadata    hash      │                    │
│            │                        │  RESPONSE          │
│            │                        │  ```json           │
│            │                        │  { "id": "cus_…",  │
│            │                        │    "email": …     } │
│            │                        │  ```               │
└────────────┴────────────────────────┴────────────────────┘
```

**Behavioral contract:**
- Right column is *sticky within its section* — prose scrolls, code examples stay visible for the endpoint currently in view.
- Language tabs are a single global setting — picking Python in one place flips every code block on the page.
- Parameter tables share a uniform shape: name · type · required? · description. No bespoke field layouts.
- Every request example has a matching response example immediately below.
- Search is ⌘K (see above) and returns endpoint hits as the first result group.
- Left nav collapses to a drawer under ~1024px; the right code column collapses into inline tabs.

**Common failure mode:** Rolling a bespoke docs system instead of adopting Mintlify / Docusaurus / Nextra + this shape. The shape is now so expected that deviating reads as amateurism unless there is a specific editorial reason.

### Embed / Preview Card

The rich-preview card shape — a URL or resource reference that unfolds into a small card with title, meta, image, and subtle frame. Originated in link previews (Slack, Discord, iMessage) and now forms the core of block-based editors.

**Canonical reference:** Notion's `/embed` blocks — every external reference (bookmark, file, video, linked database) renders as the same card shape with favicon + domain + one-line description. Block-based editors converged on this via the Slack/Discord link-preview lineage.

**Structure:**

```
┌──────────────────────────────────────────────────┐
│ ┌──────┐  TITLE OF THE LINKED THING              │
│ │      │  One-line description extracted from    │
│ │ 🖼️   │  the target.                            │
│ └──────┘  example.com  ·  Updated 2h ago         │
└──────────────────────────────────────────────────┘
```

**Behavioral contract:**
- Card is clickable as a whole — the bounding box is the hit target, not just the title.
- Favicon/avatar + domain on the same row communicate provenance without a separate "source" label.
- Loading is progressive: title → description → image (image is the last to arrive and must not shift layout).
- Failures degrade gracefully to a plain link (never an empty broken card).
- Action affordances (open, unlink, turn into mention) live in an overflow menu that only appears on hover/focus — never cluttering the resting state.

### Onboarding Progress Shelf

A multi-step setup checklist pinned to the top or right of the app after signup, surfacing the next 3–5 actions required to reach "first successful use". Progress bar included. Dismissible only when complete — re-openable if dismissed early.

**Canonical reference:** Stripe's "integrate checklist" — 5 actions, each taps into the product and completes on real outcome (data flows, not modal closes). The gamified variant (level-ups, reward states) appears in consumer/education products where a child or casual user is the primary audience and the checklist doubles as motivation.

**Structure:**

```
┌─────────────────────────────────────────────┐
│ Get started                         3 of 5  │
│ ████████████░░░░░░░                         │
├─────────────────────────────────────────────┤
│ ✓ Create your first base                    │
│ ✓ Invite a teammate                         │
│ ✓ Connect a data source                     │
│ ▸ Set up an automation           2 min →    │
│ ○ Share your workspace                      │
├─────────────────────────────────────────────┤
│                           Hide for now  ▾   │
└─────────────────────────────────────────────┘
```

**Behavioral contract:**
- Each row is a *complete* action — taps into the product, finishes the step on success, returns the user to the shelf.
- Progress is measured by outcome, not by pages visited ("connect a data source" completes when data flows, not when the modal closes).
- The shelf remembers completion across sessions — never resets.
- Dismissal is soft: "Hide for now" → lives behind a `?` icon or a "Resume setup" link.
- Final step should feel like graduation (confetti, a rename like "You're set up"), not a silent disappearance.

**Common failure mode:** Padding the list with checkbox tasks for their own sake ("Read the docs", "Follow us on X"). Every row must materially move the user closer to real use.

### Gated Admission / Cohort Access

A deliberate "not everyone, not yet" landing surface. Instead of a sign-up form, the homepage presents an application or context-disclosure form, often with a cohort number ("4/7", "1/4 — spring cohort"), numbered progression, and intentionally restrained copy. Reads as exclusive-by-curation, not exclusive-by-friction.

**Canonical reference:** an application form as the homepage — no product description behind it, often with a cohort position visible (e.g. "4/7 — spring cohort"). Common in community products, founder dinners, private clubs; Superhuman's original referral-gated signup is the dev-tool ancestor.

**Structure:**

```
┌─────────────────────────────────────────────┐
│                                             │
│                THE ASSEMBLY                 │
│                                             │
│             Access is considered,           │
│                 not assumed.                │
│                                             │
│                                             │
│    ┌──────────────────────────────┐         │
│    │  Tell us who you are.        │         │
│    │                              │         │
│    │  [ Name                   ]  │         │
│    │  [ What brings you here  ]   │         │
│    │  [ Who referred you      ]   │         │
│    │                              │         │
│    │            [ Apply   ]        │         │
│    └──────────────────────────────┘         │
│                                             │
│                       spring cohort · 4/7   │
│                                             │
└─────────────────────────────────────────────┘
```

**Behavioral contract:**
- Homepage *is* the form. No marketing page behind it.
- Progress markers (4/7, cohort dates) imply scarcity without shouting it.
- Copy is short, declarative, and refuses to explain the product in full — the gate is the value proposition.
- Submission returns a quiet acknowledgement + timing expectation ("We review applications weekly"), never an immediate confirmation.
- No social-login shortcuts. The act of writing the form *is* the signal.

**When to avoid:** Anything that needs mass distribution, self-serve onboarding, or clear upfront value disclosure to justify effort. If the product is a tool you can describe in one screenshot, gating is performative.

### Spacebar Peek Preview

Borrowed from macOS Finder: a single spacebar press on any selected item in a list or grid opens a full-size preview overlay, no navigation, no modal ceremony. Second spacebar (or Esc) closes it. Arrow keys move between items while the preview stays open — the preview window swaps content, not position.

**Canonical reference:** macOS Finder. On the web, file managers and design-asset libraries have begun to port the gesture directly. Rarely seen — its presence signals "we built for power users".

**Structure:**

```
Grid state:               With peek open:
┌───┬───┬───┬───┐         ┌─────────────────────────┐
│   │   │   │   │         │                         │
├───┼───┼───┼───┤         │                         │
│   │ ▪ │   │   │  Space  │       [ full-size       │
├───┼───┼───┼───┤  ────►  │         preview ]       │
│   │   │   │   │         │                         │
└───┴───┴───┴───┘         │   Esc / Space to close  │
                          └─────────────────────────┘
     ← → cycles selection behind the preview
```

**Behavioral contract:**
- `Space` toggles the preview for the focused item. `Esc` also closes.
- Arrow keys continue to navigate the underlying list — the preview updates in place, never animates a new modal.
- Preview is read-only. Any action (rename, delete, open) exits peek mode first.
- Works equally on keyboard-focused items and hover-focused items — mouse users can hover + space.
- Loading is instant from cache when possible; otherwise a skeleton shape matching the asset type (image, document, video) renders within ~50ms.

**When to avoid:** Consumer lists where users don't hold keyboards (mobile-primary contexts, public kiosks). On touch, replace with long-press preview — never hide the affordance without a direct replacement.
