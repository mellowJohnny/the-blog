# Frontend

Plain HTML/CSS/JS, no framework, no bundler. The Amplify build has four
steps: the generator that writes the per-review pages, sitemap and link
manifest and pre-renders the nav, footer, year picker and Browse By Set
columns into the HTML (see "Sitemap" and "Navigation system" below), then
Pagefind, which indexes the review pages for the site search (see
"Search"), then a minifier for the public scripts and `styles.css` (see "Minified in
production" under `scripts/`), then a step that deletes `Old HTML Pages/`
from the deployed copy so archived pages aren't published; all are
described in `REVIEW_PAGES.md`. Every page
loads a fixed set of `<script src>` tags and wires up behaviour with
`window.addEventListener('load', ...)` / `DOMContentLoaded` handlers
inline in the `<head>`.

## Public pages (repo root)

| Page | Purpose | Key query params | Scripts used |
|---|---|---|---|
| `index.html` | Homepage — the shared Bebas Neue masthead, always in Montreal colours with the "Rippin' Packs Since '81" tagline in its corner (see "Home page masthead and the About banner" below), over static intro and post cards written straight into the HTML (see "Home page content" below). **No scores ticker, by design.** No weather widget (its only page, `tech.html`, is archived). Its canonical, Open Graph and Twitter tags are static in the `<head>` — see "SEO and social tags". | — | `helper.js` |
| `waxReviews.html` | Card set review stream — the main hockey card content. Since 2026-10-30 it is two things: the **template** the generator copies into one page per set (`/reviews/<slug>/`, with that set's head tags and `year`/`pageName`/`blogCat`/`setID` fixed in the HTML), and the page that still serves the **old query-string URLs**, which rewrite their own address to the slug page once the set loads. See "Linking to one specific set" below and `REVIEW_PAGES.md`. The title, description, canonical, Open Graph/Twitter tags, JSON-LD and breadcrumb are written by JavaScript for every set (a generated page already has the first four in its HTML) — see "SEO and social tags". | `year`, `pageName`, `blogCat`, `sortOrder`, `setID` (all fixed in a generated page) | `wax.js`, `ticker.js`, `helper.js` |
| `reviews/<slug>/index.html` | **Generated, not in git** (gitignored): one page per live set, written by every Amplify build from `waxReviews.html`, with the review itself pre-rendered, plus `reviews/index.json` (the link manifest). See "Sitemap" below and `REVIEW_PAGES.md`. | — | same as `waxReviews.html` |
| `reviews/<slug>/checklist/index.html` | **Generated, not in git**: one checklist page per set with a checklist, from `tools/generateReviewPages/checklistTemplate.html`, with the full list in the HTML and the modal's Print, Download PDF and filters, and its cards beside it as `cards.json` (2026-12-19), which the filters and PDF work from. See "Checklist display" below and `REVIEW_PAGES.md`. | — | `wax.js`, `helper.js` |
| `siteSearch.html` | Search (launched 2026-12-28, replacing Player Search): players, with each player's full card list, and set reviews, from the Pagefind index the build writes. The nav's Search link opens the same search as a slide-out on every page; this page is its address (`?q=`, `?player=`) and the footer's link. No scores ticker. See "Search" below. | `q`, `player` | `siteSearch.js`, `helper.js` |
| `lockout.html` | Static essay about the 2004-05 NHL lockout. Special-cased redirect target — see below. Its title, description, H1 and social tags are static in the HTML (nothing sets them from JavaScript any more); the breadcrumb is filled by `renderBreadcrumbs()`. Its `year`/`pageName`/`blogCat` globals are fixed (`"2004"`, `"mcd"`, `"mcd"`), not read from the URL, since the nav, footer and sitemap link to the bare `/lockout.html` (2026-11-06); the old per-year hero-image preload went with them (there is no 2004 hero). It loads no set, so it has no loading spinner. | — | `wax.js`, `ticker.js`, `helper.js` |
| `theJunkWaxYears.html` | Static essay on hockey's "Junk Wax" era (the late-80s/early-90s overproduction boom this site's card reviews mostly cover). Linked from `waxReviews.html`'s junkWax intro copy (`renderCardIntro()`, `wax.js`). Since 2026-11-05 it has no set-o-matic year picker (an essay isn't one of the review pages), and its "Junk Wax Curious?" heading sits inside the essay's `.intro` block, the way the Home page places its heading, so the two line up. Was briefly moved into `Old HTML Pages/` by mistake and missed the site-wide HTML/CSS-conformity and SEO passes as a result — since restored and brought in line with the other pages (masthead/fonts/script-loading now match `lockout.html`'s pattern; a `<meta description="...">` typo, which meant this page never actually had a working meta description, and a broken `class="flex-container, intro"` — a stray comma silently prevented that layout class from ever applying — were also fixed). | — | `ticker.js`, `helper.js` |
| `timeline.html` | Interactive timeline of the Junk Wax era — one flip card per season, built in the browser from a markdown file. See "Junk Wax timeline" below. | — | `timeline.js`, `ticker.js`, `helper.js` |
| `browseBySet.html` | Every live set in two columns (Major Releases; McDs and Timmies), grouped by season, each with Review and Checklist links (the Checklist link opens the set's checklist page), plus an `ItemList` JSON-LD block of the same links. Since 2026-11-05 the build pre-renders both columns into the HTML, so it is the one page whose raw HTML links to every `/reviews/<slug>/` page. Carries the scores ticker. Linked from the nav (a top-level link after Checklists) and footer as "All Sets". See "Browse By Set" below. | — | `browseBySet.js`, `wax.js`, `ticker.js`, `helper.js` |
| `checklists.html` | The Checklists hub (2026-12-06): every set with a checklist page, in the same two columns and season groups as All Sets, each set's name (without the year) linking to its `/reviews/<slug>/checklist/` page, plus an `ItemList` JSON-LD block of those links. Pre-rendered by the build like All Sets. Carries the scores ticker. Linked from the nav (before All Sets) and footer as "Checklists". See "Checklists hub" below. | — | `browseBySet.js`, `wax.js`, `ticker.js`, `helper.js` |
| `waxMuseum.html` | The Wax Museum: a gallery of wax packs, one flip card per pack (front: pack image, set, details; back: the pack's back image and notes). Data comes from the `WaxPacks` table, entered in the CMS's wax pack pages, through the build's `reviews/wax-packs.json` (`getWaxPacks` only as a fallback). Masthead, nav and footer like the other pages; no scores ticker. See "The Wax Museum" below. | — | `waxMuseum.js`, `helper.js` |
| `mcfarlanesGarage.html` | McFarlane (McFarlane's Garage until 2027-01-01): a gallery of McFarlane Sportspicks hockey figures, one card per figure, with a full-size photo pop-up. Data comes from the `Sportspicks` table via `getSportspicks`, entered in the CMS's Sports Picks pages. Masthead, nav and footer like the other pages; no scores ticker. See "McFarlane's Garage" below. | — | `mcfarlanesGarage.js`, `helper.js` |
| `about.html` | The About page: the shared masthead (random team colours, like the other inner pages, since 2026-11-19), and its single `blogType` 98 post is fetched, so it stays editable in the CMS. Its H1 is static in the HTML, as are its social tags and an `AboutPage`/`Person` JSON-LD block (the reviews' author). Footer link only. See "About page" below. | — | `blogs.js`, `helper.js` |

**No longer live**: `cards.html` (the "what is Junk Wax" essay) and `cardChecker.html` (the "Card-O-Matic" slot calculator) were both moved to `Old HTML Pages/` on 2026-08-15, and `tech.html` (the old Tech / Mach-E / Raspberry Pi blog stream, the only page with the weather widget) and `example.html` (a reCAPTCHA demo) followed on 2026-11-05. Since that date the build deletes `Old HTML Pages/` from the deployed copy (`amplify.yml`), so none of them is reachable any more; they stay in git. See "Orphaned / legacy files" below.

**Page titles** follow one pattern: `Heading - short description | Junk Wax Hockey` (for example "The Wax Museum - vintage and junk wax hockey card wax packs, front and back | Junk Wax Hockey"), in `<title>` and the matching `og:title`/`twitter:title`. Review pages follow their own template, from the set's data (`reviewPageTitle()`, `helper.js`): "<set> Hockey Card Review: Key Rookies & Checklist", or "... Review & Checklist" when the checklist has no rookie cards (the CMS has no title field). Checklist pages are "<set> Hockey Card Checklist (N Cards)". See "SEO and social tags".

**Page headings** share one size: the intro `h1`s (Home, About, The Junk Wax Years), the `.header-style h1`s (Search, Timeline, Browse By Set, The Wax Museum, Lockout) and the review pages' intro `h2` are all 34px (one rule in `styles.css`). On the public pages the `.header-style` block is also sized and padded to start exactly where the `.intro` text column does, at every width (a `body:has(.site-footer)` rule, so the `/cms` pages, which share the class, keep their layout). The title sits 13px below the nav (25px below the breadcrumbs, from the trail's bottom padding) with about 23px down to the intro text, the same on every page; the intro block's own padding is one shared rule rather than one per page.

**Section headings** go through two shared rules, so they can't drift apart: an h2 rule (`.blog-title`, `#timelineTitle`, `.browse-col-heading`: 26px navy, 22px on phones) and an h3 rule (`.player-search-set-name`, `.browse-season-heading`, `.site-search-section`: 20px navy). Bylines are one `.byline` class (dark grey, upright), built by `blogs.js` and `buildCardSetMarkup()`. Colours, sizes and markup rules for all of this are binding in `STYLE_GUIDE.md`, and `tools/styleCheck/check.mjs` checks them.

### `waxReviews.html` → `lockout.html` redirect

`waxReviews.html` has an inline script that checks if the URL is
exactly `?year=2004&pageName=mcd&blogCat=mcd` and, if so, immediately
redirects to `lockout.html?year=2004&pageName=mcd&blogCat=mcd` — there
was no 2004-05 McDonald's set (season was cancelled), so this swaps in
the essay page instead of showing an empty/broken review page for that
one year+category combination.

Old links that carry `pageName` but no `blogCat` (for example
`?year=1987&pageName=junkWax`, which Google had indexed from an earlier
version of the site) used to ask the API for `blogCat=null` and show
"coming soon". `resolveBlogCat(blogCat, pageName)` in `helper.js` now
takes the category from `categoryRanges` when `blogCat` is missing, so
those URLs load their set and rewrite to its `/reviews/<slug>/` page like
any other old URL.

### Sitemap

`sitemap.xml` (repo root, referenced from `robots.txt`) lists every
real entry-point page for search-engine crawlers (Google, Bing, etc.).
It is a generated file, and since 2026-10-30 it is **not committed**:
`tools/generateReviewPages/generate.mjs` writes it (and the review pages
and link manifest, see `REVIEW_PAGES.md`) on every Amplify build, from
the live site's own data, and `.gitignore` lists `/sitemap.xml`. A save
to a live set in the CMS starts a build, so the sitemap follows the sets
with no manual step. (Before that, `tools/generateSitemap/generate.mjs`
was run by hand and the result committed; that tool was replaced.)

Every review has its own page (see "Linking to one specific set"), and
the sitemap lists one URL per set: its `/reviews/<slug>/` page, which is
also that page's canonical, followed since 2026-11-19 by its checklist
page, `/reviews/<slug>/checklist/`, when it has one with cards. The old rule (the bare year URL
for a one-set year, one `&setID=` URL per set otherwise) is gone, since
a multi-set year no longer has a URL that stands for it.

The generator reads the set list from the public `getPublicCardSets`
endpoint (see `API_ENDPOINTS.md`) instead of a hardcoded year list, and
reads `categoryRanges` straight out of `scripts/helper.js` to work out
each set's `pageName`, so those year ranges are no longer duplicated
(they were until 2026-10-30); a live set outside every range stops the
run with an error instead of being silently dropped. The old design (a
hardcoded year-by-year list) had drifted from the site and left three
live years out of the sitemap. If the endpoint is unreachable, or a set
has a missing or duplicate slug, the generator exits without writing and
the build fails, so Amplify keeps the previous deployment. The static
pages (home, Search, Lockout, The Junk Wax Years, Timeline,
Browse By Set, The Wax Museum, About) are listed alongside. There are no
`tech.html` URLs: that page is archived and not published.

Search engines re-fetch a submitted sitemap on their own schedule, so
deploying is enough; resubmitting in Search Console only nudges it.

Every URL carries a `<lastmod>` date (YYYY-MM-DD), so a crawler can
tell which pages changed and re-fetch those first:

- a **review** uses its `updatedAt`, which `updateCardSet` writes on
  every CMS save, and falls back to its publish date `now` for a set
  that has never been edited since `updatedAt` was introduced. Both
  fields come back from `getPublicCardSets`. A set's date therefore
  moves when you save it in the CMS, and only then;
- a **checklist page** uses the later of its set's date and
  `checklistUpdatedAt`, which `saveChecklist` writes on every checklist
  save or delete;
- a **static page** uses the date of its last git commit
  (`git log -1 --format=%cs -- <file>`), which works in the Amplify
  build because it has the full history (checked from a diagnostic
  build's log). A page change shows up in `<lastmod>` on the build its
  commit starts;
- a URL with no usable date simply gets no `<lastmod>` rather than a
  made-up one.

Nothing is run or committed by hand any more: the Amplify build runs
the generator (`amplify.yml`), whether it was started by a git push or
by a CMS save.

## `scripts/` — shared JS

### Minified in production

The files described below are the **readable source**. Since 2026-10-30 the
Amplify build overwrites its own copies of the public ones (`helper.js`,
`wax.js`, `ticker.js`, `blogs.js`, `siteSearch.js`, `browseBySet.js`,
`timeline.js`, `waxMuseum.js`, `mcfarlanesGarage.js`) and `styles/styles.css` with minified versions, each with a
linked source map (`x.js.map`) beside it, so the live site serves about half
the bytes (roughly 67 KB to 34.5 KB over the wire, since the CDN already
compresses with Brotli). The URLs are unchanged and nothing is committed
minified. The CMS scripts, `auth.js` and `scripts/fonts/*` are not minified.
Working with it (full details in `REVIEW_PAGES.md`): edit the readable
source only; add any new public script or stylesheet to the list in
`tools/minifyAssets/minify.mjs`; keep top-level `function`/`let`/`const`/`var`
declarations at the start of a line, because the build checks that every such
name survives minification (inline `onclick` handlers and calls between scripts
rely on them) and fails, leaving the previous deployment live, if one doesn't;
and expect a production console error to show a minified line unless dev tools
are open, which load the source map and show the real file and line.

| File | Responsibility |
|---|---|
| `blogs.js` | `fetchBlogs()`/pagination/rendering for the blog stream, which `about.html` uses to load its single editable post. It still holds the Tech pages' intro copy (`renderBlogIntro()`) and the weather widget (OpenWeatherMap, from the visitor's geolocation; the bootstrap does nothing on a page with no `#weather` element), but their only page, `tech.html`, was archived on 2026-11-05. Loaded by `about.html` only. |
| `wax.js` | Card set intro copy (`renderCardIntro()`, which draws the pure `cardIntroHtml(pageName)` only when the intro isn't already pre-rendered), `fetchCardSetsByYear()`/pagination/rendering for card set reviews (the fetch goes through `fetchJsonWithRetry()` and `waxReviews.html` starts it on `DOMContentLoaded` — see "SEO and social tags"; on a generated page, whose review is pre-rendered, it shows no spinner and a failed or empty reply leaves the pre-rendered review in place), `fetchPageTitle()` (sets each shown set's title, description, social tags, JSON-LD and breadcrumb; the Product/Review object comes from the pure `cardSetJsonLd()`, which the build generator also runs), `initChecklistPage()` (a checklist page's data load, which turns on its filters and Download PDF — see "Checklist display"), `reviewPath(item)` and `buildReviewCanonicalUrl(item)` (a set's `/reviews/<slug>/` address and the canonical built from it; the query form only for a set with no slug), `syncSetIdInUrl()` (replaces the address bar with the shown set's slug page — for every set, so an old query-string URL, and each set reached by pagination, ends up on its own clean address), the sort of a year's sets by `compareSetsForDefault()` from `helper.js`, the thumbs up/down vote widget (`castVote()` — see "Voting feature" below), and the checklist modal (`openChecklistModal()`/`closeChecklistModal()`/`renderChecklistGroups()`, plus PDF export via `exportChecklistPdf()`/`buildChecklistPdfDocument()` — see "Checklist display" below; the rendering functions and `checklistFilterAvailability()` sit between `// checklist-block:start`/`:end` comments, which the build generator runs to pre-render the checklist pages, so keep that slice DOM-free; its HTML-escaping now uses the shared `escapeHtml()` in `helper.js`, moved there 2026-08-24 when `playerSearch.js` needed it too). Pagination controls (`renderPaginationControls()`, a wrapper around the pure `paginationHtml(sets, index, hrefFor)`) only render when there's more than one set for a given year/category — most years have exactly one, only 1989-90 onward have multiple; they sit in the review's tail, `reviewTailHtml()` (pure: the `#paginationControls` row directly above `voteWidgetHtml()`'s vote widget), which `displayCardSet()` appends and the build generator pre-renders into every review page (2026-12-19), so Back/Next and the votes no longer wait on the API. The previous and next entries are real `<a href>` links to the neighbouring set's page (`reviewHref(item)`: the `/reviews/<slug>/` path, or the query form for a set with no slug), not click handlers (`nextPage()`/`prevPage()` were removed), so crawlers follow them and Back works; at either end the missing direction is a disabled `<span>`. The prev/next set name in that label always drops its leading release year (`stripYearFromSetName()` — e.g. "1991-92 Pinnacle" → "Pinnacle"), since the year picker above already shows the year and the shorter label fits a phone. It used to show the full name on desktop and the short one on phones, via a `.pagination-setname-full`/`.pagination-setname-short` pair of spans that a mobile breakpoint swapped between; that pair and its CSS were removed so one rendering path serves every width. The name goes through `escapeHtml()` before it is inserted. The NHL scores ticker and its game modal used to live here and moved to `ticker.js` — see below. Also the year picker's set shelf (`setShelfHtml()`, pure and run by the build too, plus `initSetShelfEarly()`/`initSetShelf()`/`positionSetShelf()` — see "The set shelf" below) and the Wax Pack modal (`openWaxPackModal()`, `renderWaxPackCarousel()`, `showWaxPack()` — see "Wax Pack modal" below). |
| `ticker.js` | The NHL/PWHL scores ticker under the masthead (`initNhlTicker()` and its helpers — see "NHL scores ticker" below) and the game modal opened from it (`openNhlGameModal()` and its render helpers — see "NHL game modal" below). Moved verbatim out of `wax.js` so pages that have nothing else to do with card sets (the essays, the Timeline) can show the ticker. Starts itself on `DOMContentLoaded`. |
| `timeline.js` | `timeline.html` only: fetches `/timeline/timeline.md`, parses it (`parseTimelineMarkdown()`) and builds the flip cards (`renderTimeline()`, `buildTimelineCard()`). Entry point is `initTimeline()`. See "Junk Wax timeline" below. |
| `browseBySet.js` | `browseBySet.html` and `checklists.html` (`initBrowseBySet("checklists")` picks the hub's column builder, link and empty message from `BROWSE_MODES`; see "Checklists hub"): on a built page (columns already in the HTML) it does nothing more (2026-12-19); otherwise it fetches the live set list once from `getPublicCardSets` (`BROWSE_SETS_URL`), splits it into the two columns, groups by season and builds the Review/Checklist links (`initBrowseBySet()`; `browseReviewUrl()` builds a set's review URL for both the links and the `ItemList` JSON-LD from `setBrowseItemListJsonLd()`, a DOM wrapper around the pure `browseItemListJsonLd(sets, urlFor)` the build also runs: its `/reviews/<slug>/` page when the set has a slug, else the old query-string form). Checklist links go to the set's checklist page, `/reviews/<slug>/checklist/` (since 2026-11-19; they used to open the modal). The column markup comes from `browseColumnHtml(sets)`, a pure function the build generator also runs (in a Node sandbox) to pre-render the columns into the page, so the two can't drift. See "Browse By Set" below. |
| `waxMuseum.js` | `waxMuseum.html`, plus `waxReviews.html`, which loads it only for `buildWaxPackCard()` and `fetchWaxPacks()` (the Wax Pack modal; only `waxMuseum.html` calls `initWaxMuseum()`). `fetchWaxPacks()` gets every pack once per page load, from the build's `reviews/wax-packs.json` (`WAX_PACKS_DATA_URL`), else from `getWaxPacks` (`WAX_PACK_GET_URL`). On the museum it sorts them (`sortWaxPacks()`: oldest year first, then one set at a time A to Z, then series order, then "Low" before "High" packs, then name) and renders the flip cards in batches of six as the visitor scrolls (`renderWaxMuseum()`, `buildWaxPackCard()`). Entry point is `initWaxMuseum()`. See "The Wax Museum" below. |
| `mcfarlanesGarage.js` | `mcfarlanesGarage.html` only: fetches every figure once from `getSportspicks`, sorts them (`sortFigures()`: oldest year first, then series, then A to Z by last name) and renders the cards in batches of six as the visitor scrolls (`buildFigureCard()`), plus the full-size photo pop-up (`openFigureModal()`). Entry point is `initMcfarlanesGarage()`. See "McFarlane's Garage" below. |
| `cmsWaxPack.js` | The three CMS wax pack pages (`newWaxPack.html`, `pickWaxPack.html`, `waxPackEdit.html`): the shared form, its fixed manufacturer/packaging/type dropdowns, the front/back image pickers (S3 `img/wax-packs/`), the review-link dropdown (from `getPublicCardSets`), and the save and delete calls, which send the Cognito token. See `CMS_GUIDE.md`. |
| `helper.js` | Cross-page utilities: a generic `escapeHtml()` (moved here from `wax.js` 2026-08-24, shared with `siteSearch.js`), `stripHtmlTags()` (extracted from `estimateReadingTime()`'s own tag-stripping regex so the SEO helpers below can build plain-text descriptions/structured-data fields from the same raw HTML `postBody` without duplicating it), `truncateAtWord(text, max)` (cuts plain text at a word boundary and adds "..." only when it cut — shared by `wax.js`'s description fallback and the CMS SEO generators), `renderBreadcrumbs(pageName, label, url)` with `SITE_ORIGIN` (the visible breadcrumb nav plus its `BreadcrumbList` JSON-LD, built by the DOM-free `breadcrumbTrail()`, `breadcrumbHtml()` and `breadcrumbJsonLd()` that the build generator also runs), `estimateReadingTime()`, date formatting (`fixDate()`, `getMonthName()`), the generic sort comparator `getSortOrder(property, order)` (used for both blogs, by `time`, and card sets, by `stars` — consolidated from two identical functions on 2026-08-12), the dynamic top nav (`NAV_ITEMS`/`NAV_GROUPS`/`NAV_SELF`/`NAV_MAP`, the pure `navHtml()` and the thin `fetchNav()`, plus the delegated click that loads `siteSearch.js` and opens the search slide-out from the nav's Search link, `loadSiteSearchScript()`; see "Navigation system"), `resolveBlogCat()` (the category for an old review URL that has `pageName` but no `blogCat`), the review-link upgrade (`loadReviewLinks()` fetches `/reviews/index.json`, the manifest each build writes, as soon as `helper.js` runs on any non-CMS page; `applyReviewLinks()` swaps the `href` of every link carrying `data-review-cat`/`data-review-year` or `data-review-setid` to its `/reviews/<slug>/` page, called after the nav, footer, breadcrumb, year picker and a search's player card list render; `reviewLinkAttrs()` adds those attributes for a `NAV_ITEMS` entry with a `review` year; `compareSetsForDefault()` is the one rule for which set a bare-year link opens — highest `stars`, ties by `setName` — shared with `wax.js`'s sort; see "Linking to one specific set"), the "set-o-matic" year-picker builder (the pure `setPickerHtml()` plus the thin `renderSetPicker()` — renders as plain flex-wrap `<div>`s, not a table; see "Mobile / responsive design" below) and its `categoryRanges` data (hoisted to module scope 2026-08-24 so `getPageNameForYear(blogCat, year)` — used by `siteSearch.js` to build a player's review links — can share it rather than duplicating the ranges a third time; since 2026-10-30 `tools/generateReviewPages/generate.mjs` also reads this literal straight out of the file, so keep it a plain object literal ending in `};` at the start of a line), the SEO/social meta pair `setPageMeta({title, description, image, url, type})` (creates or updates `<title>`, the meta description, `link[rel=canonical]`, and the Open Graph/Twitter Card tags in one call — now used only by `waxReviews.html`, whose values depend on data (it also served the archived `tech.html`); the static pages carry those tags in their HTML instead, see "SEO and social tags") and `setJsonLd(id, data)` (creates or replaces a `<script type="application/ld+json">` block by id, so a page can update its own structured data as new content loads without accumulating duplicate blocks — see `PUBLIC_PAGE_FLOWS.md` for how `waxReviews.html`/`lockout.html` and the blog pages each use both), `cmsAlert(message)` and `cmsConfirm(message)` (styled, Promise-based replacements for the native `alert()`/`confirm()`, used throughout the CMS — `cmsConfirm()` resolves a boolean and uses a red header instead of `cmsAlert()`'s blue, to flag the more serious/destructive action; see `CMS_GUIDE.md`'s "CMS alert / confirm modals" section; kept here rather than a dedicated file, per the site owner's preference for growing `helper.js` over adding a new `<script>` tag per feature), `withWrapSizes(html)` (writes `--wrap-w`/`--wrap-h` custom properties into the inline style of every `.img-wrap-sm`/`.img-wrap-md` image in a `postBody`, read from that style's own size, not the `width`/`height` attributes — see "Mobile / responsive design" below and `CMS_GUIDE.md`'s "Wrapped/middle images in review body content"; run by `buildCardSetMarkup()`, so the sizes are in the markup and a pre-rendered review is right from the first paint; it replaced the DOM-based `applyImgWrapSmSizing()` on 2026-11-19), the phone-copy helpers for CMS-processed card images (`phoneImageUrl(url)` gives an `img/cards/v2/` image's `-sm.webp` phone copy; `withPhoneSource()` wraps an `<img>` in a `<picture>` that serves it at 600px and below; `usePhoneFallback()`/`attachPhoneFallbacks()` drop back to the full image when a phone copy is missing — see "Card set markup is shared with the CMS preview" and `CMS_GUIDE.md`), `buildCardSetMarkup()` (the single source of truth for a card set review's HTML, shared by the live site's `displayCardSet()` and the CMS Preview dialog's `cardSetPreviewMarkup()` — added 2026-09-28 to end the drift between two hand-maintained copies; see "Card set markup is shared with the CMS preview" below), the one loading spinner every public page uses (`showSpinner(container)` — see "Loading spinner" below), hamburger menu toggle, cookie helper, the copyright-year footer line (`fetchCopyrightYear()`) and the public-page footer's link columns (`FOOTER_SECTIONS`, the pure `footerHtml()` and the thin `fetchFooterLinks()` — see "Site footer" below). The nav block and the footer block are each wrapped in `// nav-block:start`/`:end` and `// footer-block:start`/`:end` comments: the build generator runs exactly those slices (plus a few single functions it lifts by name) to pre-render the same markup, so keep the comments and keep those functions free of DOM access. The same goes for the `// worth-block:start`/`:end` slice: What's It Worth?'s markup (`worthPageHtml()`, `worthItemHtml()`, `worthPickerHtml()` and friends; see "What's It Worth?" below), which the build pre-renders and the CMS Money Wax previews reuse. |
| `siteSearch.js` | The site's search, on `siteSearch.html` (`initSiteSearch()`) and in the nav's slide-out (`openSiteSearchDrawer()`, built on first use): players from `reviews/player-names.json`, set reviews from the Pagefind index and the link manifest, a player's full card list from `reviews/player-cards.json` (`searchPlayerName` as the fallback), and the recent searches (localStorage). Replaced `playerSearch.js` (archived in `Old HTML Pages/scripts/`) on 2026-12-28. The build reads its `PLAYER_SEARCH_API_URL` line. See "Search" below. |
| `cmsShell.js` | The cardStack CMS's left rail: the `CMS_RAIL` list (sections, their list pages and the page ids each owns) and `renderCmsShell(pageId)`, called from the load handler of every shell page to fill `#cmsRail`, mark the current section, make each headed section collapsible (remembered in localStorage, `cmsRailCollapsed`) and paint the rail counts (`cmsRailCounts`, kept an hour). It also wires the form-field "i" toggletips (`initCmsHints()`, loading the `interestfor` polyfill only where the browser lacks it), and `initCmsFold(groupsId, expandId, collapseId)`, which gives a grouped list's Expand all / Collapse all pills the other pill groups' pressed cue (`aria-pressed`: ✓ and fill) when every group is open or every group is closed, kept in step by a MutationObserver on the groups' `open` attribute, since a re-render can replace them without firing `toggle`. CMS-only, not minified. See `CMS_GUIDE.md`'s "The cardStack shell". |
| `cmsDashboard.js` | `cms/wlcms.html` (the Dashboard; its To Do list is `cmsTodo.js`): today's date, the Recently edited list (`loadRecentlyEdited()`, the 5 newest by `updatedAt`, else `now`, from four public GETs plus `getStagedCardSets` with the Cognito token, so draft card sets are listed too, labelled "Card Set (draft)"; since 2026-12-28) and the Site health rows: `runDashboardCheck()`, `runAllHealthChecks()` (the `adminTools.js` checks one after another) and `reportCheckResult()`, which shows each check's result and remembers it in localStorage (`cmsHealthChecks`) for 7 days. See `CMS_GUIDE.md`'s "The Dashboard". |
| `adminTools.js` | The Dashboard's Site health panel (`cms/wlcms.html`; formerly `cms/admin.html`): a growing set of self-service site-health checks (broken images, review-image alt text and size, review pages deployed, orphaned checklists), each its own function calling the site's existing read APIs directly; the orphaned-checklist check can also delete the ticked checklists through `saveChecklist`. Its `fetchAllCardSets()` (every live set, via `getCardSetsByYear`, shared by the two image checks) happens to share a name with a different function in `cmsCardSet.js` (the CMS pick list); the two files are never loaded on the same page, so they don't clash, but rename one before ever loading both. See `CMS_GUIDE.md`'s "Site health checks" section. |
| `auth.js` | Cognito OAuth2 code exchange + token refresh, gates every `/cms` page. See `AUTH.md`. |
| `cmsBlog.js` | The Core Content pages (`Blogs` table): the list (`initBlogList()`: Live/Staged tabs, grouped by type, searchable), the shared form for `createBlogPost.html`/`blogEdit.html` (`initNewBlogPage()`, `initEditBlogPage()`, `populateBlogForm()`, `browseBlogImage()`), and save/delete (`submitBlog()`, `deleteBlog()`). `BLOG_TYPE_LABELS` is also read by the Dashboard's checks. Rewritten in the 2026-12-14 CMS redesign. See `CMS_PAGE_FLOWS.md`. |
| `cmsCardSet.js` | The card set pages: the Card Sets list (`initCardSetList()`: live and draft in one list, category pills, season groups, filters in the address), the shared form for `createCardSet.html`/`setEdit.html` (`initCardSetForm(mode)`, `saveCardSetForm(mode)`, then `createCardSet()`/`updateCardSet()`; `fetchCardSetByID()`, `populateCardSet()`, `showCardSetEditHead()`, `loadSetChecklistSummary()`), and the Preview dialog (`openPreview()`, `cardSetPreviewMarkup()`, `setPreviewWidth()` for Desktop/Phone, `closePreview()`). There is no delete: sets are never deleted. Also owns the Star Rating widget shared by `createCardSet.html`/`setEdit.html`: `initStarRatingWidget()` (five star radios, so clicks and arrow keys both choose; hover previews) and `setStarRating(value)` (called by `populateCardSet()` once a set's real rating loads) — see `CMS_GUIDE.md`'s "Star Rating widget". `cardSetPreviewMarkup()` carries no copy of the review markup: it calls `buildCardSetMarkup()` in `helper.js`, the same builder the live site uses, so the preview can't drift from production — see "Card set markup is shared with the CMS preview" below. Also the forms' two Wax Pack type-aheads (`initWaxPackField()`, `loadWaxPackIndex()`, `setWaxPackField()` — see `CMS_GUIDE.md`'s "Wax pack links"). |
| `cmsImageBrowser.js` | Two things sharing one bucket listing (`loadCmsImageFiles()`, once per page) and the upload folders (`CMS_IMAGE_FOLDERS`: card sets, wax packs, figures, Money Wax, Core Content, each with its image processor). **The image picker**: a `<dialog>` built on first use (`cmsPickerDialog()`), opened on one folder by `openImageBrowser(targetFieldId, onSelect, directory, processor, title)` or `openBlogImageBrowser()` on every CMS form with an image; it shows that folder's tiles with a search box, or takes a new photo, runs the folder's processor and uploads it (`putCmsImageFile()`, phone copy first). With an `onSelect` callback it hands back `(fileName, imageUrl)` instead of filling a field, which is how the editor's image-insert buttons reuse it. **The Images page** (`cms/images.html`, `initImagesPage()`): browse every image by folder pill, search, upload, copy a link, check where an image is used across all content (`findImageUses()`), and delete an unused one through `deleteCmsImage`. See `CMS_GUIDE.md`'s "Image picker / uploader" and "The Images page". |
| `cmsFormUI.js` | Generic CMS form UI: `initTinyEditor` (TinyMCE init), `initPreviewEditor` (the inline editor behind the `setEdit.html` preview modal) plus the submit-button state helpers (`cmsButtonSubmit`, `cmsCreateButtonReset`, `changeMeBack`, `cmsUpdateButtonReset`, `changeMeBackUpdate`). Split out of the former `cms.js` — see `cmsBlog.js` row above. `fetchCopyrightYear()`, also formerly in `cms.js`, was dropped entirely during the split rather than migrated to any of these 4 files — it was a byte-identical duplicate of the copy already in `helper.js`, and every page that used the `cms.js` copy already loaded (or gained) `helper.js`. `initTinyEditor(selector, { cardImageBlocks })` gained an options param 2026-09-22 — true only on `createCardSet.html`/`setEdit.html`, it swaps TinyMCE's native image button/plugin for two custom ones (`registerCardImageBlockButtons()`) that insert the site's wrap/middle review images as atomic, non-editable blocks; `stripEditorOnlyMarkup()` removes that editor-only markup before any save. The wrap dialog inserts a fixed 150×150 inline size and offers a **Logo Type** dropdown (All-Star Logo → `img-wrap-sm`, Corporate Logo → `img-wrap-md`, the default) — it briefly auto-computed dimensions from the picked file's `naturalWidth`/`naturalHeight` instead, but that was dropped once wrap images settled on a standard size. See `CMS_GUIDE.md`'s "Wrapped/middle images in review body content". Also hosts the card-set SEO helpers: the **Generate** button functions for the keywords and URL slug (`generateSeoKeywords()`, `generateSeoSlug()`, built from the form's own values — see `CMS_GUIDE.md`) and the description (`generateSeoDescription()`, written by Claude — see `SEO_DESCRIPTION_GENERATOR.md`); there is no SEO title field, since the build sets the title, `seoSlugProblem(slug)` (the required-and-URL-safe check `createCardSet()` and `updateCardSet()` run before saving; the Lambdas repeat it), the length counters and textarea auto-sizing (`updateSeoCharCounts()`, `autosizeTextarea()`), and the middle-image helpers (`imageNaturalSize()`, `fillMiddleImageSizes()`, `middleImageAltDefault()`). Also defines `tinyEditorReady`, a promise resolved with the editor once `tinymce.init()` finishes: `populateCardSet()`/`populateBlogForm()` set the body through it, since the edit pages' record fetch can finish before the editor exists. |
| `adminSMS.js` | Autobus SMS admin page logic: character/segment counter, GSM-7 vs Unicode encoding detection, broadcast send, bulk subscriber import, add-subscriber modal. See `CMS_GUIDE.md`. |
| `checklistUpload.js` | `cms/uploadChecklist.html`: the three steps (pick a PDF, check the parsed rows, save), the check table with its "To check" flags (`flagRowsToCheck()`), the save summary ("Replaces the 264 cards in …"), `saveChecklist()`, the `?mode=edit` path that loads a stored group's rows for correcting (`initChecklistEdit()`), the `?set=&group=&type=` prefill the Checklists list links with, and the Set Name type-ahead. The type-ahead began as a copy of the retired Player Search's type-ahead (CMS and public code kept apart on purpose), and differs from it in two ways: its index is in-memory only (the checklist groups plus two Cognito-authorized card set lists, not a public one worth persisting to `localStorage`), and it renders suggestions with `textContent` since set names contain apostrophes. See `CMS_GUIDE.md`'s "Checklists". |
| `cmsChecklists.js` | `cms/checklists.html`, the CMS Checklists list: every set with a checklist (from `searchPlayerName?groups=1`, `fetchChecklistGroups()`), its groups as chips and its card total, a search, and per set an Edit row listing each group with Edit cards, Replace from PDF and Delete (`deleteChecklistGroup()`, a `saveChecklist` `confirmDelete` request). Also supplies `SAVE_CHECKLIST_URL` and `fetchChecklistGroups()` to `checklistUpload.js`, so it loads on the upload page too. See `CMS_GUIDE.md`'s "Checklists". |
| `cmsMoneyWax.js` | The Money Wax pages (`pickMoneyWax.html`, `newMoneyWax.html`, `moneyWaxEdit.html`): the list grouped by set with search, season and "No image" filters, each set's intro dialog, the shared entry form with its "On the page" preview (drawn by the public page's own `worthItemHtml()`/`worthSetHtml()` from `helper.js`), "Save and add another", the image picker on `img/money-wax/`, and the save and delete calls, which send the Cognito token. See `CMS_GUIDE.md`'s "Money Wax (What's It Worth?)". |
| `cmsTodo.js` | The Dashboard's To Do list: add, tick (a struck-through moment before it moves to Done), edit in place, delete with Undo, reorder by dragging the handle or Alt+Up/Down, clear done. The whole list is saved (debounced) through `saveCmsTodos`, and a stale save's 409 is shown with a Reload button. See `CMS_GUIDE.md`'s "The Dashboard". |
| `cardSlotCalc.js` | `computeGridSpace()` — the Card-O-Matic slot/page calculator, used only by `cardChecker.html`. **No longer live** — `cardChecker.html` moved to `Old HTML Pages/` on 2026-08-15 (see "Public pages" above); this row previously said "Still live," which went stale when that move happened and wasn't updated here. |
| `quadratic.js` | **Deprecated** (2026-08-12) — `quadSolver()`, a quadratic equation solver used only by `Old HTML Pages/quad2.html`, which is itself orphaned (not linked from current nav — see "Orphaned pages" below). Excluded from future JS work. |
| `pw.js` | **Deprecated** (2026-08-12) — `generatePassword()`, a tiny random password generator used only by `Old HTML Pages/pw.html`, itself orphaned. Excluded from future JS work. |
| `magic8Ball.js` | **Deprecated** (2026-08-12) — console-only Magic 8-Ball toy (hardcoded question, `console.log`s the answer — no DOM interaction). Not linked from any page. Excluded from future JS work. |

## SEO and social tags

Two kinds of crawler read this site, and they differ in the one way that
matters here. **Google runs JavaScript** (Search Console's "View crawled
page" shows the JS-built nav, footer and review text), so anything a
script writes into the page is indexed. **Facebook, Discord, Reddit and X
do not**: they read the raw HTML once, so a preview card is built only
from tags that are literally in the file. A tag that exists only after
JavaScript runs therefore works for search but gives a bare link when
the page is shared. The rules below follow from that.

**Static pages** (`index.html`, `about.html`, `browseBySet.html`,
`checklists.html`, `siteSearch.html`, `theJunkWaxYears.html`, `timeline.html`,
`waxMuseum.html`, `mcfarlanesGarage.html`, `lockout.html`) hold their `<title>`, meta description, `canonical`, the
`og:` tags (type, title, description, url, image) and the `twitter:`
tags (card, title, description, image) directly in the `<head>`. The
HTML is the only source: their old `setPageMeta()` calls were removed so
the values can't drift between a file and a script. The image on every
one is the site-wide `img/blog/waxPacks_Home.webp`, the pile of wax packs on the Home page (since 2026-11-14; before that, the `hellaFilesArch.webp` architecture sketch). The generator's `DEFAULT_IMAGE`, for a review page whose set has no header image, is the same file. `siteSearch.html`'s
canonical is always the bare page, so a `?q=` or `?player=` search never
becomes its own indexed URL. `about.html` and `lockout.html` also hold their H1 in
the HTML (a crawler that doesn't run JS finds no heading otherwise), and
`lockout.html` has its own title and description rather than the
generic review-page ones it used to inherit.

**Review pages.** Since 2026-10-30 a review has two kinds of address.
A **generated page** (`/reviews/<slug>/`, built from `waxReviews.html`
by every Amplify build — see "Linking to one specific set" and
`REVIEW_PAGES.md`) has the set's own title, description, canonical,
`og:` and `twitter:` tags written straight into its HTML, so Facebook,
Discord, Reddit and X show a per-set preview card. The **old
query-string URLs** are served by `waxReviews.html` itself, which can't
hold a correct canonical or title for any one set (it serves every one),
so its HTML carries only *generic* `og:` and `twitter:` fallbacks (title,
description, the site image) and **deliberately no canonical and no
`og:url`**: a fixed one would point all of them at the same page. For
an old URL, once a set loads, `fetchPageTitle()` (`wax.js`) calls
`setPageMeta()`, which writes the set's values and adds the canonical
and `og:url` built by `buildReviewCanonicalUrl()` — the set's
`/reviews/<slug>/` page, or the query form for a set with no slug. On a
generated page it leaves the head alone (`REVIEW_PRERENDERED`, read when
`wax.js` runs): the build's title depends on the checklist, which the
browser doesn't load. **Titles** (since 2026-11-19): the automatic
`reviewPageTitle()` (`helper.js`; a stored `seoPageTitle` would
override it, but the CMS has no field for one and all are blank), which
the build runs with the set's checklist: "<set>
Hockey Card Review: Key Rookies & Checklist" when the main set has RC
cards, "<set> Hockey Card Review & Checklist" when it has none, "<set>
Hockey Card Review" with no checklist. Searchers see the title in
results, so it names what the page actually has; the set name comes
first, since Google shows about 60 characters. An old URL gets the same
template without the rookies part. The description comes from the
set's `seoMetaDesc`, or falls back to the first ~155
characters of the review text cut at a word boundary (`truncateAtWord()`;
the generator can't see the review text, so a generated page with no
description gets "<set name> hockey card set review from Junk Wax
Hockey." and a warning in the build log). The CMS **Generate** buttons
exist so those fields are filled with something better than the
fallback — see `CMS_GUIDE.md`. Since 2026-11-19 a generated page also
has the review itself in its HTML (set details, text, images, intro,
breadcrumbs, JSON-LD), so a crawler that doesn't run JavaScript sees the
body too; the browser redraws the same markup once its fetch returns
(see `REVIEW_PAGES.md`, "The review, pre-rendered"). A generated review
page's `og:type` is `article`, with `article:published_time` (`now`),
`article:modified_time` (`updatedAt`) and `article:author` (the About
page); on an old URL `setPageMeta()` writes the type `article` too.

**Why the review fetch starts on `DOMContentLoaded` and retries.** One
Search Console snapshot of a review page held the error text from the
fetch's `catch` ("...Ah, Houston, we've had a problem...") instead of
the review, while a Live Test of the same URL rendered it fine, so the
failure was intermittent. Two cheap hedges followed. `waxReviews.html`
now calls `fetchCardSetsByYear()` from its `DOMContentLoaded` handler
instead of `window load`, which also waits on fonts, analytics and the
ticker, so the request starts earlier and has more of the crawler's
render budget. And `fetchJsonWithRetry()` makes one retry after 1.5
seconds, counting a non-OK reply (for example a throttled 429) as a
failure: before, a 429's JSON error body fell through to the "coming
soon - this set is not in my collection yet" message, which is wrong
for a set that exists. After two failures the visitor still sees the
error message.

**Structured data** (JSON-LD, written with `setJsonLd()` so a page that
changes content replaces its block rather than stacking copies):

| Block | Where | Notes |
|---|---|---|
| `Product` with a `Review` and rating | each review on `waxReviews.html` | `cardSetJsonLd()`, written into each generated page by the build and again by `fetchPageTitle()` per set. The Product has a `brand` (the manufacturer) and, when the set has `keyRookies`, an `additionalProperty` `PropertyValue` named "Key Rookies"; the Review has `datePublished` (`now`), `dateModified` (`updatedAt`, else `now`), a `publisher` (Junk Wax Hockey) and an author with a `url`, the About page. |
| `AboutPage` with a `Person` | `about.html` | Static. The reviews' author, so each Review's author `url` points at a page that describes the same person; matches the byline shown on the page. |
| `BreadcrumbList` | `waxReviews.html`, `lockout.html`, checklist pages | `breadcrumbJsonLd()` (`helper.js`), from `renderBreadcrumbs()` in the browser and from the build in generated pages. |
| `ItemList` | `browseBySet.html`, `checklists.html` | Pre-rendered by the build (`browse-jsonld` markers, `browseItemListJsonLd()`); `setBrowseItemListJsonLd()` writes it only on an unbuilt page: one entry per set that has a review link (on the hub, a checklist page), in the order the page lists them. |
| `Article` | `theJunkWaxYears.html`, `timeline.html` | Built from the page's own text. |

**Breadcrumbs.** `waxReviews.html` and `lockout.html` have a
`<nav id="breadcrumbs" aria-label="Breadcrumb">` that
`renderBreadcrumbs(pageName, label, url)` fills as `Home > category >
page`, and the same call writes the matching `BreadcrumbList`. It is a
thin wrapper over three DOM-free functions, `breadcrumbTrail()`,
`breadcrumbHtml()` and `breadcrumbJsonLd()`, which the build also runs
to pre-render the trail into each generated review page and checklist
page (a checklist page adds a fourth step: Home > category > the review
> Checklist). The
middle step is the real navigation category the page belongs to (90s
Junk Wax, Classic 80s Sets, McDonald's Hockey, Tim Hortons Hockey,
looked up from `NAV_ITEMS`), not a "Junk Wax Years" step, because
`theJunkWaxYears.html` is an essay and not a parent of the review
pages. For the first set of a category the middle link and the current
page share a URL; that is harmless. Styles are `.breadcrumbs` in
`styles.css`. Only pages below a section carry a trail; the top-level
pages have none on purpose (owner decision, 2026-11-07): a "Home ›
Page" trail adds nothing for visitors, and breadcrumbs aren't a ranking
factor.

**The sitemap** is covered under "Sitemap" above.

**Internal links in the raw HTML (2026-11-05).** Search Console showed 45
old `waxReviews.html?...` URLs as "Duplicate without user-selected
canonical" and none of the `/reviews/<slug>/` pages crawled. The cause:
every link to a slug page was built by JavaScript (the nav, footer, year
picker and Browse By Set columns started as query-string links that
`applyReviewLinks()` upgraded after a fetch), so the raw HTML linked only
to the old URLs, and those all share one raw HTML with no canonical.
Every build now pre-renders the nav and footer into each public page and
review page, the year picker into each review page, and the Browse By
Set columns into `browseBySet.html`, with the final `/reviews/<slug>/`
links already in place (see "Navigation system" and `REVIEW_PAGES.md`).
The browser's code skips drawing a block that is already there, so
nothing flickers from old to new links.

## Navigation system (`helper.js`)

The top nav is entirely data-driven. It has one dropdown group, Reviews,
and since 2027-01-01 the bar reads (short labels, shared with the footer):

**Home** · **Reviews ▾** (Classic 80s Sets, 90s Junk Wax Sets,
McDonald's Sets, Tim Hortons Sets) · **Checklists** · **Timeline** ·
**Wax Museum** · **McFarlane** · **All Sets** · **🔍 Search**

Search (the `find` item, `search: true`) is drawn as a magnifier icon
(`NAV_SEARCH_ICON`) plus its label. Its `href` is `/siteSearch.html`, but
a plain click opens the search slide-out instead: a delegated click
handler in `helper.js` loads `siteSearch.js` on first use
(`loadSiteSearchScript()`) and calls `openSiteSearchDrawer(link)`, and a
modified click (new tab) follows the link. The links fit on one row at
1221px and up; below that breakpoint the hamburger menu takes over, with
Search last in its list.

**Search sits at the bar's right edge (desktop, 2027-01-01).** In the
`min-width: 1221px` block the nav table spans the row
(`.nav-table:has(.nav-search) { width: 100% }`) and the Search cell takes
the leftover width (`.nav-search { width: 100%; text-align: right;
padding-right: 30px }`), so the other links stay packed on the left and
Search ends 30px in from the banner's edge. `.nav-td` is `nowrap` so the
squeezed cells can't wrap a label onto two lines. The `:has()` scope is
deliberate: the CMS nav and `cms/smsAdmin.html` use the same `.nav-table`
with no Search cell, and a plain `width: 100%` would spread their links
across the bar. The Search page leaves its own link out, so its bar is
just the packed links.

The data lives in four objects in `helper.js`:

- `NAV_ITEMS` — every link (label + href). The footer reads the same labels, so renaming a link renames it in both places. `"about"` is defined here but in no nav list: the About page is reached from the footer only.
- `NAV_GROUPS` — the dropdowns: a label and the `NAV_ITEMS` ids inside, in order (today only `sets`). A group id sits in a page's list like an item id.
- `NAV_SELF` — the grouped item a page leaves out of its own dropdown (for example `junkWax` → `junk`); a group left with no links isn't drawn.
- `NAV_MAP` — per-page key (`"index"`, `"junkWax"`, `"waxMuseum"`, ...) → ordered list of top-level ids. Each standalone link is left out of its own page's list: the Home page leaves out Home, and `siteSearch` leaves out Search. Adding a page to the nav means adding one `NAV_MAP` entry (and a `NAV_SELF` entry if it is a grouped item); a new destination means one `NAV_ITEMS` entry. When the nav was rebuilt on 2026-12-28, Home was dropped from every list by mistake and restored the same day: check that a new list starts with `"home"`.

`navHtml(pageName, blogType, hrefFor)` builds the table as a string
(`buildNavCell()`, `buildNavGroupCell()`) and `fetchNav()` writes it into
`#global-nav`, then calls `applyReviewLinks()`. The four review-category
items (`junk`, `classic`, `timmies`, `mcd`) carry a `review: { cat, year }`
entry: in the browser they render with the query-string `href` plus
`data-review-*` attributes and `applyReviewLinks()` swaps in the
`/reviews/<slug>/` URL of that year's default set once the manifest loads.

**Pre-rendered by the build (2026-11-05).** Each public page's
`#global-nav` holds `<!-- nav:start --><!-- nav:end -->` markers and
names its `NAV_MAP` key in `data-nav-page` (Lockout uses `mcd`, since it
is reached from the McDonald's links). Every build runs `navHtml()` in a
sandbox with an `hrefFor` that gives each review-category link its final
`/reviews/<slug>/` URL and writes the result between the markers, on the
static pages and on every generated review page (whose key comes from
the set). `fetchNav()` returns early when `#global-nav` already holds a
nav, so the browser never redraws it. The footer works the same way
(`footer:start`/`footer:end` markers, `footerHtml()`). A missing marker,
missing `data-nav-page` or unknown key fails the build. `tech.html` was
the one page left JS-built, and it is archived.

**Behaviour.** A dropdown opens on hover (CSS) or on click/tap/Enter
(`toggleNavGroup()` toggles `.open` and `aria-expanded`); Escape or a
click outside closes it (`closeNavGroups()`). The button names its list
with `aria-controls` (`nav-group-<label>`, for example `nav-group-reviews`)
and has no `aria-haspopup`: the list is a plain disclosure, not an ARIA menu.

**Phone/tablet menu (since 2026-12-31).** In the hamburger menu (≤1220px) a
group is a toggle row with a ▾ caret (flipped when open) and starts closed;
a tap slides its links open beneath it, indented, and a second tap closes
them. It uses the same `toggleNavGroup()`, so any other click, including
the ☰ button, closes it and the menu always reopens collapsed. The slide
animates the list's height to `auto` (`interpolate-size`, with
`content-visibility` keeping closed links out of the tab order), only inside
`@supports (interpolate-size: allow-keywords)` and without reduced motion;
elsewhere (Safari today) it opens instantly. Every top-level row, the group
button included, shares one left padding (16px phone, 24px tablet); only the
group's links are indented (32px, 48px). Before this the group was always
expanded, and at tablet widths the button kept the phone's 16px while its
siblings moved to 24px, so everything after it looked like its child.

**Look.** The bar is Nunito 600, 22px, with labels shown as written in
`helper.js` (Title Case; the uppercase, letter-spaced bar was dropped on
2026-11-23). Dropdown links are 20px on desktop, a step below their
parents.

**Desktop dropdowns (since 2026-11-24).** At 1221px and up a group opens
as a vertical panel under its own button: one link per line, the text
lined up with the parent's, on a `--color-nav-shelf` panel (a shade
deeper than the page) with a soft shadow. A short `--color-link-light`
underline grows under the open parent, the panel is revealed top-down
(`clip-path`, about 0.3s, with `visibility` keeping a closed panel out of
the tab order) and its links fade in one after another. `.nav-group` is
`position: relative`, so the panel is placed against its own button and
needs no JavaScript. It replaced the full-width shelf of 2026-11-21 (a
row of links across the whole bar, tinting the bar, positioned by an
`alignNavShelves()` script, removed). The CMS nav uses the same markup,
so it gets the same panels; the phone and tablet menu is unchanged;
reduced motion turns the animation off.

The "set-o-matic" year picker works the same way: `categoryRanges` maps
`blogCat` → `{start, end}` year ranges per page, and the pure
`setPickerHtml(year, blogCat, pageName, hrefFor)` builds one flat list of
`<div>` year cells (no `<table>`) into a single `.card-set-nav` flex-wrap
container — see "Mobile / responsive design" below for why it's
`<div>`-based.

**One block, every page (2026-12-07).** The picker's heading, its row
and the set shelf under it are one block, `yearPickerHtml(year, blogCat,
pageName, hrefFor, shelfHtml)` (`helper.js`), and the only picker markup
in any page is an empty `<div id="set-o-matic">` holding `year-picker`
markers, in `waxReviews.html` and `lockout.html` alike. The block keeps
the ids other code uses (`#year-picker`, `#set-picker`, `#set-shelf`).
The build pre-renders it into every review page and into `lockout.html`,
with the final `/reviews/<slug>/` links (the year's default set, the
same one `applyReviewLinks()` would pick). In the browser
`renderSetPicker()` leaves a pre-rendered block alone; otherwise (the
query-string `waxReviews.html` form, or a local checkout) it writes
`yearPickerHtml()` with query-string links, which `applyReviewLinks()`
upgrades. A year with no live set (2004 McDonald's, the lockout) keeps
its query link, which redirects to `lockout.html`. Before this, the
lockout page held its own copy of the picker markup, which missed the set
shelf and the decades change and showed only "1990s / 2000s".

Each cell carries `data-year` (or `data-decade`, below), and the year
being viewed is a `<div>` with `aria-current="page"` instead of a link.
Since 2026-11-25 that cell is a **filled pill** (`--color-button`
background, white text, 6px corners), because the darker text it had
before was easy to miss once the picker wrapped onto two or three rows.
The current set in the set shelf (below) shares the same rule. The
current decade cell (below) is marked `aria-current="true"`, not
`"page"`, since the page is a season, not the decade; the CSS matches
either. In forced-colors (high contrast) mode the browser drops the
pill's fill, so `@media (forced-colors: active)` gives the current cells
a 2px outline in the system text colour instead.

**McDonald's decades (2026-11-26).** The McDonald's range (1991 to 2007,
nearly one set a season) used to wrap onto three rows. Its range in
`categoryRanges` has `decades: true`, so `setPickerHtml()` draws one cell
per decade instead (1990s, 2000s): the current decade is the pill, the
other links to its first season (2000s → 2000-01). The decade's seasons
appear in the set shelf, each cell built by the same `yearCellHtml()` as
an ordinary picker (`yearShelfHtml(decade, year, ...)`, `helper.js`;
`yearHref()` gives each its link). A season with two McDonald's sets
(1999-00, for example) shows both on hover or tap of that season: see
"The set shelf".

### The set shelf (2026-11-25)

Under the year picker, `#set-shelf` lists the sets of a year (or, on the
McDonald's pages, the seasons of a decade), so a visitor can jump to any
of them without paging through Back/Next. The list is the pure
`setShelfHtml(sets, currentSetID, hrefFor)` (`wax.js`): the sets in the
same order as the pagination (`compareSetsForDefault()`, highest rated
first), names without the year (`stripYearFromSetName()`), the current
set as a pill `<span aria-current="page">`, the others as links to their
review that end in `#year-picker`, so the next page opens scrolled to the
picker. A year with one set gets no shelf. The build pre-renders the
current year's (or decade's) shelf as part of the year picker block in
each review page (and the 2000s seasons in `lockout.html`), so those
links are in the raw HTML for crawlers (`REVIEW_PAGES.md`);
`renderCardSetPage()` fills it again in the browser.

**Mouse and trackpad (`(hover: hover)`).** The shelf is hidden until the
pointer rests on (or keyboard focus reaches) a year or decade cell, then
drops down over the top of the review, so the review never jumps:
`initSetShelf()` listens for `mouseover`/`focusin` on the picker and fills
the shelf for that cell (`shelfHtmlForCell()`: the current year's sets
come from the page's own data once it has loaded, another year's, and the
current year's until then, from `/reviews/index.json`, sorted the same
way). It closes 150ms after the pointer leaves both
picker and shelf, or on Escape. It is revealed top-down like the nav's
dropdowns (`clip-path` plus `visibility`), its items fade in one after
another, and it is frosted glass: 70% of `--color-nav-shelf` with a
`backdrop-filter: blur(8px)`, so the review shows through as soft colour
rather than hard edges (an untinted see-through panel let the review
image's border show through and distract). Keyboard order follows the
eye, not the DOM: `shelfTabOrder()` sends Tab from the open cell into the
shelf, from the shelf's last link to the next cell, and Shift+Tab back.

**Touch (`(hover: none)`).** Touch screens can't hover, so the current
year's shelf simply stays open in the page flow under the picker and
other years aren't previewed.

**Size and place.** `positionSetShelf()` sizes the shelf to its content
(`fit-content`), never wider than the review (`#cardSetDiv`), centres it
on the picker row and keeps it inside the review's edges; it sits 4px
under the row. It re-runs on resize and when the fonts load. Reduced
motion turns the animations off.

**Ready at page load, not after the set data (2026-12-19).** The shelf
used to be wired only in `renderCardSetPage()`, after the set-data API
(`getCardSetsByYear`, a Lambda) replied, so hovering a year did nothing
until then: about 2s on a Lambda cold start (measured 1.7s cold, 0.2s
warm). Everything the shelf needs is already on the page, so
`fetchCardSetsByYear()` now calls `initSetShelfEarly()` first, on
`DOMContentLoaded`: it sets the current set from the page's `setID` (on a
query URL without one, the first of its year in the manifest, the same
default the page opens), shows a McDonald's decade, fills an empty shelf
from `/reviews/index.json` (a generated page already ships it), then runs
`initSetShelf()` and `positionSetShelf()`. Until the data lands,
`shelfHere()` gives the page's year and category from its `review-params`
globals instead of `allCardSets[0]`, and `shelfSetsForYear()` takes even
the current year's sets from the manifest. When the data lands,
`renderCardSetPage()` redraws the shelf as before (identical markup on a
generated page), so a live set without a slug, which the manifest doesn't
list, joins it then. If the API fails, the shelf still works.
`lockout.html` loads `wax.js` but never calls `fetchCardSetsByYear()`, so
it is unchanged.

**McDonald's: seasons pinned open, a season's sets on hover
(2026-12-03).** Some McDonald's seasons have two sets (1999-00: Gretzky
Performance For The Record and Upper Deck Retro), so navigation there is
three levels deep: decade → season → set.
- **Desktop (`(hover: hover)`):** a decade's seasons shelf stays open on every McDonald's page. It is pinned in CSS alone: `#set-shelf:has(.set-shelf-list [data-year])` matches only a decade shelf, so the pre-rendered page shows it open with no shift. `positionSetShelf()` places it in the page flow, like the touch shelf.
- **Placement, every screen:** CSS puts a decade shelf where `positionSetShelf()` would, 4px under the row, so it is right before any script runs, and on `lockout.html`, which never runs that script. The picker drops its own bottom padding when a decade shelf follows it (`.set-picker-wrap:has(.set-shelf-list [data-year]) #set-picker`: `padding-block-end: 0; margin-block-end: 4px`), and the shelf is `inline-size: fit-content`, centred with `margin-inline: auto`. Nothing pulls the shelf up with a negative margin, so changing the picker's padding can't misplace it (an earlier `-23px`/`-18px` pair had to track that padding per breakpoint).
- **A season's sets:** hovering or focusing a season calls `showSeasonSets(year)`, which adds a second `.set-shelf-list[data-season]` row of that season's sets (`setShelfHtml(sets, currentSetID, hrefFor, season)`; sets from `shelfSetsForYear()`). It floats over the review as the frosted drop-down (`position: absolute` under the shelf), so nothing moves. The row is inside `#set-shelf`, so moving down into it never counts as leaving, and Tab goes from the season into its sets.
- **Closing:** leaving the picker and shelf, or Escape, removes the row. `closeSetShelf()` also restores the page's own decade (`showCurrentDecade()`) if another decade was hovered; the seasons shelf itself never closes.
- **Touch:** the seasons shelf is in the flow as before. Tapping a season with more than one set (`multiSetSeasons`, from the manifest) opens its sets row under the seasons, instead of navigating; a second tap on a season follows its link.
- A one-set season shows no row. The build still pre-renders only the seasons (`yearShelfHtml()`).

## Mobile / responsive design

The main content layout has two layers. At 600px and below, `@media
(max-width: 600px)` in `styles/styles.css` makes `.flex-container div`
(the main content-width wrapper, see below) fluid. Above 600px it is a
fixed `1000px` box with 15px of padding and 5px of margin, about 1040px
in all, which is wider than any screen under roughly 1060px. A second
band, `@media (min-width: 601px) and (max-width: 1060px)`, covers
tablets: it sets the width to the viewport minus the margins, capped at
1030px, with `box-sizing: border-box`, so the padding and margin stay at
their desktop values but fit inside the screen. The cap makes the band's
upper end meet the desktop size exactly, so nothing jumps at 1061px.
Without that band the review pages scrolled sideways between 601px and
about 1060px, because `.flex-container div` applies to every nested
div, not just the outer wrapper.

The light-blue content box (`.blog-entry`, on the review pages, Home,
About and Lockout) gets wider sides than that shared 15px: 28px left and
right above 600px (since 2026-11-10), so a long line no longer runs to
the box's edge. Its rule also sets `box-sizing: border-box` with
`width: min(1030px, calc(100% - 10px))`. Without that, the extra padding
would add to the desktop rule's 1000px content width and make the box
26px wider, which was the first attempt's mistake. With it, the box keeps
its old outer size at every width and the text narrows instead (1000px to
974px on desktop). Phones keep their own 10px.

The global nav has its own breakpoint at 1220px. At 1220px and below
the hamburger menu stays active (normally phone-only), and from 1221px
the full `<table class="nav-table">` (one `<td>` per top-level item,
built by `navHtml()` in `helper.js`) takes over. The table needs to
fit on one line: below its natural width it shrinks each cell until
label text wraps mid-word. The widest bar (six items, in uppercase
Nunito) measures about 1185px, so 1221px leaves about 20px of headroom;
a wrapped bar was measured at 1201px. The `@media (min-width: 1221px)`
block (further down the file) is what turns the hamburger back off and
shows the table. When an item is added or a label changes, re-measure
the widest bar and move all three 1220/1221 values together (`max-width:
1220px`, the tablet band's `max-width: 1220px` and `min-width: 1221px`).
Fonts are self-hosted and preloaded, so the bar normally paints in
Nunito; a probe once caught it at 1241px in the fallback face before
Nunito loaded, which is why the headroom matters.

Within the hamburger range, a narrower band, `@media (min-width: 601px)
and (max-width: 1220px)`, bumps the hamburger icon and open-menu sizing
up (32px → 48px icon, 14px → 20px menu text, more generous link
padding) beyond the phone-tuned defaults. A tablet's screen is big
enough that phone-sized controls read as too small.

A round of mobile-responsiveness work (waxReviews.html, the
CMS pages, smsAdmin.html) surfaced a few recurring gotchas worth
knowing before touching this CSS again:

- **Every page needs `<meta name="viewport" content="width=device-width, initial-scale=1">`.**
  `cms/smsAdmin.html` was missing it entirely, which meant mobile
  Safari rendered the page at a wide desktop-width virtual viewport and
  just zoomed the whole thing out to fit the screen — the
  `max-width: 600px` media query never actually triggered, even though
  the page visually looked "mobile-sized." Every page now has this tag
  with an explanatory comment above it; keep it on any new page.
- **`.flex-container div` is a bare descendant selector, not a
  direct-child combinator** (`styles.css` top of file: `.flex-container
  div { width: 1000px; padding: 15px; margin: 5px; }`). It was written
  assuming exactly one wrapper `<div>` immediately inside
  `.flex-container`, but as a plain space-combinator selector it
  matches *every* `<div>` nested at *any* depth inside `.flex-container`
  — including any new `<div>`s added later inside `#cardSetDiv` (e.g.
  the vote widget, the footer caption). This has bitten several fixes
  this round (the set-o-matic picker forcing every pill to
  `width: 1000px`, the footer caption inheriting an unwanted
  `padding-left: 15px`/`margin-left: 5px`). The fix pattern used
  throughout: scope the correction under a more specific ancestor
  (`#set-picker .foo`, `#cardSetDiv .foo`) so ID specificity beats the
  class+element specificity of the offending rule, rather than editing
  the shared `.flex-container div` rule itself (which other pages rely
  on for their intended 1000px content column). Recurred again on
  `playerSearch.html`: the shared rule was also forcing every
  `.player-search-group` result div to `width: 1000px`/its own
  padding+margin, which both misaligned the results (pushing the whole
  block into overflow, since `#playerSearchResults` itself has to
  flex-shrink to fit but its own forced-width children didn't) and
  silently stomped that div's *intended* spacing/border-bottom, since
  the shared rule's specificity beat it too. Same fix pattern: an
  `#playerSearchResults .player-search-group` override, not touching
  the shared rule (today `#siteSearchResults .player-search-group` on
  the search page, which reuses those groups for a player's cards, and
  `#siteSearchResults .site-search-recent-head` for the Recent searches
  row, which recurred the same way on 2026-12-28). Recurred a third time on `displayCardSet()`'s new
  `.set-details-grid` (see below): its child divs (`.set-details-name`/
  `.set-details-image`/`.set-details-list`) inherited both the
  1000px-desktop and 100%-mobile versions of the shared rule, quietly
  overriding the grid's own `width`/`padding`/`margin`. Same fix again:
  `#cardSetDiv .set-details-grid` / `.set-details-name` /
  `.set-details-image` / `.set-details-list` overrides. Recurred a
  fourth time on `playerSearch.html`'s type-ahead dropdown: the new
  `.player-search-input-wrap` (wraps the input + suggestions list, for
  `position: relative` positioning) is itself a `<div>` nested inside
  `.flex-container`, so it silently inherited the shared rule's 15px
  padding/5px margin too, pushing the actual input box 20px right of
  the label/button/intro text above and below it - not caught until the
  site owner noticed the misalignment visually. Same fix again:
  `#player-search-form .player-search-input-wrap` overriding
  `padding`/`margin` back to `0` (gone with Player Search on 2026-12-28).
- **`<table>` elements resist non-table `display` overrides
  unpredictably across browsers.** Several bugs this round traced back
  to forcing `display: flex`/`display: block` onto a `<table>`/`<tr>`
  while a sibling kept a mismatched table-related display role (or to
  `display: contents` on a `<tr>`, which is a known-unreliable
  combination in Safari specifically). The fix each time was the same:
  stop fighting the table model and use plain `<div>`s with flexbox
  instead — see the set-o-matic picker (`renderSetPicker()` in
  `helper.js`) and the footer caption/image block
  (`.set-footer-table-style` in `buildCardSetMarkup()`, `helper.js`,
  rendered by both `displayCardSet()` and the CMS preview), both of
  which used to be `<table>`s and are now `<div>`s for exactly this
  reason.
- **A `rowspan`'d table cell can't be visually reordered above the rows
  it spans, via a breakpoint or otherwise.** `displayCardSet()`'s
  set-details box used to be a `<table>` with the set name and a
  `rowspan`'d header-image cell sharing row 1 — on mobile this squished
  the name into a narrow column beside the image instead of the name
  spanning full width above it, because the mobile CSS set `tr {
  display: block }` (stacking most rows correctly) but never `td {
  display: block }` too, so row 1's two cells stayed `display:
  table-cell` and kept competing for width regardless. Fixed by
  replacing the table with CSS Grid (`.set-details-grid`, three
  independent `grid-area`s: `.set-details-name`/`.set-details-image`/
  `.set-details-list`) — desktop defines `grid-template-areas` as
  `"name image" "list image"` (matching the old layout exactly),
  mobile redefines it as `"name" "image" "list"` in one column. No
  table semantics involved, so no rowspan fight. `cms/cmsCardSet.js`'s
  preview (the card set forms' Preview dialog) used to keep its
  own copy of the old table-based markup, which silently drifted from
  production several times (top padding, image alignment, a missing
  Checklist row, a missing publish date). Both now render from one
  builder, `buildCardSetMarkup()` in `scripts/helper.js` — see "Card
  set markup is shared with the CMS preview" below.
- **A higher-specificity rule elsewhere can silently neutralize a
  lower-specificity `!important` cap, even when both use `!important`.**
  `.img-wrap-left`/`.img-wrap-right` (small hand-inserted logo images
  in a card set's `postBody`, e.g. the All-Star Game logo on
  McDonald's sets — see `CMS_GUIDE.md`'s "Wrapped/middle images in
  review body content") carried a `max-width: 50px !important` cap that turned out
  to have been dead code since the day it was added (2026-08-09):
  `.set-details-author img { max-width: 100% !important; height: auto
  !important; }` sits lower in the file and has higher specificity
  (class+element, 0,1,1, vs. class alone, 0,1,0), so it always won —
  these images actually rendered at whatever size the CMS content set,
  completely unconstrained, on every breakpoint, the whole time. Same
  root cause as the `.flex-container div` issue above (a broad selector
  outranking a narrower one that assumed it would win), just a
  different selector pair. Found while building real mobile scaling for
  these images; fixed by scoping the new rules under `.set-details-author
  img.img-wrap-sm`/`.img-wrap-md` (0,2,1) to out-specificity the 100%
  rule. The original dead 50px cap on `.img-wrap-left`/`.img-wrap-right`
  themselves was left in place, still inert — not removed as part of
  this fix.
- **`transform: scale()` shrinks an element visually but doesn't reflow
  surrounding layout.** The first attempt at the mobile image scaling
  above used `transform: scale(0.25)` on `.img-wrap-sm` — a true
  "percentage of the image's own current size" shrink needing zero
  per-image CSS values. But `transform` doesn't affect the box model:
  the floated image's original full-size box stayed reserved, leaving
  an unacceptable blank gap next to the now visually-tiny image, with
  wrapped text held at arm's length from it rather than flowing in
  close. Replaced with real `width`/`height` overrides instead:
  `withWrapSizes()` (`helper.js`, run by `buildCardSetMarkup()` on each
  set's `postBody`; until 2026-11-19 the DOM-based
  `applyImgWrapSmSizing()` did it after the review rendered, which left a
  pre-rendered page's logos full size until the script ran) reads each
  `.img-wrap-sm`/`.img-wrap-md` image's size and writes
  `--wrap-w`/`--wrap-h` custom properties into its style, so the mobile
  rule's `calc(var(--wrap-w) * 0.5)`
  (`.img-wrap-sm`) / `* 0.65` (`.img-wrap-md`) resizes the real box and
  lets text reflow tight against the smaller image. It reads the
  inline `style` width/height specifically, not the `width`/`height`
  attributes — older `postBody` content has cases where the two have
  drifted out of sync (the attribute left stale after the style was
  hand-edited), and the style is what actually determines the
  desktop-rendered size.
- **A non-square wrap logo gets squashed on phones, not on desktop.**
  The wrap dialog writes 150×150. On desktop `.set-details-author img`'s
  `height: auto !important` lets the image's own shape win, so an oval
  logo looks right; the phone rules set both sides from `--wrap-w`/
  `--wrap-h`, so it comes out square. The Insert wrap image dialog's
  **Fit in box** option (2027-01-01) adds `img-wrap-box`:
  `aspect-ratio: 1 / 1` keeps the box square on desktop too, and
  `object-fit: contain` draws the logo at its shape, centred in it. See
  `CMS_GUIDE.md`'s "Wrap image".
- **A percentage width chosen for desktop can compound into a visibly
  smaller image on a phone.** The middle image in a review body
  (`.card-middle-img`, inserted by the CMS) is 75% of the text column;
  on a 390px phone that column is only about 354px, so the image came
  out at 268px, noticeably narrower than the header image (320px) and
  footer image (354px) above and below it. The phone block now sets it
  to 100% of the column, with `box-sizing: border-box` so its 2px border
  stays inside that width (this codebase has no global border-box
  reset). Desktop keeps 75%. The CMS also records the image's real
  `width`/`height` attributes (see `CMS_GUIDE.md`); the rule
  `.set-details-author img { height: auto !important }` keeps the
  picture proportional while the attributes let the browser reserve its
  space before it loads.
- **A percentage `width` plus `padding` on the same box needs
  `box-sizing: border-box`, or the padding renders as *extra* width
  rather than eating into it.** `.checklist-modal-content` (the
  checklist modal — see "Checklist display" below) is `content-box` by
  default (the browser default; this codebase doesn't reset it
  globally); at its `width: 92%`/`padding: 16px 18px` mobile rule that
  rendered a few px wider than the viewport itself, bleeding past the
  right edge of the screen on a real phone (caught on an iPhone 14).
  Fixed by adding `box-sizing: border-box` to the shared rule.
- **A bleed-to-the-edge negative margin has to be re-matched at every
  breakpoint that changes the parent's padding, or it over/undershoots.**
  `.checklist-modal-masthead` cancels `.checklist-modal-content`'s
  padding with an equal-and-opposite negative margin so its background
  bar spans the full modal width instead of stopping at the padding
  line. Its desktop values (`-32px` margin / `32px` padding) matched
  the desktop content padding, but the mobile breakpoint shrinks that
  content padding to `18px` without touching the masthead - so the
  unchanged `-32px` overshot by 14px a side, bleeding the masthead past
  the modal (and on a narrow phone, the viewport) edge, the same
  overflow as the `box-sizing` bug above but from a different cause.
  Fixed with a matching mobile override (`margin: 0 -18px 16px -18px;
  padding: 14px 18px;`) inside the same media block.

## Typography / fonts

Since a font audit and cleanup on 2026-11-05 the site uses four
families, all **self-hosted** from `/fonts/` and declared once, in a
"Fonts" block at the top of `styles.css`. No page loads anything from
Google Fonts.

| Family | Role | Weights / styles loaded |
|---|---|---|
| **Nunito** | Wayfinding: the nav bar and dropdowns, the footer, the year picker and its heading, Browse By Set's Review/Checklist links, the Flip pills | 200, 600 |
| **Source Sans 3** | All other text: headings (including Browse By Set's column and season headings since 2026-11-07), intros, review bodies, set details values, the ticker, modals, the CMS. It is also the `body` default on the public pages (`body:has(.site-footer)`), so text with no rule of its own never falls back to the browser's serif | 400, 700, italic 400, italic 700 |
| **Bebas Neue** | The "Junk Wax Hockey" masthead and the checklist modal's masthead | 400 |
| **Special Elite** | The typewriter accent on review pages: set details field names and values table, captions, the Checklist link | 400 |

**How they're served.** Each family is the woff2 Google serves (one
variable file per subset and style), in latin and latin-ext, with
Google's version in the filename (`source-sans-3-latin-v20.woff2`).
Every face has Google's `unicode-range`, so the latin-ext file downloads
only for text that needs it (names like Hašek), and `font-display:
swap`. A variable file gets one `@font-face` per weight we use, so a
request for a weight we don't load resolves to the nearest loaded one
exactly as before (a 700 Nunito request gets 600, not real bold).
Browsers fetch a font file only when text on the page uses it, so
Special Elite downloads only on review pages. `customHttp.yml` (Amplify
custom headers) gives every `.woff2` a one-year `immutable` browser
cache; that's safe because a font update gets a new filename. The
licences sit beside the files (`fonts/LICENSE-*.txt`: SIL OFL 1.1 for
Nunito, Source Sans 3 and Bebas Neue, Apache 2.0 for Special Elite), and
`fonts/README.md` says how to update them. The checklist PDF export
embeds its own copies of Bebas Neue and Source Sans 3
(`scripts/fonts/*.js`), separate from page rendering.

**What was removed and why.** Work Sans (it set headings and intros;
replaced by Source Sans 3 after comparing mockups, option B), Spicy Rice
(used only by the archived `tech.html` masthead), Fira Code (used only by
the CMS empty-list messages) and Source Sans 3's unused 200 weight. Rules
that asked for weights a family doesn't have now ask for the one that
renders (Source Sans 3 600 → 700, Bebas Neue 500 → 400), which changed
nothing on screen. Source Sans 3 italic files were added, so `<i>`/`<em>`
in review bodies are true italics instead of slanted uprights. Special
Elite has no bold: its bold field names are the browser's synthesised
bold, kept on purpose (commented in `styles.css`); its faked italic on
`.card-table-style td` was removed. The footer's copyright line and the
WLCMS link ask for Nunito 200 explicitly (they used to ask for 400 and
silently get 200), and the Flip pills, which sit inside buttons that
don't inherit the page font, name Nunito 600 themselves. The hamburger
`☰` uses `system-ui`, since the glyph isn't in any of our fonts.

**Keeping the swap from moving the page.** Text used to render in Arial,
then jump when the web fonts arrived (the biggest layout shift on review
pages, 0.355 on PageSpeed). Two things work together:

- Every public page preloads `nunito-latin` (the nav and footer) and,
  where it has the masthead, `bebas-neue-latin`; `waxReviews.html` (and
  so every generated review page) also preloads the latin Source Sans 3
  and Special Elite files. The files are requested with the HTML instead
  of after the stylesheet is parsed.
- `styles.css` defines a metric-matched fallback face per text font
  ("Source Sans 3 Fallback", "Nunito Fallback"): Arial scaled with
  `size-adjust`, `ascent-override` and `descent-override` to the web
  font's average glyph width and line box, and every `font-family` stack
  lists it between the web font and `sans-serif`. Any swap that still
  happens then moves the text by almost nothing. The numbers were
  computed with fontTools from the real font files (Nunito matched to
  weight 600, its common use). `local("Arial")` doesn't exist on
  Android, where the stack falls through to plain `sans-serif`.

**`styles.css` itself is not preloaded or swapped** — every public page
loads it with a plain blocking `<link rel="stylesheet">`. It used to use
a `preload`+`onload` swap (non-render-blocking), but that meant a
visible flash of unstyled content on every navigation, compounded by
the CDN's `max-age=0` browser caching forcing a revalidation each time.
A missing font only swaps to a fallback; missing CSS breaks the whole
layout, so the stylesheet blocks and the fonts don't.

The pseudo-headline convention inside body content is deliberate: card
reviews use `<p class="caption">` (Special Elite) baked into the stored
`postBody`, while the blog posts used plain bold text.

One real CSS gotcha found while fixing the waxReviews masthead's mobile
vertical alignment: `.wax-reviews-masthead a` centers its text via
flexbox (`display: flex; align-items: center;`), which was previously
also carrying a manual `padding-top` "to help centering." The two fight
each other, and the padding's visual impact isn't uniform — desktop's
128px text nearly fills its 150px box (little slack for `align-items`
to distribute, so the extra padding barely showed), while mobile's 48px
text sits in a much roomier 90px box (lots of slack, so the same
padding visibly skewed it off-center). Fixed by dropping the manual
padding and trusting `align-items: center` alone. Same lesson as the
`.masthead-container .masthead`/`.mast-table .masthead` fixed-height
issues in the mobile section above — don't hand-tune spacing to
"assist" a centering mechanism that's already doing the job; the two
values drift out of sync differently at each screen size.

**Random team colors + cheer label + pop-in animation**: `applyRandomMastheadStyling()` (`helper.js`) runs on load on all 9 pages using this masthead (`waxReviews.html`, `lockout.html`, `siteSearch.html`, `theJunkWaxYears.html`, `timeline.html`, `browseBySet.html`, `checklists.html`, `waxMuseum.html`, `mcfarlanesGarage.html`) — picks one of 32 NHL teams at random from `NHL_TEAM_COLORS`, sets `--team-primary`/`--team-tertiary` CSS custom properties that drive `.wax-reviews-mast-table`'s gradient (a simpler solid+stripe design via `.masthead-two-color` for genuinely two-color teams), and creates/reuses a `.masthead-team-label` span in the bottom-right corner showing that team's cheer text (e.g. "Go Canucks Go!") so the random pick is visually verifiable. That label's text is rendered via `renderLoudText()`, which wraps each character in its own `.loud-char` span with a staggered `animation-delay` — `styles.css`'s `loudPopIn` keyframes then pop/rotate each letter in on a delay, purely because a CSS `animation` on an element plays automatically the moment that element exists in the DOM (no JS trigger needed, since the label is fully torn down and rebuilt on every load rather than reused in place). `prefers-reduced-motion: reduce` skips the animation and shows the finished text immediately.

Home (`index.html`) also has this masthead since 2026-11-10 but doesn't call `applyRandomMastheadStyling()`; see "Home page masthead and the About banner".

**Varsity lettering (2026-11-10).** The title is styled like twill jersey numbers in the team's colours, all in CSS on `.wax-reviews-masthead a`:

- a thick outline in `--team-tertiary` from `-webkit-text-stroke`, with `paint-order: stroke fill` so the stroke sits outside the cream letters instead of eating into them;
- a ring in `--team-primary`, then a thin cream edge, each a real text stroke on a copy of the title behind it: `::after` carries the ring (stroke `--mast-stroke + 2 × --mast-ring`) and `::before` the edge (2 × `--mast-edge` wider again), both absolutely positioned over the link with `z-index: -1`;
- a final offset `drop-shadow()` on the link that lifts the whole word off the stripes.

The two copies take their text from CSS, `content: "Junk Wax Hockey" / ""`: every masthead page has that exact title, and the empty alternative text stops screen readers reading it three times. **Changing the masthead title means changing it there too.** The ring and edge were first made of four one-direction `drop-shadow()`s each (up, down, left, right). Offset shadows can't follow diagonals or points, so the J's hook and the K and X notches came out stepped. A stroke follows every angle, which is the same fix the McFarlane page's "Chase!" sticker needed.

The widths are four custom properties, `--mast-stroke`, `--mast-ring`, `--mast-edge` and `--mast-drop`, and the phone rule only resets those. The outline wraps whole words; outlining each letter separately was tried and rejected. For the two-colour teams (`.masthead-two-color`) the primary and tertiary colours are the same, so the outline would vanish into the ring; their stroke is black (`--color-text`) instead.

**The title never wraps.** Its size is `--mast-size`, `min(128px, 12.6vw)` (phones: `min(50px, 12.4vw)`), with `white-space: nowrap`, so it shrinks with the window rather than wrapping. It used to stay at 128px until the phone rule took over at 600px, which wrapped "JUNK WAX HOCKEY" onto two lines between about 601px and 850px wide, with half of each line clipped by the masthead. (It was `15vw` before the puck below took some of the row.)

**The puck (since 2026-12-31).** Right after the title sits the favicon's puck (see "Favicon and app icons"), as `.wax-reviews-masthead::after`: the masthead is a flex row centred vertically, and the puck is `0.9 × --mast-size` square, so it scales with the title and is just under its height. A negative left margin (`-0.27 × --mast-size`) tucks about 30% of it behind the Y; the title link has `z-index: 1`, so the letters paint over it. It has the title's drop shadow (`filter: drop-shadow()`, off the same `--mast-drop`). It's a CSS background, decorative with `content: "" / ""`, served through `image-set()` as `images/icons/puck-128.avif` (1x) and `puck-256.avif` (2x), with `icon-192.png` as the fallback for browsers without `image-set()` or AVIF. The AVIFs were made from the icon's 512px master with `sips`. It sits centred on the letters with no nudge: an upward `translate` was tried and dropped because the puck's "JW" face sits high in the image, which made it look too high. The CMS's "CardStack CMS" banner (`.cms-mast-table`) gets no puck, since that isn't the site's name.

Making room for it: the corner text shrinks where the puck would otherwise touch it. Home's tagline drops to 20px at 1101–1240px (landscape iPad) and 24px under the lifted title at 601–1100px, where the puck is lifted with the title (`margin-bottom: 20px`). The inner pages' cheer label drops to 20px at 740–1080px, checked against the longest label, "Let's Go Shar-arks!".

## Page speed decisions (review pages)

Measured with PageSpeed Insights mobile on `/reviews/1992-93-fleer-ultra/`,
2026-10-30. After the changes in this pass: CLS 0.355 to 0, LCP 6.2 s to
5.2 s (Lighthouse's slow-phone simulation), while a throttled real browser
reaches the header image at about 2.1 s and PageSpeed's own observed
breakdown is about 1.9 s. What was done, and why it was enough:

- Header and footer images carry `width`/`height` (see "Card set markup"),
  the fonts don't swap visibly ("Typography / fonts"), the year picker
  draws on `DOMContentLoaded`, and pagination uses real links.
- LCP is the set's header image, whose `<img>` is created by JavaScript.
  The generated head preloads the image and the set-data request
  (`REVIEW_PAGES.md`, "Loading speed"), and API Gateway compression is on
  (`ARCHITECTURE.md`).

Left alone on purpose, so nobody re-opens them without a reason:
`styles.css` as a render-blocking request (about 40 ms, unscored; it must
block, see "Typography / fonts"), "reduce unused CSS" (one sitewide
stylesheet, unscored; splitting it adds requests and lets the CMS preview
drift from the live page), and the larger fix of writing the header image,
or the whole set details, into the generated HTML (it would take simulated
LCP well under a second, but is a bigger change to how pages are built;
revisit if field data after about 2026-12-01 still shows a slow LCP).

## Buttons

Every site/CMS button shares one rounded style, defined once in a
"Buttons" block in `styles/styles.css` (placed after each button's own
rule, so it wins at equal specificity), with tokens on `:root`
(`--btn-radius`, `--btn-secondary-border`, `--btn-secondary-hover`):

- **Primary** (the default): filled, 10px corners, and a thin outer ring
  in the button's own colour — `box-shadow: 0 0 0 1px #fff, 0 0 0 2px
  var(--btn-ring)`. Every action button is the CMS blue
  (`--color-button`, `#256386`); destructive ones (`.delete-btn`,
  `.cms-confirm-confirm-btn`) are red (`--color-red`, `#a83232`) and set
  `--btn-ring` to match. Hover darkens via
  `filter: brightness(0.92)`; keyboard focus gets an outline.
- **Secondary**: white with a grey border and no ring — every Cancel and
  every pure-dismiss Close. Comes from `.bulk-btn-cancel`,
  `.cms-confirm-cancel-btn`, or the `.btn-secondary` modifier on an
  `.input-button` (blogEdit/setEdit's Cancel).
- **Disabled**: the same button at 45% opacity — Parse/Upload before a
  file is picked, Add Subscriber until both fields are filled.
- **Compact**: the checklist modal's Print/Download PDF buttons and the
  two triggers on `cms/uploadChecklist.html` keep a smaller padding.

Covered classes: `.input-button`, `.bulk-btn`, `.cms-alert-ok-btn`,
`.cms-confirm-cancel-btn`, `.cms-confirm-confirm-btn`,
`.checklist-modal-print-btn`, `.checklist-modal-pdf-btn`,
`.autobus-send-btn`. **A new button class has to be added to that
grouped selector** to pick the style up; a per-button rule should only
set its fill colour (and `--btn-ring`), never its own radius, padding
or hover. Inline `style=""` on a button bypasses all of this — the image
browser's Choose File/Upload controls were converted from inline styles
to `.input-button` for exactly that reason. Deliberately excluded: the
👍/👎 `.vote-btn` pills, the `.cms-nav-parent` dropdown toggles, `×`
close icons, the hamburger, and TinyMCE's own toolbar buttons.

## Loading spinner

Every public wait for data uses one spinner, `showSpinner(container)` in
`helper.js` (2026-11-07). Before it, loading looked four different ways:
two copies of the same full-screen spinner (the old Player Search, the Wax
Museum), "Loading..." text (All Sets, Timeline, both modals) and a blank
box (the review pages, About).

- **Two placements.** With no argument it shows a small white card
  centred on the screen (`.site-spinner-overlay`, built on first use and
  appended to `body`, so no page carries spinner markup). Until
  2026-11-08 this was a full-screen white wash; the owner picked the card
  from a set of mockups so the page stays visible. The page also stays
  usable during a load (a second search just replaces the first). The
  card has a fixed width, so it doesn't resize as phrases of different
  lengths rotate. Given an element, it puts the same
  ring inside it (`.site-spinner-inline`), which is how the checklist and
  NHL game modals show it without stacking an overlay on the modal.
- **The 500ms delay.** It appears only if the load takes longer than
  500ms (300ms until the owner raised it, 2026-11-07), so a fast load
  never flashes it. It returns a `hide()` function
  that each caller runs when the fetch settles, success or failure;
  `hide()` cancels the delay, so a fast load never shows anything. A
  counter keeps overlapping overlay calls (two quick searches)
  from hiding it early.
- **The fun text.** Under the ring, `startSpinnerText()` types a random
  phrase from `SPINNER_PHRASES` a letter every 50ms behind a blinking
  block cursor (`.site-spinner-cursor`, in the text colour), and picks a
  different one every 2 seconds. The untyped rest of the phrase is laid
  out but invisible (`.site-spinner-text-rest`), so the centred text
  doesn't slide sideways as it grows. The typed text, cursor and rest are
  built once and only their text changes, because re-rendering the cursor
  would restart its blink. The phrase is `aria-hidden`; screen readers
  get the box's `role="status"` and `aria-label="Loading"` once instead of
  a new phrase every second.
- **Where it's used.** `runSiteSearch()` and `showSiteSearchPlayer()`, `initWaxMuseum()`,
  `initTimeline()`, `fetchCardSetsByYear()` (it covers the retry pause),
  `fetchBlogs()` (About), `openChecklistModal()` and `openNhlGameModal()`.
  Error messages still go in each page's own status element.
- **Tapping a link (touch devices, 2026-11-07).** On a slow phone
  connection a tap gave no sign it worked until the next page arrived.
  `showNavigationSpinner()`, one `window` `click` listener on public pages,
  shows the overlay when a tap on a touch screen with no hover
  (`(hover: none) and (pointer: coarse)`) follows a link that leaves the
  page. It skips links a page handles itself (`defaultPrevented`: the
  Checklist links), new-tab and download links, `mailto:`/`tel:`, and
  `#hash` links on the same page. It uses the same 500ms delay, so a fast
  page change shows nothing. A `pageshow` listener hides it when Back
  restores a page from the back/forward cache (which would otherwise
  come back with the overlay up), and a 20-second timeout hides it if
  the navigation never completes. Desktop keeps the browser's own
  indicator (owner decision).
  - **Why `window`, not `document`:** a click reaches `window` after every
    `document` handler, so `defaultPrevented` is already set by the ones
    that handle a link themselves. Until 2026-12-31 it was on `document`,
    registered before the nav's Search handler, so tapping Search on an
    iPad left the overlay behind the slide-out until the 20-second timeout.
    A new link handler needs no special case, as long as it calls
    `preventDefault()` on `document` or below.
- **All Sets refreshes silently.** The build pre-renders its list, so
  `initBrowseBySet()` shows the spinner only when the columns start empty
  (an unbuilt local checkout). Whiting out a list that's already on
  screen would be worse than no indicator.
- **The CMS copy.** The SMS tool's `#autobus-spinner-overlay`
  (`adminSMS.js`) shares the ring's CSS, but has its own markup and no
  text, and deliberately stays a full-screen overlay: it also blocks taps
  while a broadcast is sending.

## Card set markup is shared with the CMS preview

The live site (`displayCardSet()`, `wax.js`) and the CMS Preview dialog
(`cardSetPreviewMarkup()`, `cmsCardSet.js`) render a card set review from one
builder: `buildCardSetMarkup()` in `scripts/helper.js`. `helper.js` is
already loaded by `waxReviews.html` and both card set forms, the
same way `escapeHtml()`/`estimateReadingTime()`/`fixDate()` are shared.

This replaced two hand-maintained copies of the same template. They
drifted repeatedly — by the time they were merged the preview was
missing the details block's top padding, top-aligning the header image
instead of centering it against the details column, never rendering
the Checklist row, and omitting the publish date from the author line.
None of that was visible to the person relying on the preview to see
what would go live.

Worth knowing when changing either side:

- Optional rows (Checklist, Print Run, Key Rookies, Retail Pack Price, Wax Pack) are left out
  entirely when their value is absent — `printRun`, `keyRookies` and `retailPrice` are also
  treated as absent when blank or whitespace, and are escaped via `escapeHtml()` since they're
  free text. Key Rookies shows surnames only: each comma-separated name loses its first word
  ("Mark Van Vliet" shows as "Van Vliet"), while the JSON-LD keeps the full names.
- **Row order is the DOM order** (since 2026-12-09): Release Year, Set Size,
  Print Run, Key Rookies, Inserts, Retail Pack Price, Formats, Rating, then the
  Checklist and Wax Pack links. There is no Manufacturer row since 2026-12-11
  (Retail Pack Price took its place); `mfg` is still passed in, for the header
  and footer image alt text. The Checklist link used to come before Rating
  in the markup and be moved after it with CSS `order: 1`; that made keyboard
  tab order differ from what's on screen, so the builder now writes the rows in
  display order and `.set-details-list` is a plain block. Reorder rows in the
  builder, never with `order`.
- **Layout: the text gets the room, the image gives way** (2026-12-11).
  `.set-details-grid` is `minmax(240px, 1fr) minmax(0, 620px)` with a 24px
  gap: the image column is only as wide as the image (620px at most) and
  the details take the rest, never under 240px, so on a narrower box the
  image shrinks rather than the details wrapping. The image sits at the
  right of its column (`justify-content: end`), 12px in from the edge
  (`padding-inline-end: var(--set-details-image-inset)`, set in `:root`).
  That padding is inside the image's own capped column, so the image
  shrinks by 12px (610px on desktop) and the details keep their full
  width; changing the inset never makes a row wrap. It's restated under
  `#cardSetDiv`, whose `padding: 0` reset would otherwise remove it on the
  live page. At 600px and below the grid sets the inset to 0 and the image
  centres again under the set name.
- The builder covers the set-details grid, the author/body table and
  the footer block only. Pagination controls and the vote widget are
  `reviewTailHtml()` in `wax.js`, appended by `displayCardSet()` and the
  build — they're live-site interactions, not part of what an author
  previews.
- `interactive: false` (the preview) renders the Checklist and Wax Pack links
  without their `onclick`. `openChecklistModal()` and `openWaxPackModal()` live in `wax.js`,
  which `setEdit.html` doesn't load, so a live handler would throw.
  The markup is otherwise identical, so it still looks the same. The
  link's `href` is `checklistHref`: the set's checklist page on the live
  site and in the build, `#` in the preview.
- **The build runs it too** (since 2026-11-19): the generator calls it in
  a sandbox with each set's full record to pre-render the review into
  its `/reviews/<slug>/` page, so it, and everything it calls
  (`withPhoneSource()`, `withWrapSizes()`, `estimateReadingTime()`,
  `fixDate()`), must stay free of DOM access.
- **Phone copies.** A header, footer or middle image uploaded since the
  CMS's image processing (an `img/cards/v2/` file) has a phone copy
  beside it, `<name>-sm.webp` (750px wide). `withPhoneSource()` wraps the
  `<img>` in a `<picture>` whose `<source media="(max-width: 600px)">`
  serves the phone copy; older images, outside `v2/`, are left as plain
  `<img>`s. If a phone copy is missing (an image uploaded before phone
  copies existed), `usePhoneFallback()` removes the `<source>` so the full
  image loads instead: via the `onerror` attribute on header and footer
  images, and via `attachPhoneFallbacks()` for images in the review text,
  because TinyMCE strips `onerror` when it saves. The `<picture>` is
  `display: contents`, so it doesn't change the layout.
- Callers pass fully-built image URLs (`headerImgUrl`/`footerImgUrl`).
  The live site concatenates the S3 prefix the API returns; the CMS
  concatenates its own known `img/cards/` base (`CARD_SET_IMAGE_BASE`,
  `cmsCardSet.js`, which the header and footer previews under the form
  fields share).
- The header image is written `width="620" height="294"` and the footer
  `width="890" height="325"`: the median sizes of the existing files, so
  the browser reserves about the right box before the image loads (the
  alternative, re-shooting every image to one size, wasn't needed). The
  CSS keeps `height: auto` on both (`.table-footer-img` gained it with
  this change) so the attribute never stretches an image to a fixed
  height. A file with a different shape (the 1992-93 Upper Deck header is
  620x360) still moves the layout a little once it loads. Middle images
  already get their dimensions from the CMS when the review is saved.
- The preview needs the set's `now` (date) and `hasChecklist` values,
  which aren't form fields — `fetchCardSetByID()` stashes them in
  module-level variables for `cardSetPreviewMarkup()` to read. Note the field
  is `now`, not `date` (see `DATA_MODEL.md` on field naming).
- `.set-details-grid` sets `width: 100%` deliberately. Its percentage
  column tracks shrink-wrap to content when the parent's width is
  indefinite; under `#cardSetDiv`, `.flex-container div` forces a fixed
  width.
- **The preview uses the live page's wrappers, not a copy of their CSS
  (since 2027-01-01).** The desktop frame holds
  `<div class="flex-container"><div class="blog-entry" id="cardSetDiv">`,
  the same wrappers as the live review page and the Phone view's
  `phonePreviewDoc()`, on both `setEdit.html` and `createCardSet.html`.
  Before, it rendered into its own 1000px white `#previewContainer`
  with a block of preview-only CSS re-creating the live look, and that
  copy had drifted: on 1992-93 Pro Set the preview's text box was 20px
  wider (992px against 972px), with 4px cell padding against 1px, a 1.4
  line height against `normal` and a caption forced bold with no
  margins, so lines broke in different places. That block is deleted.
  `.cms-preview-frame` now stands in for the live page's body (the page
  background, 18px, `line-height: normal`, since the dialog otherwise
  passes on the CMS's type), and the review panel inside it is the live
  one. The only preview-specific layout rule left is on `#previewBody`,
  the wrapper the inline editor needs (`startPreviewEditor()`): `width:
  auto; padding: 0; margin: 0`, which its ID lets out-rank `.flex-container
  div` (1000px width, 15px padding and 5px margin on every div), plus
  its dashed editing outline. Don't add preview-only copies of live
  rules again; if the preview differs, fix the wrapper or the shared rule.
- The modal's typography rule is `.preview-modal`, **not**
  `.preview-modal *`. The old blanket selector (with `!important`)
  destroyed the real `.set-details-*` styling inside the preview
  and had to be undone by hand with markup-specific selectors for every
  change — it was the mechanism behind the drift. Don't reintroduce it;
  target the specific offending rule instead.

## Voting feature (waxReviews.html)

Each card set review ends with a thumbs up/down widget (`castVote()`
in `wax.js`) — see `Documentation/API_ENDPOINTS.md` for the endpoint
contract and `Documentation/LAMBDA_FUNCTIONS.md` for the backend
(`Lambdas/castVoteHandler/`). Frontend behavior worth knowing:

- Vote identity is `setName` + `year` (the `Cards` table's real key —
  see `DATA_MODEL.md`), not `setID`. Because `setName` can contain
  characters like apostrophes (e.g. `"McDonald's Hockey"`), the vote
  buttons pass this through `data-set-name`/`data-year` attributes read
  via `this.dataset` in `castVote(btn)`, rather than interpolating
  `setName` into an inline `onclick="..."` string, which would break on
  the first apostrophe.
- No auth exists on public pages, so repeat-vote prevention is a
  `localStorage` flag (`votedSets: {"<setName>-<year>": "up"|"down"}`)
  — a deterrent, not tamper-proof (clearing storage or switching
  browsers resets it). The key is `voteKeyFor(setName, year)`.
- The widget is pure markup, `voteWidgetHtml()`, which the build also
  pre-renders into each review page with the counts as of the build
  (2026-12-19). The build can't know this browser's vote, so
  `applyVotedState()` disables and marks the buttons from `votedSets`
  on load; the redraw after `getCardSetsByYear` replies brings in the
  live counts. `data-set-name` goes through `escapeHtml()`.
- Voting is optimistic: the click immediately updates the displayed
  count and disables/highlights the buttons, before the network
  request resolves. On success the count is reconciled with the
  authoritative server value; on failure (network error, or the
  Lambda's 404 guard for a bad `setName`/`year`) the UI rolls back —
  count, button state, and the `localStorage` entry all revert.

## Checklist display (waxReviews.html and the checklist pages)

Connecting the `Cards` and `Checklists` tables on the public site was
built as two steps. **Step 1**: `displayCardSet()` in `wax.js` takes a
`hasChecklist` param (the `Cards` item's own `hasChecklist` boolean —
see `DATA_MODEL.md`, set by `saveChecklist` the first time a checklist
is uploaded for that exact `setName`) and, when true, adds a row to the
set-details table between Manufacturer and Rating, bumping the
header image cell's `rowspan` from 7 to 8 to match. **Step 2** (built
after Step 1 shipped) turned that row into an actual "Checklist" link
that opens a modal displaying the full checklist, fetched on demand
from `getChecklistBySetName` — see `LAMBDA_FUNCTIONS.md` and
`API_ENDPOINTS.md`.

- **The link**: `<a href="/reviews/<slug>/checklist/" class="checklist-view-link" data-set-name="...">Checklist</a>`,
  styled as a bold underlined blue link. `setName` is passed via a
  `data-set-name` attribute (same reasoning as the vote buttons above —
  avoids breaking on an apostrophe in an inline `onclick` string), read
  by `openChecklistModal(link)`. Since 2026-11-19 the `href` is the set's
  checklist page (below), so crawlers follow it; a click still opens the
  modal (the `onclick` returns false).
- **Checklist pages** (2026-11-19): every set with a checklist also has
  `/reviews/<slug>/checklist/`, generated by the build from
  `tools/generateReviewPages/checklistTemplate.html` with the full list
  in the HTML (see `REVIEW_PAGES.md`, "Checklist pages"). The page is the
  modal's own parts laid out in a `.checklist-page-panel` (the modal box
  with no height cap or inner scroll, at the review box's width): the
  same Print and Download PDF buttons, the filters, the list, and the
  print-only masthead, which is hidden on screen there because the site
  masthead sits just above. A "← Back to Checklists" link
  (`.checklist-page-back`, to `/checklists.html`) heads the Print /
  Download PDF row (its own row at 600px and below), and the panel has
  no shadow (`box-shadow: none`): with the modal's shadow it read as a
  pop-up that wouldn't close. The title is an H1 reading "<set>
  Checklist": its `data-label=" Checklist"` is added after the set name
  by `applyChecklistFilters()`, while the PDF file name still uses the
  plain `data-set-name`. The filters and Download PDF start disabled;
  `initChecklistPage()` (`wax.js`) loads the cards they work from,
  redraws the identical list and enables them, and if that fetch fails
  the static list stays. The cards come from `cards.json` beside the
  page (preloaded in its head, named in the H1's `data-cards`) through
  `fetchChecklistItems()`, which falls back to `getChecklistBySetName`
  if the file is missing (2026-12-19; see `REVIEW_PAGES.md`, "Data files
  instead of Lambda calls"). `checklistFilterAvailability()` decides which
  filters show, both in the build and in `applyChecklistFilters()`.
  Printing prints only the panel (`body.checklist-page` print rules,
  mirroring the modal's). Browse By Set links here instead of opening
  the modal.
- **The modal**: one shared `#checklistModalOverlay` in `waxReviews.html`
  (not rebuilt per set) — `openChecklistModal()` sets its title, adds
  `body.checklist-modal-open`, shows the overlay, then fetches and
  fills it in. The fetch is `fetchChecklistItems()`: the set's
  `cards.json` when the link points at its checklist page
  (`checklistCardsUrl()`), else, or if that file is missing,
  `getChecklistBySetName`. `closeChecklistModal()` reverses all of that; the
  backdrop-click-to-close handler routes through this same function
  rather than toggling the overlay directly, so the body class is
  always correctly removed. 75% width (max 1400px) on desktop, 92% on
  mobile (`@media (max-width: 600px)`, matching the site's one
  breakpoint — see "Mobile / responsive design" above); cards render in
  a 3-column CSS multi-column layout (1 column under 600px).
- **Grouping/ordering**: `renderChecklistGroups(items)` groups the
  fetched items main-set cards first, then each insert set by name, and
  sorts within each group by `sortIndex` — never by raw fetch order,
  since the DynamoDB sort key sorts as a plain string (`"INSERT#"`
  sorts before `"MAIN#"`, and card numbers don't sort numerically) —
  see `DATA_MODEL.md`. The actual grouping/sorting/labeling logic lives
  in a pure helper, `buildChecklistGroups(items)`, extracted out of
  `renderChecklistGroups()` when PDF export (below) was added —
  it returns already-grouped/sorted/labeled data (`[{title, cards},
  ...]`, "Main Set" first) with no DOM involved, and both the on-screen
  HTML renderer and `buildChecklistPdfDocument()` call it, so the two
  outputs share one source of truth for grouping instead of two
  hand-maintained implementations that could drift apart.
- **Extended Set groups**: items with `type === "extendedSet"` (a
  mail-away or box set that belongs with the main set, ticked in the CMS
  upload page) form their own groups titled `"Extended Set - <name>"`,
  placed right after "Main Set" and before every insert group (several
  sort alphabetically), with no Insert Set/Memorabilia suffix logic.
  They are not inserts, so "Inserts only" hides them.
- **Insert set group titles carry a type suffix**: each insert set's
  heading renders as `"<name> - Insert Set"` (e.g. `"Powerhouse
  Pillars - Insert Set"`), except when any card in that group has
  `"MEM"` as a whole word in its `notes` (memorabilia/jersey relic
  cards), in which case the whole group is labeled `"<name> -
  Memorabilia"` instead (e.g. `"NHL Jerseys - Memorabilia"`). `"Main
  Set"` is unaffected — the suffix only applies to insert set titles.
  Every `"- Insert Set"` group also renders before every `"-
  Memorabilia"` group, regardless of their relative order in the
  fetched items — a stable sort (`Array#sort` is stable in modern JS)
  on the `isMemorabilia` flag reorders the two categories as a block
  without disturbing either category's own internal order.
- **Checklist filters ("Inserts only" and "Rookies only")**: two
  plain checkboxes with bold navy labels (`.checklist-modal-filter`, wrapped in
  `.checklist-modal-filters`) on the same row as the set-name title,
  right-justified. Filters client-side only — `openChecklistModal()`
  caches the fetched items in a module-level `currentChecklistItems`,
  and toggling either checkbox calls `applyChecklistFilters()`, which
  runs the cached array through `filterChecklistItems()` and re-renders
  via `renderChecklistGroups()` — no re-fetch of
  `getChecklistBySetName`. "Inserts only" keeps `type === "insertSet"`
  cards; "Rookies only" is a `\bRC\b` whole-word match on `notes`
  (the same rule a search's player card list uses for its RC styling, `siteSearch.js`). With
  both on, the result is the rookies inside insert sets. The state is
  read in one place, `getChecklistFilterState()`, shared by the screen
  render and `exportChecklistPdf()` so a download always matches what
  is showing. "Inserts only" is hidden (`hidden` attribute, with a
  `[hidden]` rule in `styles.css` because the label's `display: flex`
  would otherwise override it) when the loaded checklist has no insert
  cards, which is 13 of the 62 sets. "Rookies only" is hidden the same way
unless the *main* set has at least one card whose notes contain `RC`
(`applyChecklistFilters()` checks the cards that are neither `insertSet`
nor `extendedSet`): a set with no rookies in its main checklist would
only offer a filter that empties the list, so a set whose only RC cards
sit in insert sets doesn't show it. Group headers disappear on their
  own when a filtered group has zero cards, since they're derived from
  the same filtered array, and a filter that matches nothing shows its
  own message rather than the "no checklist data" one. Both checkboxes
  reset to unchecked on every `openChecklistModal()` call, and a fetch
  that resolves after a checkbox has already been toggled is routed
  through `applyChecklistFilters()` too (not rendered raw), so a slow
  response can't silently stomp the visitor's choice. The wrapper lives
  inside `.checklist-modal-title-row`, not `.checklist-modal-controls`,
  so it's explicitly added to the `@media print` hide rule alongside
  Print/Close rather than inheriting it for free.
- **Escaping**: all rendered checklist text goes through the shared
  `escapeHtml()` in `helper.js` (distinct from `checklistUpload.js`'s
  narrower `escapeAttr()`, used only for CMS review-table attribute
  values).
- **Filter title suffix**: when a filter is on, the modal title gains
  " - Inserts", " - Rookies" or " - Inserts - Rookies" (e.g. "1990-91
  O-Pee-Chee Premier - Rookies (23)"), from `checklistFilterSuffix()`, so a
  printed or downloaded list says it is filtered. The rookie filter adds
  how many cards it found, in brackets. `openChecklistModal()`
  stores the plain set name in the title element's `data-set-name`, and
  `applyChecklistFilters()` rewrites the title from it on every toggle,
  which also makes the suffix disappear again when unticked or when
  another set is opened. Print prints the modal title, and the PDF
  export reads it for its header; the PDF filename is built separately
  from `data-set-name` so it comes out as e.g.
  `...-Inserts-Rookies-checklist.pdf`.
- **Groups that are not insert sets** are saved as Extended Sets (the
  upload page's **Extended Set** checkbox; see above), so "Inserts only"
  leaves them out. The checkbox, not the "Insert / Extended Set Name"
  field, decides which a group is. The 1989-90 O-Pee-Chee Tembec Test Run
  (132 cards that were never sold) is one; until 2026-11-20 it was an
  insert group with a hard-coded exception (`CHECKLIST_NO_SUFFIX_GROUPS`)
  that only dropped its " - Insert Set" suffix.
- **Print**: a "🖨 Print" button in the modal calls `window.print()`.
  The masthead inside the modal (`.checklist-modal-masthead`) mirrors
  `waxReviews.html`'s real masthead treatment (scaled-down Bebas Neue)
  but on a flat background color rather than the photographic hero
  image — both for modal-size reasons and because background images are
  unreliable in print output. Its text reads "Junk Wax Hockey.com" (the
CSS uppercases it) rather than the bare site name, so a printed or
downloaded checklist carries the web address; the PDF export draws the
same words in its own header bar (`drawOutlinedText()` in `wax.js`).
(`browseBySet.html` had a second copy of the modal until 2026-11-19, when
its links moved to the checklist pages.) `@media print` rules are scoped under
  `body.checklist-modal-open` (added after an early, unscoped version
  blanked out the *entire* page on any print, not just while the modal
  was open); print output hides everything except the modal, drops to 2
  columns, hides the print/close buttons, and shows print-only
  checkboxes beside each card (`.checklist-modal-card-checkbox`,
  `display: none` on screen). It also shows a custom print-only footer
  (`© {year} www.junkwaxhockey.com`, populated once via `new
  Date().getFullYear()`) — browsers don't let a page suppress their own
  native print header/footer (title/URL/date) via CSS; that's a
  user-controlled "Headers and footers" checkbox in the print dialog,
  not something the page can override, so this is a second, clean
  footer shown only for the parts of the print output that need one.
- **Download PDF**: a "⬇ Download PDF" button sits alongside Print in
  `.checklist-modal-controls` and calls `exportChecklistPdf()` in
  `wax.js` — a separate, additive feature, not a replacement; Print is
  untouched. It builds the file client-side with jsPDF (cdnjs, pinned
  to `4.2.1`) plus three small font files —
  `/scripts/fonts/bebasNeue-normal.js`, `/scripts/fonts/sourceSans3-normal.js`,
  `/scripts/fonts/sourceSans3-bold.js`, each just a global base64-encoded
  TTF string. The paths must be root-relative: they were relative until
  2026-11-19, which broke Download PDF on every `/reviews/<slug>/` page
  (the fonts were requested under the review's own folder). Fonts come from Google Fonts (github.com/google/fonts):
  Bebas Neue as-is (matching the masthead font used elsewhere on the
  site), and Source Sans 3 — which only ships as a variable font
  upstream — instantiated to static Regular/Bold weights via a one-time
  `fonttools.varLib.instancer` step before being base64-embedded. All
  four scripts (jsPDF + 3 fonts, ~1MB combined) are loaded lazily:
  `loadJsPdf()` is a small promise-chain loader that injects `<script>`
  tags dynamically on first click of Download PDF and caches the result
  so a second click doesn't re-fetch, rather than static `<script>` tags
  in the HTML — most visitors who open a checklist never click Download,
  so it shouldn't cost anything on a normal page load.

  `exportChecklistPdf()` filters `currentChecklistItems` through the same
  `filterChecklistItems()` as the on-screen checkboxes before building the PDF, so a
  download taken while the filter is on only contains the filtered
  cards. The document itself, built by `buildChecklistPdfDocument()`,
  matches the on-screen/print look as closely as practical, letter-sized
  with as many pages as needed:
  - A masthead bar on page 1 only ("THE HELLA FILES" in embedded Bebas
    Neue on a colored bar matching the on-screen masthead's background
    color, with a small 4-direction offset behind the text approximating
    the on-screen text-shadow/outline effect), then the set name as a
    title.
  - A genuine 2-column layout, not a naive "fill column 1, then column
    2." It replicates the real CSS multi-column behavior where a group
    title (`column-span: all` on screen) breaks the column flow and
    forces a restart, and it balances each page's worth of content
    evenly by height between the two columns rather than greedily
    filling the first column to its limit — so a short group, or the
    last partial page of a long group, doesn't leave one column (often
    half the page) empty beside it. This balancing was added after a
    real bug surfaced testing against actual production checklist data:
    an 18-card insert set on the 2024-25 Tim Hortons set rendered
    entirely in column 1, leaving column 2 empty, before the fix.
  - Group titles get a colored bottom border matching the on-screen
    `.checklist-modal-group-title` underline, and won't start a section
    unless there's room for the title plus at least 3 card rows —
    otherwise the section starts fresh on the next page/column, avoiding
    a lonely 1-2-row orphan.
  - Each card row shows an unfilled checkbox square (same idea as the
    print-only checkbox above) plus card number, player name, and notes.
  - A running header appears on every page after the first — the set
    name in smaller gray text with a thin rule under it — so a reader
    can tell which set they're looking at without scrolling back to
    page 1.
  - A footer appears on every page: copyright text on the left, "Page X
    of Y" on the right.

  New CSS: `.checklist-modal-pdf-btn` in `styles/styles.css`, styled to
  match the existing `.checklist-modal-print-btn`.

## Wax Pack modal (waxReviews.html)

**Why.** The Wax Museum holds a photo of most sets' packs, front and
back, but a review had no way to show its own. Since 2026-11-21 a set
can link to one pack, and since 2026-11-23 to a second (Series 1 and 2,
low and high series), chosen in the CMS (`CMS_GUIDE.md`, "Wax pack
links") and stored as `Cards.waxPack`/`waxPack2`, each
`"<year>-<packKey>"` (`DATA_MODEL.md`).

**The link.** `buildCardSetMarkup()` adds a "Wax Pack" row (or "Wax
Packs" for two) straight under the Checklist row, styled like it
(`.checklist-view-link`). Its `href` is `/waxMuseum.html`, for crawlers
and new tabs; the keys ride along as `data-wax-pack`/`data-wax-pack2`
(a lone second pack counts as the first), and a plain click calls
`openWaxPackModal(this)` instead. The CMS preview draws the link without
the click handler. The build pre-renders it with the rest of the review.

**The modal** (`#waxPackModal`, a `<dialog>` in `waxReviews.html` sharing
the checklist modal's box): `openWaxPackModal()` (`wax.js`) opens it with
the spinner, gets every pack through `fetchWaxPacks()` (`waxMuseum.js`,
which the page loads for this: the build's `reviews/wax-packs.json`, else
`getWaxPacks`; once per page, so a second open fetches nothing) and finds
each pack by its year and `packKey`. Each pack is drawn by the museum's
own `buildWaxPackCard()`, so it looks and flips exactly as in The Wax
Museum; the card's "Read the review" link is removed when it points back
at the review already open. Two packs show one at a time
(`renderWaxPackCarousel()`): prev/next chevron buttons either side, a
dot per pack underneath, and the Left/Right arrow keys. Changing pack
swipes (`showWaxPack()`): the two cards share one grid cell of a clipped
track and Web Animations slide the old one out as the new one slides in
(320ms), with no swipe under reduced motion; each card keeps its own
flip state. A missing pack (deleted or re-keyed in the museum) shows
"This wax pack couldn't be found."; a failed fetch asks the visitor to
try again. The modal closes with its × button, Escape or a click outside
(`enableDialogLightDismiss()`).

**Spacing** (2026-12-09): two rules scoped to `.wax-pack-modal` keep the box
tight. The museum caption's `min-height: 198px` (which lines cards up in the
museum grid) is reset to `0`, since a lone card has nothing to match, so the
card ends after its notes; and the × row's bottom margin drops to 4px. A
card is still as tall as its taller face, so a back face without notes can
show space under its photo after a flip: that's what keeps the pack still
during the flip.

## NHL scores ticker (Wax Reviews, Browse By Set, Checklists, Lockout, The Junk Wax Years, Timeline)

A dark strip between the masthead and the nav, scrolling NHL and PWHL
scores right to left, grouped by day and then league (since 2026-12-06):
NHL last night, PWHL last night, NHL today, PWHL today. Each block is
introduced by its league's logo and its own label: last night's finals
under their date (e.g. "Oct 10"), today's games under "Today", with
start time, live period and clock, or final. Fed by `getNhlScores` and `getPwhlScores` (`Lambdas/`, see
`LAMBDA_FUNCTIONS.md`), which proxy the NHL's undocumented API and the
PWHL's HockeyTech feed — see `NHL_API.md` and `PWHL_API.md`. Code is in
`scripts/ticker.js` (`initNhlTicker()` and helpers; the `nhl-*` names predate the
PWHL and cover both leagues), loaded by `waxReviews.html`,
`browseBySet.html`, `checklists.html`, `lockout.html`,
`theJunkWaxYears.html` and `timeline.html`. **The Home page deliberately has no ticker.** The script starts itself on
`DOMContentLoaded` (not `window load`, which waits for every image), so
pages don't call it. A page needs only `<script src="/scripts/ticker.js"
defer>`, the rail markup — one `<div id="nhlTicker" class="nhl-ticker"
role="region" aria-label="NHL scores" aria-busy="true" tabindex="0">`
between the masthead and the `<nav>` — and a `<noscript><style>.nhl-ticker
{ display: none; }</style></noscript>` in the head so a visitor without
JavaScript doesn't get a permanently empty bar. The game modal's markup
is not in the pages: `initNhlGameModal()` injects it if it isn't there.

- **There from first paint, hidden only if there's nothing to show**:
  the rail is in the static HTML (no `hidden`), so its 40px is reserved
  before any score arrives — nothing pops in or pushes the page down. While
  it's still empty a faint light band sweeps across it
  (`.nhl-ticker[aria-busy="true"]:empty::after`; `:empty` ends it the
  moment the strip is built, and `prefers-reduced-motion` turns it off).
  Once every league's first fetch has settled, `aria-busy` is removed and
  the rail is hidden if no league had anything — an API error on first
  load, or no games and no notice from either league.
  `.nhl-ticker[hidden] { display: none; }` is required, not redundant —
  the strip's own `display: flex` would otherwise override the `hidden`
  attribute. That collapse is the one case where the page shifts (46px,
  with its 6px gap).
- **Two leagues, fetched independently** (`TICKER_LEAGUES`,
  `refreshTickerLeague()`): each league has its own endpoint, poll
  timer and game key, and both are requested in parallel on load — the
  NHL never waits on the PWHL, and a league that fails or is empty just
  has no sections. Each league's reply makes two sections, its previous
  games and its today games, and each copy of the marquee holds them in
  `TICKER_SLOTS` order: `nhl:prev`, `pwhl:prev`, `nhl:today`,
  `pwhl:today`. A section is a `.ticker-league` with `data-league` (which
  the CSS, the click handler and in-place updates key on) and
  `data-slot` (which the swaps key on). Each holds the league's logo,
  then its label (`.nhl-ticker-label`: the date for previous games,
  "Today" for today's) and games. The date is the group's earliest start
  in the visitor's time zone, so it agrees with the start times beside
  it (a Tokyo visitor sees "Oct 11" for Oct 10 evening games). A league
  with no previous games has no previous section. All chips are built by
  the same code, since both Lambdas return the same shape. NHL and PWHL
  game IDs can collide, so in-place updates are scoped to the league's
  sections.
- **"Season starts" / "Next game"**: on any day with no games today,
  each league's Lambda sends an `upcoming` notice, shown in that league's
  today section as "Next game Dec 26" or, before
  a season, "Season starts Dec 5" (`.ticker-league-note`) — dated in
  the visitor's own time zone and followed by **every game that day**,
  team logos and local start times, as ordinary disabled chips. So a
  league's logo is on the strip whenever it has anything recent or scheduled —
  the PWHL plays a few nights a week, the NHL has breaks (Christmas,
  All-Star, the Olympics). In summer, before the next schedule is
  published, there's nothing to show and the league has no section.
- **Changing a section without a jump**
  (`replaceTickerLeagueSection()`): on each reply, scores update in
  place, and only a section whose set of games changed is rebuilt (each
  slot keeps its own key and swap timer). When one changes — the second
  league arriving (its previous section lands between the NHL's two), last
  night dropping off, a notice turning into games — the swap waits for a
  moment it can't be seen. With `x` the scroll position and `w` the strip width, it's
  safe when the section (in copy A) is entirely right of the view —
  nothing visible moves — or entirely left of it while its copy-B twin
  is entirely right — then everything visible shifts by the section's
  size change, which is cancelled by moving the animation's
  `currentTime` by the same amount (`findHiddenSwap()`,
  `applyTickerSectionSwap()`). The geometry also says whether a safe
  moment can come at all this pass: if so it re-checks every 200ms (a
  window narrower than two checks' worth of scrolling doesn't count,
  since a check could skip it — that once made a swap wait forever),
  with one full pass as a backstop; if not — too few games, or the
  changing games are the ones on screen — it swaps now and fades the
  section in (`.ticker-league-entering`). The animation duration is set
  to the millisecond, not rounded, so the position maths lands
  exactly. Tests measured every visible item's screen position before
  and after each kind of swap: no movement.
- **Seamless marquee** (`applyNhlTickerMotion()`, re-run by a
  `ResizeObserver` when the strip's width changes): the chip track is
  rendered twice inside `.nhl-ticker-scroller`, which CSS slides
  `translateX(0 → -50%)` on a loop. That loop only looks continuous if
  each copy is at least as wide as the strip, so both copies get
  `min-width` equal to the strip's width. With many games that changes
  nothing; with only a few, each copy ends in empty space, and the next
  pass enters on the right just as the first game starts to leave on
  the left. It's `min-width` rather than padding computed from a
  measured width because the text width changes after render (the web
  font loading, scores updating in place), which left a measured gap
  50px off. The copy is `aria-hidden` so each game is announced once.
  The duration is set from a copy's width (`NHL_TICKER_PX_PER_SEC`), so
  the speed is the same at any game count. Hover or keyboard focus (the
  strip is `tabindex="0"`) pauses it; `prefers-reduced-motion` drops
  the animation, the copy and the `min-width`, leaving a swipeable row.
- **NHL first**: with no cached scores, the other leagues hold their
  first render until the NHL has rendered, failed or come back empty,
  or 2.5s pass (`TICKER_NHL_FIRST_WAIT_MS`), so the strip opens on the NHL
  section instead of whichever league answered first. Later refreshes
  don't wait.
- **Entrance** (`startTickerEntry()`): on the first build in a tab, after
  a 100ms hold, the whole strip slides in from the far right at the
  normal scroll speed, wrapped in `.nhl-ticker-entry` (CSS
  `nhlTickerEnter`), with the marquee loop paused at its start until the
  strip arrives and then taking over with no jump. A league arriving
  mid-entrance is swapped in at once and faded in, since the position maths
  above assumes the loop is running. Not played under
  `prefers-reduced-motion`, and not when the strip is restored (below).
- **Carrying on across pages**: every nav click is a full page load, so
  the strip is rebuilt, but in a way meant to look continuous. Two
  `sessionStorage` entries, per tab: `tickerPos` (the scroll offset in
  pixels, saved on `pagehide` and when the tab is hidden — pixels, not a
  fraction, because the strip's width changes as sections arrive, and a
  section inserted mid-strip waits for an off-screen moment — and not
  saved mid-entrance) and `tickerData:<league>` (that league's last
  response). On the next page `initNhlTicker()` renders the cached
  responses straight away (priming, with no swap maths), then sets the
  loop to the saved offset *plus* the time since it was saved at
  `NHL_TICKER_PX_PER_SEC`, so it sits where it would have been had it
  kept scrolling through the page load, and skips the entrance. The
  normal fetch follows; the existing game-key comparison updates chips in
  place or swaps changed sections without a visible jump. The position
  is good for 30 minutes and the cached scores for 10; a new tab, or
  anything older, starts fresh with the shimmer and the entrance. A
  late web-font swap changes the strip's width, so
  `refitTickerMotion()` re-measures and holds the same pixel offset.
  Starting on `DOMContentLoaded` rather than `window load` is part of
  this: the strip shows as soon as the HTML and CSS are ready, not
  after the page's images.
- **Refresh**: `scheduleNhlTickerRefresh()` polls every 60s while a
  game is `PRE`/`LIVE`/`CRIT` — today's, or last night's if one runs
  past midnight; otherwise it sleeps until the next scheduled start
  time; with nothing left to play it sleeps until 2 minutes after
  midnight Eastern, so an open tab rolls over to the new day (the
  Lambdas never cache past midnight, so that refresh gets it). Polling
  pauses in a background tab (`visibilitychange`) and catches up when
  the tab returns. A refresh with the same set of games updates each
  chip's score and status in place (matched by `data-game-id`, in both
  copies), so the scroll never jumps; a new set of games — last night's
  finals dropping off — replaces that league's section through the
  off-screen swap above. A failed refresh keeps the
  last good scores and retries.
- **Status text** (`formatNhlGameStatus()`): start times are converted
  from the API's UTC to the visitor's own time zone and locale by
  `toLocaleTimeString()` in the browser — 5:00 p.m. in Toronto is
  2:00 p.m. in Vancouver. Live games show "2nd 12:34", "2nd INT",
  "OT 3:10", "2OT" in the playoffs, or "SO" (in red); finals show
  "Final", "Final/OT" or "Final/SO". In a final, the winning team's
  abbreviation and score are bold white (`.nhl-team-winner`) and the
  loser's stay regular weight; live and upcoming games have no winner
  marked. Shootouts need no special case — the NHL's final score
  already credits the shootout winner with one extra goal. "Today" is the NHL's game day, so
  a visitor far from North America can see a "Today" game at, say,
  6:00 a.m. their time.
- **Built with** `textContent`/`createElement`, not `innerHTML`, so
  nothing from the upstream API is ever parsed as HTML. Logos
  hot-link straight from `assets.nhle.com` (images don't need CORS).
- **Placement**: outside `.flex-container`, so the `.flex-container
  div` descendant-selector trap (see "Mobile / responsive design")
  doesn't apply. 40px tall with 42x28px logos (36px and 33x22px under
  600px) — the NHL's logos are 3:2 SVGs with built-in padding, so a
  square box would shrink them to fit its width. PWHL team logos are
  square PNGs (28x28, 22x22 on mobile); the league logos are 48x32
  (NHL) and an 85x18 PWHL wordmark. The wordmark's own violet
  (`#33058d`) is only 1.27:1 against the strip, so it's repainted in
  the same hue at 65% lightness (`#8b53f9`, 3.86:1 — above the 3:1
  guideline for graphics): `logoColor` in `TICKER_LEAGUES` makes
  `buildTickerLeagueLogo()` render a box in that colour with the logo
  as its CSS mask (`.ticker-league-logo-masked`, `role="img"` and an
  `aria-label` for screen readers). A cross-site mask needs the image
  host to allow CORS; Cloudinary allows any origin. Every
  logo's size is fixed up front — `<img>` width/height attributes, or
  CSS for the masked PWHL wordmark — so widths never shift while logos
  load; the swap's maths depends on that. A 6px gap separates
  it from the masthead, whose drop shadow needs `z-index: 1` on
  `.wax-reviews-mast-table` — otherwise the ticker, later in the page,
  paints over it. The shadow applies on all four pages sharing that
  masthead.
- **Chips are buttons**: each game is a `<button class="nhl-chip">`
  (with a reset so it reads as ticker text) that opens the game modal
  below. Upcoming games are `disabled` until puck drop — there's
  nothing to show yet — and a refresh enables them once they start.
  PWHL games stay disabled: there's no PWHL game modal yet
  (`clickable: false` in `TICKER_LEAGUES`).
  Chips in the scroll's duplicate copy get `tabindex="-1"`, so the
  keyboard visits each game once. One click listener on `#nhlTicker`
  covers every chip, including ones added by later refreshes.

### When "Last night" drops off the ticker

"Last night" is decided entirely in the Lambda. It shows last night's results **until the first of today's games starts**, then drops them.

**The rule** (`Lambdas/getNhlScores/index.mjs`):

1. Fetch today's games from the NHL (`/v1/score/{today}`, where "today" is the calendar date in Eastern time).
2. If **every** game today is still `FUT` (scheduled) or `PRE` (warm-up), or there are no games today, also fetch the previous game day's games, keeping the finished ones (`FINAL`/`OFF`) and any still being played.
3. Once any of today's games is past warm-up (`LIVE`), `previous` comes back empty.

**What the page does with it** (`scripts/ticker.js`):

- The ticker stores the list of game IDs it's showing. When the "last night" games stop arriving, that list changes, so that league's section is replaced with only today's games and the last-night date label goes (off-screen when possible — see "Changing a league's section without a jump").
- Before puck drop, the ticker doesn't poll every minute. It sleeps until the first scheduled start time, then checks every 60s.

**In practice, on a typical evening:**

| Time (ET) | What the ticker shows |
|---|---|
| Morning to first puck drop | Last night (finals) → Today (start times) |
| Scheduled start, e.g. 7:00 | Unchanged: games sit in `FUT`/`PRE` for warm-ups, and the real puck drop is usually a few minutes after the listed time |
| First game goes `LIVE` | "Last night" drops on the next refresh, within about 1–5 minutes |
| Rest of the evening | Today only, live and final |

The 1–5 minute range comes from caching. Until a game is live, the Lambda's response may be cached for up to 5 minutes, so the first refresh after puck drop can still get an older copy.

**Edge cases:**
- **A day with no games:** `previous` is filled all day, followed by the "Next game" notice and that day's games (see "Season starts" / "Next game" above).
- **Breaks of several days:** the NHL's `prevDate` is the previous **game** day, not the calendar day — on Dec 24 and 25, 2025 it was Dec 23 — so the last results stay on the strip, dated, for the whole break, followed by "Next game Dec 27".
- **When "today" begins:** at **midnight Eastern**, decided by the Lambdas — not the NHL's own `/v1/score/now`, whose `currentDate` was observed still on Sunday at 10:21 a.m. Monday (Oct 12, 2026), which left Sunday's finals labelled "Today" all morning. Both Lambdas also cap their caching at midnight, and an open tab re-fetches 2 minutes after it.
- **A game still live at midnight:** a late West Coast start (10:00 p.m. ET) can run past midnight. It becomes "yesterday's" game mid-play but stays on the strip under yesterday's date with its live clock, and keeps the 60s polling going until it ends.
- **Postponed games:** these stay `FUT`, so a day whose only game is postponed would keep showing "Last night" all day. That's harmless, but the code doesn't treat it specially.

**The PWHL** follows the same rule, from `Lambdas/getPwhlScores/index.mjs`. The HockeyTech feed has no "current date" of its own, so "today" and "yesterday" are calendar days in `America/Toronto`. On a day with no PWHL games, the section shows yesterday's results (if any) and then "Next game {date}" — or "Season starts {date}" before the regular season's first game — with that day's games, and nothing in summer before the next schedule is published.

## NHL game modal (the ticker pages)

Clicking a started or finished game in the ticker opens a modal modelled
on nhl.com's game page: a score header, then three tabs — Summary, Box
Score, Recap. Fed by `getNhlGameDetails` (`Lambdas/getNhlGameDetails/`,
see `LAMBDA_FUNCTIONS.md`); code in `ticker.js` (`openNhlGameModal()`,
`renderNhlGameHeader()`/`…Summary()`/`…BoxScore()`/`…Recap()`); markup
is a static `#nhlGameModalOverlay` in `waxReviews.html`.

- **Header**: logos, abbreviations, each team's W-L-OTL record, scores
  (the loser's grey in a final), status ("Final (SO)", or the live
  period and clock via the ticker's `formatNhlGameStatus()`), then the
  date in the visitor's time zone and the venue.
- **Summary**: one section per period — "No Scoring" when empty — with
  each goal's time, team logo, scorer and season total, assists, a
  PPG/SHG/EN badge and the score after it; then the shootout (✓/✗ per
  attempt) and the three stars.
- **Box Score**: the line score (OT/SO columns only when played,
  totals bold) with the W/L goalies beside it, then eight team stats
  side by side.
- **Recap**: a click-to-play highlights poster, then NHL.com's
  headline and summary with "Read full recap on NHL.com ↗". Only the
  click creates the Brightcove `<iframe>` (`playNhlGameVideo()`), so
  nothing heavy loads unless asked; the NHL's player shows a pre-roll
  ad first. With no recap posted yet, it links to the NHL.com game
  page instead. The article photo only shows when there's no video,
  since the poster already carries one.
- **Reuses the checklist modal's classes** (`.checklist-modal-overlay`,
  `-content`, `-close`) for the same white, rounded look, with
  `.nhl-game-modal` narrowing it to 900px. It never sets
  `body.checklist-modal-open`, so the checklist's print rules don't
  touch it.
- **Closing**: ×, Escape or the backdrop call `closeNhlGameModal()`,
  which also empties the Recap panel so a playing video stops.
- **Stale responses are ignored**: every open and close bumps
  `nhlGameRequestId`, and a response is only drawn if it still matches
  — so a slow load for a game that's been closed, or replaced by
  another, can't overwrite what's showing.
- **Tabs**: real `role="tab"`/`tabpanel` markup. Summary is selected
  on every open; arrow keys move between tabs.
- **Live games** show a snapshot as of opening — the modal doesn't
  auto-refresh. Reopening fetches again (cached 30s while live).
- **Escaping**: everything from the API goes through `escapeHtml()`
  (`helper.js`), the same as the checklist modal.
- **Mobile**: the header stacks each logo above its abbreviation and
  shrinks the scores. The site-wide mobile `table { display: block }`
  rule is undone for `.nhl-linescore`/`.nhl-team-stats` — as blocks,
  their rows stop stretching to full width. A long playoff line score
  scrolls inside `.nhl-linescore-wrap` instead of the page.

## Site footer (public pages)

Every public page ends with the same dark-blue band (the nav links' blue,
`--color-heading-outline`): link columns, then the copyright. It uses its own
class, `.site-footer`, because the `/cms` pages share both `.page-footer`
and `fetchCopyrightYear()` and must not change.

**Markup.** Each page has `<footer class="site-footer">` holding
`<nav id="footer-links">` and `<div id="copy">`, and its load handler calls
`fetchFooterLinks()` (`helper.js`). Since 2026-11-05 the build pre-renders
the link columns between `<!-- footer:start --><!-- footer:end -->`
markers inside `#footer-links` (on every public page and generated review
page), with final `/reviews/<slug>/` links, and `fetchFooterLinks()`
returns early when the columns are already there; `footerHtml()` builds
the same markup in both places. `#copy` is untouched, so the copyright
still comes from `fetchCopyrightYear()` (on `waxReviews.html`, from
`fetchCardSetsByYear()`).

**Disclaimer (2027-01-01).** `fetchCopyrightYear()` writes two lines into
`#copy`: the copyright, then `<p class="footer-disclaimer">` ("Junk Wax
Hockey is not affiliated with the NHL, NHLPA, or any individual
NHL franchise."). Because it's the same function, every page that shows
the copyright gets the disclaimer with no per-page markup, the `/cms`
pages included. It's centred under the copyright like the rest of the
footer, in the copyright's 13px Nunito 200, 4px below it, with
`text-wrap: balance` so its two lines on a phone come out even. The rule
is `.site-footer #copy .footer-disclaimer`: `.site-footer #copy p
{ margin: 0 }` has an ID in it and would otherwise cancel the gap. Like
the year, it's written by script, so it isn't in the HTML a crawler
first receives.

**Columns are data.** `FOOTER_SECTIONS` in `helper.js` is a list of columns,
each with an optional `heading` and a list of links. A link with an `id` is
looked up in `NAV_ITEMS`, so its address lives in one place and the footer
can't drift from the nav; an optional `label` overrides the nav's wording
(the footer says "Classic '80s", the nav "Classic 80s Sets"). A link with no
`id` is a page that doesn't exist yet and renders as a dimmed, unlinked
`<span aria-disabled="true">`, which keyboard users skip. Both former
placeholders ("All Sets", i.e. Browse By Set, and "About") now have ids and
are live, so nothing is dimmed today, but the mechanism remains: a future
page is added to `NAV_ITEMS`, given an `id`, and markup and CSS don't change. A column with no heading stands
on its own. Unlike the nav, the footer lists every page, its own included,
since it works as a site map.

**Layout.** The footer bleeds to the window edges with negative side margins
that cancel the body's 8px margin (the same trick as the home banner). To
anchor short pages, `body:has(.site-footer)` becomes a column flex container
with `min-height: 100vh` and the footer takes `margin-top: auto`. The
`:has()` scoping is the point: a plain `body` rule would also change every
`/cms` page. Columns wrap on narrow screens.

**The hidden WLCMS link (Home only).** `index.html` keeps its login link
inside the footer. It is hidden by giving it the footer's own blue, not the
page background colour it used before, which would show on a dark band.
Keyboard users still get a white focus outline. The rule is written as
`.site-footer .footer-wlcms` because the global `a:link, a:visited` rule
(near the top of `styles.css`) has higher specificity than a single class
and would otherwise turn the link blue and visible.

**Type.** Nunito 600 for the links and headings; the copyright line and
the WLCMS link are Nunito 200 by choice (stated explicitly, since only 200
and 600 are loaded).

**JavaScript off.** The links are in the HTML (pre-rendered), so they
show; only the copyright year is still written by script.

## Home page content (`index.html`)

The Home page is plain static HTML: the intro card (`#blog-intro`, the
page's one `<h1>`, the wax packs photo and three short paragraphs) and the
post card (`#home-post`: an `<h2>` title and seven paragraphs, no byline)
are written into the markup.

**The wax packs photo (2026-12-31).** `waxPacks_Home.webp` sits right
after the `<h1>`, floated left of the intro text, with no caption (it used
to sit at the bottom of the post card with one). It has no
`loading="lazy"`, being above the fold. `#blog-intro .blog-img` sizes it
so it's about as tall as the three paragraphs: 25% of the card's width,
35% at 601–1023px, and full width and stacked above the text at 600px and
below. It has the review images' frame (the `.table-header-img` 2px
image-border border, 8px radius and drop shadow), and `#blog-intro` is
`display: flow-root` so the card grows to hold the float. It doesn't use
`.img-wrap-left`, whose `max-width: 50px` cap for review-body logos
would shrink it to a thumbnail. It was built in the browser before — an intro
from `renderBlogIntro('99')` and the single `blogType` 99 post fetched
through `getBlogs` — which cost an API round trip, a 750px height
placeholder and a layout shift to display text that never changes, and
meant the text wasn't in the HTML a crawler first receives. The page now
loads only `helper.js` (for the nav, footer links and copyright) and
makes no request for content.

Practical consequences: edit the Home wording directly in `index.html`;
the old type-99 post still exists in the `Blogs` table but nothing reads
it (the CMS no longer offers Home Page as a type for new posts, though
`BLOG_TYPE_LABELS` still labels the existing post); and the post card
deliberately is not `#blogsDiv`, whose `min-height: 750px` pre-sizes
late-arriving content and would only add dead space here. The old
`BlogPosting` structured-data block went with the dynamic rendering. The
blog-stream machinery in `blogs.js` is still used by `about.html`
(`tech.html`, its other user, is archived).

## Home page masthead and the About banner

**Home (since 2026-11-10).** `index.html` uses the same
`.wax-reviews-mast-table` masthead as the review pages, so the site's
header looks the same everywhere. Two differences, both deliberate:

- **Always Montreal.** Home doesn't call `applyRandomMastheadStyling()`,
  so the masthead keeps the CSS defaults of `--team-primary` and
  `--team-tertiary` (Canadiens red and navy) and gets no cheer label.
- **The tagline.** "Rippin' Packs Since '81" sits in the bottom-right
  corner, in a `<p class="masthead-tagline">`, where the cheer label
  goes on other pages. It is written with `&rsquo;` so both apostrophes
  curl the right way: a typed `'` in front of a number often gets
  "smartened" into an opening quote. It is Bebas Neue in the masthead's
  cream, slanted with `transform: skewX(-8deg)`. Bebas Neue has no
  italic, so `font-style: italic` would make each browser fake its own
  slant; the skew looks the same everywhere. Sizes: 34px on desktop,
  16px on phones.
- **Tablet widths (601 to 1100px).** Here the title reaches the
  tagline's corner. The table carries an extra class,
  `masthead-has-tagline`, so one rule can give Home's title a 20px
  `padding-bottom` (`border-box`), which lifts it, and drop the tagline
  to 24px underneath. No other masthead page has the class.

The Home `<head>` preloads Bebas Neue instead of the old banner image.

**About (since 2026-11-19).** `about.html` uses the shared masthead
too, with random team colours like the other inner pages
(`applyRandomMastheadStyling()`), and preloads Bebas Neue. It was the
last page with the old image banner (`images/masthead-v19.webp` inside a
`.home-masthead` wrapper with a CSS wax-paper texture); that markup and
its CSS were removed. Every public page now has the same masthead.

The 18 older banner variants were deleted from `images/` on 2026-11-10.
The two banner images left there, `masthead-v19.webp` (About's old
banner) and `cms-masthead.webp` (the CMS's old banner, replaced by the
text masthead), are no longer used by any page.

## Junk Wax timeline (`timeline.html`)

A vertical timeline where each season of the Junk Wax era is a card.
Tapping a card flips it to show that season's bullet points. The
content lives in plain markdown (`timeline/timeline.md`), so adding or
editing a season is a text edit, with no HTML or code change.

**Why the markdown is outside `/cms/`.** The page fetches the file at
load. `robots.txt` disallows `/cms/`, and Google obeys that for the
files a page pulls in while rendering, so a file under `/cms/` would
have rendered an empty timeline to the crawler. At `/timeline/` it is
fetchable, and therefore also publicly readable, which the page needs
anyway.

**File format.** `###` is the section title, each `####` starts a card,
and `-` bullets are its content. Every two spaces of indent nests a
bullet one level deeper, under the nearest shallower bullet above it
(`parseTimelineMarkdown()` keeps a stack of open levels, so a
mis-indented bullet attaches to the closest valid parent instead of
breaking the list). A heading that starts with a season such as
`1984-85` has it split off as a badge; the rest becomes the card title.

**How a card works.**
- Each card has two faces, a front (a real `<button>`, since a button
  can't hold the bullet list) and a back with the list. Cards alternate
  left and right of a centre line on wide screens and stack on phones.
- The card's height is set from whichever face is showing
  (`syncTimelineCardHeight()`), because the faces are absolutely
  positioned for the 3D flip and would otherwise leave the card sized
  to neither. A `ResizeObserver` re-syncs it when text rewraps on a
  resize or the web font loads. Heights only animate after the first
  layout (`.timeline-ready`), so cards don't grow from zero on load.
- A closed card's hidden face is still laid out, and a back face taller than
  its card would stretch the page below the footer. `#timelineSection` uses
  `overflow-y: clip` (not `hidden`, so it doesn't become a scroll container)
  to cut that off; its bottom padding leaves room for the card shadows.
- The front shows a "Flip" pill (`.timeline-hint`, vertically centred on
  the right), the same pill as the Wax Museum's cards (one shared rule),
  replacing the old ↻ icon. It is `aria-hidden`, since the button's own
  label already says what it does.
- Opening a card marks it viewed: its front greys out and gets a hidden
  "(viewed)" for screen readers. That state lives in page memory only,
  so a reload starts fresh.
- Clicking anywhere on the open card closes it. The back's title row is
  the real button, which is the keyboard and screen-reader way to close
  it, so no separate close button is drawn. Escape also closes.
- Focus follows the card: opening moves focus to the back's title row,
  closing returns it to the front. A tall card leaves the page scrolled
  far below where it began, so on close the page scrolls back up to the
  card if its top is off screen (`scrollTimelineCardIntoView()`).
- The hidden face is `inert` and `aria-hidden`, so only one face is ever
  reachable by keyboard or screen reader.
- With `prefers-reduced-motion`, the flip becomes an opacity swap. It
  must still flip `visibility` instantly, otherwise the closing card
  cannot take focus while its face is still fading out.

**Page-level pieces.** Like the other static public pages it holds its
title, description, canonical and share tags in the HTML (see "SEO and
social tags"), builds an Article JSON-LD block with `setJsonLd()`,
carries the scores ticker, and has a
`<noscript>` message because the cards need JavaScript to exist at all.
While the markdown loads the shared spinner shows (see "Loading
spinner"); a failed load puts a message in `#timelineStatus`.

## Linking to one specific set (`setID`)

A year's review page loads **every** live set for that year and category
(`getCardSetsByYear`) and pages through them one at a time, sorted by
star rating, so a link that only names the year can only ever land on
the top-rated set. The fix is to let the URL name the set:
`waxReviews.html?year=1990&pageName=junkWax&blogCat=reg&setID=2q6zbsrnl9q`.

**How the page picks the set.** The page still makes one request for the
year; `setID` only chooses where the existing pagination starts.
`waxReviews.html` passes `params.get("setID")` into
`fetchCardSetsByYear(year, sortOrder, blogCat, setID)`, which sorts the
sets into `allCardSets` and then does

    const startIndex = setID ? allCardSets.findIndex(set => set.setID === setID) : -1;
    currentPage = startIndex >= 0 ? startIndex + 1 : 1;

`findIndex` returns the array position of the matching set, or -1 when
there is no ID or no match; the `+ 1` converts a zero-based position to
a one-based page number. `renderCardSetPage()` then shows the set at
that page (the page size is 1), and the Back/Next controls move
`currentPage` through the same array from wherever the visitor landed. A
missing or unknown ID (a stale link, an unpublished set, the wrong year)
falls back to page 1, exactly the old behaviour. Matching by ID rather
than by page number keeps links correct when ratings, and therefore the
sort order, change.

**Why not fetch one set by ID.** `getCardSetByID` is behind the Cognito
authorizer (CMS only), so a public page would need another public Lambda
and API, and would still need the whole year's list for the Back/Next
labels.

**The address bar and canonical follow the set.** (Since 2026-10-30
this is the *fallback*: every set with an SEO Friendly URL slug gets its
own `/reviews/<slug>/` page and the address bar, canonical and sitemap use
that instead — see "Each set has its own page" below. What follows is
still what happens for a set with no slug.) For years with more
than one set, `syncSetIdInUrl()` writes the shown set's `setID` into the
URL with `history.replaceState` (so paging adds no history entries), and
`buildReviewCanonicalUrl()` builds the canonical and `og:url` from the
set's own data in a fixed order (`year`, `pageName`, `blogCat`, then
`setID` on multi-set years only). Two reasons: before this, paging never
changed the URL, so every set in a multi-set year declared the year URL
as its canonical; and the old canonical copied the whole address bar, so
any stray query parameter (`utm_source`, `fbclid`, a different parameter
order) created its own canonical. A bare year URL still works and its
canonical points at the top-rated set's `setID` URL. Single-set years
keep the bare year URL. The sitemap lists exactly these canonical URLs
(see "Sitemap").

**Who supplies the IDs.** The two places that build links to reviews
both get `setID` from their backends: `browseBySet.js` from
`getPublicCardSets` and `siteSearch.js` (a player's cards) from the build's
`player-cards.json` (or `searchPlayerName` as its fallback). Each
treats the ID as optional, so a page deploy and a Lambda deploy can
happen in either order.

### Each set has its own page (`/reviews/<slug>/`, 2026-10-30)

The full explanation, with the pipeline, the comparison with an
enterprise static-site setup and the change log, is in `REVIEW_PAGES.md`.
What matters for the front end:

- **A page per set, built for the HTML.** Every Amplify build runs
  `tools/generateReviewPages/generate.mjs`, which copies `waxReviews.html`
  once per live set into `reviews/<slug>/index.html`. It replaces two
  blocks marked with comments: `review-head` (title, description,
  canonical, `og:*`, `twitter:*`) with the set's own values, and
  `review-params` (the script defining `year`, `sortOrder`, `pageName`,
  `blogCat`, `setID`) with fixed values. That is why `setID` is now a
  global defined in that block and the `DOMContentLoaded` handler passes
  it to `fetchCardSetsByYear()` instead of calling `params.get("setID")`
  inline. Since 2026-11-19 it also fills the intro, breadcrumbs and the
  review itself (`card-intro`, `breadcrumbs`, `review-body`), which
  `wax.js` then redraws identically, with the live vote counts (the
  Back/Next links and vote buttons are pre-rendered too since 2026-12-19; see
  `REVIEW_PAGES.md`, "The review, pre-rendered").
- **Why folder URLs.** Each page is `reviews/<slug>/index.html` and is
  linked as `/reviews/<slug>/`: a server answers a folder URL with its
  `index.html`, so no `index.html` shows in the address (Amplify
  confirmed by a spike page). A `<slug>.html` layout would have needed a
  console rewrite rule per set.
- **Absolute links.** A generated page sits one folder deeper, so the
  masthead and checklist-modal links in `waxReviews.html` are root-relative.
  Since 2026-11-10 every link to Home, on every page, is `/` rather than
  `/index.html`, so the address bar shows the bare domain.
- **Old URLs keep working.** `waxReviews.html?year=...` is still served as
  is, with its generic head. When the set loads, `syncSetIdInUrl()`
  replaces the address bar with `/reviews/<slug>/` and the canonical
  points there, so bookmarks work and search engines consolidate them
  without redirect rules. `sortOrder` is not carried over. The 2004/mcd
  redirect to `lockout.html` is unchanged.
- **Canonical, address bar, sitemap.** `reviewPath(item)` gives
  `/reviews/<slug>/`; `buildReviewCanonicalUrl()` and `syncSetIdInUrl()`
  (both in `wax.js`) use it, and the sitemap lists exactly those URLs.
  Paging between sets in a multi-set year moves the address to each set's
  own page.
- **Links to reviews come from a manifest.** The nav, footer, breadcrumb
  category link, year picker and a search's player card list render with the
  query-string `href` plus `data-review-*` attributes;
  `loadReviewLinks()` (`helper.js`) fetches `/reviews/index.json`, which
  the same build wrote, and `applyReviewLinks()` swaps in the slug URLs.
  A link follows a page only if both exist in one deployment, and with
  the manifest missing the query links still work. A year's default set
  (what a year link opens) is the highest `stars`, ties by set name —
  `compareSetsForDefault()`, also used by `wax.js` to sort a year's sets,
  so year links and old bare-year URLs agree. Browse By Set links to a
  slug directly because its own fetch already returns the slug.
- **Slug rules.** `seoURLSlug` is a required CMS field (lowercase
  letters, numbers, single hyphens, unique among live sets), enforced by
  `seoSlugProblem()` in `cmsFormUI.js` and by `createCardPost`/
  `updateCardSet`. The generator refuses to write anything if a live set
  has none, an invalid one, or a duplicate.

## Browse By Set (`browseBySet.html`)

A public version of the CMS's "edit a live set" list: every live set,
grouped by season, so a visitor (or a crawler) can see everything the
site has reviewed on one page. It is linked from the nav and footer as
"All Sets" (one shared `NAV_ITEMS` label); the page's own heading and
title stay "Browse By Set". It reuses the `waxReviews.html` masthead,
nav markup, footer and scores ticker.

**Data.** The CMS list endpoint is login-only and returns every
review's full body text, so a public page can't use it. `getPublicCardSets`
(see `API_ENDPOINTS.md` and `LAMBDA_FUNCTIONS.md`) is a small public
Lambda that returns only a few small fields: `setID`, `setName`,
`blogCat`, `year` and `hasChecklist` for this page, `seoURLSlug` for its
Review links (to the set's `/reviews/<slug>/` page), plus `stars`, `now`,
`updatedAt` and the SEO and header-image fields for the review-page
generator that every build runs (this page ignores those), cached for 30
minutes. The build fetches it to pre-render the page; in the browser
`initBrowseBySet()` fetches it only on an unbuilt page (see
"Pre-rendered columns" below), once from `BROWSE_SETS_URL`, and fails soft with a short message (no
sets live, endpoint down, or no URL configured) instead of an empty
page.

**Layout.** Two columns: **Major Releases** (`blogCat` `reg`) and **McDs
and Timmies** (`mcd` and `tims` together; "Fast Food Sets" until
2026-12-06). Each column groups its sets
under a season heading derived from the stored year (1990 shows as
"1990-91"), oldest first and A to Z within a season; the columns stack
on phones with Major Releases first. The columns are plain divs
deliberately placed outside `.flex-container`, whose bare `div` rule
would force every nested div to 1000px wide.

**Each set.** The title is shown without its season, since the heading
above already carries it (`stripYearFromSetName()` from `wax.js`, a
display-only trim; the page loads `wax.js` for it). **Review** links to
the set's page using `getPageNameForYear()` and `setID` (see "Linking to
one specific set"); it is left out if a year falls outside every known
range. **Checklist** appears only when `hasChecklist` is set and the set
has a slug, and links to the set's checklist page,
`/reviews/<slug>/checklist/` (see "Checklist display"). Until 2026-11-19
it opened the checklist modal, and the page carried a copy of the modal
markup and a click handler for it; both were removed. All text goes
through `escapeHtml()`. A set whose stored year disagrees with its name will show
under the wrong season heading now that the title no longer repeats the
year, so keep them consistent in the CMS.

**Structured data.** An `ItemList` JSON-LD block, pre-rendered by the
build between the head's `browse-jsonld` markers from the pure
`browseItemListJsonLd(sets, urlFor)` (on an unbuilt page,
`setBrowseItemListJsonLd()` writes it after rendering, with the same
`jsonld-itemlist` id): one entry per set that has a review link
(name and absolute URL), in the order the page shows them, so a crawler
gets the same list in machine-readable form. It uses the same
`browseReviewUrl()` as the visible Review links, so the two can't
disagree.

**Pre-rendered columns (2026-11-05).** The two column divs hold
`browse-major` and `browse-fastfood` marker comments. Every build runs
`browseColumnHtml()` from `browseBySet.js` in a sandbox (with
`escapeHtml`, `getPageNameForYear` and `stripYearFromSetName` lifted from
`helper.js`/`wax.js`) and writes the columns between the markers in the
deployed copy, so the page's raw HTML links to every `/reviews/<slug>/`
page, the main way a crawler finds them. Since 2026-12-19
`initBrowseBySet()` sees the pre-rendered columns
(`#browseColumns .browse-set-name`) and returns without fetching; until
then it fetched `getPublicCardSets` and redrew the same markup. Card set
saves and checklist uploads both start a build, so the built copy is
current. Only an unbuilt page (a local checkout) fetches and draws, with
the loading spinner (see "Loading spinner").

## Checklists hub (`checklists.html`)

Added 2026-12-06: one page listing every set with a checklist, so the
generated `/reviews/<slug>/checklist/` pages can be reached without going
through each review. It is All Sets with a different entry, so it shares
that page's data, grouping, styling and build step.

- **Layout:** the same two columns (Major Releases; McDs and Timmies) and season headings as All Sets. Each set is one link, its name without the year (`stripYearFromSetName()`), to its checklist page (`buildChecklistHubEntry()`, reusing `.browse-set` / `.browse-set-name`). No new CSS.
- **Which sets:** those with `hasChecklist` and a slug (`browseChecklistUrl()`), the same rule as All Sets' Checklist link. A checklist with no cards still gets a link; its page exists but is `noindex`.
- **Code:** `browseBySet.js`. `checklistColumnHtml(sets)` filters to those sets and calls `browseColumnHtml(sets, buildChecklistHubEntry)`; the per-set builder is a parameter. `initBrowseBySet("checklists")` takes the hub's column builder, link function and empty message from `BROWSE_MODES`, and the `ItemList` JSON-LD lists the checklist URLs.
- **Build:** `checklists.html` uses the same `browse-jsonld` / `browse-major` / `browse-fastfood` markers, filled by `checklistColumnHtml()`, plus `nav` / `footer` markers (`data-nav-page="checklists"`). It is in the sitemap's static pages. See `REVIEW_PAGES.md`.

## The Wax Museum (`waxMuseum.html`)

A gallery of the wax packs behind the card sets, live since 2026-11-03.
Each pack is a flip card: the front shows the pack image with its set
name and details (manufacturer, packaging, cards per pack, price) and a
"Flip" pill; the back shows the back-of-pack image and notes. Packs with
a linked review get a link to its `/reviews/<slug>/` page.

**Width.** `.wax-museum` is capped at `max-inline-size: 1030px`, the
same outer width as the review pages' content box, so the museum and
the McFarlane page (which reuses it) line up with the rest of the site
instead of running wider.

**Data.** `initWaxMuseum()` gets every pack once through `fetchWaxPacks()`:
since 2026-12-19 the build's `reviews/wax-packs.json`, written from the
`WaxPacks` table (`DATA_MODEL.md`) on every build, and a wax pack save
starts one (the table's stream feeds `cardsRebuildTrigger`); only without
that file does it call `getWaxPacks` (public, cached 30 minutes; see
`API_ENDPOINTS.md`). See `REVIEW_PAGES.md`, "Data files instead of Lambda
calls". Images are on S3 under `img/wax-packs/`. The
shared loading spinner shows while it loads (see "Loading spinner"), and
a status line explains a failure or a `noscript` visitor.

**Loading speed (2026-11-11).** On a phone the page's largest element
(its LCP) is the first pack's front image, which the browser could only
start downloading after the pack list had arrived and been sorted. Two
preloads in the head bring it forward: a fetch preload of the pack list
(the exact `WAX_PACKS_DATA_URL` file that `fetchWaxPacks()` requests, so
the browser reuses the response; the API until 2026-12-19), and a high-priority image preload of the
first pack's front image, which the build writes between `wax-lcp`
markers. The build finds that image by running the page's own
`sortWaxPacks()` from `waxMuseum.js` on the live pack list (`waxLcpPreload()`
in the generator). It is optional: if the list can't be fetched the build
logs a warning and leaves the marker empty rather than failing, and a
fetch preload whose URL no longer matches `WAX_PACKS_DATA_URL` (a wasted
preload) is also only a warning.

**Order.** `sortWaxPacks()`: oldest year first, then one set at a time
(A to Z by the name without its season or "Series N"), then series order
(none, 1, 2, ...), then "Low" before "High" packs (`waxPackRelease()`:
Low packs were released before High ones), then A to Z by name.
Grouping by set (`waxPackSet()`) ignores "Low", "High" and "Jumbo"
(Jumbo since 2026-11-05), so "Topps Low", "Topps High" and "Parkhurst
Series 2 Jumbo" sit with the rest of their set. The API's own order is by key, which isn't the name's order.

**Rendering.** Cards render six at a time as the visitor scrolls, and
images load lazily. The batching lives in `renderLazyGrid(container,
items, buildItem)` in `helper.js` (`LAZY_GRID_BATCH`), shared with
the McFarlane page: it builds the `.wax-museum-grid` and watches an empty
`.wax-museum-sentinel` below it with an `IntersectionObserver`. Without
IntersectionObserver it renders everything at once. Flipping is a click or Enter;
`setWaxPackCardFlipped()` keeps focus and the hidden face's
accessibility state in step.

**Editing.** Packs are added and edited in the CMS (New Wax Pack, Edit
Wax Pack; see `CMS_GUIDE.md`). The museum page itself isn't linked from
the CMS menu.

## McFarlane (`mcfarlanesGarage.html`)

A gallery of McFarlane Sportspicks hockey figures. It was built
2026-11-09 to 11-10 as a dark-deployed preview behind the CMS login
(`cms/mcfarlanesShelf.html`, "McFarlane's Shelf") and went public at the
site root on 2026-11-14 as McFarlane's Garage. On 2027-01-01 "Garage" was
dropped from every visible name: the nav and footer link ("McFarlane"),
the `<h1>` ("McFarlane"), the page title and social titles ("McFarlane
Sportspicks hockey figures | Junk Wax Hockey", not "McFarlane -
McFarlane…") and the CMS figure pages' wording ("the McFarlane page").
The file name (`mcfarlanesGarage.html`), its script, the `pageName`,
the element ids, `.mcfarlanes-garage` and the `garage` nav id keep it,
so the URL and every link to it are unchanged; renaming the URL would
need a redirect. The nav's McFarlane link and the footer's Explore
column reach it; like the museum, it isn't linked from the CMS menu.
The head is a public page's (description, canonical, Open
Graph and Twitter tags, analytics, a preload of the figure list), and
the build pre-renders its nav and footer, minifies its script and lists
it in the sitemap like the other static pages.

**Data.** `initMcfarlanesGarage()` fetches every figure from
`getSportspicks` (`API_ENDPOINTS.md`), from the `Sportspicks` table
(`DATA_MODEL.md`), as a plain request so it matches the page's preload.
It therefore uses the 30-minute cache: a figure saved in the CMS can
take that long to appear (the preview used `cache: "no-store"`). Images
are 900x1200 transparent WebPs under S3 `img/sportspicks/`.
`sortFigures()` orders by release year, then series (numeric-aware, so
"Series 2" comes before "Series 10"), then A to Z by last name (the
name's last word, `figureLastName()`), then full name and variant.

**Cards.** `buildFigureCard()` reuses the Wax Museum's card classes with
one face and no flip, rendered through `renderLazyGrid()`. The series is
the navy band across the top (`.wax-museum-band`, a plain `<p>`, since
the player's name is the card's heading). The caption is the player's
name, then Series and Released on one row, then Notes, which the CMS
counts against a soft limit of 110 characters (two lines). A rule
scoped to `.mcfarlanes-garage` drops the museum's caption `min-height`,
because a figure has fewer fields than a pack.

**Full-size photo.** The photo is a button (the museum's flip-button
style) with a "+" pill in its corner. A click, anywhere on the photo,
opens it in a native `<dialog>` (`openFigureModal()`), built on first
use and reusing the checklist modal's box and × button. It shows the
same file the card loaded, so nothing new downloads, at up to its
900x1200 and never stretched: `width: auto` with `max-height:
calc(100dvh - 48px)`, and `width: fit-content` on the dialog, since a
modal dialog is pinned to all four screen edges and `width: auto` would
stretch it across the window. The × floats over the photo's corner so
the photo gets the height. `closedby="any"` closes it on an outside
click, with `enableDialogLightDismiss()` (`helper.js`) covering Safari.

**The "Chase!" sticker.** A figure with a `variant` gets a yellow comic
starburst on the top corner of the card instead of a Variant row.
Hovering over it, focusing it or tapping it shows the variant's name in a
navy label below it (`.mcfarlanes-variant-tip`). The variant is also
added to the image's alt text. Three details:

- **The star is an inline SVG polygon** (`STARBURST_SVG` in the script),
  filled with `--color-starburst` and stroked navy in CSS. The first
  version cut the star with `clip-path` and drew its outline with four
  offset `drop-shadow()`s. Offset shadows only reach straight up, down,
  left and right, so the angled tips got a thin, broken outline. An SVG
  stroke is even on every point.
- **The sticker is a focusable `<span>` with two children**: the
  rotated star, and the label beside it. That way the star's
  `rotate(-12deg)` and drop shadow don't apply to the label. A native
  `title` tooltip was tried first and dropped. It appears only after
  about a second of holding the mouse still, and never on touch screens,
  so it looked as if hovering did nothing.
- **Why "-tip" and not "-name".** `tools/styleCheck` treats any class
  ending in `-title`, `-heading` or `-name` as a heading and flags its
  colour and size, so the label's class is `mcfarlanes-variant-tip`.

## What's It Worth? (`cms/whatsItWorth.html`, dark-deployed)

A price guide to the junk-wax cards and sets that still sell for real
money, added 2026-12-13. It's the first page built under the
**dark-deploy rule** (see `CLAUDE.md`): it lives under `/cms` behind the
login (`auth.js` first in its head, the `noindex, nofollow` robots tag),
keeps a public page's own skeleton (masthead, nav, footer, Set-O-Matic
picker), is linked only from the CMS rail's Previews section, and stays
out of the public nav, the footer and the sitemap until the owner
launches it.

- **Content** comes from the `MoneyWax` table (`DATA_MODEL.md`), edited
  in the CMS Money Wax pages (`CMS_GUIDE.md`). Each entry is a card or a
  whole set, factory set or box, with an image, an "Ungraded" and a
  "PSA Graded 9+" price range, notes and an "Updated On" date; empty
  rows are left out (a factory set has no PSA grade).
- **One page per season.** The hub opens on the oldest season; each
  season has its own page at `cms/whats-it-worth/<season>/` (at launch,
  `/whats-it-worth/<season>/`), reached through a Set-O-Matic picker with
  one pill per season that has entries. Within a season each set is an
  h2 linking to its review, followed by its optional intro and its
  entries (`.worth-items`; see `STYLE_GUIDE.md`'s "Price list").
- **Fully pre-rendered by the build**: no script draws the list. The
  markup comes from the `// worth-block` slice of `helper.js`
  (`worthPageHtml()`, `worthSetHtml()`, `worthItemHtml()`,
  `worthPickerHtml()`), which the generator runs and the CMS previews
  reuse, so the preview matches the page. Any Money Wax save starts a
  build through the table's stream. The full mechanism and the launch
  steps are in `REVIEW_PAGES.md`'s "What's It Worth? pages".
- **Images** are 900x1200 WebPs from `img/money-wax/`; the first two on a
  page load eagerly, the rest lazily, and an entry with no image shows a
  "No image yet" box.
- **Prices** show as "$5–$10", or one price when both ends match, and
  amounts under a dollar in cents ("50¢") (`formatWorthRange()`). There
  is deliberately no price structured data: schema.org `offers` means
  "for sale now at this price", which this isn't.

## Favicons and home-screen icons

Since 2026-11-10 the icon is a black hockey puck with "JW" in Bebas
Neue, styled like the masthead: cream letters, a red outline and a cream
edge. The puck is drawn with only a slight tilt, which leaves more room
for the letters. "JWH" turned to mush at 16px, so it's "JW" at every
size. The files keep their old names, so no page's `<link>` tags changed:

| File | What |
|---|---|
| `/favicon.ico` | 16, 32 and 48px PNGs in one ICO, transparent |
| `/images/icons/icon-192.png` | 192px, transparent |
| `/images/icons/apple-touch-icon.png` | 180px on a solid Montreal navy square (`#001E62`): iOS fills transparency with black, which would hide a black puck |
| `/images/icons/master-large-512.png` | 512px master, transparent (the old `master-tab-512.png` was removed) |

They were rendered from an SVG in a headless browser, which is why the
letters come out right. The generator script isn't in the repo; to
change the icon, redraw it and replace the four files. Browsers cache
favicons hard, so a new one can take a while to show. The `/cms` pages
link the same three files, so they get the new icon too.

## About page (`about.html`)

The Home page's layout (same nav, footer and scripts; the shared
masthead with random team colours since 2026-11-19, when the old image
banner went) showing the blog post(s) of `blogType` 98. Unlike the Home page, which
is static, it still fetches its content: `fetchBlogs('98')`, plus
`fetchNav("about")`, because the About post is meant to be edited
through the CMS. Its H1 ("How This Site Comes Together") is written
straight into the HTML inside `#blog-intro`, along with its own
title, description, canonical and social tags, so a crawler that
doesn't run JavaScript still finds a heading and a preview card. Its
head also holds a static `AboutPage` JSON-LD block whose `mainEntity` is
the reviews' author as a `Person`: each review's structured data links
its author here (see "SEO and social tags"), and the name matches the
post's byline.
It has no hidden WLCMS link (that stays on Home). There is expected to
be exactly one type-98 post; it renders with the usual byline and the
page paginates if a second ever appears.

`renderBlogIntro()` (`blogs.js`) no longer has a branch for type 98 and
`about.html` doesn't call it: the heading used to be injected by that
branch, which left the raw HTML with no H1. The block inside it that
sets a title, description and `tech.html` canonical (written for the
tech blog) now skips only type 99; About never reaches it, since About
doesn't call the function, so it can't declare the tech blog as its
canonical.

Reached from the footer only (`NAV_ITEMS.about` exists but is in no
`NAV_MAP` list). In the CMS, `BLOG_TYPE_LABELS` in `cmsBlog.js` labels
type 98 "About", so the post is listed under its own heading on
`pickBlog.html` and edited like any other post; `createBlogPost.html`
deliberately has no About option since there is only ever one About post.

## Search (`siteSearch.html` and the nav's slide-out)

One search for players and set reviews, in two places that share every
function in `scripts/siteSearch.js`: a right-side **slide-out** that the
nav's Search link opens on every page, and the **search page**,
`siteSearch.html`, which is the link's real address, the footer's link
and what an old Player Search URL lands on. Launched 2026-12-28 (it was
dark-deployed under `/cms` while it was built); it replaced Player
Search, below.

**Where the results come from**

- **Set reviews:** two sources merged into one "Set Reviews" list.
  - **Name matches first:** live sets whose name holds every word of the query (from the link manifest, `loadReviewLinks()`; `siteSearchWords()` lowercases, drops apostrophes and spaces out punctuation, so "mcdonalds" finds "McDonald's"), at most 5, A to Z.
  - **Then the review text:** the [Pagefind](https://pagefind.app) index (`/pagefind/`), top 20. A name match that Pagefind also found takes its excerpt; nothing is listed twice.
  - **The index:** an Amplify build step after the generator (`amplify.yml`): `pagefind --site . --glob "reviews/*/index.html" --root-selector "#cardSetDiv"`, so only the review itself is indexed, not the nav or footer. The step is fatal: a failed index fails the build and the previous deployment stays live. Pagefind is pinned in `package.json` (1.6.0, which runs on the build image's Node 16); `/pagefind/` is gitignored and `robots.txt` disallows it.
  - **Left out of the index:** elements marked `data-pagefind-ignore`: the byline (author, date, reading time) and the Rating row (its star emoji matched "rating" on every review; both in `buildCardSetMarkup()`), and the review's tail, the Back/Next row and the vote buttons (`reviewTailHtml()`, `voteWidgetHtml()`), so excerpts quote the review and not "Next Up".
  - **Checklist link (2026-12-31):** a result whose set has a checklist page gets a "Checklist" link under its excerpt (`.site-search-checklist`, to `<review url>checklist/`, with a visually hidden " for <set name>" so each link's accessible name is unique). The set comes from the manifest entry's `checklist: true` flag, which the generator sets only for a checklist page with cards. Only set names are searched: checklist players never reach the index. A click saves the query to recent searches, like a review click.
  - **Loading:** `loadSiteSearchIndex()` imports Pagefind's module once, on first focus or open; if it can't load (a local checkout has no index) the status says "Search isn't available right now."
- **Players:** from `reviews/player-names.json` (`loadSiteSearchPlayers()`, fetched once per page), at most 5. A name matches when it holds every word of the query; ranked by every word whole ("bure" → Pavel Bure), then every word a prefix (Marc Bureau), then card count. Combo names ("Pavel Bure / Kevin Stevens") never get a row of their own: the build credits each combo card to each player on it, so the count on Pavel Bure's row includes his combos.
- **Typing:** searches 300ms after the last keystroke (`SITE_SEARCH_DEBOUNCE_MS`); Enter searches at once. A stale reply never overwrites a newer one (`box.run`). The status line reads "49 set reviews match "upper deck". Showing the top 20."

**A player's cards**

- **Clicking a player row** shows that player's full card list in place (`openSiteSearchPlayer()`, `showSiteSearchPlayer()`): a "← Back to results" button, an h2 with the name, "67 cards in 27 sets.", then one `.player-search-group` per set, its h3 linking to the review, or "(set not reviewed)".
- **Which cards:** each card whose name, or one of its " / " parts, equals the player's name exactly (`isSiteSearchPlayerCard()`), the build's own counting rule, so the list matches the row's number. Combo cards show whole.
- **Data:** `reviews/player-cards.json`, fetched on the first player opened; without it, `searchPlayerName?q=` filtered by the same rule.
- **The set link:** each set is `{ setName, year, blogCat, setID }`, not a URL. `pageName` comes from `getPageNameForYear(blogCat, year)` (`helper.js`, the year picker's `categoryRanges`), and `applyReviewLinks()` then points the link at the set's `/reviews/<slug>/` page through its `data-review-*` attributes. The file fills those fields only for a live review, so a draft set shows as not reviewed (see `DATA_MODEL.md`'s "setName ↔ Cards.setName 1:1 assumption").
- **Rookie cards:** a `\bRC\b` whole-word match in `notes` renders bold red (`.player-search-card-notes-rc`, `--color-red`).
- **Back** restores the results and moves focus to the player's link. On the page a player has its own address (`?player=`, via `pushState`), so the browser's Back and Forward work and a shared link opens straight to the list; a deep link's Back button runs the `?q=` search instead (`leaveSiteSearchPlayer()`, `restoreSiteSearchResults()`).
- **Gotcha:** replacing the results detaches the clicked link, so the slide-out's "tap outside the sheet" check uses `event.composedPath()` (fixed at dispatch), not `sheet.contains(event.target)`, which closed the slide-out on every player click.

**Recent searches** (2026-12-28)

- **Kept:** the last 5 in `localStorage` (`siteSearchRecent`: `[{ q, at }]`, newest first), each for 7 days; a repeat, in any case, moves to the front. Unavailable storage just means no list.
- **Saved on use only:** Enter, a click on a review or player in that search's results, or a chip click; typing alone saves nothing.
- **Shown while the box is empty:** on opening the slide-out, on the page with no `?q=`/`?player=`, and after clearing the box: an h2 "Recent searches" with a link-style Clear (`aria-label="Clear recent searches"`) on the right, then the searches as white pill buttons (`.site-search-recent-chip`, a style-guide component). A chip runs its search; Clear empties the list and moves focus to the box.

**The slide-out** (`buildSiteSearchDrawer()`, following modern-web-guidance's navigation-drawer pattern)

- **Structure:** a modal `<dialog class="site-search-drawer">` built on the first click, holding a horizontal scroll-snap strip: a full-width spacer, then the sheet (`--drawer-width: min(480px, 100vw - 48px)`). Scrolled to the start it's closed, to the end open, so a swipe right closes it natively.
- **Closing:** the ×, Escape (`cancel` is prevented, then the sheet slides out), a tap on the dimmed area, or a swipe; an IntersectionObserver closes the dialog once the sheet is off-screen (`shown` ignores the first report while it slides in). Focus returns to the nav link, or the hamburger on a phone.
- **Opening without a jump:** `dialog.autofocus` so `showModal()` doesn't focus the off-screen input (Safari would scroll the strip open), then `focus({ preventScroll: true })`, two animation frames, and an explicit smooth or instant scroll (reduced motion), since Safari ignores CSS `scroll-behavior` on the first open.
- **Backdrop:** `--drawer-backdrop` (0 to 1) dims the page through a scroll-driven animation where supported, else a scroll listener.
- **Look:** the sheet starts `--drawer-top` (32px) down, so a strip of the dimmed masthead shows above it; the pages' light blue (`--color-page-bg`); a 12px top-left corner, the review box's radius.

**The box and the page**

- **One box, both places:** `.site-search-box`: magnifier, input and an underline that turns link blue on focus; a visually hidden label and the placeholder "Search for players or sets". At 380px and below the text drops to 18px so the placeholder fits (it still clips at 320px). The slide-out hides the browser's own clear ×.
- **The page:** h1 and title "Search"; no Search button (Enter submits). Without JavaScript the form still submits `?q=`; with it, `initSiteSearch()` searches in place and keeps `?q=` in the address (`replaceState`). Its canonical is the bare page. No scores ticker.
- **Escaping:** set names, players, card text and the query go through `escapeHtml()`; Pagefind escapes its own excerpts and adds only `<mark>`, so those go in as HTML. Excerpts are grey italic with ellipses (the closing one only when the excerpt stops mid-sentence, `siteSearchExcerptClass()`), hidden from screen readers with `content: "…" / ""`.

### Player Search (retired 2026-12-28)

`playerSearch.html` and `scripts/playerSearch.js` moved to `Old HTML
Pages/` (not published). An Amplify console redirect (Hosting →
Rewrites and redirects) sends `/playerSearch.html` to `/siteSearch.html`
with a 301 and keeps the query string (`?q=bure` arrives as
`/siteSearch.html?q=bure`; checked 2026-12-28). The notes below
describe how it worked, for reference; the type-ahead and its
`playerNameIndexCache3` localStorage entry are gone with it.

Find every set on the site a given player appears in, across all
uploaded checklists, with a link to each set's review. Added
2026-08-24, backed by `Lambdas/searchPlayerName/` (see
`LAMBDA_FUNCTIONS.md`) and `scripts/playerSearch.js`.

- **Data from the build** (2026-12-19): the page reads two files the
  build writes, `reviews/player-names.json` (the type-ahead index) and
  `reviews/player-cards.json` (every card of every checklist, reviewed
  or not), instead of scanning the `Checklists` table through
  `searchPlayerName`. A search now takes milliseconds instead of about
  4.5 seconds. Each falls back to the Lambda when its file is missing
  (a local checkout). A checklist for a set with no review appears only
  after the next build. Format and build step: `REVIEW_PAGES.md`, "Data
  files instead of Lambda calls".
- **The form**: a single text input (`#playerSearchInput`, min 2
  characters). A search only ever runs on submit (Search click, or
  Enter with no suggestion highlighted). `loadPlayerCards()` fetches
  `player-cards.json` once per page load (a shared promise, prefetched
  at `priority: "low"` from the page's load handler), and
  `searchPlayerCards()` matches the query case-insensitively against
  each card's player name, grouped by set in the file's order (the
  Lambda's). Without the file, the search goes to `searchPlayerName?q=`,
  whose `Scan` per request (see `LAMBDA_FUNCTIONS.md`) is why it was
  never fired per keystroke. See "Type-ahead" below for what *does*
  happen live, as you type.
- **Type-ahead** (added 2026-09-14): a dropdown
  (`#playerSearchSuggestions`) suggests matching player names as you
  type 2+ characters, without ever calling the expensive `q` mode per
  keystroke. `loadPlayerNameIndex()` fetches the full distinct-player-
  name list and each name's card count exactly once
  (`reviews/player-names.json`, the same shape as
  `searchPlayerName?namesOnly=1`, which is its fallback; see
  `LAMBDA_FUNCTIONS.md`) - kicked
  off on `window load` (not lazily on first keystroke, so it's usually
  already resolved by the time a visitor finishes typing) and cached
  both in-memory (a shared promise, so a prefetch and a keystroke racing
  each other never double-fetch) and in `localStorage`
  (`playerNameIndexCache3`, 30min TTL, so even a later page load skips
  the network call; the key went from 2 to 3 when the source became the
  build's file).
  `playerNameIndexFrom()` turns the response into the names plus a
  name-to-count map, counting every name as 0 if the response has no
  counts. Every keystroke after that filters the cached list
  client-side and sorts the matches by match quality first
  (`rankPlayerNameMatch()`: an exact/whole-word match, e.g. "gretzky" →
  "Wayne **Gretzky**", beats a match buried in a longer name), then
  single players before combo cards ("Brett Hull / Wayne Gretzky"), then
  card count, most first (Cole Caufield before Jay Caufield), then the
  shorter name, keeping the top 8. ArrowUp/ArrowDown highlight a suggestion, Enter selects
  the highlighted one (or falls through to a normal submit if none is
  highlighted), Escape/an outside click closes the dropdown, and
  clicking a suggestion fills the input. Picking a suggestion
  (`selectSuggestion()`) fills the input, closes the dropdown and puts
  focus back in the input; it doesn't search. Since 2026-11-25 the
  search runs only on the Search button or a second Enter, so the
  visitor can still edit the name first.
- **In-progress feedback**: `runPlayerSearch()` clears the old results
  and shows the shared loading spinner (see "Loading spinner") for the
  duration of the fetch, hidden again in a `finally` so it clears on
  success, an empty result, or an error alike. With the build's file the
  spinner barely shows; it matters for the Lambda fallback, which takes
  about 4 seconds.
- **Summary line**: "Found 41 *Gretzky* cards:" above the results, counting
  cards across every set (not sets), with "card" for one. The search term
  is in an `<em>` (escaped), per the style guide's `<em>`-not-`<i>` rule. The
  screen reader announcement says the same in plain text.
- **Results**: grouped by `setName`, each group showing every matching
  card (number, player name, notes, and which insert set it's from, if
  any) under that set, ordered main-set cards first then each insert
  set, sorted within each group by `sortIndex` — the same ordering rule
  `wax.js`'s checklist modal uses (see "Checklist display" above), not
  raw fetch order. A group's heading (an `h2`, styled by the shared h3
  rule; see "Section headings" near the top) is a link to that set's review
  on `waxReviews.html` when the API returned a `year`/`blogCat` for it
  (i.e. a matching `Cards` item exists); otherwise it's plain text - see
  `DATA_MODEL.md`'s "setName ↔ Cards.setName 1:1 assumption" note for
  when/why that can happen.
- **Building the link**: each result is `{ setName, year, blogCat,
  setID }` (from the file's `sets` list, or the Lambda), not a
  ready-made URL; the file fills the last three only for a set with a
  live review, so a draft set shows as unlinked - `pageName` (the third param
  `waxReviews.html` needs) is derived client-side via
  `getPageNameForYear(blogCat, year)` in `scripts/helper.js`, reusing
  the same `categoryRanges` data `renderSetPicker()` uses for the
  year-picker widget, rather than duplicating that mapping a third time
  (until 2026-10-30 it was also duplicated, with a keep-in-sync comment,
  in the old `tools/generateSitemap/generate.mjs`; the replacement
  generator now reads `categoryRanges` out of `helper.js` instead). The
  link is then upgraded: it carries `data-review-setid` (plus the
  category and year as a fallback), and `applyReviewLinks()` points it at
  that set's `/reviews/<slug>/` page once the build manifest loads, so a
  click opens the exact set and the address bar doesn't change.
- **Nav**: added as `search` in `NAV_ITEMS`, labeled "Player Search" -
  shown site-wide (every `NAV_MAP` entry except `playerSearch`'s own,
  which self-excludes like every page does), always last (see
  "Navigation system" above). It used to appear only on the
  `waxReviews.html`-backed pages, right before `tech`; made site-wide
  2026-10-13 once the site became hockey-only.
- **Escaping**: all rendered text (player names, notes, set names) goes
  through the shared `escapeHtml()` in `helper.js` (see the `scripts/`
  table above).
- **Links open the exact set**: each result's link appends `&setID=`
  when the search response carries one, so a hit on, say, 1991-92 Pro
  Set Platinum opens that set rather than the year's top-rated one.
  The build's file and the `searchPlayerName` fallback both carry the
  `setID`; a result without it still links to the year page. See "Linking to one specific
  set".
- **Masthead**: uses the same `waxReviews.html`/`lockout.html` masthead
  treatment (Bebas Neue) rather than About's image banner - see
  "Typography / fonts" above.
- **Rookie cards called out**: a card whose `notes` contain `RC` as a
  whole word (`\bRC\b` - so it won't match `RC` as a substring inside
  some other token) renders bold and in the site's one established red
  (`--color-red`, same as `.delete-btn`/`label sup`) via a
  `.player-search-card-notes-rc` class, rather than blending in with
  every other trailing marker.

## Orphaned / legacy files

These exist in the repo but aren't published:

- `Old HTML Pages/` — `pw.html`, `quad2.html`, `signup.html`, `thanks.html`, `cards.html` and `cardChecker.html` (moved here 2026-08-15), `tech.html` (the old blog stream) and `example.html` (a generic Google reCAPTCHA demo) (moved here 2026-11-05 with `git mv`), and `playerSearch.html` with `scripts/playerSearch.js` (retired 2026-12-28, replaced by Search; the old URL 301s to `/siteSearch.html`). Since 2026-11-05 the Amplify build runs `rm -rf "Old HTML Pages"` after the generator and minifier, so nothing in this folder is deployed; before that, everything in it was publicly reachable, because the build publishes the whole repo (`artifacts.files: '**/*'`). The dead nav entries for `tech.html` (`NAV_ITEMS.tech`/`mache`, `NAV_MAP.tech`/`ev`) were removed at the same time.

Note that the build still publishes every other repo folder: `Documentation/`, `Lambdas/` source, `tools/` and `CLAUDE.md` all return 200 on the live site. That was flagged on 2026-11-05 and left as is by choice; the same build step could exclude them.

(`styles/styles copy.css` and `Lambda Functions/newAllBlogs.html`, both previously listed here, no longer exist in the repo.)
