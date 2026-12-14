# CMS Page Flows

The companion to `PUBLIC_PAGE_FLOWS.md`, covering the pages under
`/cms` (the three wax pack pages added in November 2026 are summarised
in one section at the end, "Wax pack pages"). Same idea per page: not just what loads and what each
interaction triggers, but why — what each page is actually there to
accomplish, and for anything that reaches the backend, the full chain
from the JS function through the API endpoint (named exactly as in
`API_ENDPOINTS.md`) down to the Lambda that serves it and the DynamoDB
table it reads or writes. Every page here loads `scripts/auth.js`
first, which gates page access via Cognito before any of the rest of
the page's own logic runs — see `AUTH.md` — that's not repeated per
page below. The old 1592-line `scripts/cms.js` no longer exists — it
was split, moved verbatim with no logic changes, into four files by
concern: `scripts/cmsBlog.js` (blog CRUD), `scripts/cmsCardSet.js`
(card-set CRUD), `scripts/cmsImageBrowser.js` (the shared image-browser
modal used by the two "create" forms), and `scripts/cmsFormUI.js`
(`initTinyEditor()`). Each CMS page's `<script src>` tags were updated
to load whichever of the four it actually needs. `fetchCopyrightYear()`
used to be defined identically in both `cms.js` and `scripts/helper.js`
— that duplicate is gone along with `cms.js`, so `helper.js`'s copy is
now the only implementation anywhere; every page below that calls it
resolves to `helper.js`, with no load-order ambiguity left to call out.

## The shell on every cardStack page

Sixteen cardStack pages (the Dashboard and every list, edit and create
page) share the shell described in `CMS_GUIDE.md`'s "The cardStack
shell": a header bar, the left rail and the working area. Each loads
`scripts/cmsShell.js` and calls `renderCmsShell("<pageId>")` from its
`window load` handler, which writes the rail's links into
`#cmsRail` and marks the current section with `aria-current="page"`.
No API call is involved: the rail is a fixed list. Every rail and
header link is an ordinary `<a href>` navigation. The per-page sections
below say "the shell" rather than repeating this. `rinkRunner.html` and
`smsAdmin.html` don't use the shell.

## `cms/wlcms.html` — the Dashboard

The landing page after Cognito login. Its job is to start the day's
work: links to every create page, a list of what was saved most
recently (so you can pick up where you left off), and the on-demand
site-health checks (formerly the separate `admin.html`).

**What loads**: `auth.js`, `cmsBlog.js`, `adminTools.js`,
`cmsDashboard.js`, `cmsShell.js`, `helper.js`. Nothing here calls
`cmsBlog.js` directly: `adminTools.js` needs its `BLOG_TYPE_LABELS`
constant. `adminTools.js` also leans on `getAuthToken()` (`auth.js`)
for the orphaned-checklist delete, and `cmsConfirm()`/`cmsAlert()`
(`helper.js`) for its dialogs.

**On `window load`**: `fetchCopyrightYear()` (`helper.js`), the shell,
then `initDashboardPage()` (`cmsDashboard.js`), which writes today's
date (Toronto time), paints each Site health row's summary from
`readHealthResults()` (localStorage `cmsHealthChecks`, entries under 7
days old; older ones are pruned) and calls `loadRecentlyEdited()`.

**Recently edited** → `loadRecentlyEdited()` calls four public GETs in
parallel, each with `cache: "no-store"` (the endpoints are
browser-cached for 30 minutes, and the point is to see a save made
moments ago):
- **Get all live sets (public)** → `getPublicCardSets` → `Cards`
  (live sets only; staged sets don't appear);
- **Get wax packs (public)** → `getWaxPacks` → `WaxPacks`;
- **Get sportspicks (public)** → `getSportspicks` → `Sportspicks`;
- the getMoneyWax API → `getMoneyWax` → `MoneyWax` (a full-table scan;
  not yet in `API_ENDPOINTS.md`).

`recentItems()` turns every item into a title, type, edit link and
`updatedAt` (Money Wax items show the item's own title), then the 5
newest are shown, dated with `dashShortDate()` ("Dec 13"). A source that fails is left out and named under the
table; the rest still show. Core Content isn't included: its list
endpoint needs auth and returns no update time.

**User interactions**:
- The "Start something" links and each Recently edited row are
  ordinary `<a href>` navigations to a create or edit page.
- Each check's **Run** button and **Run all checks** — see "Site
  health checks (on the Dashboard)" below. Nothing in that panel runs
  on load.
- A check row's **Details** (`<details>`, shown once the check has run
  this visit) opens the full results under the row; a long list scrolls
  inside it.

## `cms/rinkRunner.html` — Rink Runner

A page with one job: the CMS's 8-bit hockey runner game, purely for fun.
It's reached from the rail's Tools group. The page itself keeps the
old banner and the old dropdown nav (`CMS_NAV_ITEMS`/`CMS_NAV_ORDER` in
`helper.js`), where it's the top-level "Rink Runner" item, after the
Admin dropdown and before Exit.

**What loads**: `auth.js`, `helper.js`, `cmsRinkRunner.js`.

**On `window load`**: `fetchCopyrightYear()` and
`fetchCmsNav("rinkRunner")` (both `helper.js`), then
`initRinkRunner("rinkRunnerCanvas")` (`cmsRinkRunner.js`).

**The game**: a small 8-bit hockey runner drawn on a `<canvas>`. The skater jumps (Space, Up
arrow or a click; hold for a higher jump) over pucks, nets, referees,
goalies, crossed sticks, the team mascot, popcorn, hot dogs, a heap of
hat-trick hats, holes in the ice and the Zamboni. On the NHL level the
speed keeps rising until a score of about 2,700, and past speed 11
obstacles come closer together and low ones arrive in clusters of two or
three. Spacing is
never tighter than a held jump can handle: `RINK_MIN_GAP` (widening a
little past speed 11) keeps any two separate obstacles jumpable, and a
cluster is never wider than one held jump clears at the current speed;
both limits came from simulating the jump physics.

**Difficulty levels** (2026-11-25): Junior, AHL and NHL, in
`RINK_LEVELS`. NHL is the full game described above. The easier two top
out at a lower speed (11 for Junior, 15 for AHL, against 20), reach it
more gradually, add a few frames between obstacles (`extraGap`), and
bring in clusters later (AHL, from speed 13) or never (Junior). Every
level starts at speed 5. On the start and game-over screens a level
board hangs under the scoreboard, in the same 8-bit bulbs
(`drawRinkLevelBoard()`), with the chosen level lit. Left and Right step
through the levels, 1, 2 and 3 pick one, and a click on a level picks
it; any other click starts the run. The level can't change mid-run. The
choice is remembered (`rinkRunnerLevel`, defaulting to NHL), and each
level keeps its own best score.

The score and best score show on a centre-hung arena scoreboard drawn in
amber bulbs (`drawRinkScoreboard()`), with the canvas tall enough that
the highest jump stays clear of it. While a run is going, synthesized
organ music plays "Charge!" in a loop: a build-up that speeds up from
120 to 250 beats a minute, then the fanfare. It's made with the Web
Audio API (`rinkChargeCycle()`, notes in `RINK_CHARGE_BARS`), so there
are no audio files, and the audio only starts on the player's first key
or click, as browsers require. M turns the music on or off.

Nothing runs until the first key press, it pauses (music included) when
the tab is hidden, and it ignores keys typed into form fields. The best
scores (`rinkRunnerBest` for NHL, `rinkRunnerBest.ahl` and
`rinkRunnerBest.junior`), the level and the music setting
(`rinkRunnerMusic`) are
kept in this browser's `localStorage`; the sprites are pixel grids in
the script, so there are no image files.

**No API calls happen on this page** either: the game touches no data.

## `cms/createBlogPost.html`

This is the "author a new blog post" form — its flow is: pick an
image (optional), write the body in a rich-text editor, submit. The
image-browsing machinery exists because blog posts store a full S3
image URL rather than a bare filename (see "Notable" below), so
picking an image has to happen through a dedicated browser rather than
a plain text field.

**What loads**: `auth.js` and the TinyMCE CDN script in `<head>`; then,
placed just after `</head>` in this order: `helper.js`, `cmsBlog.js`,
`cmsImageBrowser.js`, `cmsFormUI.js`.

**On `window load`**: `fetchCopyrightYear()` (`helper.js`), then
`initTinyEditor('#postBody')` (`cmsFormUI.js`) — initializes the shared
TinyMCE config (lists/link/image/code/autoresize plugins, 1000px wide,
400-500px auto-resizing height) against the Post Body textarea, so the
rich-text editor is ready before the author starts typing.

**User interactions**:
- "Browse" button next to Image → `openBlogImageBrowser('imgName')`
  (`cmsImageBrowser.js`) — calls `fetchBlogImageList()`, which pulls
  the full contents of the S3 image bucket via **List images in the
  bucket**, fronted by the `cmsImagePicker` Lambda
  (`Lambdas/cmsImagePicker/`, a plain `ListObjectsV2Command` with no
  server-side prefix filter), then filters the result client-side down
  to just the `img/blog/` prefix — the filtering happens in the
  browser rather than the Lambda because the same endpoint/Lambda also
  backs the card-set picker's `img/cards/` filtering, so one shared
  unfiltered list serves both. `renderBlogImageList()` then draws a
  thumbnail grid into `#imageList`. Clicking a thumbnail writes the
  **complete S3 URL** into `#imgName` (not just a filename — see the
  "Notable" note below) and closes the modal.
- Image search box inside the modal (`oninput="filterBlogImageList()"`)
  — correctly wired, reading `_blogImageFiles`/`_blogImageTargetFieldId`,
  the state `openBlogImageBrowser()` actually populated on this page.
  (Fixed 2026-09-02 — this used to call `filterImageList()`, which reads
  `_imageBrowserFiles`/`_imageBrowserTargetFieldId` instead, the **card
  set** picker's state, so typing here filtered against whatever
  empty/stale card-set image list happened to be in memory rather than
  the blog images actually shown.)
- "Upload" button in the modal → `uploadNewImage()`
  (`cmsImageBrowser.js`) exists so an author doesn't have to leave the
  CMS and manually put a file in S3 first — it branches on which
  target-field variable is set (`_imageBrowserTargetFieldId` vs
  `_blogImageTargetFieldId`) to pick the S3 directory; since this page
  only ever calls `openBlogImageBrowser()`, it correctly resolves to
  `img/blog/`. It calls **Get S3 upload URL (presigned PUT)**, fronted
  by the `cmsImageUploader` Lambda (`Lambdas/cmsImageUploader/`, 300s
  presign expiry), then `PUT`s the raw file directly to the returned
  presigned URL — the Lambda itself never touches the file bytes, it
  only hands back a URL the browser can upload straight to S3. On this
  page's branch it then re-runs `fetchBlogImageList()`/
  `renderBlogImageList()` so the new image shows up immediately, and
  sets `#imgName` to the upload response's `finalUrl` (a full URL,
  matching the click-a-thumbnail behavior above).
- Close (`×`) → `closeImageBrowser()` (`cmsImageBrowser.js`).
- "Submit Post" button is the call that actually creates the post →
  `createBlogPost(published, title, imgName, imgCap, author, blogType)`
  (`cmsBlog.js`) — first validates `title` is non-blank (`await
  cmsAlert(...)` + refocus the field if not), then reads the TinyMCE
  body via `tinymce.activeEditor.getContent()` /
  `getContent({format:"text"})` and validates it's non-blank the same
  way, so an empty post can't be submitted. Sets the submit button to
  its "Crossing Fingers..." state, then calls **Create blog post**,
  fronted by the `createBlogPost` Lambda (`Lambdas/createBlogPost/`),
  which writes a new item into the `Blogs` table — it generates the
  `blogID` server-side via `crypto.randomUUID()` and sets `time` (the
  table's actual DynamoDB sort key) to `new Date().toISOString()`, so
  the frontend never has to construct either value itself. On success:
  `await cmsAlert(data.message)`, then redirect to `pickBlog.html` so
  the author lands back on the list they'd pick this post from to edit
  it further. On a non-2xx response: `await cmsAlert(errMsg)`, stays on
  the page with the form intact so nothing typed is lost. On a
  malformed JSON response: `await cmsAlert("Unexpected server
  response.")`.

**Notable**: `#imgName` defaults to the literal string `"none"` in the
HTML (the sentinel `displayBlog()` checks for to skip rendering an
image on the live site) — see `DATA_MODEL.md`'s `Blogs.img` note. Blog
posts store the full image URL (unlike card sets, which store a bare
filename plus a separately-tracked prefix) because a blog post's image
can in principle live anywhere, while a card set's header/footer images
always live under a predictable `img/cards/` path that `wax.js` builds
at render time.

## `cms/createCardSet.html`

The card-set equivalent of `createBlogPost.html` — same overall shape
(pick images, write the review body, submit), but for a card set review
rather than a blog post, with more fields (star rating, manufacturer,
SEO fields, etc.) since a card set review carries more structured
metadata than a blog post does.

**What loads**: `auth.js` and the TinyMCE CDN script in `<head>`; then
`cmsCardSet.js`, `cmsImageBrowser.js`, `cmsImageProcessor.js`,
`cmsFormUI.js`, `helper.js` (in that order, all in `<head>`), followed
by the inline `window load` block. `wax.js` is **not** loaded — this
page never called anything in it.

**On `window load`**: `fetchCopyrightYear()`, then
`initTinyEditor('#postBody', { cardImageBlocks: true, reviewStarter: true })` — unlike
`createBlogPost.html`'s plain call, this swaps TinyMCE's native image
button/plugin for two custom ones (see below) that insert this site's
recurring wrap/middle review images as structured blocks instead of
hand-typed HTML, adds an **Insert Best of The Set Awards** button, and
opens the editor with the review skeleton (intro space, "on to the set
review...", the awards caption and table) so the fixed parts aren't
pasted in each time — see `CMS_GUIDE.md`'s "Wrapped/middle images in
review body content". `createCardSet()` refuses the skeleton if it is
submitted unchanged.

**User interactions**:
- "Browse" buttons next to Header/Footer Image Name →
  `browseCardSetImage('headerImgName', 'header')` /
  `browseCardSetImage('footerImgName', 'footer')` (`cmsCardSet.js`),
  which opens `openImageBrowser()` (`cmsImageBrowser.js`) on
  `img/cards/` with that slot's processor
  (`processCardSetImage(file, slot)`, `cmsImageProcessor.js`) and a
  callback. `openImageBrowser()` calls `fetchImageList()`, the same
  **List images in the bucket** call (same `cmsImagePicker` Lambda) as
  the blog picker uses, filtered client-side to the `img/cards/` prefix
  this time. `renderImageList()` draws the thumbnail grid. Clicking a
  thumbnail writes the **filename** (relative to `img/cards/`, so
  `v2/<name>` for a processed image) into the target field — not a
  full URL, since the `Cards` table stores the S3 prefix separately and
  `wax.js`'s `displayCardSet()` concatenates the two at render time on
  the live site (see `createBlogPost.html`'s "Notable" note above for
  why this differs from the blog form) — and the callback refreshes the
  field's preview.
- **Image previews** → under each Browse button, an `<img>`
  (`#headerImgNamePreview`, `#footerImgNamePreview`, class
  `.cms-card-img-preview`) shows the field's image, filled by
  `showCardSetImagePreview(fieldId)` (`cmsCardSet.js`): after a pick or
  an upload (the browse callback), and as the name is typed or pasted
  (an `input` listener added on `DOMContentLoaded`). It hides when the
  field is empty or the image doesn't load. There so the author can see
  which image a filename is without opening the live page.
- Image search box (`oninput="filterImageList()"`) — correctly wired
  on this page, since `openImageBrowser()` is what actually populated
  the state `filterImageList()` reads.
- **Insert wrap image / Insert middle image** — the two TinyMCE toolbar
  buttons `initTinyEditor`'s `cardImageBlocks` flag adds
  (`registerCardImageBlockButtons()`, `cmsFormUI.js`). Each opens the
  same `openImageBrowser()` picker as the Browse buttons above, with
  the "wrap" or "middle" processor for uploads, but in
  its callback mode (`openImageBrowser(null, onSelect)`) rather than
  writing to a form field. A processed middle image is inserted inside
  a `<picture>` with its phone copy (`withPhoneSource()`, `helper.js`) —
  the picked image goes into a small TinyMCE
  dialog instead (Float/Logo Type/Alt Text for the wrap image; just
  Alt Text for the middle image, since `.card-middle-img` has no
  float/size choice), then gets inserted at the cursor as one atomic,
  non-editable block. The wrap image goes in at a fixed 150×150; Logo
  Type picks the mobile shrink (Corporate Logo → `img-wrap-md`, the
  default; All-Star Logo → `img-wrap-sm`). The middle image's Alt Text
  starts as "Vintage hockey cards from the <year> <maker> set"
  (`middleImageAltDefault()`, editable; the wrap dialog stays blank
  because a logo isn't "hockey cards"), and on Insert the dialog reads
  the picked image's real size (`imageNaturalSize()`) and writes
  `width` and `height` on the tag, so the live page can reserve its
  space before it loads. See `CMS_GUIDE.md` for the
  full mechanism,
  including why this needed `stripEditorOnlyMarkup()` before every
  save/preview.
- **SEO fields and their Generate buttons.** There is no SEO Title
  field, only a read-only note saying the build sets it (`reviewPageTitle()`,
  `helper.js`; see `CMS_GUIDE.md`); `createCardSet()` sends
  `seoPageTitle: ""`. SEO Meta Description, SEO Friendly
  URL and SEO Keywords each have a small **Generate** button
  (`generateSeoDescription()`, `generateSeoSlug()`,
  `generateSeoKeywords()`, `cmsFormUI.js`) that
  fills the field from this form's own values (set name, maker, year,
  size, inserts, rating, and the first sentence of the review) with
  deterministic templates, not AI, so it never states anything the form
  can't back up. They exist because the live page puts these fields
  straight into the title, description and keywords it serves (see
  `FRONTEND.md`'s "SEO and social tags"), and hand-written values had
  come out thin. A button needs the Set Name first (`cmsAlert()`
  otherwise) and, if the field already holds different text, asks
  through `cmsConfirm()` before replacing it. The description shows a
  live length counter (`updateSeoCharCounts()`, against 160 characters,
  red when over). Description and keywords are
  auto-sizing textareas (`autosizeTextarea()`): they grow to fit,
  Enter does nothing, and a pasted line break becomes a space, since a
  meta tag must not contain one. Since 2026-10-30 the SEO Friendly URL
  is also **required** (marked `*`): it is the review's address,
  `/reviews/<slug>/`, so `seoSlugProblem()` (`cmsFormUI.js`) rejects a
  blank or malformed slug before the form is sent. See
  `CMS_GUIDE.md` and `REVIEW_PAGES.md`.
- "Upload" button → `uploadNewImage()` (`cmsImageBrowser.js`) — same
  function and same `cmsImageUploader` Lambda as `createBlogPost.html`'s
  upload, but the chosen file has already been through the slot's
  processor when it was picked: resized, sharpened and encoded as WebP,
  named `v2/<set name>_<slot>_<code>.webp` and, for a header, middle or
  footer image, given a 750px phone copy. Processing happens in the
  browser because the upload is a presigned PUT straight to S3, with no
  server step to do it. It uploads the phone copy first
  (`putCmsImageFile()`; one presigned URL per file) and stops if that
  fails, so a desktop image never goes live without its phone copy. It
  then re-runs `fetchImageList()`/`renderImageList()` and sets the
  target field to the `fileName` (not `finalUrl`) on success, matching
  the filename-only convention above. See `CMS_GUIDE.md`'s "Image picker
  / uploader" for sizes and naming.
- Close (`×`) → `closeImageBrowser()` (`cmsImageBrowser.js`).
- Typing in Wax Pack or Second Wax Pack → `onWaxPackSearchInput()`
  (`cmsCardSet.js`): the field's stored link is dropped, and from two
  letters the matching packs are listed. The first search fetches every
  pack once from the public **Get wax packs** endpoint
  (`loadWaxPackIndex()`, `getWaxPacks` Lambda, `WaxPacks` table), since
  the form needs the whole list to search and only ever reads it. Picking
  one (`selectWaxPackSuggestion()`) stores `"<year>-<packKey>"` in the
  hidden `#waxPack`/`#waxPack2`; **Clear** empties it. See `CMS_GUIDE.md`,
  "Wax pack links".
- "Submit Post" button → `createCardSet(blogStatus,
  seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets,
  stars, formats, year, headerImgName, footerImgName, mfg, blogCat,
  printRun, keyRookies, retailPrice, waxPack, waxPack2)`
  (`cmsCardSet.js`) — four separate validation checks, each its own
  `await cmsAlert(...)` + refocus + early return: `setName` non-blank,
  `year` non-blank, the SEO Friendly URL present and URL-safe
  (`seoSlugProblem()`), then the TinyMCE body non-blank, so the two fields
  that form the table's actual key (`setName`+`year`) can never be
  submitted empty. The set name is then trimmed, as `createCardPost`
  also does server-side, because a trailing space breaks the exact
  `setName` match its checklist relies on. The `createCardPost` Lambda repeats the slug check and
  also refuses a live set whose slug another live set already uses. Sets the submit button's "Crossing Fingers..."
  state, then calls **Create card set**, fronted by the
  `createCardPost` Lambda (`Lambdas/createCardPost/` — note the AWS
  function name doesn't match the frontend's `createCardSet()` caller
  name), which writes a new item into the `Cards` table and generates
  `setID` via `Math.random().toString(36)` (not a UUID) server-side.
  The Lambda also hardcodes the S3 image URL prefix for `headerImg`/
  `footerImg` — worth knowing if image hosting ever moves off direct S3
  URLs. Same success/error/malformed-JSON handling pattern as
  `createBlogPost()`, redirecting to `pickCardSet.html` on success;
  additionally has its own network-error `.catch()` showing `await
  cmsAlert("Network error creating the card set.")` (not present on
  `createBlogPost()`'s equivalent chain).

## `cms/pickBlog.html`

This page's job is simply to let an editor find the blog post they
want to edit, split into two independent lists — live and staged —
since a live post and a staged draft need separate management (a staged
post isn't visible on the public site yet, so it's worth keeping the
two visually and functionally separate rather than one merged list).

**What loads**: `auth.js`, `cmsBlog.js`, `helper.js` (in that order, in
`<head>`). Two separate inline `<script>` blocks each register their
own `window load` listener (rather than one combined listener) — both
fire, in the order they were attached.

**On `window load`** (first listener): `getBlogsForUpdate()` (`cmsBlog.js`)
pulls the live-post list — calls **Get all live blogs (for the edit
picker)**, fronted by the `listBlogsForUpdate` Lambda
(`Lambdas/listBlogsForUpdate/` — note the AWS function name doesn't
match the frontend's `getBlogsForUpdate()` caller name), which does a
full unfiltered `Scan` of `Blogs` where `published = true`, with the
Cognito `Authorization` header. Once the result is back, it's grouped
by `blogType` (via `BLOG_TYPE_LABELS`), inserting an `<h2>` divider
each time the type changes so an editor can visually scan by category,
and calls `displayBlogs(title, blogID, blogType)` per entry — each one
a link to `blogEdit.html?blogID=<id>&blogType=<type>` — into
`#listBlogsDiv`. An empty result shows a message in `#noBlogsDiv`
instead. `fetchCopyrightYear()` also runs in this same listener.

**On `window load`** (second listener): `getStagedBlogsForUpdate()`
(`cmsBlog.js`) pulls the parallel staged-draft list — calls **Get all
staged (draft) blogs**, fronted by the `getStagedBlogsForUpdate` Lambda
(`Lambdas/getStagedBlogsForUpdate/`), the same kind of full `Scan` of
`Blogs` but filtered to `published = false` instead. Same
grouping/display shape as the live list above, inserting an `<h2>`
divider (matching the live list — a prior `<h3>` inconsistency here was
corrected during the 2026-09 CMS HTML cleanup pass) into
`#listStagedBlogsDiv`, empty case falling back to `#noStagedBlogsDiv`.

**User interactions**: none beyond the plain `blogEdit.html?...` links
built by `displayBlogs()`/`displayStagedBlogs()` — this page exists
purely to get an editor to the right edit form, nothing more.

## `cms/pickCardSet.html`

The card-set equivalent of `pickBlog.html` — same live/staged split,
same reasoning (a staged set isn't public yet, so it's kept visually
separate).

**What loads**: `auth.js`, `cmsCardSet.js`, `helper.js` (in that order,
in `<head>`). Two separate inline `window load` listeners again —
this time `fetchCopyrightYear()` is grouped into the **second**
listener (alongside the staged-sets fetch), the opposite grouping from
`pickBlog.html`, where it's in the first.

**On `window load`** (first listener): `fetchAllCardSets()`
(`cmsCardSet.js`, `async`) pulls the live-set list — calls **Get all
live card sets (for the edit picker)**, fronted by the `getCardSets`
Lambda (`Lambdas/getCardSets/`), which queries the
`blogStatus-year-index` GSI filtered to `blogStatus = "OK"`, with no
projection (full items, not just the fields the picker needs). It
tolerantly unwraps whichever response shape comes back (raw array /
`data.body` as a JSON string / `data.body` as an array / `data.Items`)
— defensive coding against this Lambda's response shape having drifted
over time — then sorts by `blogCat` then `year`, groups with an `<h2>`
divider via `CARDSET_CATEGORY_LABELS`, and calls
`displayCardSets(container, setID, setName)` per entry — a link to
`setEdit.html?setID=<id>` — into `#editBlogsDiv`. Empty result →
`#noBlogsDiv`.

**On `window load`** (second listener): `fetchAllStagedCardSets()`
(`cmsCardSet.js`, `async`) + `fetchCopyrightYear()` (`helper.js`). The
staged fetch calls **Get all staged (draft) card sets**, fronted by the
`getStagedCardSets` Lambda (`Lambdas/getStagedCardSets/` — same GSI as
the live-set Lambda, filtered to `blogStatus = "staged"` instead), same
tolerant unwrap as above, then applies a defensive fallback — any
staged item with a `mfg` value but no `blogCat` (a record predating
that field, or created directly in DynamoDB) is treated as
`blogCat: "reg"` before sorting/grouping the same way as the live list,
via `displayStagedCardSets(setID, setName)` into `#stagedBlogsDiv`.
Empty result → `#noStagedBlogsDiv`.

**User interactions**: none beyond the plain `setEdit.html?...` links —
same "get the editor to the right form" purpose as `pickBlog.html`.

## `cms/blogEdit.html`

Where an existing blog post actually gets edited or deleted — the
flow is: load the post's current data into the form, let the editor
change it, then either save or delete.

**What loads**: `auth.js` and the TinyMCE CDN script, plus (in that
order) `helper.js`, `cmsBlog.js`, `cmsFormUI.js`, all inside `<head>`.
The `blogID`/`blogType` query-param extraction and the `window load`
listener live together in a separate inline `<script>` block right
after `</head>`.

**On `window load`**: `fetchBlogByID(blogID)` (`cmsBlog.js`) loads the
specific post being edited — calls **Get a single blog by ID**,
fronted by the `getBlogByID` Lambda (`Lambdas/getBlogByID/`), which
does a `Query` against the `blogID-index` GSI (converted from a
`Query` on `blogType` filtered down by `blogID` on 2026-09-04 — see
`DATA_MODEL.md`), with the Authorization header. `blogType` (also
pulled from this page's own URL) is no longer sent to this endpoint at
all — it's still used elsewhere on this page, for `updateBlogPost()`/
`deleteBlogPost()`, which do need it. If `data.item` is missing, shows
"Blog not found." in `#errorDiv` and stops; otherwise calls
`populateBlog(blog)` (internal to `cmsBlog.js`), which rebuilds the
Published `<select>`'s two `<option>`s with whichever is currently true
marked `selected`, and fills `title`/`imgName`/`imgCap`/`blogType`
(disabled)/`time` (disabled) directly, so the form shows exactly the
post's current saved state before the editor changes anything. The
body goes into TinyMCE last, via `tinyEditorReady` — see
`setEdit.html` below for why. Also
runs `fetchCopyrightYear()` (`helper.js`) and `initTinyEditor('#postBody')`
(`cmsFormUI.js`) in the same listener.

**User interactions**:
- "Update Post" button → `updateBlogPost(title, imgName, imgCap,
  published, blogType, time, blogID)` (`cmsBlog.js`) — **no
  client-side required-field validation at all** (unlike the create
  form for the same content type) — it proceeds straight to
  submitting, since the form was pre-populated from an existing valid
  record rather than started blank. Sets the submit button's "Crossing
  Fingers..." state, reads the TinyMCE content via
  `tinymce.get("postBody").getContent()` (a different accessor than
  `createBlogPost()`'s `tinymce.activeEditor.getContent()` —
  functionally equivalent here since there's only one editor instance
  on the page, but a real inconsistency in how the two forms reach it),
  normalizes `published` to a real boolean and `blogType` to a
  `Number`, then calls **Update blog post**, fronted by the
  `updateBlogPost` Lambda (`Lambdas/updateBlogPost/`), which does a
  plain `UpdateCommand` against the `Blogs` table keyed on `blogType`+
  `time` (the table's actual partition/sort key pair). On success:
  `await cmsAlert(data.message)` then redirect to `pickBlog.html`; on
  error: `await cmsAlert(...)`, stays on the page; on malformed JSON:
  `await cmsAlert("Unexpected server response.")`.
- "Delete Post" button → `deleteBlogPost(blogID, blogType, time)`
  (`cmsBlog.js`) — `await cmsConfirm("Delete this blog post? This
  cannot be undone.")` first, since this is destructive and
  irreversible; if cancelled, nothing else happens. If confirmed, calls
  **Delete blog post**, fronted by the `deleteBlogHandler` Lambda
  (`Lambdas/deleteBlogHandler/`), which deletes the `Blogs` item keyed
  on `blogType`+`time`, guarded by a `ConditionExpression` requiring
  `blogID` to also match — a safety check against deleting the wrong
  item if the key pair were ever ambiguous. With the Authorization
  header. On success: `await cmsAlert(result.message)` then redirect to
  `pickBlog.html`; on error: `await cmsAlert("Error deleting blog.")`.

**Notable**: the Preview button is present in the HTML but commented
out (`<!-- ... onclick="openPreview()" ... -->`) — unlike
`setEdit.html`, this page has no working live preview.

## `cms/setEdit.html`

The card-set equivalent of `blogEdit.html` — load the set's current
data, let the editor change it, save/delete — plus a client-side
Preview feature blog posts don't have (see below).

**What loads**: `auth.js` and the TinyMCE CDN script in `<head>`; then
`cmsCardSet.js`, `cmsImageBrowser.js`, `cmsImageProcessor.js`,
`cmsFormUI.js`, `helper.js` (in that order, all in `<head>`). `wax.js`
is **not** loaded, which is why the Preview renders its Checklist link
inert (see below). The `setID` extraction and `window load` listener
are together in that same `<head>` block, after those script tags
(unlike `blogEdit.html`'s equivalent block, which sits after
`</head>`).

**On `window load`**: `fetchCardSetByID(setID)` (`cmsCardSet.js`) loads
the specific set being edited — calls **Get a single card set by ID**,
fronted by the `getCardSetByID` Lambda (`Lambdas/getCardSetByID/`),
which does a `QueryCommand` against the `Cards` table's `setID-index`
GSI (converted from a PartiQL `WHERE setID=?` scan on 2026-09-04 — see
`DATA_MODEL.md`), tolerantly unwraps the response the same way
`fetchAllCardSets()` does, and takes `items[0]`. Empty result shows
"these aren't the Droids you're looking for..." in `#errorDiv`;
otherwise calls `populateCardSet(...)` (20 positional args, internal to
`cmsCardSet.js`), which rebuilds the `blogStatus` `<select>`'s options with the correct one
marked `selected`, and fills every other field directly (`setName` and
`year` are populated but `disabled`/`readonly` in the HTML, since
they're the table's actual key and changing them here would mean
editing the wrong item or orphaning the current one), including the
optional Print Run, Key Rookies and Retail Pack Price fields (`printRun || ""`,
`keyRookies || ""` and `retailPrice || ""`, so a set without one shows an empty box rather than
"undefined") and the two Wax Pack fields
(`setWaxPackField()`, which shows the stored key at once and swaps in
the pack's name when the pack list arrives from **Get wax packs**); it
also calls
`updateSeoCharCounts()` so the SEO length counters and the two
auto-sizing textareas fit the loaded text. The body goes into TinyMCE
last, via `tinyEditorReady.then(editor => { editor.setContent(postBody);
fillMiddleImageSizes(editor); })` (`cmsFormUI.js`). `fillMiddleImageSizes()`
exists because middle images saved before the Insert dialog recorded a
size have no `width`/`height`, which makes the live page jump as they
load: for each `.card-middle-img` missing either, it loads the picture,
reads its real size and sets both (a width already present is kept and
the height made proportional). It runs under the editor's undo manager's
`ignore()`, so Ctrl+Z can't strip it again, and it changes only the
open editor: nothing is saved until you click **Update Post**, so a set
needs one open-and-update to be fixed. Images that already have both
attributes, wrap logos and unreachable URLs are left alone. The fetch and `initTinyEditor()` start together in
the same `load` listener, and if the fetch finished first, touching the
editor directly threw before any field was filled ("Houston, we've had
a problem"). `setContent()` also replaces the whole document: the old
`selection.setContent()` inserted at the cursor of the fresh editor's
empty paragraph, which added a `<p>&nbsp;</p>` above and below the body
on every load and scrolled the page down to the editor. Also runs
`fetchCopyrightYear()` (`helper.js`) and
`initTinyEditor('#postBody', { cardImageBlocks: true })`
(`cmsFormUI.js`) — same wrap/middle-image toolbar buttons as
`createCardSet.html`, so a reopened review with old hand-typed wrap/
middle images edits them as plain `<img>` tags (only newly-inserted
images get the new atomic-block behavior) while new inserts use the
guided flow.

**User interactions**:
- "Browse" buttons (Header/Footer Image Name) → same
  `browseCardSetImage()`/`openImageBrowser()`/`fetchImageList()`/
  `renderImageList()`/`uploadNewImage()` flow, with the same processing
  and the same `cmsImagePicker`/`cmsImageUploader` Lambdas, as
  `createCardSet.html` (`cmsImageBrowser.js`), writing the filename into
  the target field.
- **Image previews** — same as `createCardSet.html` above; here
  `populateCardSet()` also calls `showCardSetImagePreview()` for both
  fields once the set loads, so the current images show straight away.
- **Insert wrap image / Insert middle image / Insert Best of The Set
  Awards** — same toolbar buttons and flow as `createCardSet.html`
  above. The edit page has no skeleton: a loaded review keeps its own text.
- **SEO Generate buttons, length counters and textareas** — identical
  to `createCardSet.html` above (the functions live in `cmsFormUI.js`
  and read the form by element id, so both pages share them). Here the
  Set Name and Release Year boxes are read-only but still have values,
  so the generators work as soon as the set loads.
- Wax Pack and Second Wax Pack → the same type-ahead as on
  `createCardSet.html` (see there); clearing a field and saving removes
  the stored link.
- "Update Post" button → `updateCardSet(blogStatus,
  seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets,
  stars, formats, year, headerImgName, footerImgName, mfg, printRun,
  keyRookies, retailPrice, waxPack, waxPack2)`
  (`cmsCardSet.js`) — an `async` function whose only client-side check,
  since 2026-10-30, is the SEO Friendly URL (`seoSlugProblem()`: present
  and URL-safe, else `cmsAlert()` and refocus, nothing sent); the rest
  has no validation, same reasoning as `updateBlogPost()` (pre-populated
  from a valid record). The `updateCardSet` Lambda repeats the slug check
  and, for a live set, rejects a slug another live set already uses. A
  successful save also starts a site build through the `Cards` stream
  (see `REVIEW_PAGES.md`), so the set's page and sitemap entry update about
  three minutes later. Sets the
  submit button state, reads
  `stripEditorOnlyMarkup(tinymce.get("postBody").getContent())`, then
  calls **Update card set**, fronted by the `updateCardSet` Lambda
  (`Lambdas/updateCardSet/`), which also stamps the item's `updatedAt`
  with the current time on every save — the date the sitemap generator
  publishes as the review's `<lastmod>` — and whose response shape isn't
  reliable (plain string / `{message}` / `{body}`, itself either a JSON
  string or plain text), so the handler tolerantly unwraps all of them
  into a single `message`, defaulting to `"Update complete."` **only**
  when `response.ok` is actually true (an unrecognized shape on a
  genuine failure never gets shown as a false success). `await
  cmsAlert(message)` always runs; the redirect to `pickCardSet.html`
  only fires when `response.ok`.
- "Preview" button exists so an editor can see how the review will
  look on the live site before actually saving it →
  `openPreview()` (`cmsCardSet.js`) — reads the current (possibly
  unsaved) form field values plus
  `stripEditorOnlyMarkup(tinymce.get("postBody").getContent())` (the
  strip matters here too, not just on save, since a freshly-inserted
  wrap/middle image is still marked non-editable at preview time), and
  calls `renderPreview(...)` (internal to `cmsCardSet.js`), which
  renders into `#previewContainer` via `buildCardSetMarkup()`
  (`helper.js`) — the **same** builder the live site's
  `displayCardSet()` uses (since 2026-09-28; before that the preview
  kept its own table-based copy of the markup, which had drifted from
  production — see `FRONTEND.md`'s "Card set markup is shared with the
  CMS preview") — then shows `#previewModal` and calls
  `startPreviewEditor()`, which makes the review text editable in place
  (see the next bullet). **Purely client-side —
  no API call**, since the whole point is previewing changes that
  haven't been saved yet. The set-details grid, author line (now
  including the publish date), body and footer block match the live
  page exactly, including the Checklist row when the set has one.
  Remaining, deliberate differences from the real page:
  - The publish date and `hasChecklist` aren't form fields, so
    `fetchCardSetByID()` stashes the loaded record's `now` and
    `hasChecklist` in module-level variables (`_loadedSetDate`,
    `_loadedSetHasChecklist`) for `renderPreview()` to read.
  - The Checklist link renders without its `onclick`
    (`interactive: false`), since `openChecklistModal()` lives in
    `wax.js`, which this page doesn't load.
  - It hardcodes the S3 `img/cards/` URL prefix rather than reading
    the record's actual `headerImg`/`footerImg` prefix fields.
  - Pagination controls and the vote widget aren't rendered — they're
    live-site interactions, not review content.
- Clicking the review text in the preview → edit it in place, with a
  formatting bar docked at the top of the modal. `startPreviewEditor()`
  (`cmsCardSet.js`) wraps the review cell's contents in `div#previewBody`
  (TinyMCE can only go inline on a block element, not a table cell) and
  starts `initPreviewEditor()` (`cmsFormUI.js`) on it: an inline TinyMCE
  with a text-only toolbar (undo/redo, Styles, bold, italic, alignment,
  lists, link; no image or source-code buttons, which stay in the main
  editor). Its toolbar is docked in `#previewToolbar`
  (`fixed_toolbar_container`) and its menus open inside the modal
  (`ui_container`), because TinyMCE's floating UI would otherwise render
  behind the modal. Only the review text is editable; the rest of the
  preview is built from form fields. No API call.
- Close preview (`×`, or Escape when no TinyMCE menu or dialog is open)
  → `closePreview()` (`cmsCardSet.js`) — if the preview editor's content
  changed, copies it into the main `#postBody` editor as one undo step
  (`undoManager.add()` first snapshots the pre-preview text, because the
  page loads the review without an undo level), removes the preview
  editor, hides the modal and clears `#previewContainer`. Update then
  saves the main editor as usual. `createCardSet()`/`updateCardSet()` read
  that editor with `tinymce.get("postBody")` rather than
  `tinymce.activeEditor`, which means "last focused" and could now be the
  preview's editor.
- "Delete Set" button → `deleteCardSet(setID, setName, year)`
  (`cmsCardSet.js`) — `await cmsConfirm("Delete this card set? This
  cannot be undone.")` first. If confirmed, calls **Delete card set**,
  fronted by the `deleteCardSetHandler` Lambda
  (`Lambdas/deleteCardSetHandler/`), which deletes the `Cards` item
  keyed on `setName`+`year`, guarded by a `ConditionExpression`
  requiring `setID` to also match, same safety-check pattern as
  `deleteBlogPost()`. On success: `await cmsAlert(result.message)` then
  redirect to `pickCardSet.html`; on error: `await
  cmsAlert("Error deleting card set.")`.

## `cms/uploadChecklist.html`

This page's whole job is turning a checklist PDF into structured
`Checklists` table rows an editor can trust — parse the PDF, let the
editor review/correct every row by hand (since PDF text extraction is
never perfectly reliable), then save.

**What loads**: `auth.js` and an inline `window load` listener
(`fetchCopyrightYear()` only) in `<head>`; then `checklistUpload.js`,
`helper.js` after `</head>`, in that order.

**On `DOMContentLoaded`** (registered inside `checklistUpload.js`
itself, separately from the page's own `window load` listener): wires
up the upload/parse modal's full interaction set — open/close, file
selection (via input or drag-and-drop), and the Parse button — all
guarded by `if (!importLink) return;` so this same script can safely
load on a page without the modal present.

**User interactions**:
- "Upload Checklist PDF..." link → opens the modal
  (`resetModal()` + `overlay.style.display = "flex"`).
- Selecting/dropping a file → `handleFileSelected()` — rejects anything
  that isn't a PDF by MIME type or `.pdf` extension (inline modal
  feedback, not `cmsAlert`), otherwise enables the Parse button.
- Cancel / clicking the backdrop → closes the modal and resets it.
- "Parse" button is the call that turns the raw PDF into editable rows
  → `parseChecklistPdf(file, {...})` — reads the file as base64 via
  `FileReader` (`readFileAsBase64()`, stripping the
  `data:...;base64,` prefix), then calls **Parse a checklist PDF**,
  fronted by the `parseChecklistPdf` Lambda
  (`Lambdas/parseChecklistPdf/`, the one Lambda in this repo needing a
  real `pdf-parse` dependency, hence the .zip deploy treatment — see
  `LAMBDA_FUNCTIONS.md`), with the Authorization header. This Lambda
  **never writes to DynamoDB itself** — it's purely parse-and-return,
  which is exactly why the review step below exists: a bad parse can
  be corrected in the browser before anything is actually saved. On
  success: fills `#checklistSetName`/`#checklistInsertSetName` (labelled
  "Insert / Extended Set Name") from the response, clears the
  `#checklistExtendedSet` checkbox, calls `renderChecklistTable(cards)` — which builds one
  editable `<tr>` per card via `buildChecklistRow()` (Card #/Player
  Name/Notes text inputs plus a per-row delete button, each value
  escaped via this file's own narrower `escapeAttr()`, not the shared
  `escapeHtml()` in `helper.js` — see `FRONTEND.md`) — shows
  `#checklistReviewSection`, sets a status message (mentioning the
  `skippedDuplicates` count when non-zero), and closes the modal. On
  error: shows the error as inline modal feedback instead of closing
  it.
- "+ Add Row" button → `addChecklistRow()` — appends one more blank
  editable row, for a card the PDF parser missed entirely.
- Per-row delete (`×`) button → removes that `<tr>` directly from the
  DOM — no confirmation, no API call, since nothing has been saved yet
  at this point; deleting a row here is just discarding a mistaken
  parse result, not destroying real data.
- "Save to DynamoDB" button is the call that actually commits the
  reviewed checklist → `saveChecklist()` (`async`) — sequential
  validations, each `await cmsAlert(...)` + early return: Set Name
  non-blank, the Extended Set box not ticked without a name,
  `collectChecklistRows()` yields at least one row, every
  collected row has both a Card # and a Player Name. Sets the Save
  button to a "Saving..." state, then calls **Save a reviewed
  checklist**, fronted by the `saveChecklist` Lambda
  (`Lambdas/saveChecklist/`), with the Authorization header, body
  `{setName, insertSetName, extended, cards}` (`extended` is the state of the
  "Extended Set" checkbox; ticking it without a name is caught client-side
  with an alert). This Lambda uses full-replace
  semantics scoped to the exact group being saved (main set, or one
  specific insert set) — it deletes every existing `Checklists` item in
  that group before writing the new set, so re-uploading a corrected
  PDF for the same set cleanly replaces the old data rather than
  merging with it. It also flips `hasChecklist: true` on the matching
  `Cards` item — see `DATA_MODEL.md` — which is what makes the
  "Checklist" link appear on `waxReviews.html` for this set. On
  success: `await cmsAlert(data.message)` (which may carry a
  `Warning:` suffix if the checklist saved but its `Cards`-linking step
  failed — see `LAMBDA_FUNCTIONS.md`'s `saveChecklist` entry, meaning
  the checklist data is safely stored but won't show a link on the
  live site yet) then a full-reload redirect back to
  `cms/uploadChecklist.html` itself, ready for the next upload. On
  error: `await cmsAlert(data.error)`. A `.finally()` resets the Save
  button's label/color regardless of outcome.

**Deleting a checklist** (the "Delete Checklist..." button beside the
upload link, which opens the `#checklistDeleteOverlay` modal) exists
because the full-replace semantics above are
scoped to one *group* — so saving under a changed `insertSetName`
writes a new group and strands the old one, with no way to reach it
from the CMS. Before this section there was no delete path at all: the
only `DeleteRequest` in the codebase was the one inside
`saveChecklist`'s own replace step, and that endpoint rejects an empty
`cards` array, making "replace with nothing" inexpressible.

- "Delete Checklist..." link → opens the modal: resets it (clears the field, status, results and any open suggestion list) and focuses the Set Name input, so the type-ahead is usable straight away. Close, or a click on the dark backdrop, hides and resets it the same way — the same open/close behaviour as the upload modal. Escape inside the field only closes the suggestion dropdown, not the modal. The modal's results list scrolls on its own (`max-height`), so a set with many insert groups never pushes the Close button off the screen.
- Typing in the Set Name input → `onDeleteSetNameInput()` (`checklistUpload.js`) — a type-ahead, so a long punctuated name like "2006-07 McDonald's Upper Deck Ice Heroes" doesn't have to be typed exactly. On the **first** keystroke past two characters, `loadCardSetNameIndex()` builds the suggestion list by calling **Get all live card sets (for the edit picker)** (`getCardSets`) and **Get all staged (draft) card sets** (`getStagedCardSets`) in parallel, each with the Authorization header, and keeping only sets whose `hasChecklist` flag is set — so every suggestion has something to delete. The index comes from `Cards` rather than `Checklists` deliberately: this section manages the checklists of real card sets, and orphaned checklists are already surfaced by the Checklist Integrity Check on the Dashboard. Staged sets are included so a checklist uploaded while its review is still staged can be reached; that is why `getStagedCardSets` now projects `hasChecklist` (see `LAMBDA_FUNCTIONS.md`). The index is cached in memory for the page load — built at most once, and not at all if the field is never touched, since most visits here are uploads. If one endpoint fails the other's names still populate the list. Picking a suggestion (click, or ArrowDown/Enter) fills the input and runs the load below; suggestions are built with `textContent`, not `innerHTML`, because set names contain apostrophes. The field stays free text, so a set whose flag is stale — a checklist that saved but whose `Cards`-linking step failed — isn't suggested but can still be typed by hand. When a delete removes a set's last group, that set is also spliced out of the cached index (`removeFromSetNameIndex()`), so it stops being suggested.
- Picking a suggestion, or Enter in the field with no suggestion highlighted → `loadChecklistGroups()`. There is no Load button: picking a set is the action. The first time a set is loaded on this page it GETs
  **Get a checklist by set name** (`getChecklistBySetName`), the same
  *public, unauthenticated* read endpoint `waxReviews.html`'s checklist
  modal uses. Reused deliberately rather than adding a CMS-only list
  endpoint: enumerating groups is a read of already-public data, so it
  needs no auth and no new Lambda. Groups the returned rows by
  `insertSetName || MAIN_SET_LABEL` ("Main set") and renders one row per group with
  its card count (an Extended Set's row is marked "(extended set)", from its items' `type`) and a Delete button, under a status line reading "Found N Checklists for the <set> set" (N counts every group, the main set included). The groups are kept in memory per set (`checklistGroupsBySet`), so picking the same set again later in the page's life — even after closing and reopening the modal — re-renders from memory with no second request. That one GET passes `cache: "reload"`: the endpoint sends `Cache-Control: max-age=1800` for the public page, and the browser would otherwise answer from a copy up to 30 minutes old. A misspelled or unknown set name
  reports "no checklist found" rather than rendering an empty list, so
  a typo can't look like a set with nothing in it.
- Per-group "Delete" button → `deleteChecklistGroup(button)` — reads
  `data-set-name`/`data-insert-set-name` off the button via `dataset`
  rather than an interpolated `onclick`, because real set names contain
  apostrophes ("2006-07 McDonald's...") which would break the attribute
  — the same reason `wax.js`'s checklist link and vote buttons do it.
  Gated on `await cmsConfirm(...)` ("Delete the "<insert>" checklist from the <set> set? This cannot be undone!", or "the main checklist" for the main set); cancelling sends no request at all.
  On confirm, POSTs to **Save a reviewed checklist** — the same
  `saveChecklist` endpoint — with body
  `{setName, insertSetName, cards: [], confirmDelete: true}` and the
  Authorization header. `confirmDelete === true` is the only way past
  that non-empty-`cards` guard, which otherwise protects every
  checklist on the site from a malformed parse arriving empty. The
  Lambda clears `hasChecklist` on the `Cards` item **only** if the set
  has no groups left, so deleting one insert set out of several leaves
  the live "Checklist" link working — see `LAMBDA_FUNCTIONS.md`.
  Checks `response.ok` before reporting success (unlike
  `deleteCardSet()`/`deleteBlogPost()`, which show "deleted." even on a
  404/500), then removes that group from the in-memory list and
  re-renders — it does not re-query. An immediate re-read proved
  unreliable: the read is eventually consistent, so it could still
  return the rows just deleted. Because the list is only edited after
  `response.ok`, a failed delete leaves the group in place.

## Site health checks (on the Dashboard)

The Dashboard's Site health panel (until December 2026 the separate
`cms/admin.html` page): a growing collection of self-service, on-demand
checks. Nothing here runs on load; each check runs only when its own
button is pressed, since each is relatively expensive (see below) and
there's no value in running them on every visit. What the page loads
is under "`cms/wlcms.html` — the Dashboard" above.

Every row's **Run** button calls `runDashboardCheck(key)`
(`cmsDashboard.js`), which labels the button "Running…" and awaits the
check's own function below; the check disables and re-enables the
button itself. The row's summary (a `role="status"` line) is only
written when the result is in: when a check finishes, `adminTools.js`
calls `reportCheck(key, problems)` → `reportCheckResult()`
(`cmsDashboard.js`), which stores `{ at, problems }` in localStorage
(`cmsHealthChecks`), unhides the row's Details and paints "Last run Dec
14 · All clear" or "· N problems". An error reports `null`: "Last run
failed", not stored. The detailed progress and results go to the
check's own status line and results area inside Details, as before.

**User interactions**:
- "Run all checks" exists to run the whole panel in one go →
  `runAllHealthChecks()` (`cmsDashboard.js`, `async`) — disables its
  button, then awaits `runDashboardCheck()` for each check below in turn (broken images, alt and
  size, review pages, checklist integrity), never in parallel, so the
  image checks' many `getCardSetsByYear` calls don't land on the
  throughput-capped `Cards` table at the same time as another check's.
  It only runs the checks: the orphaned-checklist Delete still needs
  its own confirmed click.
- "Run" (Broken images) exists to catch images that 404 on
  the live site (a deleted/moved S3 object, a typo'd filename) before a
  visitor stumbles onto one → `runBrokenImageCheck()`
  (`adminTools.js`, `async`) — disables its button, clears prior
  results, then:
  1. `collectBlogImageCandidates()` loops `ADMIN_BLOG_TYPES = [1, 3, 4,
     5, 99]` and calls **Get all blogs of a given type** once per type
     (5 calls total, same `getBlogs` Lambda `PUBLIC_PAGE_FLOWS.md`
     traces for the public blog pages) — defensively checks
     `res.ok`/`Array.isArray` per call and collects a `fetchErrors`
     message instead of throwing if one comes back malformed (e.g.
     under DynamoDB throughput exhaustion). For every blog: the `img`
     field is a candidate when `hasRealImageFilename()` says it's a
     real filename (not the literal `"none"` sentinel, and not a bare
     S3 prefix with no filename after it — see `DATA_MODEL.md`), plus
     any `<img src>` found inside `postBody` via `DOMParser`.
  2. `collectCardSetImageCandidates()` gets every live set from
     `fetchAllCardSets()`, which loops every `blogCat`/`pageName`/
     year combination in `categoryRanges` (`helper.js`, skipping the
     `2004|mcd` lockout-redirect combo) and calls **Get card sets by
     year** once per year (the same `getCardSetsByYear` Lambda
     `PUBLIC_PAGE_FLOWS.md` traces for `waxReviews.html`) — same
     defensive `fetchErrors` handling. The Image Alt & Size Check below
     shares `fetchAllCardSets()` rather than repeating that loop. For every set: `headerImg +
     headerImgName` and `footerImg + footerImgName` (when present) plus
     any inline `postBody` images are candidates.
  3. Candidates are deduplicated by URL (many sets/posts can share the
     same header image, so this avoids re-checking the same URL many
     times), then `testImageLoads()` loads each distinct URL as a real
     `new Image()` (`onload`/`onerror`, with a 15s timeout safety net
     so one stalled request can't hang the whole check) in batches of 8
     concurrent.
  4. Renders a table of broken URLs with which page/set/post referenced
     each, plus any `fetchErrors` as a separate non-fatal list.

  This single check makes by far the most total API calls of anything
  on the site — potentially dozens in one run, which is exactly why
  it's gated behind a manual button rather than running automatically.
- "Run" (Image alt text & sizes) exists because the images inside
  a review's body are typed in by hand through the editor: they can be
  saved with no alt text (an accessibility and image-search loss) or
  with no `width`/`height` (the page jumps as the picture loads)
  → `runImageAltCheck()` (`adminTools.js`, `async`) — gets every live
  set from `fetchAllCardSets()`, parses each `postBody` with
  `DOMParser` and runs every `<img>` through `auditInlineImage()`, which
  flags: an empty `<img>` tag with no `src`, missing alt text, alt text
  that looks like a filename, a missing `width` or `height` (an
  attribute or an inline style counts), and a non-WebP file. Results
  are a table of set, image filename and problem. Header and footer
  images aren't checked: `buildCardSetMarkup()` writes their markup. A
  GIF or SVG logo is flagged as "not WebP" by design and is usually fine.
- "Run" (Review pages deployed, added 2026-10-30) exists because each
  review's `/reviews/<slug>/` page is generated by an Amplify build that
  a CMS save starts, so a failed build leaves a live set with no page
  → `runReviewPagesCheck()` (`adminTools.js`, `async`) — calls
  `GET_PUBLIC_CARD_SETS_URL` (**Get all live sets (public)**, the full
  `getPublicCardSets` list) once, then for each set (ordered by year and
  name) lists it as "No SEO Friendly URL" if it has no `seoURLSlug`,
  otherwise sends a `HEAD` request to `/reviews/<slug>/` and lists it as
  "Page not deployed (HTTP 404)" on a non-OK answer. All sets present
  gives "all N live set(s) have a review page". The requests go to the
  site itself, one at a time (about 60), so it takes a few seconds. A
  miss right after saving a set is normal for about three minutes; one
  that persists means the build failed, and the Amplify build email names
  the step. See `REVIEW_PAGES.md`.
- "Run" (Checklist integrity) exists to catch checklists
  whose `setName` matches no `Cards` review — the `setName` is the only
  link between the two tables, and nothing enforces it, so a typo, a
  renamed review or a deleted review silently leaves an **orphaned
  checklist** (it still feeds Player Search, but its `waxReviews.html`
  "Checklist" link can never appear)
  → `runChecklistIntegrityCheck()` (`adminTools.js`, `async`) — calls
  **Search players by name** in its `audit=1` mode (the same
  `searchPlayerName` Lambda `PUBLIC_PAGE_FLOWS.md` traces for
  `playerSearch.html`, repurposed here for a data-integrity check
  rather than an actual name search) with `cache: "reload"` so a re-run
  after a delete isn't served from the endpoint's 30-minute cache. The
  response's `orphans` list has one entry per orphaned **checklist**
  (a set's main set, insert set or extended set), each with its set
  name, group name, type and card count. A staged review counts as a
  parent, so only a set with no `Cards` item at all is orphaned. The
  page shows one checkbox row per checklist, e.g. "1990-91 Topps - Team
  Scoring Leaders (21 cards)", and a **Delete** button that stays
  disabled until something is ticked. Delete asks through `cmsConfirm()`
  (the red "cannot be undone" modal, naming every checklist and the
  total card count), then calls **Save checklist** with `confirmDelete`
  once per ticked checklist, sequentially, each with the Cognito token
  from `getAuthToken()` — the same request `uploadChecklist.html`'s
  Delete modal makes. A checklist that deletes disappears from the list;
  one that fails stays listed, the rest still run, and a final
  `cmsAlert()` reports the counts and the failures (retrying is safe).
  Only the ticked checklists are touched: a delete matches that group's
  sort-key prefix (`INSERT#<name>#` or `MAIN#`) and nothing else. If
  the Lambda predates `orphans`, the page falls back to a plain list of
  set names with no checkboxes.

## `cms/smsAdmin.html`

The "Autobus Messaging Platform" — a completely separate tool from the
cardStack CMS above, for broadcasting SMS messages to a cycling club's
subscriber list via Twilio. Its flow is: compose a message (with
live character/segment stats, since SMS billing is per-segment),
optionally manage the subscriber list, then send.

**What loads**: `auth.js` in `<head>`; `helper.js` then `adminSMS.js`
in `<head>` (relocated from the end of `<body>` during the 2026-09 CMS
HTML cleanup pass — `adminSMS.js`'s own top-level code is now wrapped
in a `window load` listener specifically so this relocation didn't
break it; see `FRONTEND.md`). No TinyMCE (this tool has no rich text —
an SMS message is plain text by definition). **No `#copy` footer
element exists on this page at all** — unlike every other page on the
site, `smsAdmin.html` has no copyright footer, so nothing calls
`fetchCopyrightYear()` here either.

**On `window load`** (top-level code in `adminSMS.js`, now deferred to
this event rather than running the instant the script tag is reached):
pre-fills the message textarea with `"Autobus Cycling Club:\n"`,
attaches `sendBtn`'s click handler to `sendBroadcast`, wires
`updateSmsStats()` to the textarea's `input` event and the GSM-Safe
Mode checkbox's `change` event and calls it once immediately to
initialize the counter, and separately wires up the open/close/
drag-and-drop handlers for all four modals (bulk import, help, add
subscriber, list all subscribers) — all of this setup work has to happen after the DOM
exists, which is exactly why it's gated behind `window load` rather
than running as bare top-level code.

**User interactions**:
- Typing in the message textarea, or toggling GSM-Safe Mode →
  `updateSmsStats()` exists because SMS billing is per-segment and the
  segment size depends on the character encoding, so an editor needs
  to see the cost implication of what they're typing in real time —
  if GSM-Safe Mode is checked, first rewrites curly quotes/em-dashes/
  ellipses to plain ASCII via `applyGsmSafeMode()` (since those
  characters force the more expensive Unicode encoding). Checks every
  character against a hardcoded `GSM_7` character set to decide GSM-7
  (160 chars/segment, 153/segment once multi-segment) vs Unicode
  (70/67) encoding, computes the segment count, and turns the counter
  red/bold once the message exceeds 160 characters as a visual warning
  that it's about to split into multiple (separately billed) segments.
  Purely client-side, no API call.
- "Send" button is the actual broadcast trigger →
  `sendBroadcast(event)` (`async`) — `mode` is `"test"` or `"live"`
  from the Test Mode checkbox. If `mode === "live"`: `await
  cmsConfirm("⚠️ LIVE MODE...")` first, aborting if cancelled — see
  `CLAUDE.md`'s "Testing safety" section for why this confirmation path
  must never be triggered outside a deliberate, human-confirmed real
  send. Validates the message is non-blank (`await cmsAlert(...)`).
  Shows the spinner overlay, then calls **Send broadcast**, fronted by
  the `sendAlertHandler` Lambda (`Lambdas/sendAlertHandler/`), with the
  Authorization header, body `{message, mode}`. Per that Lambda's own
  logic (documented on Confluence's pre-repo "AMP SMS - Platform Core"
  page): `mode: "live"` scans the real `Subscribers` table, `mode:
  "test"` scans the separate `SubscribersTest` table instead, and
  either way only records with `status = "subscribed"` are messaged —
  sends are sequential (one SMS at a time via Twilio, not parallel),
  each wrapped in its own try/catch, so one recipient's failure doesn't
  abort the rest of the broadcast. On success: renders a per-recipient
  results table (name/phone/status/error) plus a summary row
  (success/failure counts), then resets the textarea back to the
  template and re-fires `updateSmsStats()`. On network error: shows a
  single red error row instead. `finally`: hides the spinner regardless
  of outcome.
- "...bulk import" nav link → opens the bulk-import modal
  (`resetModal()`) — this exists for the once-a-year task of loading a
  fresh subscriber list from the club's sign-up data. As of 2026-09-19
  this uploads the club sign-up form's raw CSV export directly, with
  the Lambda doing all the parsing/mapping — see `CMS_GUIDE.md`'s
  "Bulk-import data prep — no longer needed" section for what this
  replaced.
- Selecting/dropping a `.csv` file → `handleFile()` — validates the
  extension and reads it as raw text only, with no client-side parsing
  or validation (the Lambda is the sole parser); on success enables the
  Upload button and shows an approximate record count (inline modal
  feedback, not `cmsAlert`).
- "Upload" button (inside the bulk-import modal) → `await
  cmsConfirm("⚠️ This will delete ALL existing subscribers...")` first,
  since this is a full-replace operation, not an additive import. If
  confirmed, calls **Bulk import subscribers**, fronted by the
  `bulkSubscriberUpload` Lambda (`Lambdas/bulkSubscriberUpload/`),
  with the Authorization header, body `{ csvContent }` — the raw CSV
  text. The Lambda parses/validates the whole file, mapping only the
  "Name"/"Your mobile number" columns and normalizing the phone number
  to E.164, before truncating and reimporting — see
  `LAMBDA_FUNCTIONS.md`'s `bulkSubscriberUpload` section for the full
  mechanism, including how a row with a missing name or bad phone
  number is skipped and reported rather than blocking the import. Which
  table it truncates and reimports into is set via the Lambda's
  `TABLE_NAME` environment variable rather than hardcoded in its source
  — worth checking the Console if it's ever unclear whether a bulk
  import will hit `Subscribers` or `SubscribersTest`. On success: shows
  `deletedCount`/`importedCount` plus any `skippedRows`, swaps the
  Upload/Cancel buttons for a Close button. On error: shows the message
  inline, re-enables Upload.
- "...add subscriber" nav link → opens the add-subscriber modal and
  focuses the name field — this exists for adding one person
  mid-season, without needing a full bulk-import re-run.
- "Add" button (inside that modal) → starts **disabled** (faded, like
  Parse/Upload before a file is picked) and only enables once both name
  and phone have non-blank text — `updateAddSubscriberSaveState()` runs
  on every keystroke in either field, on open/reset, and after a failed
  save (so a retry is possible without retyping). Its click handler
  still re-checks both fields via **inline feedback**
  (`showAddSubscriberFeedback()`) as a backstop — this is the one CMS
  form on the whole site whose validation uses
  neither `cmsAlert()` nor `cmsConfirm()`, since only the two genuinely
  destructive actions on this page (live send, bulk replace) were ever
  converted to `cmsConfirm()`. Calls **Add a single subscriber**,
  fronted by the `subscribeHandler` Lambda
  (`Lambdas/subscribeHandler/`), with the Authorization header, body
  `{firstName, phoneNumber}`. The Lambda normalizes several common
  phone formats (bare 10-digit, 11-digit with leading `1`,
  already-E.164, human-formatted) to E.164 server-side, so the editor
  doesn't have to type a specific format, and rejects an unparseable
  number with `400`; it also uses `ConditionExpression:
  attribute_not_exists(phoneNumber)` to reject a duplicate with `409`
  rather than silently overwriting an existing subscriber. On success:
  shows a confirmation, swaps Save/Cancel for Close. On error (e.g.
  that 409 duplicate case): shows `json.error` inline.
- "...list all subscribers" nav link → `openListSubscribersModal()`
  (`adminSMS.js`) exists because there was no way to see who is on the
  list. It opens the modal at once with a "Loading..." line, then calls
  **List all subscribers**, fronted by the `listSubscribers` Lambda
  (`Lambdas/listSubscribers/`), with the Authorization header (a
  Cognito Authorizer protects the route: it returns phone numbers).
  The Lambda scans the live `Subscribers` table only and returns every
  record; `renderSubscriberList()` builds the rows with `textContent`,
  not HTML strings, so a name can't inject markup, and writes the
  summary ("5 subscribers: 3 subscribed, 1 unsubscribed"). A record with
  no name shows "(no name)", a number that isn't `+1` and ten digits is
  shown as stored, and a status other than the two known values gets a
  neutral badge. It fetches fresh on every open (no cache); a counter,
  bumped on every open and close, makes a response that arrives after
  the modal was closed or reopened get ignored. Empty list, HTTP error
  and network failure each show their own message instead of a blank
  table. Close, Escape and a backdrop click all dismiss it. The `status`
  shown is our own mirror of who we ask Twilio to text, not Twilio's
  opt-out list. No write happens from this modal.
- "...user guide" nav link → opens the help modal — static in-page
  content, no API call.
- Every modal's Cancel/Close button, or a click on its own dark
  backdrop, closes that modal.

**Notable**: all four endpoints this page calls are deployed to the
API Gateway `prod` stage, like the other newer endpoints (the public
"Get all live sets", the ticker endpoints and the wax pack endpoints);
the older ones are on `dev`. See `ARCHITECTURE.md`.

## Wax pack pages — `cms/newWaxPack.html`, `cms/pickWaxPack.html`, `cms/waxPackEdit.html`

These three pages exist to keep the `WaxPacks` table filled, which is
everything The Wax Museum (`waxMuseum.html`) shows. All load
`scripts/cmsWaxPack.js` and `helper.js`; the two form pages also load
`cmsImageBrowser.js` and `cmsImageProcessor.js` for the image
pickers, and `cmsFormUI.js` for the notes counters (`initCharCount()`,
refreshed by `refreshCharCounts()` when the edit page fills the form). Field rules and the image processing are in `CMS_GUIDE.md`'s
"Wax packs".

- **`pickWaxPack.html`** — `initPickWaxPackPage()` calls **Get wax packs
  (public)** (`getWaxPacks` Lambda, a `Scan` of `WaxPacks`, fetched with
  `cache: "no-store"` so a fresh save shows) and lists every pack as a
  link to `waxPackEdit.html?year=&packKey=`.
- **`newWaxPack.html`** — `initNewWaxPackPage()` builds the empty form
  and fills its review dropdown from **Get all live sets (public)**
  (`getPublicCardSets`). **Save** (`submitWaxPack()`) calls **Save a wax
  pack** (`saveWaxPack` Lambda, a conditional `PutCommand` that refuses
  to overwrite an existing key) with the Cognito token, then returns to
  the pick list.
- **`waxPackEdit.html`** — `initEditWaxPackPage()` loads the packs and
  the review list in parallel, finds the one matching the URL's `year`
  and `packKey` (or shows an error), and fills the form. **Save** sends
  the same request with its `packKey`, which the Lambda turns into a
  conditional update that 404s if the item is gone; **Delete**
  (`deleteWaxPack()`, after `cmsConfirm()`) calls **Delete a wax pack**
  (`deleteWaxPack` Lambda).
- **Browse** (either image) opens the shared image browser on S3
  `img/wax-packs/`; a new upload is cropped, whitened and converted to
  WebP in the browser before the presigned upload.

## Sportspicks pages — `cms/newSportspick.html`, `cms/pickSportspick.html`, `cms/sportspickEdit.html`

These three keep the `Sportspicks` table filled. The public page that
shows it, McFarlane's Garage (`mcfarlanesGarage.html`), is in
`PUBLIC_PAGE_FLOWS.md`; it was a fourth CMS page, the dark-deployed
`cms/mcfarlanesShelf.html`, until it went public on 2026-11-14. The
three pages load `scripts/cmsSportspicks.js` and `helper.js`. The two
form pages add `cmsImageBrowser.js`, `cmsImageProcessor.js` and
`cmsFormUI.js` (the Notes counter, and the edit page's Cancel button).
Field rules and the image processing are in `CMS_GUIDE.md`'s
"Sportspicks figures".

- **`pickSportspick.html`** — `initPickSportspickPage()` calls **Get
  sportspicks (public)** (`getSportspicks` Lambda, a `Scan` of
  `Sportspicks`, with `cache: "no-store"`) and lists every figure under a
  heading per release year, each a link to
  `sportspickEdit.html?releaseYear=&figureKey=`.
- **`newSportspick.html`** — `initNewSportspickPage()` builds the empty
  form, then loads every figure only to fill the Series suggestions.
  **Save** (`submitSportspick()`) calls **Save a sportspick**
  (`saveSportspick` Lambda, a conditional `PutCommand` that refuses to
  overwrite an existing key) with the Cognito token, then returns to the
  CMS home.
- **`sportspickEdit.html`** — `initEditSportspickPage()` loads every
  figure, finds the one matching the URL's `releaseYear` and `figureKey`
  (or shows an error), and fills the form with the year locked. **Save**
  sends its `figureKey`, which makes the Lambda's write a conditional
  update that 404s if the figure is gone; **Delete**
  (`deleteSportspick()`, after `cmsConfirm()`) calls **Delete a
  sportspick** (`deleteSportspick` Lambda). Both return to the pick list.
