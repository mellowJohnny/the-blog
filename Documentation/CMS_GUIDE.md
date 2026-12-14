# CMS Guide

There are two separate authoring tools under `/cms`, both gated by
Cognito login (see `AUTH.md`): **cardStack** (blog posts + card set
reviews) and the **Autobus Messaging Platform** (SMS broadcast tool,
unrelated to blog content, for a cycling club).

The CMS is used at desktop widths only. The cardStack shell (below) is
designed for 1280px and wider and has no phone layout. `smsAdmin.html`'s
two-column form/results layout still has the mobile support it got via
the site's shared `@media (max-width: 600px)` breakpoint — see
`FRONTEND.md`'s "Mobile / responsive design" section for the gotchas
from that pass (missing viewport meta tags, a descendant-selector CSS
trap, table display-role quirks).

The CMS's look (shell, rail, Dashboard, colours and type) is described
in `STYLE_GUIDE.md`'s "The CMS" section.

## HTML conventions for `/cms` pages

All the pages under `/cms` (10 at the time; 20 now, after the wax pack,
Sportspicks, Money Wax and Rink Runner pages were added and `admin.html`
was folded into the Dashboard in late 2026) were brought into a consistent structure on
2026-09-03 (script placement, `<head>` element order, dead code). This
is the convention to follow for any new `/cms` page or edit to an
existing one. **This is scoped to `/cms` specifically** — the public
pages at the repo root (`index.html`, `waxReviews.html`, etc.) have
their own established head structure (SEO meta tags, Core Web Vitals
image preload, `lang="en-ca"`) that wasn't part of this pass and
shouldn't be forced to match.

**`<head>` element order** (see any current `/cms/*.html` file as a
reference, e.g. `cms/wlcms.html`):

1. `<script src="/scripts/auth.js"></script>` — first, so the
   Cognito-gate redirect fires as early as possible.
2. `<meta charset="utf-8">`
3. `<meta name="robots" content="noindex, nofollow">`
4. `<title>` — inside `<head>`, not floated between `<html>` and
   `<head>` (that pattern existed on 9 of the 10 pages pre-cleanup;
   it's invalid HTML even though browsers tolerate it).
5. Favicon block — exactly one, the same three links as the public
   pages (`/favicon.ico` with `sizes="16x16 32x32 48x48"`,
   `/images/icons/icon-192.png`, `/images/icons/apple-touch-icon.png`;
   see `FRONTEND.md`'s "Favicons and home-screen icons"). Copy it from
   any existing `/cms` page. The CMS used to load a separate `favicon2`
   set from S3 (`img/favicon2.ico` is still there, unused); all 17 pages
   now use the repo's files.
6. `<link rel="stylesheet" href="/styles/styles.css">` — this also
   brings the fonts: since 2026-11-05 every font is self-hosted and
   declared in `styles.css`, so `/cms` pages no longer have a Google
   Fonts block (it was removed from all 13). The CMS uses the site's
   families only: Source Sans 3 for text (including the SMS masthead,
   text areas, the SEO description box and the empty-list messages,
   which used Arial, Consolas, Fira Code or `monospace` until then),
   Nunito and Special Elite where the shared styles use them.
7. Page-specific `<script>` tags, in this order: any external library
   (e.g. TinyMCE), then this site's own `<script src="/scripts/...">`
   tags, then any inline `<script>` block. All of it lives inside
   `<head>` — none of these pages should have a `<script>` tag
   after `</head>` or at the bottom of `<body>` anymore (`smsAdmin.html`
   and `wlcms.html` both used to do this before the cleanup).

An inline script that touches the DOM (e.g. the `renderCmsShell()` call
that fills the rail) still needs to run *after* the DOM is parsed even
though it now lives in `<head>` — wrap it in
`window.addEventListener('load', () => { ... })`, the same pattern
already used for `fetchCopyrightYear()` on every page.

**Other conventions**:

- `<html lang="en">` on every page (not `en-ca` — that's specific to
  the public pages).
- Void elements (`<meta>`, `<link>`, `<br>`, `<img>`, `<input>`) are
  not self-closed — no trailing `/>`. `smsAdmin.html` was the one
  holdout using XHTML-style self-closing tags; it's been normalized to
  match the other 9.
- Every cardStack page uses the shell markup described in "The cardStack
  shell" below (skip link, `.cms-bar` header, `.cms-shell` with the rail
  and the `.cms-work` area). The exceptions are `smsAdmin.html` (its own
  Autobus masthead and links), `rinkRunner.html` (the old banner and
  CMS nav) and `whatsItWorth.html` (a dark-deployed public page, so it
  keeps the public page's own skeleton).
- One `<main>` per page. Pop-ups (`.modal`, `.preview-modal`) are
  `position: fixed`, so they can sit inside `.cms-work` and still cover
  the whole window.
- No dead `<script src="...">` tags for scripts the page doesn't
  actually call into, no commented-out markup left in place "just in
  case," no `id="..."` attributes with no CSS rule or JS reference
  pointing at them.

**Formatting**: indentation and whitespace are normalized with
Prettier (`npx prettier@3 --html-whitespace-sensitivity css
--tab-width 2 --embedded-language-formatting off <file>` — the last
flag matters, since Prettier's default HTML formatter reformats
JavaScript *inside* `onclick`/`onload` attribute values, which is out
of scope for an HTML whitespace pass). Prettier's HTML parser is
stricter than a browser and will hard-error on things browsers
silently auto-correct (an unclosed `<div>`, a stray closing tag with
no matching open tag) — that's a feature, not a nuisance: it's how an
unclosed masthead `<div>` and several stray closing tags were found
across these files. If Prettier errors on a `/cms` page, don't work
around it — the underlying markup is genuinely broken and should be
fixed the same way. Note Prettier self-closes void elements by
default (`<meta ... />`); post-process its output to strip the
trailing `/` to match the no-self-closing convention above, e.g.:
```
sed -E 's#<(meta|link|br|img|input|hr)([^>]*)\s*/>#<\1\2>#g'
```

## cardStack — blog & card set authoring

Entry point: `cms/wlcms.html`, the **Dashboard** and the landing page
after login (see "The Dashboard" below).

### The cardStack shell

Every cardStack page (16 of them: the Dashboard plus each section's
list, edit and create pages) shares one frame, added in December 2026 as
phase 1 of the CMS redesign:

1. A skip link (`.skip-link`, "Skip to content") pointing at `#content`.
2. `<header class="cms-bar">`: "CardStack CMS" (links to the Dashboard),
   then "View live site" (opens `/` in a new tab) and "Exit" (`/`).
3. `<div class="cms-shell">`, a two-column grid: `<nav class="cms-rail"
   id="cmsRail" aria-label="CMS">` on the left, and `<div
   class="cms-work" id="content">` holding the page's own `<main>` and
   its footer on the right.

The page markup between `<main>` and the footer is unchanged from
before the shell; each section gets its own redesign later.

**The rail** is built by `renderCmsShell("<pageId>")` in
`scripts/cmsShell.js`, called from the page's `load` handler (the
script does no DOM work at load). One list, `CMS_RAIL`, defines it:

- Dashboard;
- **Content:** Card Sets, Checklists, Wax Packs, Figures, Money Wax,
  Core Content (the old "Blogs": the About and Home Page entries);
- **Tools:** Rink Runner, AMP SMS;
- **Previews:** What's It Worth?.

Each entry links to its section's list page and lists the page ids it
owns (`pages`), so on `newWaxPack` or `waxPackEdit` the Wax Packs entry
is the current one (`aria-current="page"`). To add a page, add its id to
its section's `pages`; to add a section, add an entry to `CMS_RAIL`.
`cmsShell.js` is a CMS-only script, so it isn't minified and doesn't add
to the public `helper.js` bundle.

**Reaching the create pages**: each list page has a "+ New …" link
(`.cms-new-link`) under its heading, and the Dashboard's "Start
something" row links to all six.

**Width**: the rail is 260px, or 180px below 1360px wide. The narrower
rail leaves room for the TinyMCE editor, which is a fixed 1000px
(`initTinyEditor()` in `cmsFormUI.js`, matching the live review
column), so the card set and Core Content forms fit at 1280px without
sideways scrolling.

**The old CMS nav** (`fetchCmsNav()` and the `CMS_NAV_ITEMS`,
`CMS_NAV_GROUPS` and `CMS_NAV_ORDER` tables in `helper.js`) is still
used by `rinkRunner.html`, which keeps the public-style banner and nav.
`smsAdmin.html` has its own links and uses neither. Its "Admin" group
holds only AMP SMS now that `admin.html` is gone.

### The Dashboard

`cms/wlcms.html`, driven by `scripts/cmsDashboard.js`
(`initDashboardPage()`), with `adminTools.js` (the checks) and
`cmsBlog.js` (which `adminTools.js` needs) loaded alongside:

- **Dashboard** heading and today's date (Toronto time).
- **Start something**: links to the six create pages (card set, Money
  Wax entry, checklist upload, wax pack, figure, Core Content entry).
- Below that, two columns (`.dash-columns`, wrapping rather than
  squeezing), laid out as in the approved mock-up:
- **Site health** (left): the four checks that used to live on
  `admin.html` (see "Site health checks" below), one compact row each:
  the check's name, a one-line summary ("Not run yet", "Last run Dec 13
  · All clear" or "· 3 problems") and a **Run** button. The full
  results open under the row in a `<details>` ("Details"), which also
  holds the check's description. Each runs only when its button is
  pressed. **Run all checks** (`runAllHealthChecks()`) runs them one
  after another, not in parallel, so they don't compete for the same
  public endpoints (see `ARCHITECTURE.md`'s throughput-cap note).
  - The last result is remembered **in this browser** (localStorage
    key `cmsHealthChecks`: the time and problem count per check, not
    the details) for **7 days** (`HEALTH_TTL_MS`, the owner's choice
    in December 2026); older entries are dropped on load and the row
    goes back to "Not run yet". A failed run shows "Last run failed"
    for that visit and isn't stored.
- **Recently edited** (right): the 5 most recently saved items, newest
  first, each linking to its edit page, dated "Dec 13". It merges
  `updatedAt` from four public GETs fetched once on load:
  `getPublicCardSets` (live sets only), `getWaxPacks`, `getSportspicks`
  and `getMoneyWax` (Money Wax items show the item's own title, so two
  sets' "Factory Set" rows can read the same; the link still opens the
  right one). Core Content isn't included: its list endpoint needs auth
  and returns no update time. If one source fails, the others still
  show and a line names the one that didn't load.

**Rink Runner**, an 8-bit hockey runner game, has its own page,
`cms/rinkRunner.html`, reached from the rail's Tools group
(`scripts/cmsRinkRunner.js`, styled by
`.rink-runner` in `styles.css`). It used to sit under the nav on the CMS
home until 2026-11-25, when it moved to keep the home a plain landing
page. Jump over hockey and arena obstacles as the game speeds up, with
an arena scoreboard, "Charge!" organ music (M turns it off), three
difficulty levels (Junior, AHL and NHL, picked on an 8-bit board between
runs) and a best score per level kept in this browser. It's there for
fun and touches no data; see `CMS_PAGE_FLOWS.md` for how it behaves.

Grouped page links:

| Page | Purpose |
|---|---|
| `cms/createBlogPost.html` | Author a brand-new blog post. |
| `cms/createCardSet.html` | Author a brand-new card set review. |
| `cms/pickBlog.html` | Lists all blogs (split into "live" and "staged" columns) — click one to edit it. |
| `cms/pickCardSet.html` | Same, for card sets. |
| `cms/blogEdit.html` | Edit form for a single blog post, reached via `?blogID=&blogType=`. |
| `cms/setEdit.html` | Edit form for a single card set, reached via `?setID=`. |
| `cms/uploadChecklist.html` | Upload a card set checklist PDF, review/correct the parsed result, save to the `Checklists` table — see "Checklist upload" below. |
| `cms/wlcms.html` | The Dashboard: create links, recently edited items and the site-health checks (broken images, review-image alt text and size, review pages deployed, orphaned checklists) — see "The Dashboard" above and "Site health checks" below. |
| `cms/newWaxPack.html` | Add a wax pack to The Wax Museum — see "Wax packs" below. |
| `cms/pickWaxPack.html` | Every wax pack, as links to its edit page. |
| `cms/waxPackEdit.html` | Edit or delete one wax pack, reached via `?year=&packKey=`. |

All create/edit forms use a hosted **TinyMCE** WYSIWYG editor
(`initTinyEditor()` in `scripts/cmsFormUI.js`) for the body text — the
frontend never reads a plain `<textarea>` value for the post body, it
always pulls fresh HTML out of the active TinyMCE instance at submit
time.

**Right-click and spell check**: the shared config sets
`contextmenu: false`, so right-clicking inside the editor opens the
browser's own menu — including Chrome's spelling suggestions for
underlined words (`browser_spellcheck: true` turns that underlining on).
By default TinyMCE replaces the browser menu with its own (Link / Image
/ Table), which hid those suggestions; TinyMCE's own spell checker is a
paid add-on, the browser's is free. Link and image insertion are still
on the toolbar.

### Wrapped/middle images in review body content

Card set reviews recurringly embed two kinds of image inside the
review body: a small logo/accent image floated beside the text (e.g.
the All-Star Game logo on a McDonald's set) and a larger centered image
partway through the review. As of 2026-09-22, `createCardSet.html`/
`setEdit.html` have two dedicated TinyMCE toolbar buttons for these —
**Insert wrap image** and **Insert middle image**
(`registerCardImageBlockButtons()`, `scripts/cmsFormUI.js`, wired in
via `initTinyEditor('#postBody', { cardImageBlocks: true })`, which
also removes TinyMCE's native image button/plugin on these two pages
only, since there's no reason to offer both ways in). Each button opens
the existing S3 image browser (`openImageBrowser()`,
`scripts/cmsImageBrowser.js`, in its callback mode — see below) then a
small dialog for the remaining choices, and inserts the picked image
at the cursor as one atomic, non-editable block (Backspace/Delete/
arrow keys treat it as a single unit; typing inside it isn't possible)
rather than freeform HTML the editor could accidentally corrupt.

The final saved markup is identical either way — this is purely a
better *authoring* experience, not a new storage format. Reviews
written before this feature (raw hand-typed `<img>` HTML) still work
and still edit exactly as they always have; nothing retroactively
changes when an old review is reopened.

**Review skeleton and the awards table** (2026-11-20). Every review ends
with a "Best of The Set Awards:" caption and a table, which used to be
pasted in by hand. A third toolbar button, **Insert Best of The Set
Awards** (table icon, `insertawards`), inserts that caption and a
`card-table-style` table with the four most common awards (Best Card,
Worst Card, Best Goalie Card, Best Looking Rookie Card) and blank value
cells. Unlike the image blocks it is ordinary editable content: rename,
add or delete rows freely. `createCardSet.html` also opens with a
skeleton body (`initTinyEditor`'s `reviewStarter` option,
`reviewStarterHtml()`): an empty paragraph for the intro, the "on to the
set review..." caption, another empty paragraph, then the awards block.
Submitting the skeleton untouched is refused like an empty body
(`reviewStarterText`, checked in `createCardSet()`). TinyMCE's own
template feature isn't used: its free plugin was removed in TinyMCE 7
and the replacement is a paid premium plugin.

**Wrap image** (`.img-wrap-left`/`.img-wrap-right` +
`.img-wrap-sm`/`.img-wrap-md`, `styles.css`):

```html
<img class="img-wrap-left img-wrap-md" style="width: 150px; height: 150px;" src="..." alt="...">
```

- `img-wrap-left` / `img-wrap-right` — floats the image left/right with
  matching margin. Always required for a wrapped image; the toolbar
  dialog's Float dropdown picks this (default Left).
- `img-wrap-sm` / `img-wrap-md` — opt-in mobile scaling: `img-wrap-sm`
  renders the image at 50% of its own size on mobile, `img-wrap-md` at
  65%. There's no "neither" option from the dialog, unlike hand-typed
  markup, which can omit both to stay full-size on every breakpoint.
- The dialog's dropdown for this is labelled **Logo Type**, and its
  options name the *kind of logo* rather than the ratio: **All-Star
  Logo** → `img-wrap-sm`, **Corporate Logo** → `img-wrap-md` (the
  default). That mirrors how the two are actually used — the All-Star
  Game logos are wide (up to 214px) and need the harder shrink, while
  the corporate marks are square and don't. Naming them by ratio was
  confusing in both directions: "Small"/"Medium" read as descriptions
  of the image, and the *smaller*-sounding option was the one that
  shrank more.
- The inline `style="width: 150px; height: 150px;"` is a **fixed size**,
  not derived from the image. An earlier version read the picked file's
  `naturalWidth`/`naturalHeight` via a throwaway `Image()` load; that
  was removed once wrap images settled on a standard size.
  `withWrapSizes()` (`helper.js`, run by `buildCardSetMarkup()`) reads
  the inline *style*, not the `width`/`height` HTML attributes, to
  compute the mobile size, and writes it into that style as
  `--wrap-w`/`--wrap-h` — older hand-typed content sometimes has the two
  out of sync (a stale attribute left behind after the style was
  hand-edited). It only adds to an existing `style` (TinyMCE always
  writes one on these images), so keep the size in the style.

**Sizing convention for published content** (settled 2026-09-30, after
auditing every wrap image on the site). The rule is *never upscale* —
each image is displayed at or below its source resolution:

| Group | Source | Desktop | Mobile | Class |
| --- | --- | --- | --- | --- |
| Tim Hortons (`timmies_retro.webp`, `Hockey_Canada.svg`) | 225×225 / vector | 150×150 | 97.5 | `img-wrap-md` |
| McDonald's non-All-Star (`mcHockey.webp`, `Logo_Edmonton_Oilers.webp`) | 125×125 / 316×316 | 125×125 | 81.25 | `img-wrap-md` |
| All-Star Game logos (4 `.gif`s, 1991-94) | 316×316 | 158–214, varied | 50% | `img-wrap-sm` |

`mcHockey.webp` is only 125×125 natively, so it sits at 125 to render
1:1 and stay crisp — it was previously displayed at 158, a 1.26×
upscale that visibly softened it. Re-exporting that logo at 225×225
would let the McDonald's sets join the 150 standard.

**The button always inserts 150×150**, so a McDonald's set using
`mcHockey.webp` needs its size hand-corrected to 125×125 after
inserting. That's a known rough edge, not an oversight.

See `FRONTEND.md`'s "Mobile / responsive design" section for the
mechanism behind this (including a real CSS specificity bug this was
built around) and why the mobile scaling has to actually resize the
image's box rather than just visually shrink it.

**Middle image** (`.card-middle-img`, `styles.css`) — a simpler,
centered treatment with a border/drop-shadow and no float/size choice:
75% of the text column on desktop, and 100% of it on phones. The
desktop 75% compounded on a phone, where the column is already narrow,
and left the image (268px of a 354px column) visibly smaller than the
header and footer images; the phone rule fixes that.

```html
<img class="card-middle-img" src="..." width="750" height="278" alt="...">
```

- **Alt Text starts filled in.** The Insert Middle Image dialog opens
  with "Vintage hockey cards from the <year> <maker> set"
  (`middleImageAltDefault()`, from the form's Release Year and
  Manufacturer), the same wording the header and footer images use, so
  an image isn't saved with no alt just because the box was left blank.
  Edit it to say what the picture shows. The wrap-image (logo) dialog is
  deliberately not prefilled: a logo isn't "hockey cards".
- **`width` and `height` are recorded on insert.** The dialog loads the
  picked image (`imageNaturalSize()`) and writes its real pixel size.
  The CSS still scales the image by the column width and keeps its
  proportions (`.set-details-author img` sets `height: auto`); the
  attributes exist so the browser knows the image's shape before it
  loads and reserves the space, instead of the text jumping down when
  the picture arrives (layout shift, which search engines measure).
- **Older middle images are filled in as a set is opened.** Images
  saved before this have no size. When `setEdit.html` loads a set,
  `fillMiddleImageSizes()` finds each `.card-middle-img` missing a
  `width` or `height`, reads the real size and sets both (a width that
  is already there is kept and the height made proportional). It
  changes only the editor, not the saved set: click **Update Post** to
  keep it. It is not an undo step, and it leaves images that already
  have both attributes, wrap logos and unreachable images alone. The
  Dashboard's Image Alt & Size Check lists which sets still need the
  update.

**Why non-editable, and why it has to be stripped before saving**: the
toolbar buttons insert `contenteditable="false"` plus an
`mceNonEditable` class on the `<img>` so TinyMCE treats it as one
atomic block while editing — real HTML, not a TinyMCE-only marker, so
it would otherwise end up in the saved `postBody` and ship to the
public site. `stripEditorOnlyMarkup()` (`scripts/cmsFormUI.js`) removes
both; every place `scripts/cmsCardSet.js` reads TinyMCE's content
(create, update, and the client-side Preview) routes through it.
TinyMCE's own `getContent()` already strips `contenteditable="false"`
and its own internal `data-mce-*` bookkeeping attributes automatically
— `stripEditorOnlyMarkup()` only has to catch the leftover plain CSS
class, which TinyMCE has no reason to know is meaningful.

**No `noneditable` TinyMCE plugin needed**: an earlier version of this
feature also loaded TinyMCE's `noneditable` plugin, on the assumption
it was required for the atomic-block behavior — it isn't. That plugin
also turned out to 404 on this site's TinyMCE Cloud build (confirmed in
production, not just local testing), so it was removed entirely; the
plain `contenteditable="false"` attribute is honored natively by the
browser and by TinyMCE's core without it.

`openImageBrowser(targetFieldId, onSelect)`'s callback mode
(`scripts/cmsImageBrowser.js`) is what lets these buttons reuse the
existing S3 picker instead of building a second one: when `onSelect` is
provided, picking (or uploading) an image calls it with
`(fileName, imageUrl)` instead of writing to a form field's `.value` —
the original header/footer-image flow (`targetFieldId` only, no
callback) is unchanged.

### SEO fields and their Generate buttons

A card set has three SEO fields on `createCardSet.html`/`setEdit.html`:
**SEO Meta Description** (`seoMetaDesc`), **SEO Friendly URL**
(`seoURLSlug`, **required** since 2026-10-30, see below) and **SEO
Keywords** (`seoTags`). The title is set by the build (below).
The live review page uses the description and keywords directly in its
meta tags and social previews (`FRONTEND.md`'s "SEO and social tags");
only when a field is empty does the page fall back to a generic version
built in code.

**The SEO Title is not a form field** (since 2026-11-19). The build
writes every review's title from the set's own data
(`reviewPageTitle()`, `helper.js`): "<set> Hockey Card Review: Key
Rookies & Checklist" when the set's main checklist has RC cards, "<set>
Hockey Card Review & Checklist" when it has none (most fast-food sets),
"<set> Hockey Card Review" with no checklist. The forms show a short
read-only note (`.cms-field-note`) where the field was, and every save
sends `seoPageTitle: ""`. A hand-written or generated title would freeze,
while the automatic one follows the checklist. The build still honours
a non-blank `seoPageTitle` as an override, so one could be brought back
without data work; every stored value is blank (the 64 were cleared
once).

Hand-written values had come out thin ("1987-88 O-Pee-Chee Hockey", "A
comprehensive review of the 1987-88 O-Pee-Chee Hockey set"), so the
three fields each have a small **Generate** button
(`generateSeoDescription()`, `generateSeoSlug()`, `generateSeoKeywords()`
in `scripts/cmsFormUI.js`).

The keywords and URL slug generators are deterministic
templates, not AI, and use only what is already in the form, so they
can't claim anything the form doesn't back up. The description button is
different: **Generate with Claude** has Claude read the review and write
it (see `SEO_DESCRIPTION_GENERATOR.md`), falling back to the template
below if that fails:

- **Meta description (fallback template)**: a base sentence ("<set> card set review.") then
  each of these only if it still fits in 160 characters: the size and
  the inserts, the rating, and the first sentence of the review's
  first paragraph (a paragraph with no sentence end contributes
  nothing, rather than running into the next one).
- **Keywords**: the set label (the set name with the maker inserted
  after the season when the name lacks it, "1991-92 Stadium Club" plus
  Topps giving "1991-92 Topps Stadium Club Hockey", and "Hockey" added
  when missing), "<season> hockey cards", the maker,
  "<set name> checklist", "junk wax hockey", then the insert names;
  deduplicated, at most 12.
- **URL slug**: the set name lowercased, apostrophes removed, other
  symbols turned into hyphens. Since 2026-10-30 it is the review's
  address, `/reviews/<slug>/`, and it is **required** (it was stored but
  unused before). The rules: lowercase letters, numbers and single
  hyphens. `seoSlugProblem()` (`cmsFormUI.js`) checks it before
  `createCardSet()` and `updateCardSet()` send anything (an alert names
  the problem and focuses the field; `updateCardSet()` had no
  validation at all before), and `createCardPost` and `updateCardSet`
  repeat the check server-side. When a set is saved live (status OK) the
  Lambdas also reject a slug another live set already uses, naming that
  set, because two pages can't share an address and the site build would
  refuse. Changing a slug after publishing gives the set a new address
  and the old one stops working (there are no redirects), so treat it as
  fixed once live.

A button needs the Set Name first (it says so through `cmsAlert()`
otherwise) and, when the field already holds different text, asks
through `cmsConfirm()` before replacing it. Title and description show
a live count against 65 and 160 characters, turning red when over.
Description and keywords are auto-sizing textareas
(`autosizeTextarea()`, refit on typing and after every generate or
load): they grow to fit and never scroll. Enter is blocked in them and
a pasted line break becomes a single space, since a meta tag must not
contain one.

Existing sets keep their saved text until you open one, click the
buttons and update it. Saving also stamps the set's `updatedAt`, which
becomes its sitemap `<lastmod>`.

**Saving starts a site build.** A save to a live set triggers an Amplify
build (the `Cards` table's stream calls `cardsRebuildTrigger`), which
regenerates the set's `/reviews/<slug>/` page, the sitemap and the link
manifest; the change is live about three minutes later, with nothing to
run or push. Vote counts and checklist uploads don't start one. A new set's
page, and an edited set's title, description and social tags in the raw
HTML, appear when the build finishes; the review text itself is always
live (the page's JavaScript fetches it). See `REVIEW_PAGES.md`, and the
**Review Pages Check** in the Dashboard's Site health panel if a page
seems to be missing.

### Star Rating widget

`createCardSet.html` and `setEdit.html` both use a row of five clickable
star icons (`.star-rating-widget`/`.star-rating-icon`, `styles.css`) in
place of what used to be a plain `<select>` (create) and a plain text
input (edit) — two different, unpolished representations of the same
`stars` field. Hovering a star previews the rating (reverting to
whatever's actually locked in if you move away without clicking);
clicking locks it in, turning that star and every one before it gold.
The forms label it **Collectability** (since 2026-11-23, formerly "Star
Rating"); the public review still calls the same `stars` value "Rating".

Uses the exact same 🌟 emoji as the public "Rating" display
(`helper.js`) for the lit/selected state — emoji ignore CSS `color`, so
rather than a second "empty star" icon, the unselected state is the
same glyph desaturated and dimmed via `filter: grayscale(1) opacity(0.35)`
(`.star-rating-icon`), with `filter: none` on `.selected`.

The real numeric rating still lives in a plain `<input type="hidden"
id="stars">` — every existing function that already read/wrote it via
`document.getElementById("stars").value` (`createCardSet()`,
`updateCardSet()`, `renderPreview()`, `populateCardSet()`) needed zero
changes; the widget is purely a visual layer on top of that same
contract. Two shared functions in `scripts/cmsCardSet.js` drive it:

- `initStarRatingWidget(containerId, hiddenInputId)` — wires the click
  and hover listeners, called once per page on load. On
  `createCardSet.html` the hidden input's HTML `value="1"` (matching
  the old dropdown's default of "One Star" if never touched) means one
  star is already lit on a fresh create.
- `paintStarRating(value, containerId)` — the actual paint logic
  (toggles `.selected` on every star up to `value`). Also called by
  `populateCardSet()` right after it sets the hidden input's value, so
  `setEdit.html`'s widget repaints correctly once a set's real rating
  arrives asynchronously (`initStarRatingWidget()`'s own initial paint
  runs before that fetch resolves, so it would otherwise show whatever
  the hidden input held at page-load time - empty on `setEdit.html`).

### Draft / publish workflow

- Blog posts: `published` = `true` (live) / `false` (staging), chosen from a dropdown.
- Card sets: `blogStatus` = `"OK"` (live) / `"staged"` (draft), chosen from a dropdown.

`pickBlog.html` and `pickCardSet.html` both show live and staged items
side-by-side in two columns, grouped under headers by blog type /
card set category (`BLOG_TYPE_LABELS` in `scripts/cmsBlog.js`,
`CARDSET_CATEGORY_LABELS` in `scripts/cmsCardSet.js`). `fetchAllStagedCardSets()` also falls back to
`blogCat = "reg"` when a staged card set has a `mfg` value but no
`blogCat` — a defensive guard against records ever created directly in
DynamoDB rather than through `createCardSet.html`'s form (which always
sets `blogCat`); see `API_ENDPOINTS.md`'s "Get all staged (draft) card
sets" entry for the 2026-08-14 Lambda projection bug this was layered
on top of.

### Required-field validation

Every "Submit"/"Update"/"Delete" button on these forms is
`type="button"` with an `onclick` handler that reads field `.value`s
directly and calls a function in `scripts/cmsBlog.js` (blog forms) or
`scripts/cmsCardSet.js` (card set forms) — none of them are
`type="submit"` inside a real form-submission flow. That means the
`required` HTML attribute on a field (and the `<sup>*</sup>` marker
next to its label, styled red/bold via the `label sup` CSS rule) is
purely **visual** — the browser's native required-field validation
never actually fires on click. Each `create*()` function (in
`scripts/cmsBlog.js` or `scripts/cmsCardSet.js`, depending on the form)
re-implements that check by hand (blank/whitespace
check + `cmsAlert()` (see "CMS alert / confirm modals" below) + `.focus()` back to
the offending field, or `tinymce.activeEditor.focus()` for the
TinyMCE-backed body fields) —
if you add a new required field to a create form, you must add a
matching guard in its JS handler too, or a blank submission will sail
straight through to the Lambda (this is exactly what caused a 500 on
`createCardSet.html` before `setName` got a guard — see
`API_ENDPOINTS.md`'s "Create card set" entry). SEO Friendly URL
(`seoURLSlug`) joined the required fields on 2026-10-30, checked by
`seoSlugProblem()` in both `createCardSet()` and `updateCardSet()`
(see "SEO fields and their Generate buttons" above); `updateCardSet()`,
which had no client-side guards, is now `async` for that check.

**The set name is trimmed on create** (2026-11-18): `createCardSet()`
strips leading and trailing spaces after its required check, and
`createCardPost` does the same server-side. A set saved as
`"1990-91 Pro Set "` didn't match its checklist, whose `setName` (the
only link between the two tables) had no trailing space.

### CMS alert / confirm modals

Every validation/success/error message across the CMS (`cmsBlog.js`,
`cmsCardSet.js`, `checklistUpload.js`, `adminSMS.js`) goes through `cmsAlert(message)`,
and every destructive/serious-action confirmation goes through
`cmsConfirm(message)` — both in `scripts/helper.js` (kept there rather
than a dedicated file, in line with the site owner's preference to grow
`helper.js` for this kind of shared utility instead of adding a new
`<script>` tag every CMS page has to remember to load), replacing the
native browser `alert()`/`confirm()`. Both are styled to match the
public checklist modal's look (white box, box-shadow overlay) — a
native `alert()`/`confirm()` looked out of place against the rest of
the CMS's styling. The two differ only in their header color and button
count: `cmsAlert()` has the site's masthead-blue header and a single OK
button; `cmsConfirm()` has a **red** header (`#a83232`, the site's one
established red — same as `.delete-btn`/`label sup`/rookie-card
styling) and two buttons, Cancel/Confirm, to visually flag the more
serious action.

- **Async, not blocking**: native `alert()`/`confirm()` block all JS
  execution until dismissed, which every call site relied on for
  "show a message/get an answer, then redirect/focus/proceed"
  ordering. No JS API can block like that outside those two natives
  themselves, so `cmsAlert()`/`cmsConfirm()` instead return a Promise
  (`cmsConfirm()`'s resolves to a boolean — `true` only if Confirm was
  clicked) — every call site now does `await cmsAlert(...)` or
  `const ok = await cmsConfirm(...)` (making its enclosing
  function/callback `async` where it wasn't already) to get the same
  effective ordering: whatever comes after the `await` only runs once
  the modal is actually dismissed, exactly like the code read before.
- **Dismiss**: for `cmsAlert()`, clicking OK, the dark backdrop, or
  Escape/Enter all resolve the same way. For `cmsConfirm()`, the dark
  backdrop and Escape both resolve `false` (cancel) — the safe default
  — but Enter is deliberately **not** bound to Confirm, unlike
  `cmsAlert()`'s Enter-to-dismiss: accidentally confirming a "this
  cannot be undone" delete via a stray Enter keypress is exactly the
  kind of mistake this modal should make harder, not easier, so
  confirming requires an explicit click on the Confirm button.
- **Lazily injected, independently of each other**: neither modal's
  markup lives in any page's HTML — each creates and appends its own
  overlay to `document.body` on its first call (checking for its own
  existing overlay element first so a second call reuses it rather than
  injecting a duplicate). The two use entirely separate element IDs, so
  they can never collide even though they're never expected to be open
  at the same time in practice. Adding either to a new CMS page is just
  making sure `<script src="/scripts/helper.js">` is loaded, same as
  any other `helper.js` function.

### Delete

`blogEdit.html` and `setEdit.html` each have a red "Delete Post"/"Delete
Set" button, right-justified next to the Update button. Both confirm
with `cmsConfirm()` first (see "CMS alert / confirm modals" above; no
soft-delete/undo — this is a real, permanent DynamoDB `DeleteItem`),
then redirect to the corresponding picker page (`pickBlog.html`/
`pickCardSet.html`) on success. Backed by the two newest in-repo
Lambdas, `Lambdas/deleteBlogHandler/` and `Lambdas/deleteCardSetHandler/` — see
`LAMBDA_FUNCTIONS.md`.

### Cancel

Both edit forms also have a plain "Cancel" button next to Update, for
backing out of an edit without saving — added since arriving at either
page via a direct/bookmarked link leaves no reliable browser-back
target, and leaving silently (no warning) risked losing an in-progress
edit by accident. `cmsCancelEdit(redirectTo)` (`scripts/cmsFormUI.js`,
shared by both pages since it's generic to "leave this edit form," not
specific to blog or card-set logic) shows the same red `cmsConfirm()`
warning modal Delete uses ("Any unsaved changes will be lost. Leave
this page?"), then navigates only if confirmed:
`setEdit.html` → `/cms/pickCardSet.html`, `blogEdit.html` →
`/cms/pickBlog.html` — same picker-page convention as Delete/Update
above, not a plain browser-back.

### Redirect on success

Every create/update/delete action (in `scripts/cmsBlog.js` for blog
posts, `scripts/cmsCardSet.js` for card sets) redirects to its
content type's picker page on a confirmed success — "confirmed"
meaning `response.ok` was checked (or, for `updateCardSet()`, whose
Lambda doesn't reliably signal errors via response body shape — see
"Update card set" in `API_ENDPOINTS.md` — `response.ok` is still
checked before redirecting, independent of body-shape parsing):

- `createBlogPost()`, `updateBlogPost()`, `deleteBlogPost()` → `pickBlog.html`
- `createCardSet()`, `updateCardSet()`, `deleteCardSet()` → `pickCardSet.html`

On an error response, the form stays put with its data intact rather
than redirecting, so a failed submission can be fixed and retried
without re-typing everything. (Deletes don't have "data to keep" in
the same sense, but the same guard means a failed delete doesn't
redirect either — see "Delete" above.)

### Image picker / uploader

`createCardSet.html`, `setEdit.html`, and `createBlogPost.html` each
include a "Browse" button next to their image fields, opening a shared
modal (`#imageBrowserModal`, driven entirely by
`scripts/cmsImageBrowser.js`) — `setEdit.html` gained this in this
session, ported directly from `createCardSet.html` (same script tag,
same modal markup, same `openImageBrowser('headerImgName'/
'footerImgName')` calls) so a set's images can be managed after
creation too, not just at authoring time. `blogEdit.html` doesn't have
it yet — a blog post's image can currently only be (re)picked via
Browse when it's first created, not from its edit form:

1. Lists every image currently in the S3 bucket (filtered client-side to `img/blog/` or `img/cards/` depending on which form opened it), with thumbnails, via a search box.
2. Clicking a thumbnail fills in the target form field and closes the modal.
3. Or, upload a brand-new file: pick a file → requests a presigned S3 PUT URL from a Lambda → uploads the raw file directly to S3 from the browser → refreshes the image list and auto-selects the new file.

See `API_ENDPOINTS.md` → "CMS — image management" for the exact calls.

**Card set images are processed before upload** (since 2026-11-18).
The header and footer Browse buttons (`browseCardSetImage(fieldId,
slot)`, `cmsCardSet.js`) and the editor's Insert wrap image / Insert
middle image buttons hand every upload to `processCardSetImage(file,
slot)` (`scripts/cmsImageProcessor.js`, the same file as the wax pack and
figure processing), entirely in the browser. One original photo works
for every slot; the slot decides the size:

| Slot | Width | Size cap | Phone copy |
| --- | --- | --- | --- |
| Header (the page's LCP) | 1250px | 200 KB | 750px, 90 KB |
| Middle image | 1500px | 300 KB | 750px, 90 KB |
| Footer | 1800px | 300 KB | 750px, 90 KB |
| Wrap logo | 300px on the long side | 80 KB | none |

Each width is about twice the size the image is shown at, so it stays
sharp on high-density screens. The image is scaled down in halving
steps (`halveCmsImage()`), which keeps fine detail that a single big
jump would lose, then lightly sharpened (`CMS_SHARPEN_AMOUNT`, 0.35)
and encoded as WebP at quality 0.82, stepping down to 0.7 and 0.6 until
it fits under the cap. A smaller original is never enlarged. The modal
shows the processed result (`#uploadPreview`) and its size before you
upload.

- **Where they go.** Processed images are written to `img/cards/v2/`,
  so new images sit apart from the older hand-made ones in `img/cards/`,
  which can be replaced one set at a time and then deleted. The form
  field stores `v2/<name>`, concatenated with the `img/cards/` prefix as
  before.
- **File names.** `<set name>_<slot>_<code>.webp`, for example
  `1990-91_Pro_Set_header_edf20e.webp`: the set name from the form (`'`
  dropped, anything else that isn't a letter, digit or hyphen turned
  into `_`), the slot, and six hex characters from a hash of the image.
  The images are served with a one-year immutable cache header, so a new
  picture must never reuse an old name; the hash guarantees that.
- **Phone copies.** Header, middle and footer images also get a 750px
  copy, `<name>-sm.webp`, uploaded first (`putCmsImageFile()` in
  `cmsImageBrowser.js`); if it fails, nothing else is uploaded. The live
  page serves it to screens 600px wide and below through a `<picture>`
  (`withPhoneSource()`, `helper.js`), and the review page's header
  preload picks the right file per device, so a phone's largest image is
  about a third of the desktop one. See `FRONTEND.md`, "Card set markup
  is shared with the CMS preview".
- **The image list** shows `v2/` files with the rest of `img/cards/`. It
  uses one unpaginated S3 listing, so it tops out at 1,000 objects (436
  in the bucket when this was built); phone copies count too.
- **Previews.** On `createCardSet.html` and `setEdit.html` a preview of
  the header and footer image (up to 280x160px) sits under each field
  (`showCardSetImagePreview()`, `cmsCardSet.js`). It follows the field:
  picking or uploading an image, the edit page loading a set, and typing
  or pasting a name all update it, and it hides when the field is empty
  or the name doesn't load.
- **Browser support.** Like the wax pack processing, it needs a browser
  that can write WebP (Chrome, Edge, Firefox), and an iPhone HEIC photo
  needs exporting as JPEG first.

**Card sets vs. blog posts pick different things**, and it matters if
you're touching this code: card set forms (`openImageBrowser()`) write
just the bare **filename** into `headerImgName`/`footerImgName` — the
Cards table also stores a separate `headerImg`/`footerImg` prefix
field, concatenated with the filename at render time in `wax.js`. Blog
forms (`openBlogImageBrowser()`, a separate function) write the
**complete URL** into `imgName` — Blogs has no matching prefix field,
`img` holds the whole thing on its own, and clicking a thumbnail
overwrites that field entirely rather than appending to it.
`createBlogPost.html`'s `imgName` input defaults to the literal string
`"none"` (the sentinel `displayBlog()` in `blogs.js` checks for to skip
rendering an image at all) — it used to default to the bare S3 prefix
with no filename, which any post that skipped clicking Browse would
save as-is, producing a URL that looks valid but 404s. See
`DATA_MODEL.md`'s `Blogs.img` field note.

### Preview

`setEdit.html` has a "Preview" button (`openPreview()` in
`scripts/cmsCardSet.js`) that renders the card set exactly as it will appear
on the live site, using the current (possibly unsaved) form values, in
a modal — lets you check formatting before publishing. Since
2026-09-28 "exactly" is literal: the preview and the live page both
render from one shared builder, `buildCardSetMarkup()` in
`scripts/helper.js`, and the modal no longer blanket-resets the
styling of everything inside it, so the real `.set-details-*` CSS
applies to both. Change the review markup there, not in
`renderPreview()` or `displayCardSet()` — see `FRONTEND.md`'s "Card set
markup is shared with the CMS preview" for the details and pitfalls. `createBlogPost.html`/`blogEdit.html` don't currently have an equivalent preview.

**Editing in place.** The review text inside the preview is editable:
click it and a formatting bar docked at the top of the modal handles
undo/redo, the Styles menu (headings and blocks), bold, italic,
alignment, bullet/numbered lists and links. It is an inline TinyMCE
editor (`initPreviewEditor()` in `cmsFormUI.js`, started by
`startPreviewEditor()` in `cmsCardSet.js`) on the review body, which is
wrapped in a `div#previewBody` at runtime because TinyMCE can't edit a
table cell. Edits are copied into the main `#postBody` editor when the
preview closes (× or Escape), so Update saves them as normal; the copy
is one undo step in the main editor. Only the review text is editable
(everything else comes from the form fields), and the preview editor
has no image or HTML-source buttons — those stay in the main editor.
Three details matter: the toolbar is docked with `fixed_toolbar_container`
and its menus open inside the modal via `ui_container`, since TinyMCE's
floating UI otherwise lands behind the modal (`z-index: 9999`);
`undoManager.add()` runs before the copy-back, because the page loads the
review text without an undo level and Ctrl+Z would otherwise land on a
blank editor; and `createCardSet()`/`updateCardSet()` read the editor with
`tinymce.get("postBody")`, not `tinymce.activeEditor`, which means
"last focused" and could be the preview's editor.

The Preview button sits in the horizontal middle of the Update/Cancel/Delete button row (a
CSS Grid `1fr auto 1fr` row, not a flex `space-between` — the latter
doesn't truly center a middle item when the two side groups are
different widths, which Update+Cancel vs. Delete Set are).

`setEdit.html`'s Author field is a plain read-only text input (matching
Set Name/Release Year's styling), not the dropdown `createCardSet.html`
uses — an author is chosen once at creation and isn't meant to change
on edit, so there's nothing to actually pick here; showing it as an
editable-looking `<select>` with only ever one option was misleading.
`populateCardSet()`/`updateCardSet()` (`scripts/cmsCardSet.js`) needed
no changes for this — both already read/write it via `.value`, which
works identically on a `<select>` or a disabled `<input>`.

Both card set forms have an optional **Print Run** text field (free
text, e.g. "13.4 million packs"). Only some sets have one, mainly the
Tim Hortons sets, so a blank field simply means no "Print Run" row on
the live page; clearing it on `setEdit.html` removes the stored value.
See `DATA_MODEL.md`'s `Cards.printRun`.

Under them, side by side, are two more optional fields:

- **Key Rookies** (free text, full names, comma-separated). Filled in, it
  adds a "Key Rookies" row to the set details, showing surnames only
  ("Eric Lindros, Jaromir Jagr" shows as "Lindros, Jagr"), and the full
  names to the set's structured data, for search engines. See
  `DATA_MODEL.md`'s `Cards.keyRookies`.
- **Retail Pack Price** (free text: "35¢" under a dollar, "$1.99" from a
  dollar up). Filled in, it adds a "Retail Pack Price" row between
  Inserts and Formats. It is the authority for the price: a linked Wax
  Museum pack's Price should match it. See `DATA_MODEL.md`'s
  `Cards.retailPrice`.

For both, blank means no row, and clearing the field on `setEdit.html`
removes the stored value.

The **Manufacturer** field is still required, even though the set
details no longer show a Manufacturer row: it feeds the image alt text,
the review's structured data (`brand`), the SEO description and
keywords, and the default alt text for images in the review body.

### Wax pack links

Both card set forms have two optional fields, **Wax Pack** and **Second
Wax Pack** (added 2026-11-21 and 2026-11-23), that link the review to
the set's packs in The Wax Museum. The second is for a set with two
packs, such as Series 1 and 2 or low and high series. On the live review
a "Wax Pack" link (or "Wax Packs" for two) appears under the Checklist
link and opens the packs in a modal (`FRONTEND.md`, "Wax Pack modal").

**Picking a pack.** Each field is a type-ahead, like Set Name in the
Delete Checklist modal: type two or more letters of a pack's name and
pick from the list (arrow keys and Enter, or a click). The first search
(or, on `setEdit.html`, loading a stored link) fetches every pack once
from the public `getWaxPacks` endpoint (`loadWaxPackIndex()`,
`scripts/cmsCardSet.js`); matches are listed with
the ones whose name starts with what you typed first, then by year, and
the list scrolls rather than being cut off. A pack whose name doesn't
start with its year is shown with the year added, so packs from
different years can be told apart. The note under the field says which
pack is linked; **Clear** unlinks it. Typing in a field drops its
current link until a pack is picked, so a half-typed search is never
saved as a link (the note then says to pick one).

**What's saved.** The picked pack's two keys, `"<year>-<packKey>"`, in a
hidden input (`#waxPack`, `#waxPack2`); the visible `...Search` field
only searches and shows the name. `setEdit.html` loads the stored keys
and fills in the names (`setWaxPackField()`). Clearing a field on
`setEdit.html` removes the stored link. The Lambdas reject anything that
isn't a year, a hyphen and a slug (`DATA_MODEL.md`'s `Cards.waxPack`).
The preview shows the link, but it does nothing there.

A link is not checked against the museum once saved: if a pack is later
deleted, the review's modal says it couldn't be found. The museum's own
link back to the review is separate: the review dropdown on the wax
pack pages (see "Wax packs (The Wax Museum)" below).

### Checklist upload

`cms/uploadChecklist.html` is a separate, three-step flow rather than a
create/edit form: **upload → review → save**.

1. **Upload**: an "Upload Checklist PDF..." button opens a modal that
   mirrors `smsAdmin.html`'s bulk-import modal exactly — same `.bulk-*`
   CSS classes, same drag-and-drop/click-to-browse drop zone. Clicking
   "Parse" sends the PDF (base64-encoded, no S3 step — checklist PDFs
   are small) to `parseChecklistPdf`. If the parse recognises no card
   lines at all, the modal stays open with an error rather than showing
   an empty table — usually a card-number format the parser doesn't
   support yet (see `LAMBDA_FUNCTIONS.md`).
2. **Review**: on a successful parse, the modal closes and an editable
   table appears on the page — a Set Name field, an optional Insert /
   Extended Set Name field (blank for the base/main set; filled in when
   the PDF's filename indicated one — see `LAMBDA_FUNCTIONS.md`), an
   "Extended Set" checkbox (tick it for a mail-away or box set that
   belongs with the main set rather than being an insert; it needs a
   name, and it is cleared on every new parse), and one table
   row per card (`Card #` / `Player Name` / `Notes`), each cell a plain
   text input, with a delete button per row and an "+ Add Row" button.
   Nothing has been saved yet; this step exists because parsing
   heuristics aren't perfect (e.g. a duplicate-numbered line from a
   stray caption in the source PDF gets dropped automatically, but is
   worth a glance).
3. **Save**: "Save to DynamoDB" reads whatever's currently in the table
   (including any hand-edits) and sends it to `saveChecklist`, which
   fully replaces that group's rows in the `Checklists` table (see
   `DATA_MODEL.md`) — the main set, or the one specific insert set named
   in the Insert / Extended Set Name field, not merging and not touching the
   table's other groups for that same base set. It also flips a
   `hasChecklist` flag on the matching `Cards` item, which is what makes
   the "Checklist" link appear on `waxReviews.html` (see
   `FRONTEND.md`) — if that particular step fails (e.g. no `Cards` item
   exists yet with that exact `setName`), the save still succeeds, but
   the success alert includes a warning saying so. A save can also fail
   outright with a `400` if two rows share the same Card # within this
   group (different parallels/variants of the same slot, e.g. two
   different serial-numbered autograph runs) — the parse/review step
   deliberately keeps both as separate rows rather than silently
   dropping one, but they need distinguishing Card # values before they
   can be saved; see `DATA_MODEL.md`'s "Sort-key collision guard". Every
   outcome — validation errors, server errors, success (with or without
   a warning) — uses `cmsAlert()` (see "CMS alert / confirm modals" below), same
   convention as `createCardSet()`/`createBlogPost()`/etc.; on success,
   the redirect back to `cms/uploadChecklist.html` itself (a fresh page
   load, ready for the next upload) only fires after the modal is
   dismissed (`await cmsAlert(...)` blocks the calling function until
   then, the same effective ordering `alert()` gave for free before).

### Deleting a checklist

A **Delete Checklist...** button sits beside "Upload Checklist PDF..."
and opens a modal in the same `.bulk-*` design as the upload modal (Close
in the bottom row, backdrop click closes, every open starts from an empty
field). Pick a set from the type-ahead (or type the full name and press
Enter), and it lists every checklist *group*
stored for that set — the main set plus each insert or extended set, with card
counts (an extended set's row is marked "(extended set)") — each with its own Delete button (`loadChecklistGroups()` /
`deleteChecklistGroup()`, `scripts/checklistUpload.js`). The listing
comes from the **public** `getChecklistBySetName` endpoint, not a new
one; no auth is needed to read, and the delete itself carries the usual
Cognito token. Each set is read once per page load and kept in memory:
a successful delete removes that group from the in-memory list instead
of re-querying, because an immediate re-read can still return the rows
just deleted. A set whose last group is deleted also drops out of the
type-ahead.

The Set Name field has a **type-ahead** so the name doesn't have to be
typed exactly. Its index is built from the two card-set endpoints the
edit pickers already use — `getCardSets` (live) and `getStagedCardSets`
— keeping only sets whose `hasChecklist` flag is set, so every
suggestion has something to manage. It comes from `Cards` rather than
`Checklists` on purpose: the point is managing the checklists of real
card sets, and orphaned checklists (a `setName` matching no review) are
already surfaced by the Checklist Integrity Check on the Dashboard,
which can also delete them (see "Site health checks" below): that is the
second route to the same `saveChecklist` delete, for checklists that
this modal's type-ahead can't suggest.
The field stays free text, so a set whose flag is stale — a checklist
that saved but whose `Cards`-linking step failed (the `Warning:` case)
— isn't suggested but can still be typed by hand. The index is fetched
lazily on the first keystroke and once per page load; staged sets are
included so a checklist uploaded while its review is still staged can
be reached. This is a separate copy of `playerSearch.js`'s type-ahead
pattern, not a shared helper — see `FRONTEND.md`.

This exists because a set's rows are partitioned into groups by the
DynamoDB sort-key prefix (`MAIN#` or `INSERT#<insertSetName>#`), and
`saveChecklist`'s full-replace only ever clears the *one* group it's
writing. Re-uploading under a **different `insertSetName`** therefore
doesn't replace the old group — it writes a new one and strands the old
rows, which then both render in the public checklist modal. Before this
feature there was no supported way to remove them: `saveChecklist`
rejects an empty `cards` array, so "replace with nothing" couldn't be
expressed, and nothing else in the codebase deletes from `Checklists`.

Deleting a set's **last** remaining group also clears `hasChecklist` on
the matching `Cards` item, removing the "Checklist" link from
`waxReviews.html` — otherwise the link would survive and open an empty
modal. Deleting one group of several deliberately leaves the flag alone.
See `LAMBDA_FUNCTIONS.md`'s `saveChecklist` section for the delete-mode
request shape and why it reuses that endpoint rather than adding one.

See `API_ENDPOINTS.md` → "CMS — checklist upload" for the two Lambdas'
exact request/response shapes, and `tools/checklistParser/` for the
standalone CLI version of the same parsing logic (used for the first
set, before this page existed) — note that its default output location
(`checklists/` at the repo root, unless `--out` is passed) is the same
directory that now holds the real source PDFs (see
`LAMBDA_FUNCTIONS.md`), so pass `--out` explicitly when using it now.

Once a checklist is uploaded and linked, `waxReviews.html` displays it
in a print-friendly modal — see `FRONTEND.md`'s "Checklist display"
section for that half of the feature.

### Site health checks

The Dashboard's Site health panel (`cms/wlcms.html`; until December 2026
a separate `cms/admin.html` page) is a growing collection of
self-service site-health checks, run entirely client-side by `scripts/adminTools.js` against the
site's existing public read APIs — no new backend endpoints, no auth
needed for the checks themselves (they're just page-gated like every
other `/cms` page). The one exception is the orphaned-checklist Delete,
which writes: it sends the Cognito token to `saveChecklist`, like the
Upload Checklist page. Each check is its own row in the panel (see "The
Dashboard" above). When a check finishes, `adminTools.js` calls
`reportCheck(key, problems)`, which hands the problem count (or `null`
on an error) to the Dashboard's `reportCheckResult()` to store and show;
deleting orphaned checklists reports the new count too. Adding a new one
means adding a function to `adminTools.js` that reports this way, a
matching row in the panel and an entry in `HEALTH_CHECKS`
(`cmsDashboard.js`) — not growing this into one do-everything script.

Four checks exist today:

- **Broken Image Check**: loads every image the *live* public site
  references — blog post `img` fields, card set `headerImgName`/
  `footerImgName`, and any `<img>` tags embedded in a review or post's
  `postBody` rich text — and test-loads each one client-side the same
  way a visitor's browser does (an `onload`/`onerror` check, not just an
  HTTP status check, so it also catches responses a browser would
  reject outright, e.g. an S3 error body served for a missing object).
  Only covers published/live content, not staged drafts. A blog's `img`
  field is skipped as a candidate (not flagged) when it's the `"none"`
  sentinel *or* a bare S3 prefix with no filename — see `DATA_MODEL.md`'s
  `Blogs.img` note for why the second form exists. Takes a minute or
  two; results include which page/set/post each broken image belongs
  to, and any individual page fetch that failed outright (e.g. from
  DynamoDB throughput exhaustion — see `ARCHITECTURE.md`'s billing-mode
  note) is reported separately rather than aborting the whole check.
- **Image Alt & Size Check**: looks only at the images *inside* each
  live review's body (the ones the editor's Insert buttons add) and
  flags an empty `<img>` with no `src`, missing alt text, alt text that
  looks like a filename, a missing `width` or `height` (an attribute or
  an inline style counts) and a non-WebP file. It exists because those
  images are typed in by hand, so nothing else guarantees them an alt
  (image search and accessibility) or a size (without one the page
  jumps as the picture loads). Header and footer images are skipped:
  `buildCardSetMarkup()` writes their markup. A GIF or SVG logo shows as
  "not WebP" by design and is normally fine. Shares `fetchAllCardSets()`
  with the Broken Image Check, so it makes one `getCardSetsByYear` call
  per year (about 40) and takes about a minute.
- **Review Pages Check** (added 2026-10-30): compares the live sets
  with the pages actually deployed. It fetches `getPublicCardSets` once
  and sends a `HEAD` request for `/reviews/<slug>/` for each set,
  listing any set with no slug ("add one in the CMS") and any whose page
  isn't there ("not deployed"). It exists because review pages are
  generated by an Amplify build that a CMS save starts, so a missing page
  right after a save is normal for about three minutes, but one that stays
  missing means the build failed (the Amplify build email says why). Takes
  a few seconds.
- **Checklist Integrity Check**: finds **orphaned checklists** and lets
  you delete them. A checklist's `setName` is the only link between the
  `Checklists` and `Cards` tables (effectively a foreign key, though
  DynamoDB doesn't enforce it), so a typo, a renamed review or a deleted
  review leaves checklist rows whose `setName` matches no review: they
  still feed Player Search but can never show a "Checklist" link. The
  check is a UI over `searchPlayerName`'s `?audit=1` mode (see
  `LAMBDA_FUNCTIONS.md`), which looks each stored `setName` up in
  `Cards` (staged reviews count as a parent, so only a set with no
  `Cards` item at all is orphaned) and returns an `orphans` list with
  one entry per **checklist** — a set's main set, an insert set or an
  extended set — not one per set. The page shows a checkbox row for
  each ("1990-91 Topps - Team Scoring Leaders (21 cards)") and a
  **Delete** button, disabled until something is ticked. It asks
  through the red `cmsConfirm()` modal naming everything it will
  remove ("This cannot be undone!"), then deletes only the ticked
  checklists, one `saveChecklist` delete per checklist with the usual
  Cognito token. A failure leaves that checklist listed, the others still
  go, and the closing alert reports both. Check each row before
  ticking: an unlinked checklist is sometimes deliberate (it lets
  Player Search show players from a set that has no review yet), and
  deleting it removes those players from search too. Nothing is
  pre-ticked. The audit request skips the browser cache so a re-run
  after a delete shows current data.

### Wax packs (The Wax Museum)

Three pages, all driven by `scripts/cmsWaxPack.js`, feed the public
Wax Museum (`waxMuseum.html`, see `FRONTEND.md`) through the `WaxPacks`
table (`DATA_MODEL.md`):

- **New Wax Pack** (`newWaxPack.html`) and **Edit Wax Pack**
  (`waxPackEdit.html?year=&packKey=`) share one form, built once by
  `renderWaxPackForm()`: year, name, manufacturer, packaging, type
  (Main / Fast Food), cards per pack, price, front and back image, front
  and back notes, and an optional link to the set's review. Manufacturer,
  packaging and type are fixed dropdowns (`WAX_PACK_MANUFACTURERS`,
  `WAX_PACK_PACKAGING`, `WAX_PACK_TYPES`); add a value there, and the
  `saveWaxPack` Lambda accepts any text for manufacturer and packaging
  but only `main`/`fast food` for type. The review dropdown lists every
  live set from `getPublicCardSets` and stores its `seoURLSlug`.
- **Pick Wax Pack** (`pickWaxPack.html`) lists every pack as a link to
  its edit page (the list is fetched without the browser cache, so a
  fresh save shows at once).
- **Notes counters.** The front and back notes each show a character
  counter against a soft limit (110 for the front, which fills two lines
  of a desktop card; 300 for the back, about six). It turns red past the
  limit but never blocks the save (`initCharCount()` in `cmsFormUI.js`).
- **Save** sends the whole form to `saveWaxPack` with the Cognito token;
  a new pack's key is made from its name once and kept through later
  renames. **Delete** (edit page) asks through `cmsConfirm()` and calls
  `deleteWaxPack`. Both return to the pick list.

**Images.** Each side's Browse button opens the shared image browser
(`cmsImageBrowser.js`) on the `img/wax-packs/` folder: `openImageBrowser()`
takes an optional directory and an optional processor since this feature.
Uploads go through `processWaxPackImage()` (`scripts/cmsImageProcessor.js`,
shared with the Sportspicks figures since 2026-11-09) first, entirely in
the browser: it finds the pack on its white backdrop,
crops and centres it on a 900x1200 white canvas with a margin, whitens the
backdrop, and encodes WebP (quality 0.82, dropping to 0.6 to stay under
250 KB). The file name gets six hex characters from a hash of the image
(`IMG_1234.JPG` becomes `img-1234-a1b2c3.webp`), so a different picture
never reuses a name a browser may have cached. It needs a browser that
can write WebP (Chrome, Edge, Firefox); an iPhone HEIC photo needs
exporting as JPEG first.

### Sportspicks figures (McFarlane's Garage)

Three pages, all driven by `scripts/cmsSportspicks.js`, fill the
`Sportspicks` table (`DATA_MODEL.md`) that the public McFarlane's Garage
(`mcfarlanesGarage.html`, see `FRONTEND.md`) shows. New and Edit are
under the CMS menu's Sports Picks dropdown; the menu doesn't link to the
public page. The Garage reads the figures through the 30-minute
public cache, so a save can take that long to show there.

- **New Figure** (`newSportspick.html`) and **Edit Figure**
  (`sportspickEdit.html?releaseYear=&figureKey=`) share one form, built
  by `renderSportspickForm()`, in this order: Release Year, Series,
  Player Name and Variant side by side, Image, Notes. Year, series and
  player are required. Series is free text with a `<datalist>` of every
  series already saved (`fillSportspickSeriesList()`), so new figures
  reuse the same spelling. On the edit page only the release year is
  locked, because it is the table's partition key.
- **Pick Figure** (`pickSportspick.html`) lists every figure as a link
  to its edit page, grouped under a heading per release year. Like every
  figure load in the CMS it fetches with `cache: "no-store"`, because the
  public endpoint is browser-cached for 30 minutes.
- **Save** (`submitSportspick()`) sends the form to `saveSportspick`
  with the Cognito token. A new figure's `figureKey` is a slug of
  series, player and variant, made once at creation and kept through
  later edits. A new figure returns to the CMS home, an edit to the pick
  list. **Delete** (edit page) asks through `cmsConfirm()` and calls
  `deleteSportspick`.
- **The Variant field** is what puts the yellow "Chase!" sticker on the
  figure's card in the Garage; the text itself shows on hover.
- **Notes** has a counter beside its label against a soft limit of 110
  characters, the most that fits on two lines of a desktop card. It
  turns red past the limit but never blocks the save (`initCharCount()`
  in `cmsFormUI.js`, shared with the SEO fields and the wax pack notes).

**Images.** Browse opens the shared image browser on `img/sportspicks/`
with `processSportspickImage()` (`cmsImageProcessor.js`) as the
processor. The source must already have its background removed: an
image with less than 1% see-through pixels is refused, with a message
saying so. The figure is found by its alpha channel, cropped, centred on
a transparent 900x1200 canvas with the same margin as the wax packs, and
encoded as WebP under the same 250 KB limit and hashed file name. The
transparency is kept, so figures sit on the card's own background. The
canvas is fixed at 900x1200, so short packages leave empty space above
and below them on the card. Cropping each figure to its own shape would
remove that space, but every existing image would need re-uploading.

## Autobus Messaging Platform — `cms/smsAdmin.html`

A separate, unrelated tool bolted onto the same `/cms` area and
Cognito login, for sending SMS broadcasts to a cycling club's member
list via Twilio. Logic lives in `scripts/adminSMS.js`; the send itself
is handled by `Lambdas/sendAlertHandler/` (see `LAMBDA_FUNCTIONS.md`).

The in-app "user guide" link (`#helpLink`) opens a modal with the
fullest first-party explanation of this tool, summarized here:

- **Message box**: always starts pre-filled with `"Autobus Cycling Club:\n"` — you add the ride details after it.
- **Live character/segment counter**: detects whether the message fits the **GSM-7** SMS character set (160 chars/segment) or has to fall back to **Unicode** (70 chars/segment, e.g. because of curly quotes or emoji) — messages over one segment's worth of characters get split (and billed) as multiple SMS segments by Twilio.
- **GSM-Safe Mode** checkbox: auto-replaces smart-quotes/em-dashes/ellipses with plain-ASCII equivalents to keep the message in the cheaper GSM-7 encoding.
- **Test Mode** checkbox (checked by default): sends only to the `SubscribersTest` table instead of the real `Subscribers` list — use this to sanity-check a message before going live. Unchecking it requires confirming a "LIVE MODE" warning (`cmsConfirm()` — see "CMS alert / confirm modals" above) before anything sends. **Opting out only affects `Subscribers`, never `SubscribersTest`:** a STOP or START text changes only the live list, so a test recipient who texts STOP stays `subscribed` in the test table until the next Test Mode send marks them (see `AMP_SMS_PLATFORM.md`'s "Subscriber lifecycle").
- **Results panel**: per-recipient success/failure table plus a summary count, after a send.
- **Bulk import** (nav link): replaces the *entire* subscriber list from an uploaded CSV — the club sign-up form's own export, uploaded directly, no pre-processing step (removed 2026-09-19; see below for what this replaced). This is destructive — it deletes all existing subscribers first, only once the whole file has been parsed and validated. Only the "Name" and "Your mobile number" columns are read; a row with a missing name or an unusable phone number is skipped and reported back rather than blocking the whole import. See `LAMBDA_FUNCTIONS.md`'s `bulkSubscriberUpload` section for the full parsing/validation mechanism.
- **Add subscriber** (nav link): a small modal to add one subscriber by name + mobile number without doing a full bulk re-import. This is also how a subscriber whose record was **deleted** gets back on the list: texting START can't recreate a record (see the lifecycle notes below).
- **List all subscribers** (nav link, added 2026-10-25): a read-only modal showing every record in the live `Subscribers` table: name, phone number and status (`subscribed` / `unsubscribed`), sorted by name, with a count summary. It fetches fresh on every open through `Lambdas/listSubscribers/` behind the Cognito Authorizer. The status is our own mirror of who we ask Twilio to text; Twilio's opt-out list is the authority.
- **Opt-Outs & Re-subscribing** (user-guide section, added 2026-10-27): after the season's list is bulk uploaded, every number counts as opted in; the club's first welcome text of the year is each rider's chance to opt out, and they can opt out at any later point. Nothing is done on our side: opt-outs are handled by code, the record is marked `unsubscribed`, and texting START flips it back. After the first blast, the users manage the list. The guide's Test Mode section also notes that STOP/START only change the live list.

**The full subscriber cycle** (season upload, opt-in, opt-out, re-subscribe, Twilio's role and what each system decides) is written up once in `AMP_SMS_PLATFORM.md`'s "Subscriber lifecycle".

### Bulk-import data prep — no longer needed (removed 2026-09-19)

Until 2026-09-19, the bulk-import modal expected a pre-processed
DynamoDB typed-JSON file, produced by a manual, once-a-year step done
entirely outside the codebase: export the club sign-up form as a CSV,
then convert it to JSON via a one-off AI chat prompt (extract the
`Name`/`Your mobile number` columns, normalize the phone number to
E.164, dedupe, etc.) before uploading. `bulkSubscriberUpload` (see
`LAMBDA_FUNCTIONS.md`) now does all of that itself — the modal accepts
the raw CSV export directly, and that external prep step doesn't exist
anymore. Documented here only so this section isn't mistaken for a gap
if referenced from an old note; the real mechanism lives entirely in
`LAMBDA_FUNCTIONS.md` now.
