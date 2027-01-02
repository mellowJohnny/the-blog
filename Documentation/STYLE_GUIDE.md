# Style guide — public pages and the CMS

**Scope:** the public pages at the repo root (Home, About, the review pages,
Search (the page and the nav's slide-out), Lockout, The Junk Wax Years, Timeline, Browse By Set, The Wax
Museum) and the parts of `styles/styles.css` and `scripts/*.js` that draw
them. The CardStack CMS under `/cms` has its own section, "The CMS", near the
end; everything before it is about the public pages. The `/cms` HTML
conventions (head order, script placement) are in `CMS_GUIDE.md`.

**This guide is binding.** Any new or changed public-page markup, CSS or
script-built HTML follows it. A deviation needs the site owner's approval
first, and an approved one is recorded here. Run the style check before
calling a UI change done (see "The style check" below).

The rule behind every section: **reuse what exists before writing anything
new.** If a heading, colour, size or component is already defined, use it. If
nothing fits, stop and propose an addition to this guide. Don't invent a
one-off value for one page.

## Colours

Use the `:root` tokens in `styles.css`. Don't type a colour value into a rule.

| Token | Value | Use |
|---|---|---|
| `--color-page-bg` | `rgb(228, 241, 250)` | Page background |
| `--color-nav-shelf` | `rgb(211, 232, 247)` | The desktop nav's dropdown panels, and the year picker's set shelf (at 70%, frosted, on mouse devices) (owner-approved 2026-11-21) |
| `--color-text` | `#000` (black) | Body text: intros, review and post bodies |
| `--color-text-dark` | `rgb(11, 62, 100)` (navy) | h2 and h3 headings, card titles, modal titles, the checklist filter labels |
| `--color-heading-outline` | `rgb(2, 70, 153)` | Nav links, footer band, masthead text outline |
| `--color-link` | `#176693` | Links in content, and focus outlines on the light page. 5:1 or better on every light background; the old `#3FA7D6` was only 2.2:1 (owner-approved 2026-11-14) |
| `--color-link-light` | `#3FA7D6` | The old link blue, kept for highlights on dark backgrounds (the scores ticker's label and focus outlines, footer link hover) and the desktop nav's hover/focus lift, where a dark blue would vanish or barely change the navy (owner-approved 2026-11-14) |
| `--color-byline` | `#555` | Bylines (author, date, reading time) |
| `--color-input-border` | `rgb(85, 174, 233)` | Input borders, result dividers |
| `--color-image-border` | `rgb(22, 86, 138)` | Image borders |
| `--color-masthead-bg` | `rgb(44, 82, 137)` | Masthead fallback background |
| `--color-accent-hover` | `#e551f5` | Link hover accent |
| `--color-white` | `#fff` | Text on dark backgrounds (footer, phone menu, buttons, Flip pills); card, modal and menu backgrounds |
| `--color-button` | `#256386` | Button fills, breadcrumb links |
| `--color-red` | `#a83232` | The site's one red: rookie-card notes (the CMS also uses it for required marks and delete buttons) |
| `--color-content-bg` | `rgb(212, 233, 241)` | The `.blog-entry` content box |
| `--color-masthead-text` | `rgb(252, 252, 245)` (cream) | "Junk Wax Hockey" masthead text, page and checklist modal |
| `--color-grey-dark` | `#444` | Dark grey text: modal ×, pagination page count, viewed Timeline year |
| `--color-grey` | `#666` | Muted text: notes, breadcrumb separators and current page, disabled links, viewed cards |
| `--color-grey-light` | `#ccc` | Light borders and dividers |
| `--color-surface-muted` | `#eceff1` | Muted backgrounds: viewed Timeline cards, missing-image placeholders |
| `--color-starburst` | `#ffd23f` (comic yellow) | The McFarlane page's "Chase!" starburst only (owner-approved 2026-11-10) |
- **Body text** is black (`--color-text`) everywhere, in the content boxes
  as well as on the page background.
- **Three greys only.** Pick dark, mid or light; don't add an in-between
  shade.
- **Translucent black or white** (`rgba(0, 0, 0, a)`, `rgba(255, 255, 255, a)`)
  is allowed for overlays, sheens and dividers on dark backgrounds. A
  translucent site colour uses `color-mix()` on its token, for example
  `color-mix(in srgb, var(--color-text-dark) 85%, transparent)`.
- A new colour needs a new token, added here first.

## Fonts

Four families, all self-hosted (see `FRONTEND.md`, "Typography / fonts"). No
other family, and no Google Fonts link.

| Family | Use | Weights |
|---|---|---|
| Source Sans 3 | All text and every heading | 400, 700 (and their italics) |
| Nunito | Wayfinding only: nav, footer, year picker, Flip pills | 200, 600 |
| Bebas Neue | The "Junk Wax Hockey" masthead only | 400 |
| Special Elite | Review set details and `.caption` only | 400 |

- The public pages' `body` defaults to Source Sans 3, so text that sets no
  font still gets the right one. Still name the family on components that
  need a specific one; don't rely on the default for Nunito, Bebas Neue or
  Special Elite.
- Always write the full stack with the fallback face, for example
  `'Source Sans 3', 'Source Sans 3 Fallback', sans-serif`.
- Ask only for a weight the family has. A 600 Source Sans 3 renders as 700;
  write 700.
- Form controls don't inherit the page font: give every `input`, `select`,
  `textarea` and `button` a font family explicitly.

## Type scale

| Role | Size | Notes |
|---|---|---|
| h1 page title | 34px | One per page. Black. Shared rule `.intro h1, .header-style h1, #card-intro h2`. |
| h2 section heading | 26px, 22px at 600px and below | Navy. Shared rule `.blog-title, #timelineTitle, .browse-col-heading`. |
| h3 sub-heading | 20px | Navy. Shared rule `.player-search-set-name, .browse-season-heading, .site-search-section`. |
| Card title | 16–18px | Navy, inside small cards and modals only. Approved: `.wax-museum-name`, `.timeline-back-title`, `.timeline-heading`, `.checklist-modal-title` (22px, the modal's own title), `.checklist-modal-group-title`, `.set-details-name`, `.worth-item-name` (18px, an h3 under the set's h2: each What's It Worth? entry's name, owner-approved 2026-12-13, an h3 since 2026-12-14). One exception to navy: `.wax-museum-band` (16px Nunito, white on a navy band across the card top), the Wax Museum pack name; the McFarlane page uses the same band, as a plain `<p>`, for the series (owner-approved 2026-11-14). |
| Body text | 18px | Intros, review and post bodies. |
| Small text | 16px | Bylines and captions may use it; details lists. |
| Secondary text | 15px | Footer links, breadcrumbs, checklist cards, Timeline lists. |
| Fine print | 12–14px | Labels (`.footer-heading`), pills, notes, the copyright line and the footer disclaimer under it. |

- **px only.** No `rem` or `em` sizes: they compound inside nested elements
  and drift off the scale.
- **Icon glyphs** (the ☰ menu button, the × close, the ▾ dropdown arrow, the vote tiles' thumbs) are
  sized to fit their control, not to the text scale.
- **A new heading joins a shared rule.** Add its selector to the h2 or h3
  rule; give it its own rule only for margins and alignment. Never give a
  heading its own font size or colour. The approved card and modal titles
  above are the only exceptions; a new one is approved here first.
- On a review page the h1 is the set name in the set details,
  `h1.set-details-name`: 20px Special Elite, bold, not the 34px page-title
  style, so the set details look as they always have (owner-approved
  2026-11-11). The category intro above it stays a 34px h2 on purpose. The
  build also writes the set name into a hidden `#pageHeader` h1 for crawlers
  that don't run JavaScript; `wax.js` removes that one when the set loads, so
  the rendered page has exactly one h1.

## Headings

- One `h1` per page, then `h2`, then `h3`. Never skip a level. Pick the tag
  for its place in the outline, and let the class set the look.
- A heading-looking element uses a heading tag, not a styled `div`.

## Components to reuse

| Need | Use | Don't |
|---|---|---|
| Page title block | `.header-style` with an `h1`, or an `h1` inside `.intro`. Both get the same spacing from the shared rules: 13px below the nav (25px below breadcrumbs, from the trail's bottom padding), about 23px to the intro text, at every width. | A new title wrapper, or per-page title margins |
| Intro paragraph | `<div class="intro"><p>…</p></div>` inside `.flex-container`. Directly under a `.header-style` heading it gets the shared spacing rule. | Bare text in the intro div, or a per-page intro padding rule |
| Content box (review, post, essay) | `.blog-entry` | A new boxed container |
| Byline | `.byline` (dark grey, regular, not italic) | `<strong><i>` |
| Image caption | Italic, `<em>` or a caption class | Bold italic |
| Button | `.input-button` (the shared "Buttons" block) | A new button style or inline style |
| Flip hint on a card | The shared Flip pill (`.timeline-hint`) | A new pill |
| Vote control | `.vote-btn` scoreboard tiles: a white card with the thumb, label and count stacked, a blue outline on hover or focus, and after a vote the chosen tile tinted with a blue border while the other dims (owner-approved 2026-12-01) | A pill-shaped vote button, or a new vote style |
| The current item in a picker (year, decade, set) | `aria-current="page"` on a non-link element (`"true"` on a decade, which isn't the page itself), which the shared filled-pill rule (`--color-button`, white text, 6px corners) styles in the year picker and the set shelf, with a 2px outline under `forced-colors: active` | Bold or a darker colour alone, which is easy to miss in a picker that wraps |
| Breadcrumbs | `#breadcrumbs` filled by `renderBreadcrumbs()`, with its `BreadcrumbList` structured data, on pages below a section only: the review pages and Lockout. Top-level pages have none on purpose (owner decision, 2026-11-07): a "Home › Page" trail adds nothing, and breadcrumbs aren't a ranking factor. | Breadcrumbs on a top-level page |
| Back to top | `<a href="#top" class="back-to-top">` (inline SVG arrow, `aria-label="Back to top"`) before `</body>`, plus `<span id="top" class="back-to-top-sentinel">` first in `<body>`: a floating, semi-transparent navy circle in the bottom-right corner that shows once the page is scrolled (CSS scroll-state query, with `initBackToTop()` in helper.js as the fallback) and smooth-scrolls up unless the visitor reduces motion. `initBackToTop()` also handles the click, scrolling up without following the `#top` link: following it would add a history entry, so the browser's Back would return to the bottom of the same page instead of the previous page. The link stays as the no-script fallback. Long card pages only: The Wax Museum, the Timeline and the McFarlane page (owner-approved 2026-11-11). | A per-page scroll-to-top script, or a scroll listener |
| Scores ticker | The `#nhlTicker` block, on the hockey content pages. Home and The Wax Museum have none on purpose (owner decision). | Adding it to Home or the Wax Museum |
| Loading spinner | `showSpinner()` (helper.js) around every fetch a visitor waits on; call the function it returns when the fetch settles, success or failure. No argument gives a small card centred on the screen, with no screen wash (page loads; owner decision, 2026-11-08). Passing a modal's body element puts the same ring inline in that body. It appears only after 500ms, so fast loads never flash it. Under the ring, a random phrase from `SPINNER_PHRASES` types out letter by letter behind a blinking block cursor in the text colour and changes every 2 seconds; add new phrases to that list. On touch devices it also shows after a tapped link that leaves the page (`showNavigationSpinner()`), so a new link needs no code of its own; a link a page handles in JavaScript must call `preventDefault()`. Error messages still go in the page's own status element. Content that is already on screen (the pre-rendered All Sets list) refreshes with no spinner. | "Loading..." text, a blank wait, a page-specific spinner copy, or an overlay stacked on a modal |
| Section divider | `.browse-season-heading`'s underline or the result divider | Ad hoc `<hr>` styling |
| Recent searches | `.site-search-recent-chip` (siteSearch.js, in the search slide-out and on the search page): white pill buttons with a 1px `--color-grey-light` border and 6px corners (the year picker's pill radius), 16px Source Sans 3, the border turning `--color-link` on hover or focus, under an h2 "Recent searches" with a link-style Clear button on the right (owner-approved 2026-12-28) | A new chip or tag style |
| Price list | `.worth-items` (What's It Worth?): one page per season with items, reached through the Set-O-Matic year picker (`worthPickerHtml()`, the review pages' pills, one per season with items; the hub opens on the oldest season, its pill current). A season page's h1 names the season; per set a linked h2 (`.worth-set-name`, the shared h2 rule, no divider), then a list of entries (owner-approved 2026-12-14). Each entry is a grid row: a 3:4 image 100px wide (80px on phones, the shared "No image yet" box when there's none) on the left, framed with a 2px `--color-input-border` line instead of the navy image border, which reads too dark on the photos' white backdrops (owner-approved 2026-12-14), with the review pages' drop shadow; on the right its `h3.worth-item-name` and a `dl.worth-details` of small grey labels beside their values, prices in tabular figures (owner-approved 2026-12-13). | A table with an image column, or a new card style |

## Markup rules

- **No inline `style=""`** in HTML or in script-built HTML. Use a class.
  Script may set a computed value through `element.style` (for example a
  measured height); fixed looks belong in CSS.
- **No `<i>`, `<b>` or `<font>` for looks.** Use a class, or `<em>`/`<strong>`
  when the meaning is emphasis.
- **Absolute links to site pages.** Every link (`href`) to a page on this
  site starts with `/`: `/` for Home (never `/index.html`, which puts
  the file name in the address bar), `/theJunkWaxYears.html`,
  `/reviews/<slug>/`, never `index.html` or `../index.html`. This applies to
  static HTML and to links built in scripts; script, stylesheet and image
  paths (`src`, `<link href>`) use the same `/…` form. Generated review pages sit one
  folder deeper (`/reviews/<slug>/`), so a relative link that works on a
  root page breaks there. External links (`https://…`), in-page anchors
  (`#…`) and `mailto:` are fine as they are. The style check flags any
  other relative `href` (`relative-link`).
- **Head order.** Every public page starts the same way: `<!doctype html>`
  (lowercase), `<html lang="en-ca">`, then in `<head>`: `<meta charset>`,
  the viewport `<meta>`, the three favicon links (`/favicon.ico`,
  `icon-192.png`, `apple-touch-icon.png`, one attribute per line), then the
  title, description, canonical and social tags. (`waxReviews.html` has no
  canonical in its head on purpose; each set's is set per page.)
- **New public pages** copy an existing page's head and skeleton: the same
  head order, masthead, `nav`/`footer` markers with `data-nav-page`, the
  ticker block where the page has one, and the analytics loader (see
  Analytics below).

## Analytics

Every public page loads Google Tag Manager (container `GTM-T8TJF7RQ`)
only after the window `load` event, so it never competes with the page's
own content while it loads. Google Analytics (property `G-JMGVGK09QX`) is a
tag inside that container, not code on the page. Use exactly this block in
the `<head>`:

```html
<!-- Google Tag Manager - loaded after the page so it never slows it down -->
<script>
  window.addEventListener('load', function() {
    var g = document.createElement('script');
    g.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-T8TJF7RQ';
    g.async = true;
    document.head.appendChild(g);
  });
</script>
```

and, in the page's main inline script, the queue. Its `js` entry is what
starts the container's page-load triggers when the library arrives:

```js
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
```

- No `<script async src="…googletagmanager…">` tag: it starts downloading
  during page load. The style check flags it (`analytics-loader`).
- No other tracking or third-party tag, on a page or added in the Tag
  Manager container, without the owner's approval.
- `/cms` pages carry no analytics.

## Known traps

- **`.flex-container div`** is a bare descendant selector: it forces every
  `div` inside `.flex-container` to 1000px with 15px padding and 5px margin.
  A new `div` there needs a reset that outranks it (for example
  `.flex-container .byline`), or use a non-`div` element.
- **`#pageHeader`** is shared by the review pages and Lockout; a rule for one
  hits the other.
- **Form controls** fall back to the system font unless given one (see Fonts).

## The CMS

**Scope:** the 19 CardStack CMS pages that use the shell (the Dashboard,
every list, edit and create page, and Images; see `CMS_GUIDE.md`, "The cardStack
shell"). Not covered: `smsAdmin.html` (the Autobus tool, with its own
brand), `rinkRunner.html` (the game) and `whatsItWorth.html` (a public page
in its dark deploy, so it follows the public rules above).

The public-page rules above don't bind the CMS, and the style check skips
CMS selectors. This section is the reference for the CMS redesign and for
any new CMS page, and the same rule applies: **reuse what's here before
writing anything new**, and record a new pattern here when the owner
approves it. The visual reference is the owner's "CardStack CMS home – left
rail mock-ups" design canvas (a private claude.ai artifact).

**Desktop only.** The CMS is designed for windows 1280px and wider. There is
no tablet or phone layout, and none is planned.

### The frame

| Part | Element | Look |
|---|---|---|
| Header bar | `<header class="cms-bar">` | `--color-masthead-bg` band, 10px 24px padding. "CardStack CMS" (`.cms-bar-name`) in Bebas Neue 30px, linking to the Dashboard; "View live site" and "Exit" (`.cms-bar-links`) in Nunito 600 15px, both `--color-masthead-text` |
| Shell | `<div class="cms-shell">` | A grid with named areas `"rail work"`: a 260px rail and the rest for the work area; at least the window's height |
| Rail | `<nav class="cms-rail">` | The page background (`--color-page-bg`) shows through. Sticky, scrolls on its own if it's taller than the window. Nunito 600 16px |
| Work area | `<div class="cms-work">` | White, 24px 32px 48px padding. Holds the page's `<main>` and footer |
| Below 1360px | | Rail 180px, work-area side padding 20px, so the 1000px TinyMCE editor fits at 1280px |

The rail's entries are 8px 14px pills with 8px corners in
`--color-text-dark`; hover fills them with `--color-nav-shelf`. The current
section has `aria-current="page"` and the filled pill (`--color-button`,
white text), the same idea as the public year picker, with a 2px outline
under `forced-colors: active`.

Each group (Content, Media, Tools, Previews) is a collapsible
`<details class="cms-rail-group">`. Its heading is the
`<summary class="cms-rail-heading">`: 12px uppercase in `--color-byline`
with 1px letter spacing, and a chevron just after the text (owner's choice)
that points down when the group is open and right when it's collapsed. A
group's links are indented, with a 2px `--color-nav-shelf` line down their
left, so they read as children of the heading. Dashboard, which has no group, stays a plain
entry at the top. The groups you collapse are remembered in this browser
(`localStorage` `cmsRailCollapsed`, no expiry), but the group holding the
current page always opens, so its highlighted entry stays visible. The
summary holds plain text only: no heading element inside it.

### Colours and type

- **Colours** come from the same `:root` tokens as the public pages. The CMS
  uses: `--color-masthead-bg` and `--color-masthead-text` (the bar),
  `--color-page-bg` (the rail; panels use it mixed 30% with white),
  `--color-white` (work area, text on filled buttons), `--color-nav-shelf`
  (hover, panel, row and table borders), `--color-button` (primary
  actions, the current rail entry, "All clear"), `--color-text-dark`
  (headings, rail text, outlined buttons), `--color-byline` (dates, notes,
  rail group headings, table headers), `--btn-secondary-border` (outlined
  action and Run buttons), `--color-link` (record links),
  `--color-input-border` (form fields) and `--color-red` (required marks,
  delete buttons, problem counts).
- **Source Sans 3** for everything in the work area: headings, labels,
  forms, tables. **Nunito 600** for wayfinding: the bar links, the rail, the
  "+ New …" links and the Dashboard's action buttons. **Bebas Neue** for the
  CardStack CMS name only. Nunito is self-hosted at 200 and 600 only: don't
  ask for 700 (the browser fakes a bold).
- **Sizes** in px, from the public type scale: h1 34px, h2 20px in Dashboard
  panels, body and form text 16–18px, table headers 13px.

### Components

| Need | Use |
|---|---|
| Page heading | One `h1` per page, then `h2`, `h3`; no skipped level. On the Dashboard, `.dash h1` (34px) and `.dash h2` (20px), both navy |
| Link to a section's create page | `<p class="cms-new-link">` under the list page's heading, "+ New …" (Nunito 600) |
| Dashboard content width | `.dash`: at most 960px, centred in the work area |
| Two blocks side by side | `.dash-columns`: a wrapping flex row, 24px gap, each child `flex: 1 1 400px` (border-box), so they share the width and wrap rather than squeeze |
| A row of start/create actions | `.dash-actions` holding `a.dash-action` (outlined: `--btn-secondary-border` 1px, 10px corners, at least 44px tall, Nunito 600 16px); one `.dash-action-primary` (filled `--color-button`, white) per row, first |
| A boxed group of tools | `.dash-panel`: `--color-page-bg` mixed 30% with white, 1px `--color-nav-shelf` border, 12px corners, 20px padding; its heading row (`.dash-panel-head`) puts the h2 left and one button right |
| A list of runnable checks | `ul.dash-checks` of `li.dash-check` rows: an h3 (16px, black) over a 14px `--color-byline` summary (`role="status"`; `.dash-ok` / `.dash-bad` for the result), a compact `.input-button.btn-secondary` "Run" on the right, and a `<details>` ("Details") under the row for the full results, scrolling past 420px |
| A list of records | `table.dash-recent`: full width, 15px; uppercase 13px `--color-byline` column headers; 1px `--color-nav-shelf` row dividers, none under the last row; each row's title is a `th scope="row"` holding an underlined `--color-link` link to its edit page |
| Header bar links | "View live site" and "Exit" are underlined |
| A small note or status line | `.dash-note` (16px `--color-byline`); a status that updates gets `role="status"` |
| Button | `.input-button`, as on the public pages |
| Alert or confirm | `cmsAlert()` / `cmsConfirm()` (`helper.js`), never the browser's `alert()`/`confirm()` |
| Pop-up | `.modal` or `.preview-modal`: `position: fixed`, so it covers the whole window from inside the shell |
| Help for one form field | An "i" toggletip next to the field's label, never a hint under the field: see "Field help" below |

### Field help: tooltips, not text under the field

**Rule:** help for a single form field goes in an "i" toggletip next to its
label: an 18px `--color-button` circle with a white "i" (`.cms-hint-btn`).
It shows the hint (`.cms-hint`) on hover, on keyboard focus and on click,
and closes with Escape, a click elsewhere, or (if it was hovered) when the
pointer leaves. Never put a grey `<small>` hint under a field.

Markup, the same on every form page:

```html
<div class="cms-field">
  <div class="cms-field-label">
    <label for="wpPrice">Price</label>
    <button type="button" class="cms-hint-btn" interestfor="wpPriceNote" popovertarget="wpPriceNote"
      popovertargetaction="show" aria-label="About price" aria-expanded="false">i</button>
    <span popover="hint" id="wpPriceNote" class="cms-hint" role="tooltip">As printed, e.g. 50¢ or $1.99</span>
  </div>
  <input type="text" id="wpPrice" aria-describedby="wpPriceNote">
</div>
```

- **The field is a `div.cms-field` with `<label for>`**, not a wrapping
  `<label class="cms-field">`. A wrapping label with a button inside would
  name the button instead of the input.
- **Radio groups:** the button and hint go inside the `<legend
  class="cms-field-label">`, wrap the legend's text in a `<span>`, and the
  `<fieldset>` gets `aria-describedby`. **A field with no control** (such as
  the SEO "Page title" note) puts them beside its `<h3>`.
- **The hint sits right after its button.** The button's `aria-label` is
  "About <field name>". The control keeps `aria-describedby` pointing at the
  hint, so screen readers still read it.
- **`initCmsHints()` (`cmsShell.js`, run by `renderCmsShell()`) adds the
  rest.** It keeps `aria-expanded` in step with the hint, and outside Chrome
  and Edge it loads the vendored `scripts/vendor/interestfor.min.js`
  polyfill. Where `popover="hint"` isn't supported (Safari) it opens the hint
  as `popover="auto"`. Placement uses CSS anchor positioning; a browser
  without it shows the hint centred.

**What stays visible:** status lines that change as you work (a linked wax
pack's "Links to …", the slug's page path, character counts, "Last saved"),
section-level notes (`p.cms-form-note`) and the instructions inside the
checklist PDF drop zone.

### Markup

- The shell markup is the same on every page: copy it from
  `cms/wlcms.html`. The skip link goes to `#content` (the work area) with
  no `tabindex`, so a click inside the work area doesn't reset the Tab
  start point.
- Landmarks: the header bar, the two navs (the bar's `aria-label="Site"`,
  the rail's `aria-label="CMS"`), one `<main>` and the footer. Don't add
  `aria-labelledby` to a `<section>`: it turns each one into a landmark.
- New CMS markup uses classes, not inline `style=""`. Older pages still have
  some (the pickers' link tables, for example); each goes when its section
  is redesigned.
- Rail entries come only from `CMS_RAIL` in `cmsShell.js`; a page never
  writes its own rail links.

### Before calling a CMS change done

1. Colours are tokens, fonts and weights are from the list above, sizes are
   px on the scale.
2. Checked in a browser at 1280px and 1440px: nothing scrolls sideways
   (including the pages with the editor), and the current rail entry is
   right.
3. The page still has one `<main>` and no skipped heading level.
4. Field help is an "i" toggletip ("Field help" above), not text under the
   field.

## The style check

`tools/styleCheck/check.mjs` checks the mechanical rules: colours outside
`:root`, font families, sizes and weights off the scale, headings styled
outside the shared rules, inline `style=""`, `<i>`/`<b>`/`<font>`, relative
links, skipped heading levels in static HTML, the head order (lowercase
doctype, then charset, viewport, favicons and title), and the analytics
loader (an old-style `async` tag, or a page with no window-load loader). It is run by hand and is
never part of the Amplify build.

- `node tools/styleCheck/check.mjs` checks only the lines changed since the
  last commit (and new files). Run it before calling a change done; it must
  report no findings.
- `node tools/styleCheck/check.mjs --all` reports every violation in scope:
  the backlog of known deviations below.

The allowed values (type scale, fonts, CMS-only selectors it skips, approved
heading classes) live in `tools/styleCheck/config.json`. When this guide
changes, change that file with it. It can't see script-built heading levels
or what a page looks like, so the browser check in the list below still
applies.

## Before calling a UI change done

1. Every colour is a token, every font is one of the four, every size is on
   the type scale.
2. Every heading uses a shared rule, and the outline has no skipped level.
3. No inline styles, no `<i>`/`<b>` for looks, links are absolute.
4. Checked in a browser at 1300px and 390px: nothing scrolls sideways, and
   it looks like the neighbouring pages.
5. The style check passes for the changed files.

## Approved deviations

Self-contained components the owner approved on 2026-11-06 to keep their own
palette and sizes. They follow their own internal rules instead of the
tokens and type scale above, and the style check skips them (the
`approvedComponentPrefixes` list in `tools/styleCheck/config.json`).

- **The NHL/PWHL scores ticker** (`#nhlTicker`, `.nhl-ticker`, `.nhl-chip`,
  `.ticker-*`): a dark strip with its own greys, white text and league
  colours, sized to fit 40px.
- **The NHL game modal** (`.nhl-game-*`, `.nhl-linescore`, `.nhl-team-stats`,
  `.nhl-goal-*`, `.nhl-video-*`, `.nhl-recap`): modelled on nhl.com's game
  page, with its own score, badge and tab styles.

New work on these components stays consistent with the component itself.
Anything outside them follows the guide.

## Known deviations still to fix

None. Every item from the 2026-11-06 consistency review is fixed, and
`check.mjs --all` reports no findings (2026-11-07). Keep it at zero: a new
finding is a regression to fix, not a new baseline.
