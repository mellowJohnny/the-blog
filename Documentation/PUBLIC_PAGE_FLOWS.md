# Public Page Flows

Every other doc in this space is organized **by concern** — Frontend by
script file, API Endpoints by endpoint, CMS Guide by CMS feature. This
page instead takes each public page in turn and explains it as a
narrative: what each page is actually trying to accomplish when it
loads, why its calls happen in the order/grouping they do, and — for
anything that reaches the backend — the full chain from the JS function
that triggers it, through the API endpoint (named exactly as it appears
on the API Endpoints page, so the two pages cross-reference without
duplicating the request/response contract), down to the Lambda that
serves it and the DynamoDB table/index it actually reads or writes.
`lockout.html` isn't covered here — it's a static essay page (the
2004-05 NHL lockout, themed to match `waxReviews.html`) with no
meaningful JS of its own, beyond the scores ticker it shares with the
other hockey pages (see the Card Set Reviews flow below), the
breadcrumb that `renderBreadcrumbs()` fills, and the same year picker
block as the review pages (`yearPickerHtml()`, pre-rendered by the build
with the 2000s seasons and 2004-05 as the current pill, so
`renderSetPicker()` finds it and returns). Its title, description, H1
and share tags are written in the HTML, and its `year`/`pageName`/`blogCat`
globals are fixed to the 2004 McDonald's values rather than read from
the URL, since every link to it is the bare `/lockout.html`.

## Home Page - `index.html`

The site's front door is plain static HTML. Its content (the intro card
and the single "junk wax curious?" post) is written into the page, so a
visitor, or a crawler that doesn't run JavaScript, gets the text in the
first response; JavaScript only assembles the chrome around it (the nav,
the footer links and the copyright). It used to be built in the browser:
`renderBlogIntro('99')` wrote the intro and `fetchBlogs('99')` fetched
the one `blogType` 99 post from the `Blogs` table, sorted and paginated
it, and wrote a `BlogPosting` JSON-LD block. Since there is only ever
one Home post, that was an API round trip, a placeholder that reserved
750px of height, and a layout shift, all to show text that never
changes.

**What loads**: `scripts/helper.js` (`defer`) and one inline `window
load` handler. `blogs.js` is not loaded. Analytics uses the same loader
as every public page (Tag Manager's `gtm.js` injected on `window` `load`; see
`STYLE_GUIDE.md`'s "Analytics"). The masthead is the shared Bebas Neue
one, in fixed Montreal colours with the "Rippin' Packs Since '81"
tagline; the `load` handler does not call `applyRandomMastheadStyling()`
(see `FRONTEND.md`'s "Home page masthead and the About banner"). The
Home page has no scores ticker, by design.

**What is in the HTML**: the intro card (`#blog-intro`: the page's one
`<h1>`, the wax packs photo floated left of three short paragraphs) and
the post card (`#home-post`: an
`<h2>` title, seven paragraphs, no byline). The post card deliberately
is not `#blogsDiv`, whose `min-height: 750px` pre-sizes content that
arrives late and would only leave dead space under static text. To
change the Home wording, edit `index.html` directly. The type-99 post
still exists in the `Blogs` table but nothing reads it any more, so
editing it in the CMS changes nothing on the site (the CMS no longer
offers Home Page as a type for new posts).

**In the HTML itself**: `<title>`, the meta description, the canonical
(`https://www.junkwaxhockey.com/`, matching `sitemap.xml`'s root entry)
and the Open Graph/Twitter Card tags, with `waxPacks_Home.webp` (the pile of wax packs) as the
social-share image. They are static, not set by a script, because
Facebook, Discord, Reddit and X read only the raw HTML and don't run
JavaScript; the page used to call `setPageMeta()` for the same values,
which gave search engines the tags but shared links no preview card.
See `FRONTEND.md`'s "SEO and social tags".

**On `window load`** (independent of each other):
- `fetchCopyrightYear()` (`helper.js`) — a small, unrelated piece of
  chrome: writes `© <current year> Christian Couillard` into `#copy`,
  with the "not affiliated with the NHL, NHLPA…" disclaimer centred under
  it (every page that calls it gets both).
- `fetchFooterLinks()` (`helper.js`) — fills the footer's link columns
  from `FOOTER_SECTIONS`, reusing the same `NAV_ITEMS` addresses as the
  nav. Every public page makes this one call, so only this page spells it
  out; see `FRONTEND.md`'s "Site footer".
- `fetchNav("index")` (`helper.js`) — the top nav. `NAV_MAP["index"]`
  is `sets, checklists, timeline, museum, garage, browse, find` (the
  Reviews dropdown, then Checklists, Timeline, Wax Museum, McFarlane,
  All Sets and Search, which sits at the bar's right edge on desktop; no
  "Home" link, since this is Home). Since 2026-11-05 the
  build has already written this nav, with final `/reviews/<slug>/`
  links, between marker comments in `#global-nav` (the page names its
  key in `data-nav-page="index"`), so `fetchNav()` finds it and returns
  without drawing anything; `fetchFooterLinks()` does the same for the
  pre-rendered footer. On a copy of the page that hasn't been through a
  build (a local checkout), they build the same markup with
  `navHtml()`/`footerHtml()` and `applyReviewLinks()` upgrades the
  review-category links once `/reviews/index.json` loads, as described
  under "Links to reviews" in the Card Set Reviews section below. The
  nav structure is a hardcoded map in `helper.js`, not backend-driven,
  since the site's page/category set changes rarely. See `FRONTEND.md`'s
  "Navigation system".

**User interactions**:
- Hamburger icon (mobile) → `toggleMenu()` (`helper.js`) — toggles an
  `.open` class on `#global-nav` to slide the nav in/out on narrow
  screens. A separate, page-independent `document` click listener in
  `helper.js` closes it again on any click outside
  `#global-nav-placeholder`.
- Nav **Search** (every page but the search page itself) → a delegated
  click handler in `helper.js` loads `/scripts/siteSearch.js` once
  (`loadSiteSearchScript()`) and calls `openSiteSearchDrawer(link)`: the
  search slide-out. A modified click (new tab) follows the link to
  `siteSearch.html` instead. See "Search" below.
- "WLCMS" footer link → a plain `<a href>` straight to the Cognito
  Hosted UI login URL (`rel="nofollow"`) — no JS involved, this is how
  `/cms` access begins for a logged-out visitor. It is hidden (the
  footer's own colour) and only visible as an outline on keyboard focus.

## Tech Blogs - `tech.html` (archived)

**Archived 2026-11-05**: `tech.html` was moved to `Old HTML Pages/`, which
the build doesn't publish, and its nav entries were removed. The flow
below is kept as a record of how it worked; `about.html` still uses the
same `blogs.js` blog-stream machinery.

This page was where the site's **blog stream** machinery runs: one
`blogs.js` pattern, parameterized by whichever `blogType` the URL
specifies (`1`=Tech, `3`=Mach-E, `4`=SYNC Updates, `5`=Raspberry Pi),
rather than a separate page/script per category. `about.html` uses the
same machinery for `blogType` 98; the Home page no longer does.

Since the 2026-10-12 move to `junkwaxhockey.com` nothing links here:
the nav, home page and sitemap no longer list it, so it's reachable
only by direct URL (the posts stay in `Blogs` and in the CMS).

**What loads**: `scripts/blogs.js`, `scripts/helper.js` (`defer`), plus
inline scripts reading `blogType`/`pageName` from the query string and
registering a `DOMContentLoaded` and a `window load` handler. This is
the one page where the weather widget still
runs: `blogs.js` has a block of **top-level code** that executes the
instant it parses (not gated by any event, and unrelated to the blog
content) and only does anything when the page has a `#weather`
element. It asks the browser for the visitor's location via
`navigator.geolocation.getCurrentPosition()`, and once it has
coordinates, calls `getWeather(lat, long)`, which hits OpenWeatherMap
directly from the browser (`https://api.openweathermap.org/data/2.5/weather`,
API key hardcoded client-side) to fill in the widget next to the
masthead. This is a third-party call unrelated to this site's own
backend — it isn't on the API Endpoints page and has nothing to do with
the Lambda/DynamoDB stack the rest of this doc traces.

**On `DOMContentLoaded`**: `renderBlogIntro(blogType)` writes a static,
hardcoded intro into `#blog-intro`: `"1"`, `"3"` and `"5"` each have
their own tailored copy (Tech/Mach-E/Raspberry Pi), and `"98"` (About)
just a heading. Each is rendered as an `<h1>`, the page's one true
page-level heading — the individual post `displayBlog()` renders below
it (see the `fetchBlogs()` bullet below) is deliberately an `<h2>`, so
the page never has two competing `<h1>`s. `blogType "4"` (SYNC Updates)
has no matching branch, so it falls through to the generic fallback
copy (the old Home page welcome text, kept in `blogs.js` for this
case) — worth knowing if that intro ever looks wrong specifically on
the SYNC Updates stream.

This is also where `tech.html` gets its title/meta description/OG tags.
For any `blogType` other than `"98"` (About, which sets its own) or
`"99"` (no longer used), `renderBlogIntro()` looks up a small
`metaByType` map keyed by `blogType` (falling back to a generic "tech
blog" title/description for `"4"`, which has no dedicated entry) and
calls `setPageMeta({...})` (`helper.js`) with that title/description,
the shared hero image as `image`, and a canonical built from
`window.location.search` — e.g.
`https://www.junkwaxhockey.com/tech.html?blogType=1&pageName=tech` —
so each of the 4 `blogType` variants gets its own accurate
title/description/canonical instead of sharing one generic pair. Without
the 98 exclusion, the About page would have been given a `tech.html`
canonical.

**On `window load`**:
- `fetchBlogs(blogType)` is the call that actually populates the page
  with content: it pulls every blog post of that `blogType` from the
  `Blogs` table in DynamoDB, via **Get all blogs of a given type**
  (`?blogType=<n>`), fronted by the `getBlogs` Lambda
  (`Lambdas/getBlogs/`) — it reads via a `QueryCommand` on `blogType`
  (the table's partition key), filtered to `published = true`, and
  returns a plain JSON array. Once the result is back, `fetchBlogs()`
  sorts it via `getSortOrder("time", "first")` (newest first; Raspberry
  Pi is oldest first), stores it in the module-level `allBlogs`, resets
  `currentBlogPage = 1`, then calls `renderBlogPage()`, which slices
  out just page 1 (`blogPageSize` is `1` — the site shows one post at a
  time, not a feed) and calls `displayBlog(postBody, author, time,
  title, img, imgCap)` to actually write it into `#blogsDiv`.
  `displayBlog()` skips rendering an `<img>` tag entirely when `img ===
  "none"`, and otherwise renders one with an `onerror` handler that
  hides both the image and its caption if the URL 404s — so a broken or
  placeholder image fails silently instead of showing a broken-image
  icon. It also builds a `BlogPosting` JSON-LD block from this same
  data (`headline`, `author`, `datePublished`, `image` when present, and
  an `articleBody` excerpt built by stripping HTML tags from `postBody`
  via `stripHtmlTags()`, `helper.js`) and writes it via
  `setJsonLd("jsonld-blogpost", ...)` — a fixed id, since only one post
  is ever shown at a time, so the next pagination click replaces this
  block rather than piling up a new one. `renderBlogPage()` finishes by
  calling `renderBlogPaginationControls()`, which builds the "←
  previous post title" / "next post title →" links into
  `#paginationControls`, so a visitor can step through older/newer
  posts without a full reload.
- `fetchCopyrightYear()` and `fetchFooterLinks()` (`helper.js`) — the
  copyright and the footer link columns, as on every public page.
- `fetchNav(pageName)` — called with **only** `pageName`, no `blogType`
  argument, even though `fetchNav(pageName, blogType)` accepts a second
  parameter and its own header comment describes building a
  `${pageName}_${blogType}` lookup key when one is supplied. Since
  `blogType` is never passed here, the key resolves to just `pageName`
  alone — which happens to match `NAV_MAP`'s actual `"tech"` and `"ev"`
  entries directly (there's no `tech_1`-style key in `NAV_MAP` today),
  so the nav still builds correctly, just not via the more specific
  lookup path the function was apparently designed to support.

**User interactions**:
- Pagination links → `nextBlogPage()` / `prevBlogPage()` (`blogs.js`) —
  advance `currentBlogPage`, re-run `renderBlogPage()`, then
  `scrollIntoView()` back to `#blog-intro`. No new API call — these
  just re-slice the `allBlogs` array already fetched on load, since the
  whole type's worth of posts was pulled in one shot up front.
- Hamburger icon → `toggleMenu()` (`helper.js`), as on every page.

**Notable**: the page markup includes an empty `<div id="blogTop">`
above `#blogsDiv` that no script in `blogs.js` ever reads from or
writes to — likely a leftover anchor from an earlier version of the
pagination scroll behavior (which now targets `#blog-intro` instead, in
`nextBlogPage()`/`prevBlogPage()` here; `waxReviews.html`'s pagination no
longer scrolls at all, its links are real page navigations).

## Card Set Reviews - `waxReviews.html`

This is the card-set-review equivalent of the blog pages above, but
its job on load is a bit bigger: it has to build both the top nav *and*
a second, page-specific navigation element (the "set-o-matic" year
picker), then load the actual review content for whichever
year/category the URL specifies. Those three things — nav, year picker,
review content — are independent of each other. Nav and year picker
fire off `window load`, same pattern as the blog pages; the review
content starts earlier, on `DOMContentLoaded`, so its request doesn't
wait for fonts, analytics and the ticker (see "Notable" below).

**Two ways in (since 2026-10-30).** A review is reached either at its own
generated page, `/reviews/<slug>/`, or at the old query-string URL
(`waxReviews.html?year=...&pageName=...&blogCat=...[&setID=...]`). Both run
the very same file and scripts: a generated page is `waxReviews.html`
copied once per set by the Amplify build, with that set's title,
description, canonical and social tags in its `<head>` and `year`,
`pageName`, `blogCat` and `setID` fixed in the globals script instead of
read from the URL. On the old URL the globals come from the query string
and the head is the generic one; once the set loads the address bar is
replaced with the set's `/reviews/<slug>/` page. Everything below applies
to both unless it says otherwise. The generator and why it is built this
way: `REVIEW_PAGES.md`.

**What loads**: `scripts/wax.js`, `scripts/ticker.js`, `scripts/helper.js`,
`scripts/waxMuseum.js` (only for the Wax Pack modal's card builder; all
`defer`), plus several inline `<script>` blocks in `<head>`, in this order:

1. A lockout-year redirect check (see "Notable" below) — runs
   immediately, before any other script, since it may bail out of
   rendering this page entirely.
2. `DOMContentLoaded` → `renderCardIntro(pageName)`,
   `renderSetPicker(year, resolveBlogCat(blogCat, pageName), pageName)`, then
   `fetchCardSetsByYear(year, sortOrder, resolveBlogCat(blogCat, pageName), setID)`.
   `resolveBlogCat()` (`helper.js`) fills in a missing `blogCat` from
   `pageName`, for old indexed links like `?year=1987&pageName=junkWax`.
3. `window load` → `fetchNav(pageName)`, `fetchFooterLinks()`,
   `applyRandomMastheadStyling()` (in that order), and Tag Manager's
   `gtm.js` is injected (Analytics runs inside it). The scores ticker isn't in
   this list: `ticker.js` starts itself on `DOMContentLoaded`.

On a generated page the nav, footer and year picker are already in the
HTML (the build pre-renders them with final `/reviews/<slug>/` links;
`REVIEW_PAGES.md`, "Links"), so `fetchNav()`, `fetchFooterLinks()` and
`renderSetPicker()` each see their block and return without drawing.
Since 2026-11-19 so are the category intro (`renderCardIntro()` then
skips it too), the breadcrumbs, the review itself and both JSON-LD
blocks: the build runs the same functions with each set's full record
(`REVIEW_PAGES.md`, "The review, pre-rendered"), so a crawler that
doesn't run JavaScript reads the whole review, and (since 2026-12-19)
the Back/Next links and vote buttons, with counts as of the build.
`fetchCardSetsByYear()` first marks this browser's own vote on those
buttons (`applyVotedState()`, from `localStorage`), then still runs and
redraws the identical review with the live vote counts; it shows no
spinner there, and a failed or empty reply
leaves the pre-rendered review in place. On an old query-string URL all
of those blocks are empty in the HTML and the calls build them as
described below.

The `<head>` of a generated page also carries two preloads, for the set's
header image and for the set-data request, so both downloads start with
the HTML instead of waiting for `wax.js`; see `REVIEW_PAGES.md`
("Loading speed"). An older inline script that preloaded a
`<year>_hero.webp` file was removed, since nothing on the page used it.

The raw HTML of `waxReviews.html` itself holds generic Open Graph and
Twitter tags (and no canonical), so a link to an old-style URL shared to
Facebook, Discord, Reddit or X, none of which run JavaScript, still gets
a branded card; `fetchPageTitle()` below overwrites them per set for
Google. A generated page already has the set's own tags in its HTML, so
a shared `/reviews/<slug>/` link gets a per-set card. See `FRONTEND.md`'s
"SEO and social tags".

**On `DOMContentLoaded`**: `renderCardIntro(pageName)` (`wax.js`) —
static intro copy keyed by `pageName` (`classicWax`/`junkWax`/`timmies`/
`mcd`), written into `#card-intro`. Same purely-cosmetic role as
`renderBlogIntro()` on the blog pages — sets the tone for the section
before any real content has loaded. `fetchCardSetsByYear()` (described
below) is started here too and not on `window load`: one indexed copy of
a review page held the fetch's error text instead of the review, so the
request now begins as early as possible, and `fetchJsonWithRetry()`
retries it once. `renderSetPicker()` runs here as well rather than on
`window load`: it needs only the URL values, and drawn late it appeared
above the review and pushed everything down (a layout shift).

**On `window load`**: these calls together finish assembling
everything else the visitor can see or navigate to on this page.
- `fetchNav(pageName)` (`helper.js`) — builds the top nav bar.
  `waxReviews.html`'s `pageName` values (`junkWax`, `classicWax`,
  `timmies`, `mcd`) each map to a `NAV_MAP` entry: Home, the Reviews
  dropdown, Checklists, Timeline, Wax Museum, McFarlane, All Sets and
  Search. The page's own
  category is left out of the dropdown through `NAV_SELF`.
- `renderSetPicker(year, blogCat, pageName)` (`helper.js`, run on
  `DOMContentLoaded` — see above) — builds the
  "set-o-matic" year picker: the row letting a visitor jump directly to
  another year's review within the same category, without going back
  through the nav. The whole block (heading, row and set shelf) is one
  function, `yearPickerHtml()`, written into `#set-o-matic`; on a
  generated page it is already there and this returns. It looks up `categoryRanges[blogCat][pageName]` for
  a hardcoded `{start, end}` year range, then builds one `<div>` per
  year into `#set-picker` — the current year renders as a filled pill
  (plain text with `aria-current="page"`), every other year as a link,
  first emitted as
  `waxReviews.html?year=<y>&pageName=<...>&blogCat=<...>` with
  `data-review-cat`/`data-review-year` attributes and then upgraded by
  `applyReviewLinks()` to that year's default set's `/reviews/<slug>/`
  page (see "Links to reviews" below). Rendering is purely
  client-side, no API call — like the main nav, the set of valid years
  per category is a hardcoded map, not something that needs a backend
  round-trip to determine. The McDonald's pages, with nearly one set a
  season, get one cell per decade instead (`decades: true` in
  `categoryRanges`), the current one marked `aria-current="true"`; the
  decade's seasons are listed in the set shelf.
- The **set shelf** (`#set-shelf`, under the picker) lists the year's
  sets (or the McDonald's decade's seasons) so a visitor can jump
  straight to one instead of paging through Back/Next. The build
  pre-renders the current year's; `renderCardSetPage()` (`wax.js`) fills
  it again once the year's sets have loaded, from the same data (no
  extra API call). On a mouse or trackpad it stays hidden until a year
  cell is hovered or focused, then drops down over the review for that
  year: the current year from the page's own data, another year from the
  `/reviews/index.json` manifest that `helper.js` already loads for
  links, so a preview never calls the API. On touch screens the current
  year's shelf stays open in the page. On the McDonald's pages the
  decade's seasons stay open on desktop too, and hovering a season with
  two sets drops its sets down over the review; on touch, tapping such a
  season opens its sets row. See `FRONTEND.md`, "The set shelf".
- `fetchCardSetsByYear(year, sortOrder, blogCat, setID)` (`wax.js`,
  started on `DOMContentLoaded`, listed here with the other page pieces)
  is the call that actually loads the review itself. Its request goes
  through `fetchJsonWithRetry()`: one retry after 1.5 seconds, with a
  non-OK reply such as a throttled 429 counted as a failure, so a
  single dropped request doesn't leave an error message (or, for a
  429, a misleading "coming soon" message) in the page a crawler
  indexes; two failures show the "Ah, Houston" text. The site's loading
  spinner (`showSpinner()`, `helper.js`; see `FRONTEND.md`'s "Loading
  spinner") covers the wait, retry pause included, and hides once the
  request settles. It's the main function
  that pulls in every card set matching this year and category from
  the `Cards` table in DynamoDB, via **Get card sets by year**
  (`?year=<y>&blogCat=<c>`), which is fronted by the `getCardSetsByYear`
  Lambda (`Lambdas/getCardSetsByYear/`) — that Lambda queries the
  `blogCat-year-index` GSI, filtered to `blogStatus = "OK"`, so a
  staged/unpublished set is never returned here even if it otherwise
  matches. Once the result is back, `fetchCardSetsByYear()` sorts it via
  `compareSetsForDefault()` (`helper.js`: highest `stars` first, ties by
  set name; or `getSortOrder("stars", "last")` for `sortOrder=last`),
  stores it in `allCardSets`, sets
  `currentPage` (to 1, or to the matching set's page when the URL
  carries a `setID`, so a link can name one specific set — see
  `FRONTEND.md`'s "Linking to one specific set"), and calls
  `renderCardSetPage()`, which slices out
  one set (`pageSize` is `1` — most years have exactly one set anyway;
  see "Notable" below) and calls the big `displayCardSet(...)` render
  function (23 positional params — `postBody`, `year`, `mfg`, `size`,
  `subsets`, `stars`, `formats`, `headerImg`/`headerImgName`,
  `footerImg`/`footerImgName`, `setName`, `author`, `date`, `upvotes`,
  `downvotes`, `hasChecklist`, `printRun`, `keyRookies`, `retailPrice`, the Checklist link's
  `checklistHref`, and `waxPack`/`waxPack2`) plus `fetchPageTitle(item)` for each —
  despite the name, this now does all of this page's per-set SEO work
  in one place, not just the title. On an old query-string URL it sets
  `document.title` to the set's CMS SEO title (`seoPageTitle`), or the
  automatic `reviewPageTitle()` (`helper.js`; "<set> Hockey Card Review
  & Checklist") when that field is blank, so the browser tab and
  bookmark name the specific set. A generated page already has the
  build's title and tags (which say "Key Rookies" when the checklist
  has RC cards, something the browser can't see), so there it leaves
  the head alone (`REVIEW_PRERENDERED`). It also removes the hidden
  crawler-only `<h1 id="pageHeader">` if it is there (the set name in
  the set details is the page's one visible H1; a pre-rendered page has
  no hidden one), and on an old URL calls `setPageMeta({...})`
  (`helper.js`, with `type: "article"`) with that title, the
  set's CMS description (`seoMetaDesc`) or, when empty, the review text
  with HTML stripped by `stripHtmlTags()` and cut at a word boundary
  near 155 characters by `truncateAtWord()` (both `helper.js`), the
  set's own `headerImg`/`headerImgName` as the
  social-share image, and a canonical built from the set's own data by
  `buildReviewCanonicalUrl()` (the set's `/reviews/<slug>/` page, so stray
  query parameters can't create duplicate canonicals; the query form with
  `year`, `pageName`, `blogCat` and `setID` only for a set with no slug) — and writes a `Product`+`Review` JSON-LD block, built by
  `cardSetJsonLd()` (`name`/`image`/`brand` on the `Product`, plus a
  "Key Rookies" `additionalProperty` when the set has `keyRookies`;
  `author` with a `url` to the About page, `publisher`,
  `datePublished`/`dateModified`, `reviewRating` — out of 5, from
  `stars` — and the description as `reviewBody` on the nested `Review`) via
  `setJsonLd("jsonld-cardset", ...)`, a fixed id for the same
  one-set-at-a-time reason the Tech pages' `jsonld-blogpost` block uses.
  It also calls `renderBreadcrumbs()` (`helper.js`), which fills the
  `#breadcrumbs` nav above the page (Home, the set's navigation
  category, the set) and writes a matching `BreadcrumbList` block
  (`jsonld-breadcrumbs`), replaced the same way on each pagination click.
  `fetchCardSetsByYear()` itself also calls `fetchCopyrightYear()`
  unconditionally, right after kicking off the `fetch()` — so the
  copyright year is set independent of whether the card-set fetch
  ultimately succeeds or fails.
  `renderCardSetPage()` finishes with `renderPaginationControls()`,
  which fills `#paginationControls` with `paginationHtml()` (the same
  pure function the build pre-renders it with) and only renders anything when there's more than one set for that
  year (most years have exactly one; only 1989-90 onward have
  multiple, once card companies started releasing several sets per
  season). The previous and next links are real `<a href>` links to the
  neighbouring set's page (`reviewHref()` in `wax.js`: the
  `/reviews/<slug>/` path, or the query form for a set with no slug), so
  a click is an ordinary navigation: Back works and crawlers follow the
  link (Lighthouse flagged the old click-handler version as "Links are not
  crawlable"). At either end the missing direction is a plain disabled
  `<span>`. Just before it renders a set, `renderCardSetPage()` calls
  `syncSetIdInUrl()`, which replaces the address bar with that set's
  `/reviews/<slug>/` page (`history.replaceState`, so paging adds no
  history entries): on an old query-string URL this is the rewrite to the
  clean address, on a generated page it is the same address, and paging
  to another set in a multi-set year moves it to that set's page.
- **Links to reviews** (`helper.js`, on every public page, not just this
  one). The nav, footer, breadcrumb category link, the year picker above
  and a search's player card list all link to reviews by year or `setID`, not by
  slug, so they render with the query-string `href` plus `data-review-*`
  attributes. `helper.js` starts `loadReviewLinks()` (a same-origin fetch
  of `/reviews/index.json`, the manifest the Amplify build writes beside
  the pages) the moment it runs, and `applyReviewLinks()` — called after
  the nav, footer, picker, breadcrumb and search results render — swaps in
  the `/reviews/<slug>/` URL. The manifest only lists pages that exist in
  the same deployment, so a link never points at a page that hasn't been
  built; with it missing (local dev) the query links stay and still work.
  A year's link opens that year's default set: highest `stars`, ties by
  set name (`compareSetsForDefault()`, the same rule this page sorts
  with). See `REVIEW_PAGES.md`.
- `applyRandomMastheadStyling()` (`helper.js`) — paints the masthead
  in a random NHL team's colours with its cheer label. Purely
  cosmetic, no API call — see `FRONTEND.md`'s "Typography / fonts".
- `initNhlTicker()` (`ticker.js`, which starts itself on
  `DOMContentLoaded` — no page calls it) adds live hockey context above
  the reviews: it fills the scores strip under the masthead via **Get NHL
  scores**, fronted by the `getNhlScores` Lambda
  (`Lambdas/getNhlScores/`). That Lambda reads no DynamoDB table — it
  calls the NHL's own undocumented API (`api-web.nhle.com`) server-side,
  because that API sends no CORS headers and the browser can't call it
  directly, and slims the result to a stable shape of our own (see
  `NHL_API.md`). In parallel — the request itself never waits on the NHL's —
  it calls
  **Get PWHL scores**, fronted by the `getPwhlScores` Lambda
  (`Lambdas/getPwhlScores/`), which proxies the PWHL's HockeyTech feed
  (see `PWHL_API.md`) and returns the same shape — plus a "Season
  starts" / "Next game" notice on days with no PWHL games. The strip is
  grouped by day, then league: NHL last night, PWHL last night, NHL
  today, PWHL today, each block with its own logo and label. The NHL
  goes first: the PWHL's first render waits for it (up to 2.5s), so the
  strip opens on the NHL; a league that arrives later has its blocks
  slotted in without a visible jump. Independent of the review: it runs in
  parallel with `fetchCardSetsByYear()`, and a league that errors or
  has nothing to show is simply left out. The empty rail is on the page
  from first paint (with a faint shimmer) so nothing pops in, and it
  hides only when both leagues have nothing. On a first visit in a tab
  the strip slides in from the right; arriving from another page in the
  same tab, it instead renders the last scores it cached and carries on
  from the scroll position the previous page had, so a click doesn't
  look like a restart. While a game is live each league re-polls every
  60s and updates scores in place — see `FRONTEND.md`'s "NHL scores
  ticker". The same ticker runs on Browse By Set, the
  Checklists hub, Lockout, The Junk Wax Years and the Timeline, not on
  the Home page.

**User interactions**:
- Hovering over (or tabbing to) the NHL scores ticker pauses its
  scroll so a score can be read — pure CSS, no JS or API call.
- Clicking a game in the ticker (only started or finished games are
  enabled) → `openNhlGameModal(gameId)` (`ticker.js`) gives the visitor
  the full story of that game without leaving the page. It calls **Get
  NHL game details** (`?gameId=`), fronted by the `getNhlGameDetails`
  Lambda (`Lambdas/getNhlGameDetails/`), which reads no DynamoDB
  table: it combines the NHL's Game Center endpoints, the standings
  (team records) and NHL.com's content API (recap and video) into one
  response — see `NHL_API.md`. The site's loading spinner sits inline in
  the Summary panel while it waits. The result fills the score header and
  the Summary / Box Score / Recap tabs. Clicking the Recap tab's video
  poster → `playNhlGameVideo()` swaps in the NHL's own Brightcove
  player; no API call of ours. ×, Escape or the backdrop →
  `closeNhlGameModal()`, which also stops any playing video. See
  `FRONTEND.md`'s "NHL game modal".
- Vote buttons (👍/👎, inside `displayCardSet()`'s output) exist so a
  visitor can register an opinion on a set without any account/login —
  `castVote(this)` (`wax.js`) reads `setName`/`year`/`voteType` off the
  button's `data-*` attributes (not interpolated into the `onclick`
  string, since `setName` can contain an apostrophe). It updates the
  displayed count and disables both buttons **optimistically** —
  immediately, before the network call resolves, so the page feels
  responsive — records the vote in `localStorage` (`votedSets`) so the
  same browser can't vote twice, then calls **Cast a vote on a card
  set**, fronted by the `castVoteHandler` Lambda
  (`Lambdas/castVoteHandler/`), which does an atomic DynamoDB
  `UpdateItem` with `ADD` against the matching `Cards` item, guarded by
  a `ConditionExpression` so a bad `setName`/`year` pair 404s instead of
  silently creating a garbage item. On success, the optimistic count is
  reconciled with the server's authoritative value; on failure, the
  count is rolled back, the buttons re-enabled, and the `localStorage`
  entry removed, so a failed vote doesn't permanently lock the visitor
  out of retrying.
- "Checklist" link (only rendered when `hasChecklist` is true) exists
  because not every set has had its full card-by-card checklist
  uploaded yet. Its `href` is the set's checklist page
  (`/reviews/<slug>/checklist/`, see "Checklist page" below), for
  crawlers and new tabs; a click runs `openChecklistModal(this)` instead
  and returns false — `openChecklistModal(this)` (`wax.js`) reads `setName`
  off `data-set-name`, shows `#checklistModalOverlay` with the site's
  loading spinner inline in its body, resets both filter checkboxes,
  then loads the cards through `fetchChecklistItems()`: from the set's
  `cards.json`, written by the build beside its checklist page
  (`checklistCardsUrl()` derives it from the link's `href`), or, when
  that file is missing or the link isn't a checklist page (an old
  query-string review), from **Get checklist by set name**,
  fronted by the `getChecklistBySetName` Lambda
  (`Lambdas/getChecklistBySetName/`), which does a `Query` (not a full
  `Scan`) against the `Checklists` table's partition key for an exact
  `setName` match. On success, the raw items are stored in the
  module-level `currentChecklistItems` and `applyChecklistFilters()`
  is called to actually render them (see below) rather than rendering
  the raw response directly.
- "Inserts only" and "Rookies only" checkboxes (inside the modal) →
  `applyChecklistFilters()` (`wax.js`, `onchange`) — filters the
  already-fetched `currentChecklistItems` client-side (insert-set cards;
  `\bRC\b` whole-word match on `notes`; both on = rookies within insert
  sets; "Inserts only" is hidden for sets with no insert cards, and
  "Rookies only" is hidden unless the *main* set has at least one `RC`
  card, since the filter would otherwise only empty the list) and
  re-renders via `renderChecklistGroups()` — **no new
  fetch**, since the whole checklist was already pulled in one shot when
  the modal opened; this is purely an in-memory re-render for
  responsiveness. `renderChecklistGroups()` itself groups main-set
  cards first, then each Extended Set (titled `"Extended Set - <name>"`;
  a mail-away or box set that belongs with the main set, never hit by
  "Inserts only"), then each insert set (sorted within every group by
  `sortIndex`), labels each insert-set group `"<name> - Insert Set"` or
  `"<name> - Memorabilia"` (the latter when any card in that group has
  `"MEM"` in its notes), and always renders every Insert Set group
  before every Memorabilia group regardless of fetch order, so the
  layout is predictable regardless of how the data happened to come
  back. See `FRONTEND.md`'s "Checklist display" section for the full
  reasoning behind this grouping/labeling.
- Print button (inside the modal) → a plain `onclick="window.print()"`
  — no JS function, relies entirely on the `@media print` CSS rules
  scoped to `body.checklist-modal-open`, since a checklist is meant to
  be a physically-printable reference for someone sorting a real card
  collection.
- "⬇ Download PDF" button (inside the modal, alongside Print — additive,
  not a replacement; Print is untouched) exists for the same
  physical-reference use case, but as a file someone can keep or share
  rather than only print immediately → `exportChecklistPdf()`
  (`wax.js`). It filters `currentChecklistItems` through the same
  `filterChecklistItems()` as the on-screen checkboxes before building
  the file, so a download taken with a filter on only contains the
  filtered cards. The PDF is
  built entirely client-side via jsPDF (cdnjs, pinned to `4.2.1`) plus
  3 small embedded font files (`/scripts/fonts/bebasNeue-normal.js`,
  `/scripts/fonts/sourceSans3-normal.js`,
  `/scripts/fonts/sourceSans3-bold.js`, root-relative so they load from
  a `/reviews/<slug>/` page) — no backend call at all for the
  PDF itself, since the data's already in memory from the earlier
  checklist fetch. All four scripts are injected lazily on first click
  via a small `loadJsPdf()` loader and cached, not loaded as static
  `<script>` tags on page load, so a visitor who never opens a
  checklist never pays for jsPDF's ~1MB weight. The grouping/sorting
  logic (`buildChecklistGroups()`) is shared with the on-screen renderer
  so the two stay in sync from one source of truth rather than
  duplicating the rules. See `FRONTEND.md`'s "Checklist display"
  section for the full PDF layout details (masthead, 2-column
  balancing, headers/footers, etc.).
- Close (`×`) → `closeChecklistModal()`; clicking the dark backdrop
  outside the modal content also triggers it, via a `document`-level
  click listener in `wax.js` that checks `event.target === overlay`.
- "Wax Pack" link (only when the set links to a pack in The Wax Museum;
  "Wax Packs" for two) exists so a reader can see the set's actual
  packs, front and back, without leaving the review. Its `href` is
  `/waxMuseum.html` for crawlers and new tabs; a click runs
  `openWaxPackModal(this)` (`wax.js`) instead, which reads the
  `"<year>-<packKey>"` keys off `data-wax-pack`/`data-wax-pack2`, opens
  `#waxPackModal` with the spinner and gets every pack through
  `fetchWaxPacks()` (`waxMuseum.js`), once per page load: the build's
  `reviews/wax-packs.json`, or, if that file is missing, **Get wax
  packs**, fronted by the `getWaxPacks` Lambda (`Lambdas/getWaxPacks/`),
  a `Scan` of the `WaxPacks` table. It picks each pack out by year and
  `packKey` and draws it with
  The Wax Museum's own `buildWaxPackCard()` (`waxMuseum.js`), so it
  flips the same way; two packs get arrows, dots and a swipe between
  them. ×, Escape or a click outside closes it. See `FRONTEND.md`, "Wax
  Pack modal".
- Set-o-matic year-picker links and set shelf links → plain `<a href>`
  navigations to another review's `/reviews/<slug>/` page (or the old
  `waxReviews.html?...` URL before the manifest arrives) — no JS beyond
  the link itself, since changing years or sets is really just a normal
  page navigation. A shelf link ends in `#year-picker`, so the new page
  opens scrolled to the picker.
- Pagination links (only shown when a year has more than one set) →
  plain `<a href>` links to the neighbouring set's `/reviews/<slug>/`
  page (built by `reviewHref()` in `wax.js`), so each click is a normal
  page navigation, unlike the blog pages' in-place pagination.
- Hamburger icon → `toggleMenu()`, same as the blog pages.

**Notable**: the inline lockout-year redirect exists as a deliberate
easter egg, not a bug workaround — it checks the URL for exactly
`?year=2004&pageName=mcd&blogCat=mcd` (the 2004-05 McDonald's set,
which would otherwise represent the cancelled 2004-05 NHL lockout
season) and, if matched, immediately redirects to `lockout.html?...`
with the same params before any of the rest of the page's scripts run
— see `FRONTEND.md`.

## Checklist page - `/reviews/<slug>/checklist/`

Each set with a checklist has its own page, generated by every build
(`REVIEW_PAGES.md`, "Checklist pages"). It exists so search engines can
index a checklist, which the modal can't offer since it loads only on a
click, and so a collector who lands from a "<set> checklist" search gets
the whole list with the same tools as the modal. The review page's
Checklist link points here for crawlers, and Browse By Set links here
directly.

**Already in the HTML**: the title ("<set> Hockey Card Checklist"),
description, canonical, social tags, breadcrumbs (Home, category, the
review, Checklist) and their `BreadcrumbList` JSON-LD, the nav and
footer, and the full list, grouped as in the modal. The build loaded
the cards from **Get checklist by set name** (the `getChecklistBySetName`
Lambda, a `Query` on the `Checklists` table) and ran the modal's own
`renderChecklistGroups()` on them, so a crawler reads every player name.
Which filter checkboxes show was decided at build time the same way the
modal decides (`checklistFilterAvailability()`).

**What loads**: `scripts/wax.js` and `scripts/helper.js` (both `defer`)
and two inline handlers.

- **On `DOMContentLoaded`** → `initChecklistPage()` (`wax.js`). The
  filters and Download PDF work from the card data in memory, which the
  HTML doesn't carry, so they start disabled. This loads the page's own
  `cards.json` (named in the H1's `data-cards`, and already preloaded
  by the head at low priority) through the same `fetchChecklistItems()`
  the modal uses, falling back to **Get checklist by set name** if the
  file is missing; it stores the cards in
  `currentChecklistItems`, calls `applyChecklistFilters()` (which
  redraws the identical list and sets the title, "<set> Checklist"), and
  enables the controls. If the fetch fails, the static list stays and
  the controls stay off.
- **On `window load`** → `fetchNav()`, `fetchFooterLinks()`,
  `fetchCopyrightYear()` and `applyRandomMastheadStyling()`, as on the
  other pages (the nav and footer are already in the HTML, so the first
  two return without drawing).

**What the visitor can trigger**: the filters (`applyChecklistFilters()`,
the title gains " - Rookies (N)" and so on), Print (`window.print()`,
with print rules that print only the list, with its masthead and
footer) and Download PDF (`exportChecklistPdf()`), all exactly as in the
modal on the review page above. There is no ticker on this page.

## Search - `siteSearch.html` and the nav's slide-out

The site's one search, for players and set reviews. It runs in two
places with the same code (`scripts/siteSearch.js`): the **slide-out**
the nav's Search link opens on any page, and the **search page**, which
is that link's address, the footer's link and where an old Player
Search URL lands (Amplify 301s `/playerSearch.html` here, keeping
`?q=`). Full mechanics: `FRONTEND.md`'s "Search".

**Opening the slide-out** (any page): the first click on the nav's
Search link makes `helper.js` load `/scripts/siteSearch.js`
(`loadSiteSearchScript()`), then `openSiteSearchDrawer(link)` builds the
`<dialog>` once (`buildSiteSearchDrawer()`), shows it, focuses the box
without scrolling, and slides the sheet in. With the box empty it shows
the recent searches. It starts loading the Pagefind index
(`loadSiteSearchIndex()`) and the player name file
(`loadSiteSearchPlayers()`, `reviews/player-names.json`) at once, each
once per page.

**The search page — what loads**: `scripts/helper.js` and
`scripts/siteSearch.js` (both `defer`) plus one inline `window load`
script: `fetchCopyrightYear()`, `fetchNav("siteSearch")` (every link but
Search itself), `fetchFooterLinks()`, `applyRandomMastheadStyling()` and
`initSiteSearch()`. No scores ticker. `initSiteSearch()` reads the
address: `?player=` opens that player's cards, `?q=` runs that search,
and with neither it shows the recent searches. The title, description
and share tags are static in the HTML; the canonical is always the bare
`https://www.junkwaxhockey.com/siteSearch.html`, so a `?q=` or
`?player=` URL never becomes its own indexed page.

**User interactions** (the same in both places):
- **Typing** → `runSiteSearch(box)` 300ms after the last keystroke, or
  at once on Enter. It waits for the three sources together
  (`searchSiteReviews()`): set names from the link manifest
  (`loadReviewLinks()`), players from the name file, and Pagefind's
  review text. It renders Players (up to 5, combo names left out) then
  Set Reviews (name matches first, then Pagefind's, no duplicates, up to
  20) and the status line ("10 set reviews match "bure"."). On the page
  it keeps `?q=` in the address (`replaceState`). An older search that
  finishes late is dropped.
- **Enter, or clicking a review, checklist or player** →
  `saveSiteSearchRecent()` stores the query (localStorage, last 5, 7
  days). A review or checklist click then navigates as a normal link.
  A review whose set has a checklist page (the manifest's
  `checklist: true`) shows a "Checklist" link under its excerpt, to
  `/reviews/<slug>/checklist/`.
- **Clicking a player** → `showSiteSearchPlayer()`: "← Back to
  results", the player's name and every card of theirs grouped by set,
  from `reviews/player-cards.json` (fetched on the first player opened;
  `searchPlayerName?q=` if it's missing). Each set heading links to its
  review (`applyReviewLinks()` sets the `/reviews/<slug>/` address). On
  the page the click also pushes `?player=` onto the history.
- **Back to results** → the saved results return and focus goes back to
  the player's link; on the page it's the browser's own Back
  (`popstate`), or, from a deep link, a fresh `?q=` search.
- **A recent-search chip** → fills the box and searches; **Clear**
  empties the list.
- **Closing the slide-out**: ×, Escape, a tap on the dimmed area
  (including the strip of masthead above the sheet) or a swipe right;
  focus returns to the nav link.

### Player Search Page - `playerSearch.html` (retired 2026-12-28)

Archived in `Old HTML Pages/` and replaced by Search above; the old URL
301s to `/siteSearch.html` with its query string. The flow below is how
it worked, kept for reference.

This page exists as a cross-set alternative to browsing by year: rather
than picking a year/category and paging through, a visitor can search
directly for a player and jump straight to every set they appear in.

**What loads**: `scripts/playerSearch.js`, `scripts/ticker.js`,
`scripts/helper.js` (all `defer`), plus one inline `window load`
script. `ticker.js` starts the scores ticker under the masthead by
itself — this page's script never calls it (see the Card Set Reviews
flow).

**On `window load`**:
- `fetchCopyrightYear()` and `fetchNav("playerSearch")` — same
  mechanism as every other page. `"playerSearch"`'s own `NAV_MAP` entry
  deliberately does **not** include `"search"` itself (no self-link,
  since you're already there).
- `loadPlayerNameIndex()` and `loadPlayerCards()` start fetching the
  type-ahead index and the card file (see below), each once per page
  load.
- The page's title, description and share tags are static in the HTML
  (this page used to call `setPageMeta()` for them), reusing this page's
  title/description and the shared hero image, so a shared link gets a
  preview card from crawlers that don't run JavaScript.
  Canonical is always the bare `https://www.junkwaxhockey.com/playerSearch.html`,
  **regardless of any `?q=`** — a deliberate choice: the search tool
  itself is what's worth indexing, not a separate page per query, which
  would just dilute relevance across effectively infinite thin
  `?q=`-variant URLs.
- If the URL already has a `?q=` param (e.g. a shared/bookmarked search
  link), the input field is pre-filled and `runPlayerSearch(initialQuery)`
  fires immediately, so a shared link shows results right away rather
  than requiring the visitor to press Search again — this is what makes
  a search result actually shareable as a link.

**User interactions**:
- **Type-ahead** (added 2026-09-14): as the visitor types 2+ characters
  into `#playerSearchInput`, a dropdown (`#playerSearchSuggestions`)
  suggests matching player names — without hitting the expensive `q`
  mode `Scan` per keystroke. `loadPlayerNameIndex()` fetches the full
  distinct-player-name list, with each name's card count, exactly once
  per browser, from the build's `reviews/player-names.json` (falling
  back to the Lambda's `namesOnly=1` mode, see below, if the file is
  missing), caching it in
  `localStorage` (`playerNameIndexCache3`, 30min TTL) so even a fresh
  page load in a later visit skips the network call entirely; within a
  page load, an in-memory promise cache means the fetch (kicked off on
  `window load`, not lazily on first keystroke, so it's usually already
  resolved by the time the visitor finishes typing) is never duplicated
  either. Every keystroke after that just filters the cached list
  client-side and sorts the matches by, in order: match quality
  (`rankPlayerNameMatch()`: an exact or whole-word match, e.g. "gretzky"
  matching "Wayne **Gretzky**", beats a match buried in a longer name);
  single players before multi-player combo cards ("Brett Hull / Wayne
  Gretzky"); more cards first, so a player with many cards beats one
  with few (Cole Caufield before Jay Caufield); then the shorter name.
  The top 8 are shown. If the response has no counts, every count is 0
  and the order falls back to match quality and length. Arrow keys move a highlighted
  selection, Enter selects it (or, with nothing highlighted, falls
  through to a normal form submit), Escape or an outside click closes
  the dropdown, and clicking a suggestion fills the input. Picking a
  suggestion (`selectSuggestion()`) only fills the input, closes the
  dropdown and refocuses the input; since 2026-11-25 it no longer runs
  the search, which waits for the Search button or Enter.
- Submitting the form (`onsubmit`, `event.preventDefault()`) →
  `runPlayerSearch(document.getElementById('playerSearchInput').value)`
  (`playerSearch.js`) is still the only way an actual search runs —
  type-ahead only ever suggests names. The Lambda's full `Scan` per
  request (see below) is why type-ahead was built to filter a
  once-fetched name list client-side instead of searching on every
  keystroke.
- `runPlayerSearch(query)` — rejects anything under 2 characters with
  an inline message, no API call in that case (another guard against
  triggering an expensive scan for a query too short to be meaningful).
  Otherwise it updates the URL via `history.replaceState` (so the
  search becomes shareable/bookmarkable without a full page reload),
  clears the old results and shows the site's loading spinner
  (`showSpinner()`, `helper.js`). It then waits for
  `loadPlayerCards()`, the build's `reviews/player-cards.json` (every
  card of every checklist, fetched once per page load at low priority
  from the load handler), and searches it in the browser with
  `searchPlayerCards()`, which builds the same response shape the
  Lambda returns, in milliseconds. Only if that file is missing (a
  local checkout) does it call **Search players by
  name** (`q` mode, about 4 seconds), fronted by the `searchPlayerName` Lambda
  (`Lambdas/searchPlayerName/`) — this is the one endpoint on the
  entire site that does a full paginated `Scan` of the `Checklists`
  table (there's no index on `playerName` to `Query` against instead),
  matched case-insensitively in application code, followed by a
  per-matched-set `Query` against `Cards` to pull in `year`/`blogCat`
  for linking. On success, `renderPlayerSearchResults(query, results)`
  renders the response; on a non-2xx response or a network error, an
  inline error message is shown instead.
- `renderPlayerSearchResults()` first writes the summary line, "Found N
  *query* cards:", where N adds up every set's `cards` and the query is
  italic (`<em>`), and announces it (`announcePlayerSearch()`). It groups the response by `setName`. For
  each group whose entry included a `year`/`blogCat` (i.e. a matching
  `Cards` item exists), the heading is built as a link to
  `waxReviews.html?year=...&pageName=...&blogCat=...&setID=...` — the
  `setID` (returned by the same `Cards` query that supplies
  `year`/`blogCat`) makes the link open that exact set rather than the
  year's top-rated one, and is simply omitted if the response doesn't
  carry it. The link also carries `data-review-setid`, and once the page
  has rendered `applyReviewLinks()` (`helper.js`) swaps its `href` for
  that set's `/reviews/<slug>/` page from the build manifest, so a click
  opens the exact set at its clean address with no address-bar change.
  `pageName`
  itself isn't returned by the API, so it's derived client-side via
  `getPageNameForYear(blogCat, year)` (`helper.js`), reusing the same
  `categoryRanges` data `renderSetPicker()` uses, so the search results
  link to exactly the same set-o-matic-navigable page the visitor would
  have reached browsing by year. Groups with no matching `Cards` item
  render the set name as plain text instead, suffixed "(review not
  linked yet)" — a checklist can be uploaded before its review is
  written, so this is an expected, not erroneous, state. Every card
  whose `notes` contain `RC` as a whole word gets a bold red highlight
  (`.player-search-card-notes-rc`), the same rule as the checklist
  modal's "Rookies only" filter, so rookie cards are visually
  consistent wherever they appear across the site.

**Notable**: this page's masthead uses the same Bebas Neue treatment as
`waxReviews.html`/`lockout.html` (not About's image banner) — see
`FRONTEND.md`'s "Typography / fonts" section.

## Junk Wax Timeline - `timeline.html`

An interactive page whose whole job is to turn one markdown file into a
column of flip cards. There is no backend and no API Gateway call; the
only data source is a static file served from the same site.

**What loads**: `scripts/timeline.js`, `scripts/ticker.js` and
`scripts/helper.js` (all `defer`), and one inline `window load` handler.

**On `window load`**, four independent pieces run:
- `fetchNav("timeline")`, `fetchFooterLinks()` and `fetchCopyrightYear()`
  (`helper.js`) build the nav (every link but the page's own) and the
  footer, same as the other static pages.
- `initTimeline()` (`timeline.js`) is the real content. It fetches
  `/timeline/timeline.md`, `parseTimelineMarkdown()` turns the markdown
  into a model (a title plus a list of points, each with nested
  bullets), and `renderTimeline()` builds one card per point. Because
  the cards are built from the file, an author edits text and never
  touches the HTML. The site's loading spinner shows while the file
  loads. If the fetch fails or the file has no cards, a friendly
  message replaces the cards instead of a blank page.
- `setJsonLd()` (`helper.js`) writes an Article JSON-LD block, its body
  text taken from the page's intro paragraph. The title, description,
  canonical and Open Graph/Twitter tags are static in the HTML, so
  crawlers that don't run JavaScript still see them.
- `applyRandomMastheadStyling()` (`helper.js`) paints the masthead in a
  random NHL team's colours, as on the other Bebas-masthead pages.

The scores ticker starts itself from `ticker.js` on `DOMContentLoaded`
(see `FRONTEND.md`'s "NHL scores ticker").

**User interactions**: clicking a card's front flips it
(`setTimelineCardOpen(card, true)`); clicking anywhere on the open back,
or pressing Escape, flips it shut. Each call also marks the card viewed,
keeps focus on the right face and, on close, scrolls a tall card back
into view. How the faces, heights and focus fit together is covered in
`FRONTEND.md`'s "Junk Wax timeline" section.

## Browse By Set - `browseBySet.html`

A catalogue of everything the site has reviewed: its whole job is to
turn one small list of sets into two columns of links. It is reached
from the nav and footer as "All Sets".

**What loads**: `scripts/wax.js` (only for `stripYearFromSetName()`),
`scripts/browseBySet.js` and `scripts/helper.js` (all `defer`), and one
inline `window load` handler. `scripts/ticker.js` is loaded too and
starts the scores ticker by itself.

**On `window load`**, three independent pieces run:
- `fetchNav("browseBySet")`, `fetchFooterLinks()` and
  `fetchCopyrightYear()` (`helper.js`) build the nav (every link but
  its own), the footer and the copyright, like the other pages.
- `initBrowseBySet()` (`browseBySet.js`). On a built page the columns
  and JSON-LD are already in the HTML (see "Already in the HTML" below),
  so it returns at once with no request. Only on an unbuilt page (a
  local checkout) does it call
  **Get all live sets (public)** once, fronted by the `getPublicCardSets`
  Lambda (`Lambdas/getPublicCardSets/`), which queries the `Cards`
  table's `blogStatus-year-index` GSI for `blogStatus = "OK"` and
  returns only a few small fields: `setID`, `setName`, `blogCat`, `year`
  and `hasChecklist`, plus `seoURLSlug` for the links (and `stars`,
  `now`, `updatedAt`, the SEO fields and header image, which this page
  ignores and the review-page generator uses; the CMS's equivalent returns
  every review's body behind a login, so it can't serve a public page).
  The sets are split by `blogCat` into
  the Major Releases column (`reg`) and the McDs and Timmies column (`mcd`
  and `tims`), grouped under season headings and sorted, then rendered.
  Each entry's **Review** link goes to the set's `/reviews/<slug>/` page
  (built from `seoURLSlug`; the old `getPageNameForYear()` + `setID`
  query form only for a set with no slug), so it opens that exact set; its title drops the
  season because the heading above already shows it. Each **Checklist**
  link is a plain link to the set's checklist page,
  `/reviews/<slug>/checklist/` (see "Checklist page" above); until
  2026-11-19 it opened the checklist modal, which this page no longer
  carries.
  Once the columns are rendered, `setBrowseItemListJsonLd()` writes an
  `ItemList` JSON-LD block of the same sets and review URLs (built by
  the same `browseReviewUrl()`), so the machine-readable list always
  matches the visible links.
- `applyRandomMastheadStyling()` (`helper.js`) paints the masthead, as
  elsewhere. The title, description and share tags are static in the
  HTML.

If the endpoint is down or returns nothing, a short message replaces
the columns.

**Already in the HTML (since 2026-11-05)**: the build pre-renders both
columns (and the nav and footer) into the deployed page with
`browseColumnHtml()`, the same function `initBrowseBySet()` uses, so the
raw HTML links to every `/reviews/<slug>/` page; this page is the main
place a crawler finds them. Since 2026-12-19 it also writes the
`ItemList` JSON-LD into the head (`browse-jsonld` markers,
`browseItemListJsonLd()`), and `initBrowseBySet()` no longer fetches or
redraws a built page: a card set save and a checklist upload both start
a build, so the built copy is current. The loading spinner shows only
on an unbuilt page, while it fetches.

## Checklists hub - `checklists.html`

Every set with a checklist page, on one page. It runs the Browse By Set
flow above with one difference: each entry is a single link, the set's
name without the year, to its `/reviews/<slug>/checklist/` page. It is
reached from the nav and footer as "Checklists".

**What loads**: the same scripts as Browse By Set (`wax.js`,
`browseBySet.js`, `ticker.js`, `helper.js`).

**On `window load`**: `fetchNav("checklists")`, `fetchFooterLinks()`,
`fetchCopyrightYear()` and `applyRandomMastheadStyling()` as elsewhere,
and `initBrowseBySet("checklists")`. On a built page that's all; on an
unbuilt one it makes the same single call to
**Get all live sets (public)** (`getPublicCardSets`) and keeps only the
sets with `hasChecklist` and a slug. It builds the two columns with
`checklistColumnHtml()` and writes an `ItemList` JSON-LD block of the
checklist URLs. With no such sets it says "No checklists are up yet".

**Already in the HTML**: the build pre-renders both columns with
`checklistColumnHtml()`, so the raw HTML links to every checklist page,
and the `ItemList` JSON-LD of the checklist URLs; as on Browse By Set,
the browser fetches nothing.

## The Wax Museum - `waxMuseum.html`

A gallery of the wax packs behind the card sets. Its job is to turn one
list of packs into a grid of flip cards, in release order.

**What loads**: `scripts/waxMuseum.js` and `scripts/helper.js` (both
`defer`) and one inline `window load` handler. No scores ticker. The
site's loading spinner (`showSpinner()`, `helper.js`) covers the page
while the packs load.

**On `window load`**:
- `fetchCopyrightYear()`, `fetchNav("waxMuseum")` and
  `fetchFooterLinks()` (`helper.js`) — the chrome, as elsewhere (the nav
  and footer are pre-rendered by the build, so the last two find them in
  place). The page's own Wax Museum link is left out of its nav.
- `applyRandomMastheadStyling()` (`helper.js`) — the masthead colours.
- `initWaxMuseum()` (`waxMuseum.js`) — the content. It gets every pack
  once through `fetchWaxPacks()`: the build's `reviews/wax-packs.json`
  (preloaded by the head, rebuilt whenever a wax pack is saved), or, if
  that file is missing, **Get wax packs (public)**, fronted by the
  `getWaxPacks` Lambda (`Lambdas/getWaxPacks/`), which scans the
  `WaxPacks` table (cached 30 minutes). `sortWaxPacks()` then orders them: year, set (A to Z, with
  the season, "Series N" and "Low"/"High"/"Jumbo" stripped from the name), series
  number, Low before High, name. `renderWaxMuseum()` draws the first six
  cards (`buildWaxPackCard()`: pack image, set name, details, a "Flip"
  pill; back image and notes on the reverse) and the next six each time
  the visitor nears the bottom. Images come from S3 `img/wax-packs/` and
  load lazily. A pack with a `reviewSlug` links to that set's
  `/reviews/<slug>/` page.

**User interactions**: clicking a card (or Enter) flips it,
`setWaxPackCardFlipped()` moving focus and the hidden face's
accessibility state with it.

If the endpoint fails, `#waxMuseumStatus` says so; with JavaScript off,
its `noscript` text explains the gallery needs it.

## McFarlane - `mcfarlanesGarage.html`

A gallery of McFarlane Sportspicks hockey figures, the Wax Museum's
sibling: one list of figures becomes a grid of cards, in release order,
each photo opening full size. It was dark-deployed behind the CMS login
as `cms/mcfarlanesShelf.html` until it went public on 2026-11-14. It was
called McFarlane's Garage until 2027-01-01, when "Garage" was dropped
from every visible name (the nav and footer link, the `<h1>`, the titles
and the CMS wording); the file name and code names keep it, so the URL
didn't change.

**What loads**: `scripts/mcfarlanesGarage.js` and `scripts/helper.js`
(both `defer`) and one inline `window load` handler. No scores ticker.
The head preloads the figure list request, so it starts with the HTML
instead of waiting for the scripts. The site's loading spinner
(`showSpinner()`) covers the page while the figures load.

**On `window load`**:
- `fetchCopyrightYear()`, `fetchNav("mcfarlanesGarage")` and
  `fetchFooterLinks()` (`helper.js`) — the chrome, pre-rendered by the
  build as on the other static pages. The page's own McFarlane link is
  left out of its nav.
- `applyRandomMastheadStyling()` (`helper.js`) — the masthead colours.
- `initMcfarlanesGarage()` (`mcfarlanesGarage.js`) — the content. It
  calls **Get sportspicks (public)** once, fronted by the
  `getSportspicks` Lambda (`Lambdas/getSportspicks/`), which scans the
  `Sportspicks` table (cached 30 minutes, so a figure saved in the CMS
  can take that long to appear). `sortFigures()` orders them: year,
  series, then A to Z by last name. `renderLazyGrid()` draws the first
  six cards (`buildFigureCard()`: the series band, the photo with a "+"
  pill, the player's name, Series, Released and Notes, and a "Chase!"
  sticker for a variant) and the next six each time the visitor nears
  the bottom. Images come from S3 `img/sportspicks/` and load lazily.

**User interactions**: clicking a photo (or Enter on it) opens it full
size in a native `<dialog>` (`openFigureModal()`), using the file the
card already loaded; the ×, Escape or a click outside closes it.
Hovering, focusing or tapping a "Chase!" sticker shows the variant's
name. One click listener on the grid handles every card, including the
ones the lazy grid adds later.

If the endpoint fails, `#mcfarlanesGarageStatus` says so; with
JavaScript off, its `noscript` text explains the gallery needs it.

## About - `about.html`

The About page uses the same blog-stream machinery as the Tech pages
(see the Tech Blogs section for the full `fetchBlogs()` /
`displayBlog()` trace), pointed at `blogType` 98: it makes the same
`fetchBlogs()` call with `'98'`. **Get all blogs of a given type**
(`?blogType=98`) is fronted by the same `getBlogs` Lambda, which reads
the `Blogs` table by partition key, so no backend change was needed.
Its layout is the Home page's (same nav and footer; since 2026-11-19
the shared masthead, painted by `applyRandomMastheadStyling()` on
`window load` like the other inner pages, in place of the old image
banner), but unlike the Home page its content is still fetched, because the About
post is meant to be edited through the CMS. The heading ("How This Site
Comes Together" since 2026-11-04) is written into the HTML (a script used to inject it with
`renderBlogIntro('98')`, which left the raw HTML with no H1; that call
and its branch are gone), and the post below it carries the content,
with the usual byline. The site's loading spinner covers the fetch. The title, description, canonical and share tags
are static in the HTML too, so the page never inherits the tech-blog
metadata `renderBlogIntro()` writes for the Tech pages. So is an
`AboutPage`/`Person` JSON-LD block naming the reviews' author: each
review's structured data links its author to this page. It is
footer-only (not in the nav) and has no hidden WLCMS link.
