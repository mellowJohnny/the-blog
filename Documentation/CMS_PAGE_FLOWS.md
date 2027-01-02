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
page below. The pages added in December 2026 (Checklists, Images and the
three Money Wax pages) have their own sections after the upload
checklist page. The old 1592-line `scripts/cms.js` no longer exists — it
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

Nineteen cardStack pages (the Dashboard, every list, edit and create
page, and Images) share the shell described in `CMS_GUIDE.md`'s "The
cardStack shell": a header bar, the left rail and the working area. Each
loads `scripts/cmsShell.js` and calls `renderCmsShell("<pageId>")` from
its `window load` handler, which:

- writes the rail into `#cmsRail` from the fixed `CMS_RAIL` list, marks
  the current entry with `aria-current="page"`, and renders each headed
  section as a `<details>`: open unless `localStorage.cmsRailCollapsed`
  lists it, and always open when it holds the current page;
- adds a `toggle` listener per section that saves its open or collapsed
  state to `cmsRailCollapsed` (ignoring the one `toggle` a section fires
  as it's inserted open, so a section opened only for the current page
  keeps its saved state);
- calls `initCmsHints()` for the form-field toggletips (below);
- paints the rail counts from `localStorage.cmsRailCounts` if they're
  under an hour old and complete, otherwise `refreshCmsRailCounts()`
  fetches them all at once: **Get all live sets (public)** →
  `getPublicCardSets` (card sets and the Checklists count, live sets
  flagged `hasChecklist`), **Get all staged (draft) card sets** →
  `getStagedCardSets` (with the token), **Get Money Wax (public)**,
  **Get wax packs (public)**, **Get sportspicks (public)** and **List
  images in the bucket** → `cmsImagePicker`, each with `cache:
  "no-store"`. A failed source leaves its count blank and nothing is
  stored. List pages overwrite their own count with the total they just
  loaded (`setCmsRailCount()`); creates and deletes clear the stored
  counts (`clearCmsRailCounts()`).

**Field toggletips**: on a page with any `button.cms-hint-btn`,
`initCmsHints()` imports `scripts/vendor/interestfor.min.js` if the
browser lacks `interestfor` (so hover and focus open the hint; the
button's `popovertarget` handles click everywhere), keeps each button's
`aria-expanded` in step with its popover through a capturing `toggle`
listener, and where `popover="hint"` isn't supported (Safari) switches
a hint to `popover="auto"` as it opens, so a clicked hint still closes.

Every rail and header link is an ordinary `<a href>` navigation. The
per-page sections below say "the shell" rather than repeating this.
`rinkRunner.html`, `smsAdmin.html` and `whatsItWorth.html` don't use the
shell.

## `cms/wlcms.html` — the Dashboard

The landing page after Cognito login. Its job is to start the day's
work: links to every create page, a list of what was saved most
recently (so you can pick up where you left off), a shared To Do list,
and the on-demand site-health checks (formerly the separate `admin.html`).

**What loads**: `auth.js`, `cmsBlog.js`, `adminTools.js`,
`cmsDashboard.js`, `cmsTodo.js`, `cmsShell.js`, `helper.js`. Nothing here calls
`cmsBlog.js` directly: `adminTools.js` needs its `BLOG_TYPE_LABELS`
constant. `adminTools.js` also leans on `getAuthToken()` (`auth.js`)
for the orphaned-checklist delete, and `cmsConfirm()`/`cmsAlert()`
(`helper.js`) for its dialogs.

**On `window load`**: `fetchCopyrightYear()` (`helper.js`), the shell,
then `initDashboardPage()` (`cmsDashboard.js`), which writes today's
date (Toronto time), paints each Site health row's summary from
`readHealthResults()` (localStorage `cmsHealthChecks`, entries under 7
days old; older ones are pruned) and calls `loadRecentlyEdited()`;
then `initTodoList()` (`cmsTodo.js`).

**Recently edited** → `loadRecentlyEdited()` calls five GETs in
parallel, each with `cache: "no-store"` (the endpoints are
browser-cached for 30 minutes, and the point is to see a save made
moments ago):
- **Get all live sets (public)** → `getPublicCardSets` → `Cards`
  (live sets only);
- **Get staged sets** → `getStagedCardSets` → `Cards` (drafts, sent with
  the Cognito token);
- **Get wax packs (public)** → `getWaxPacks` → `WaxPacks`;
- **Get sportspicks (public)** → `getSportspicks` → `Sportspicks`;
- **Get Money Wax (public)** → `getMoneyWax` → `MoneyWax` (a full-table
  scan).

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

**To do** (`cmsTodo.js`). `initTodoList()` wires the panel's controls
(one delegated listener per list, so redrawn rows need no rewiring),
then `loadTodos()` calls **Get the To Do list** → `getCmsTodos` →
`CmsTodos` with the token and `cache: "no-store"`, keeps `{ todos,
updatedAt }` in `todoState`, enables the add box and draws the open and
done lists (`renderTodos()`). A failed load shows a Retry button.

Every change edits `todoState.todos` in memory, redraws, and calls
`saveTodosSoon()`, which waits 600ms (a burst of changes is one request)
and then `saveTodos()` POSTs the whole list to **Save the To Do list** →
`saveCmsTodos` → `CmsTodos`, with `expectedUpdatedAt`. One save runs at a
time; the next waits for it. On success the new `updatedAt` is kept for
the next save and the status reads "Saved". A **409** (another window
saved first) stops saving and shows "Changed in another window" with a
Reload button; any other failure says it couldn't save and tries again
with the next change. Leaving the page while a save is pending, running
or a tick is still finishing, or with a changed edit open, asks first.

- **Add** (the form's submit) → `addTodo()`: a new item with a
  `crypto.randomUUID()` id goes on top.
- **Tick** an open item → `finishTodoSoon()`: it shows checked and struck
  through for a second (unticking cancels), then `toggleTodo()` moves it
  to Done with `doneAt` = now; unticking a done item moves it back to the
  end of the open list. Focus stays in the list it left.
- **Edit** → `startTodoEdit()`: the row redraws as a small form (input,
  Save, Cancel) holding `todoState.editing = { id, draft }`, so a redraw
  from another row's change keeps the form, the draft and the caret.
  Enter (the form's native submit, so it's safe for IME input) or Save →
  `saveTodoEdit()`: trimmed text that changed is written to the item and
  saved; unchanged or spaces-only text just closes. Escape or Cancel →
  `cancelTodoEdit()`. Opening Edit on another row saves the first.
  Focus returns to the row's Edit button. A row being edited can't be
  dragged.
- **Delete** → `deleteTodo()`: removed at once, with an **Undo** in the
  status line until the next change (`undoTodoDelete()` puts it back
  where it was).
- **Clear done** → `clearDoneTodos()`, after a `cmsConfirm()`.
- **Reorder**: pointer-drag an item's handle (`startTodoDrag()`; the row
  follows the pointer, a line marks the drop spot, Escape cancels) or
  press Alt+Up/Down on the handle (`moveTodoByKey()`). The move animates
  (not under reduced motion), is announced in a live region ("Moved … to
  position 2 of 5") and saved (`finishTodoMove()`).

## `cms/rinkRunner.html` — Rink Runner

A page with one job: the CMS's 8-bit hockey runner game, purely for fun.
It's reached from the rail's Previews group. The page itself keeps the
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

## The image picker (every form with an image)

One `<dialog id="cmsPicker">`, built by `cmsPickerDialog()`
(`cmsImageBrowser.js`) the first time a page needs it, serves every
image field in the CMS: card sets, the review body's wrap and middle
images, Core Content, wax packs, figures and Money Wax.

- **Opening** → `openImageBrowser(targetFieldId, onSelect, directory,
  processor, title)` → `openCmsPicker()`. Each caller names its folder
  and its processor: `browseCardSetImage()` (`img/cards/`, the slot's
  `processCardSetImage()`), `browseBlogImage()` through
  `openBlogImageBrowser()` (`img/blog/`, no processing),
  `browseWaxPackImage()`, `browseSportspickImage()` and
  `browseMoneyWaxImage()`. The Images page opens the same dialog in
  upload-only mode.
- **The grid** → `loadCmsImageFiles()` → **List images in the bucket** →
  `cmsImagePicker` → S3, fetched once per page load and shared with the
  Images page. `renderCmsPickerGrid()` keeps the folder's keys (phone
  copies, `-sm.webp`, are never offered) and filters them by the search
  box. Clicking a tile selects it; a second click, or **Use this image**,
  uses it.
- **A new image** (drop it on the drop zone, or **browse your
  computer**) → `processCmsPickerFile()` runs the folder's processor in
  the browser and shows the result with its size, so the upload is the
  finished file: the upload is a presigned PUT straight to S3, with no
  server step to do the work. On the card set folder a **Use it as**
  menu picks the slot (header, middle, footer or wrap logo), which
  decides the size and name.
- **Use this image** → `useCmsPickerChoice()`. For a new file it calls
  `putCmsImageFile()` for each extra file first (a card set image's
  750px phone copy), then the main file, each one **Get S3 upload URL
  (presigned PUT)** → `cmsImageUploader` → a browser PUT to S3. It stops
  if a phone copy fails, so a desktop image never goes live without its
  phone copy. The new keys are added to the shared list and the rail's
  Images count updates. Close, Cancel and Escape do nothing while an
  upload is running.
- **What the field gets**: `onSelect(fileName, imageUrl)`. Card sets,
  packs, figures and Money Wax store the **file name** (card sets
  `v2/<name>`), because their pages build the S3 prefix at render time.
  A Core Content entry stores the **full URL**, because its image could
  in principle live anywhere. See `CMS_GUIDE.md`'s "Image picker /
  uploader" for sizes and naming.

## Core Content pages — `cms/pickBlog.html`, `cms/createBlogPost.html`, `cms/blogEdit.html`

The `Blogs` table's entries: the About page's text, Home Page entries
and the archived Tech, Mach-E, SYNC and Raspberry Pi posts. All three
pages run on `cmsBlog.js`.

**`pickBlog.html`** → `initBlogList()`
- **What loads**, in parallel with the Authorization header:
  **Get all live blogs (for the edit picker)** → `listBlogsForUpdate`
  (a `Scan` of `Blogs` for `published = true`), and **Get all staged
  (draft) blogs** → `getStagedBlogsForUpdate` (`published = false`),
  each through `fetchCmsList()`. Both lists are sorted newest first and
  their sizes fill the Live and Staged tab counts.
- **Live / Staged tabs** (a `tablist`, with arrow keys, Home and End) →
  `selectBlogTab()`. Each tab groups its entries into `<details>`:
  **Site pages** (About and Home Page, open at first), then one group
  per archived type, marked "archived". A group opened or closed by
  hand keeps its state across tab switches and searches.
- Each row: title (a link to `blogEdit.html?blogID=&blogType=`), type,
  posted date (Toronto time) and an **On the site** badge from
  `blogOnSite()`: "About page" for a live About entry, "Not shown" for a
  Home Page entry (the Home page is static), "Archived" for the old
  types, "Hidden" for anything staged.
- Search filters titles and opens every group while it narrows;
  **Expand all** / **Collapse all** set every group, and show as pressed
  (✓ and fill) when every group is open or every group is closed
  (`initCmsFold()`, as on every grouped CMS list).

**`createBlogPost.html`** → `initNewBlogPage()`, and
**`blogEdit.html`** → `initEditBlogPage()`
- Both wire the same form (`initBlogForm()`): TinyMCE on the body
  (`initTinyEditor("#postBody")`), dirty tracking on the fields and the
  editor (`watchBlogEditor()`, attached only after a loaded body is in,
  so loading doesn't count) and a leave-page prompt.
- New: Type is a required radio (About or Home Page; the archived types
  can't be created), Author is fixed, and Posted reads "Set when you
  first save". Status starts on Staged.
- Edit: **Get a single blog by ID** → `getBlogByID` → `Blogs` (the
  `blogID-index` GSI), with the Authorization header.
  `populateBlogForm()` fills the form; Type and Posted are read-only,
  because `blogType` + `time` is the table's key. An About entry also
  gets a **View on the About page** link. A missing entry shows "Not found" and
  hides the form.
- **On the site** card → `showBlogWhere()` says where the chosen type
  shows: About while Live, Home Page nowhere yet, archived types
  nowhere.
- **Image** → `browseBlogImage()` opens the picker on `img/blog/` and
  stores the full URL; **Remove** sets it back to `"none"`, the value
  the live page reads as "no image" (see `DATA_MODEL.md`'s `Blogs.img`
  note).
- **Save** → `submitBlog()`. The browser checks the required fields;
  the body lives in TinyMCE, so it is checked here. New: POST **Create
  blog post** → `createBlogPost` → `Blogs` with `{published, title,
  imgName, imgCap, author, postBody, blogType}`; the Lambda generates
  `blogID` and sets `time`. Edit: PUT **Update blog post** →
  `updateBlogPost` with `{blogID, title, img, imgCap, postBody,
  published, blogType, time}`, an `UpdateCommand` on the `blogType` +
  `time` key. Both send the Authorization header, show a success alert
  and return to the list; an error shows in an alert and keeps the
  form.
- **Delete entry** (edit page) → `deleteBlog()`, gated on
  `cmsConfirm()`, then **Delete blog post** → `deleteBlogHandler` →
  `Blogs` with `{blogID, blogType, time}`. The Lambda deletes by the key
  pair, with a condition that `blogID` also matches, so a wrong key can
  never delete another entry. It checks `response.ok` before reporting
  success.

## `cms/createCardSet.html`

The new card set review form (**+ New** from the Card Sets list). It
and `setEdit.html` share one layout: a main column (Set details,
Review, Images, Wax packs, Publish) and a side column (Collectability,
Checklist, SEO), with the help text in toggletips.

**What loads**: `auth.js` and the TinyMCE CDN script, then
`cmsCardSet.js`, `cmsImageBrowser.js`, `cmsImageProcessor.js`,
`cmsFormUI.js`, `cmsShell.js` and `helper.js`. `wax.js` is **not**
loaded.

**On `window load`**: `renderCmsShell()`, then `initCardSetForm("new")`
(`cmsCardSet.js`): fills the Manufacturer menu (`fillCardSetMfgs()`),
wires the star rating (radios, so keys work too), the Preview dialog
and the Page address line under the slug (`showSlugAddress()`, which
shows `/reviews/<slug>/`), and starts
`initTinyEditor('#postBody', { cardImageBlocks: true, reviewStarter: true, width: "100%" })`. This swaps TinyMCE's native image
button/plugin for two custom ones (see below) that insert this site's
recurring wrap/middle review images as structured blocks instead of
hand-typed HTML, adds an **Insert Best of The Set Awards** button, and
opens the editor with the review skeleton (intro space, "on to the set
review...", the awards caption and table) so the fixed parts aren't
pasted in each time — see `CMS_GUIDE.md`'s "Wrapped/middle images in
review body content". `createCardSet()` refuses the skeleton if it is
submitted unchanged.

**User interactions**:
- Header and Footer **Choose or upload** →
  `browseCardSetImage('headerImgName', 'header')` /
  `browseCardSetImage('footerImgName', 'footer')` (`cmsCardSet.js`),
  which opens the image picker (above) on `img/cards/` with that slot's
  processor (`processCardSetImage(file, slot)`,
  `cmsImageProcessor.js`). The field gets the **file name** (relative
  to `img/cards/`, so `v2/<name>`), not a full URL, since the live page
  builds the S3 prefix at render time.
- **Image slots** → each field shows its image, file name and a
  Change button, filled by `showCardSetImagePreview(fieldId)`
  (`cmsCardSet.js`) after a pick or upload. The slot hides the image
  when the field is empty or the image doesn't load, so the author can
  see which image a file name is without opening the live page.
- **Insert wrap image / Insert middle image** — the two TinyMCE toolbar
  buttons `initTinyEditor`'s `cardImageBlocks` flag adds
  (`registerCardImageBlockButtons()`, `cmsFormUI.js`). Each opens the
  same image picker as the Choose buttons above, with
  the "wrap" or "middle" processor for uploads, but in
  its callback mode (`openImageBrowser(null, onSelect)`) rather than
  writing to a form field. A processed middle image is inserted inside
  a `<picture>` with its phone copy (`withPhoneSource()`, `helper.js`) —
  the picked image goes into a small TinyMCE
  dialog instead (Float/Logo Type/Fit in box/Alt Text for the wrap
  image; just Alt Text for the middle image, since `.card-middle-img`
  has no float/size choice), then gets inserted at the cursor as one
  atomic, non-editable block. The wrap image goes in at a fixed 150×150;
  Logo Type picks the mobile shrink (Corporate Logo → `img-wrap-md`, the
  default; All-Star Logo → `img-wrap-sm`), and Fit in box adds
  `img-wrap-box`, which keeps a non-square logo at its own shape,
  centred in that square (see `CMS_GUIDE.md`). The middle image's Alt Text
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
  `seoPageTitle: ""`. SEO Friendly URL and SEO Keywords each have a
  small **Generate** button (`generateSeoSlug()`,
  `generateSeoKeywords()`, `cmsFormUI.js`) that fills the field from
  this form's own values (set name, maker, year, size, inserts, rating)
  with deterministic templates, so it never states anything the form
  can't back up. The Meta Description's **Generate with Claude**
  (`generateSeoDescription()`) has Claude read the review and write it
  instead: see `SEO_DESCRIPTION_GENERATOR.md`. They exist because the live page puts these fields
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
- **Uploading** a new image from the picker: the slot's processor
  resizes, sharpens and encodes it as WebP, named
  `v2/<set name>_<slot>_<code>.webp`, and a header, middle or footer
  image gets a 750px phone copy, uploaded first (see "The image picker"
  above).
- Typing in Wax Pack or Second Wax Pack → `onWaxPackSearchInput()`
  (`cmsCardSet.js`): the field's stored link is dropped, and from two
  letters the matching packs are listed. The first search fetches every
  pack once from the public **Get wax packs** endpoint
  (`loadWaxPackIndex()`, `getWaxPacks` Lambda, `WaxPacks` table), since
  the form needs the whole list to search and only ever reads it. Picking
  one (`selectWaxPackSuggestion()`) stores `"<year>-<packKey>"` in the
  hidden `#waxPack`/`#waxPack2`; **Clear** empties it. See `CMS_GUIDE.md`,
  "Wax pack links".
- **Preview** → the same dialog as on `setEdit.html` (below); here the
  date is today's and there is no checklist yet.
- **Create set** → `saveCardSetForm("new")` gathers every field (the
  Category and Status radios included) and calls `createCardSet(blogStatus,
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
  URLs. On success it clears the rail counts, shows the Lambda's message
  and returns to `pickCardSet.html`; an error status or unreadable JSON
  shows an alert and keeps the form, and a network failure shows
  "Network error creating the card set."

## `cms/pickCardSet.html` — the Card Sets list

The rail's **Card Sets** entry: every review, live and draft, in one
list. → `initCardSetList()` (`cmsCardSet.js`)

**What loads**, in parallel with the Authorization header, each through
`fetchCardSetList()` (which unwraps a raw array, `{body}` as a string or
array, or `{Items}`): **Get all live card sets (for the edit picker)** →
`getCardSets` → `Cards` (`blogStatus-year-index` GSI, `blogStatus =
"OK"`, projecting only what the list needs), and **Get all staged
(draft) card sets** → `getStagedCardSets` (the same GSI, `"staged"`).
`cardSetRows()` merges them into one list, drafts first, then by year
and name. A set with no `blogCat` but a manufacturer counts as a regular
set (a record from before that field). When both load, the rail's Card
Sets count is set; if one fails, the status line says which.

**User interactions**:
- **Category pills** (All, Classic 80s, Junk Wax, McDonald's, Tim
  Hortons), keyed by the public `pageName` `getPageNameForYear()`
  gives. **All** is one flat table, 25 rows at a time with **Load
  more**; a category shows every match in season `<details>` groups,
  with **Expand all** / **Collapse all**, and a season opened by hand
  stays open across re-renders.
- **Search** (debounced 200ms; the Season and Status filters were
  removed 2026-12-19, and an old `?season=`/`?status=` is ignored). Every
  filter is written to the address with `history.replaceState()`, so
  Back from an edit page returns to the same view.
- Each row: set name (a link to `setEdit.html?setID=`), season and
  category (flat table only), Checklist (Yes / Not yet), a Live or Draft
  badge, and for a live set **View page**, which `applyReviewLinks()`
  (`helper.js`) points at its `/reviews/<slug>/` page.

## `cms/setEdit.html`

Edit an existing review: load the set, change it, preview and save.
Same layout and scripts as `createCardSet.html`; `wax.js` is **not**
loaded, which is why the Preview renders its Checklist link inert (see
below). There is no Delete button: it was removed on 2026-12-14, so the
**Delete card set** endpoint has no caller (see `API_ENDPOINTS.md`).

**On `window load`**: `renderCmsShell()`, then `initCardSetForm("edit")`,
the same setup as the new form without the review skeleton, which then
calls `fetchCardSetByID(setID)` (`cmsCardSet.js`). It loads
the specific set being edited — calls **Get a single card set by ID**,
fronted by the `getCardSetByID` Lambda (`Lambdas/getCardSetByID/`),
which does a `QueryCommand` against the `Cards` table's `setID-index`
GSI (converted from a PartiQL `WHERE setID=?` scan on 2026-09-04 — see
`DATA_MODEL.md`), tolerantly unwraps the response the same way
`fetchAllCardSets()` does, and takes `items[0]`. Empty result shows
"these aren't the Droids you're looking for..." in `#errorDiv`;
otherwise calls `populateCardSet(...)` (20 positional args, internal to
`cmsCardSet.js`), which checks the matching Status radio (anything but
`"staged"` is Live), fills the Manufacturer menu (a saved maker missing
from the list is kept as an extra option), sets the star rating, and
fills every other field directly (`setName` and
`year` are populated but `readonly` in the HTML, since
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
open editor: nothing is saved until you click **Save**, so a set
needs one open-and-update to be fixed. Images that already have both
attributes, wrap logos and unreachable URLs are left alone. The fetch and `initTinyEditor()` start together in
the same `load` listener, and if the fetch finished first, touching the
editor directly threw before any field was filled ("Houston, we've had
a problem"). `setContent()` also replaces the whole document: the old
`selection.setContent()` inserted at the cursor of the fresh editor's
empty paragraph, which added a `<p>&nbsp;</p>` above and below the body
on every load and scrolled the page down to the editor. The editor has
the same wrap/middle-image toolbar buttons as `createCardSet.html`, so
a reopened review with old hand-typed wrap/middle images edits them as
plain `<img>` tags (only newly-inserted images get the atomic-block
behavior) while new inserts use the guided flow.

Then `showCardSetEditHead()` fills the page head: the set name as the
heading and breadcrumb, a Live or Draft badge, **View live review**
for a live set (pointed at `/reviews/<slug>/` by `applyReviewLinks()`)
and "Last saved <date>" from `updatedAt` (or `now`). For a set with a
checklist, `loadSetChecklistSummary()` fills the Checklist card ("N
cards · N rookies · N insert cards") from **Get checklist by set name**
→ `getChecklistBySetName` → `Checklists` (public).

**User interactions**:
- Header and Footer **Choose or upload** → the same
  `browseCardSetImage()` picker flow as `createCardSet.html`, writing
  the file name into the field.
- **Image slots** — same as `createCardSet.html` above; here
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
- **Save** → `saveCardSetForm("edit")` → `updateCardSet(blogStatus,
  seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets,
  stars, formats, year, headerImgName, footerImgName, mfg, printRun,
  keyRookies, retailPrice, waxPack, waxPack2)`
  (`cmsCardSet.js`) — an `async` function whose only client-side check,
  since 2026-10-30, is the SEO Friendly URL (`seoSlugProblem()`: present
  and URL-safe, else `cmsAlert()` and refocus, nothing sent); the rest
  has no validation, since the form was filled from a valid record. The `updateCardSet` Lambda repeats the slug check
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
  genuine failure never gets shown as a false success). A successful
  save clears the rail counts (a status change can move a set between
  live and draft); `await cmsAlert(message)` always runs, and the
  redirect to `pickCardSet.html` only fires when `response.ok`.
- **Preview** shows how the review will look on the live site before
  saving → `openPreview()` (`cmsCardSet.js`) reads the current
  (possibly unsaved) form values plus
  `stripEditorOnlyMarkup(tinymce.get("postBody").getContent())` (the
  strip matters here too, since a freshly-inserted wrap/middle image is
  still marked non-editable) and renders `cardSetPreviewMarkup()` into
  `#cardSetDiv` through `buildCardSetMarkup()` (`helper.js`), the
  **same** builder the live page uses (see `FRONTEND.md`'s "Card set
  markup is shared with the CMS preview"). Since 2027-01-01 that
  `#cardSetDiv` sits in the live page's own wrappers,
  `<div class="flex-container"><div class="blog-entry" id="cardSetDiv">`
  inside the `.cms-preview-frame` (the same wrappers the Phone view's
  `phonePreviewDoc()` uses), so every live rule sizes the review and it
  wraps lines exactly as the live page does. It opens the
  `<dialog id="previewModal">` with `showModal()` at Desktop width and
  calls `startPreviewEditor()`, which makes the review text editable in
  place (see below). **Purely client-side, no API call**, since the
  point is previewing changes that aren't saved yet. Deliberate
  differences from the real page:
  - The publish date and `hasChecklist` aren't form fields, so
    `fetchCardSetByID()` stashes the loaded record's `now` and
    `hasChecklist` in module-level variables (`_loadedSetDate`,
    `_loadedSetHasChecklist`) for `cardSetPreviewMarkup()` to read.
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
- **Desktop / Phone** → `setPreviewWidth()`. Phone shows the review in a
  390px `<iframe srcdoc>` built by `phonePreviewDoc()` with the live
  page's wrappers, stylesheet and `helper.js`, because the site's
  `max-width: 600px` rules only fire in a narrow window; it shows the
  phone copies of the images and is read-only (switch to Desktop to
  edit).
- **Done**, or Escape when no TinyMCE menu or dialog is open →
  `closePreview()`, and the dialog's `close` event runs
  `onPreviewClosed()`: if the preview editor's content changed, it is
  copied into the main `#postBody` editor as one undo step
  (`undoManager.add()` first snapshots the pre-preview text, because the
  page loads the review without an undo level); then the preview editor
  is removed and the container and frame cleared. Save then saves the
  main editor as usual. `createCardSet()`/`updateCardSet()` read that
  editor with `tinymce.get("postBody")` rather than
  `tinymce.activeEditor`, which means "last focused" and could be the
  preview's editor.
- **Cancel** → `cmsCancelEdit('/cms/pickCardSet.html')` asks "Any
  unsaved changes will be lost. Leave this page?" and goes back to the
  list.

## `cms/uploadChecklist.html`

This page's whole job is turning a checklist PDF into structured
`Checklists` table rows an editor can trust — parse the PDF, let the
editor review/correct every row by hand (since PDF text extraction is
never perfectly reliable), then save.

**What loads**: `auth.js`, `cmsChecklists.js` (for `SAVE_CHECKLIST_URL`
and `fetchChecklistGroups()`), `checklistUpload.js`, `cmsShell.js`,
`helper.js`; on `window load`, `fetchCopyrightYear()`, the shell and
`initChecklistUpload()`.

**On load**, `initChecklistUpload()` wires the drop zone, the kind
radios, the table and the buttons, then `applyChecklistPrefill()` reads
`?set=&group=&type=` (from the Checklists list's links) and shows a note
("Adding cards to …" or "Replacing the … group of …"). With
`?mode=edit` it runs `initChecklistEdit()` instead (below). Otherwise it
starts the Set name type-ahead and calls `fetchChecklistGroups()`
(**Search players by name** in `groups=1` mode → `searchPlayerName` →
`Checklists` + `Cards`, `cache: "reload"`) so the save summary can say
how many cards a save would replace.

**User interactions**:
- **Choosing or dropping a PDF** → `handleChecklistFile()` — rejects
  anything that isn't a PDF by MIME type or `.pdf` extension (a status
  line under the drop zone, not `cmsAlert`), reads it as base64
  (`readFileAsBase64()`), then calls **Parse a checklist PDF** →
  `parseChecklistPdf` (`Lambdas/parseChecklistPdf/`, the one Lambda here
  with a real `pdf-parse` dependency, hence the .zip deploy — see
  `LAMBDA_FUNCTIONS.md`) with the Authorization header. This Lambda
  **never writes to DynamoDB** — it's purely parse-and-return, which is
  exactly why the check step exists: a bad parse is corrected in the
  browser before anything is saved. A failure, or a parse with no cards,
  shows in the same status line. On success `showChecklistCards()` fills
  the set name, kind and group name (the prefill wins over the parse),
  builds one editable row per card (`buildChecklistRow()`), moves to step
  2 and focuses the file name.
- **Editing a cell, "+" (add a row below), "×" (remove a row), "+ Add a
  row"** → the row changes in the DOM only, then `flagRowsToCheck()`
  re-tints the rows that need a look and updates the counts and the
  save summary. Nothing is sent: these are corrections to a parse.
- **All / To check** pills → `setChecklistFilter()`, which hides the
  rows that don't need checking; it re-filters only when a pill is
  pressed, so a row being fixed doesn't vanish mid-edit.
- **The kind radios** (Main / Insert / Extended set) →
  `updateChecklistKind()`: the group name field is disabled for a main
  set and its label and hint change.
- **Choose another PDF** → back to step 1.
- **Set name type-ahead** → on the first keystroke,
  `loadChecklistSetNameIndex()` merges the `groups=1` set names with
  **Get all live card sets (for the edit picker)** → `getCardSets` and
  **Get all staged (draft) card sets** → `getStagedCardSets` (both with
  the token), once per page load; a load that returns nothing retries on
  the next keystroke. Suggestions are built with `textContent` (set names
  contain apostrophes).
- **Save checklist** is the call that actually commits the checked
  rows → `saveChecklist()` (`async`) — sequential validations, each
  `await cmsAlert(...)` + early return: Set name non-blank, an insert or
  extended set has its name, `collectChecklistRows()` (blank rows are
  skipped) yields at least one row, every collected row has both a Card #
  and a Player name. Sets the button to "Saving…" and step 3, then calls
  **Save a reviewed checklist**, fronted by the `saveChecklist` Lambda
  (`Lambdas/saveChecklist/`), with the Authorization header, body
  `{setName, insertSetName, extended, cards}` (`extended` is true when
  the Extended set radio is chosen). This Lambda uses full-replace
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
  live site yet), `clearCmsRailCounts()`, then a redirect to the
  Checklists list. On error: `await cmsAlert(data.error)`. A `finally`
  resets the button's label and the step regardless of outcome.

**Edit mode** (`?mode=edit&set=&group=&type=`, from a group's **Edit
cards** on the list) → `initChecklistEdit()`: hides the steps, the drop
zone and the file bar, locks the set and group names and the radios
(only Insert ↔ Extended stays changeable), and labels the button "Save
changes". `loadChecklistGroupForEdit()` calls **Get checklist by set
name** → `getChecklistBySetName` → `Checklists` (public, `cache:
"reload"` past its 30-minute cache), keeps that group's rows in
`sortIndex` order and fills the table. A missing group, or a load
failure, shows a message with a link back to the list. Saving goes
through the same `saveChecklist()` full replace.

Deleting a checklist group is no longer on this page: it moved to the
Checklists list, below.

## `cms/checklists.html` — the Checklists list

The rail's **Checklists** entry. One row per set that has a checklist,
with its groups, card count and actions; adding, replacing, editing and
deleting all start here.

**What loads**: `initChecklistList()` (`cmsChecklists.js`) →
`fetchChecklistGroups()` → **Search players by name** in its `?groups=1`
mode → `searchPlayerName` → `Checklists` (public, no token). It returns
`{sets: [{setName, setID|null, groups: [{insertSetName, type, count}]}]}`:
every set's groups and card counts in one response, so the page never
reads a whole checklist just to list it. `cache: "reload"` skips the
endpoint's 30-minute browser cache, so a checklist saved a moment ago
shows. The promise is kept for the page load (one request), and reset
on failure so a retry can run.

**User interactions**:
- Search box → `renderChecklistList()`, a
  client-side filter over the loaded list. The status line reads
  "Showing N of M sets".
- Each row's set name carries **Review linked** (to `setEdit.html`) when
  a review holds the set's `setID`, or "Player Search only, no review
  yet" otherwise (the label predates the retired Player Search page).
  That second case is by design, not a defect: a checklist feeds the
  search's player results before its review exists.
- **Add Cards** → `uploadChecklist.html?set=<name>`, the upload page
  with the set name filled in, for a new group.
- **Edit** → `toggleChecklistDetail()` opens one detail row under the
  set (one at a time, `aria-expanded` on the button), listing each group
  with its type and count and three actions:
  - **Edit cards** → `uploadChecklist.html?…&mode=edit` (edit mode,
    above);
  - **Replace from PDF** → the upload page with the set, group and type
    filled in, to upload a new PDF over that group;
  - **Delete** → `deleteChecklistGroup()`, below.
- **Delete** → `deleteChecklistGroup(button, setName, insertSetName)`.
  Gated on `cmsConfirm()` ("Delete the "<group>" checklist from the
  <set> set? This cannot be undone!"); cancelling sends nothing. On
  confirm it POSTs **Save a reviewed checklist** → `saveChecklist` →
  `Checklists` (+ `Cards`) with the Authorization header and body
  `{setName, insertSetName, cards: [], confirmDelete: true}`. That flag
  is the only way past the Lambda's non-empty-`cards` guard, which
  otherwise protects every checklist from a parse that arrives empty.
  The Lambda clears the set's `hasChecklist` only when no group is left,
  so deleting one insert set keeps the live Checklist link working. It
  is the same request the Dashboard's orphan list sends
  (`adminTools.js`). Delete exists because a save replaces one *group*:
  saving under a changed group name writes a new group and strands the
  old one.
  - It checks `response.ok` before reporting success, then
    `removeChecklistGroup()` edits the in-memory list (a set with no
    groups left drops out) rather than re-reading, because an immediate
    re-read is eventually consistent and could still return the deleted
    rows. Then `clearCmsRailCounts()` and a success alert, and focus
    returns to the set's Edit button.

## `cms/images.html` — the Images page

The rail's **Images** entry (Media group): every image in the
`mellowjohnny.cc.files` bucket's `img/` folders, to browse, upload,
check and delete.

**What loads**: `initImagesPage()` (`cmsImageBrowser.js`) →
`loadCmsImageFiles()` → **List images** → `cmsImagePicker` → S3 (no
token; the one remaining auth gap). The Lambda pages through
`ListObjectsV2`, so the list has no 1,000-key cap. The list is fetched
once per page load and shared with the picker dialog (the same array),
so an upload or delete on either shows in both. The rail's Images count
is set from its length. The page opens on the Card sets folder pill.

**User interactions**:
- **Folder pills** (Card sets, Wax packs, Figures, Money Wax, Core
  Content, Other, All) and, when a folder has a choice to make, a second row
  of **subfolder pills** (`renderImagesSubfolders()`). A folder whose
  files all sit in one subfolder (Card sets: `v2/`) opens straight on it
  with no second row.
- **Search** filters by file name. `renderImagesGrid()` shows 60 tiles
  at a time in S3's alphabetical order; **Load more** adds 60.
- **Clicking a tile** → `selectImage()` shows the selection bar with the
  path and the Copy link, Where it's used and Delete buttons (Delete
  only for a file inside a known folder). A click outside the grid, or
  Escape, unselects; open dialogs and alerts don't count as outside.
- **Copy link** → `copyImageLink()` writes the full image URL to the
  clipboard, or shows it if the clipboard is refused.
- **Upload image** → `uploadFromImagesPage()` opens the shared picker
  dialog in upload-only mode for the chosen folder (under All or Other
  it asks for a folder first). The picker's processor runs first (card
  set images resized to WebP with a phone copy, packs and figures
  cropped), then `putCmsImageFile()` → **Get a presigned upload URL** →
  `cmsImageUploader` → a browser PUT to S3. The new file is selected
  when the upload finishes.
- **Where it's used** → `showImageUsage()` → `findImageUses()`. The
  first use builds an index of every record that can hold an image,
  once per visit (`loadImageUsageIndex()`), from seven lists in
  parallel: live sets (`getPublicCardSets`), draft sets
  (`getStagedCardSets`, token), wax packs (`getWaxPacks`), figures
  (`getSportspicks`), Money Wax (`getMoneyWax`) and live and draft blog
  posts (`getBlogsForUpdate`, `getStagedBlogsForUpdate`, token). Each
  card set's full record is then read through `getCardSetByID`, three
  at a time, because the `Cards` table has a throughput cap and images
  also sit in a review's body. A record matches when its JSON contains
  the file name as a whole name. The result lists each use with a link
  to its edit page.
- **Delete** → `deleteSelectedImage()` runs the same usage check first
  and refuses while the image is used anywhere, listing where. A phone
  copy (`-sm.webp`) is checked through its full-size image. With no
  uses, `cmsConfirm()` names the file (and its phone copy, if there is
  one); then `sendImageDelete()` DELETEs **Delete an image** →
  `deleteCmsImage` → S3, with the Authorization header and body
  `{key}`. The Lambda deletes the pair and answers with the keys it
  removed; `removeDeletedImages()` drops them from the shared list,
  clears the selection, updates the rail count and redraws.

## Money Wax pages — `cms/pickMoneyWax.html`, `cms/newMoneyWax.html`, `cms/moneyWaxEdit.html`

The content behind What's It Worth? (`cms/whatsItWorth.html`, still
dark-deployed): price ranges for cards from reviewed sets, grouped by
set, plus an optional intro per set. Every save and delete starts a
site build through the `MoneyWax` table's stream, so the generated
season pages pick it up; nothing here writes HTML.

**`pickMoneyWax.html`** → `initMoneyWaxList()` (`cmsMoneyWax.js`)
- **What loads**, in parallel: `loadMoneyWax(true)` → **Get Money Wax**
  with `?intros=1` → `getMoneyWax` → `MoneyWax` (public, `cache:
  "no-store"` so a save shows at once), and `loadMoneyWaxSets()` →
  **Get public card sets** → `getPublicCardSets` → `Cards`, kept to
  sets with a review page (`seoURLSlug`), oldest season first. The
  records split into entries and set intros (`worthIsSetIntro()`); the
  rail count is set from the entries.
- One `<details>` group per set, oldest season first, as the public
  page orders them; a set that isn't live is listed last as "Set <id>
  (not live)". A live set's group has **+ Add to this set**
  (`newMoneyWax.html?setID=`) and **+ Add set intro** / **Edit set
  intro**. Each entry row links to `moneyWaxEdit.html?setID=&itemKey=`.
- Search (card number, title or set name) and the
  **No image** toggle filter client-side; **Expand all** / **Collapse
  all** set every group, and a group folded by hand stays folded across
  re-renders.
- **Set intro dialog** → `openMoneyWaxIntro()` opens a modal `<dialog>`
  with the intro text and a live preview drawn by the public page's own
  `worthSetHtml()`. Save → `sendMoneyWaxIntro("POST")` → **Save Money
  Wax** → `saveMoneyWax` → `MoneyWax` with `{setID, itemKey: "_set",
  intro}`; **Delete intro** asks in an inline confirm row, then
  **Delete Money Wax** → `deleteMoneyWax` with `{setID, itemKey}`.
  Errors show in the dialog's own status line, because the CMS alert
  can't show above a modal dialog. Closing with unsaved text asks
  "Discard your changes?" (through `requestClose()` and the `cancel`
  event, so Escape asks too).

**`newMoneyWax.html`** → `initNewMoneyWaxPage()`, and
**`moneyWaxEdit.html`** → `initEditMoneyWaxPage()`
- Both wire the same form (`initMoneyWaxForm()`): dirty tracking with a
  leave-page prompt, and an "On the page" preview redrawn on every
  input by the public page's own `worthItemHtml()`, so the preview is
  the real markup.
- New: the set dropdown is filled from `loadMoneyWaxSets()`, and a
  `?setID=` from the list preselects it. Edit: loads the whole Money
  Wax list and the sets, finds the entry by `setID` + `itemKey`, and
  fills the form; the set is shown read-only, since it is the table's
  partition key. A missing entry shows "Not found" and hides the form.
- **Image** → `browseMoneyWaxImage()` opens the shared picker on
  `img/money-wax/`, cropping uploads like wax packs.
- **Save** → `submitMoneyWax()`. `moneyWaxRangeProblem()` checks the
  Lambda's range rules first (prices are numbers, each range has both
  ends or neither, low not above high, at least one range) and focuses
  the field at fault. Then **Save Money Wax** → `saveMoneyWax` →
  `MoneyWax` with the form values (prices with `$` and commas
  stripped), plus `itemKey` on the edit page. A new entry clears the
  rail counts. **Save and add another** (new page) clears every field
  but the set and stays; every other save shows a success alert and
  returns to the list.
- **Delete** (edit page) → `deleteMoneyWax()`, gated on `cmsConfirm()`,
  then **Delete Money Wax** → `deleteMoneyWax` → `MoneyWax` with
  `{setID, itemKey}`, `clearCmsRailCounts()` and back to the list.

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
  checklist** (it still feeds the search's player results, but its
  `waxReviews.html` "Checklist" link can never appear)
  → `runChecklistIntegrityCheck()` (`adminTools.js`, `async`) — calls
  **Search players by name** in its `audit=1` mode (the same
  `searchPlayerName` Lambda that is Search's fallback for a player's
  cards, repurposed here for a data-integrity check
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
  from `getAuthToken()` — the same request the Checklists list's
  Delete makes. A checklist that deletes disappears from the list;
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

- **`pickWaxPack.html`** — `initWaxPackList()` calls **Get wax packs
  (public)** (`getWaxPacks` Lambda, a `Scan` of `WaxPacks`, fetched with
  `cache: "no-store"` so a fresh save shows) and sets the rail's Wax
  Packs count. Packs are grouped into season `<details>` (closed unless
  opened by hand, all open while a filter narrows the list), each with
  **+ Add a <season> pack** (`newWaxPack.html?year=`). Rows show the
  front and back thumbnails, name and maker (a link to
  `waxPackEdit.html?year=&packKey=`), packaging, card count, price and
  the linked review. Filters: search by name, pack type
  pills, and three gap pills with counts (No back image, No linked
  review, No notes) for finding packs that need work.
- **`newWaxPack.html`** — `initNewWaxPackPage()` fills the season menu
  (1970-71 to now, a `?year=` preselects it) and the shared form
  (`initWaxPackForm()`): the Manufacturer and Packaging menus, the
  Related review menu from **Get all live sets (public)**
  (`getPublicCardSets`, sets with a review page), the notes counters,
  dirty tracking and a leave-page prompt.
- **`waxPackEdit.html`** — `initEditWaxPackPage()` loads the packs and
  the review list in parallel, finds the one matching the URL's `year`
  and `packKey` (or shows "Not found" and hides the form), and fills the
  form; a saved value no longer in a menu is kept as an extra option so
  saving doesn't drop it.
- **In The Wax Museum** preview → `updateWaxPackPreview()` redraws the
  museum's own card (`buildWaxPackCard()`, `waxMuseum.js`) on every
  input, and `updateWaxPackPriceWarning()` flags a front note that
  names a different price from the Price field (a nudge, never a
  block).
- **Front / Back image** → `browseWaxPackImage(side)` opens the image
  picker on `img/wax-packs/`; a new upload is cropped, whitened and
  converted to WebP in the browser before the presigned upload.
  **Remove** clears that side.
- **Save** → `submitWaxPack()` calls **Save a wax pack** (`saveWaxPack`
  Lambda) with the Cognito token. Without a `packKey` it is a
  conditional `PutCommand` that refuses to overwrite an existing key;
  with one (the edit page) a conditional update that 404s if the item
  is gone. A new pack clears the rail counts; both return to the list.
- **Delete** (edit page) → `deleteWaxPack()`, after `cmsConfirm()`,
  calls **Delete a wax pack** (`deleteWaxPack` Lambda) with `{year,
  packKey}`, clears the rail counts and returns to the list.

## Sportspicks pages — `cms/newSportspick.html`, `cms/pickSportspick.html`, `cms/sportspickEdit.html`

These three keep the `Sportspicks` table filled. The public page that
shows it, the McFarlane page (`mcfarlanesGarage.html`), is in
`PUBLIC_PAGE_FLOWS.md`; it was a fourth CMS page, the dark-deployed
`cms/mcfarlanesShelf.html`, until it went public on 2026-11-14. The
three pages load `scripts/cmsSportspicks.js` and `helper.js`. The two
form pages add `cmsImageBrowser.js`, `cmsImageProcessor.js` and
`cmsFormUI.js` (the Notes counter, and the edit page's Cancel button).
Field rules and the image processing are in `CMS_GUIDE.md`'s
"Sportspicks figures".

- **`pickSportspick.html`** (the rail's **Figures**) —
  `initSportspickList()` calls **Get sportspicks (public)**
  (`getSportspicks` Lambda, a `Scan` of `Sportspicks`, with `cache:
  "no-store"`) and sets the rail's Figures count. Figures are grouped
  into release-year `<details>`, each with **+ Add a <year> figure**
  (`newSportspick.html?year=`); rows show the photo, player (a link to
  `sportspickEdit.html?releaseYear=&figureKey=`) with Chase and Possible
  duplicate tags, series and the notes length against its soft limit.
  Filters: search (player or series) and four pills with
  counts: Chase variants, No notes, Notes over the limit, and Possible
  duplicates (`sportspickDupeKey()`: same year, player, series and
  variant, which the McFarlane page can't tell apart).
- **`newSportspick.html`** — `initNewSportspickPage()` limits the year
  (up to next year, since figures are announced ahead; a `?year=`
  prefills it) and runs the shared form setup
  (`initSportspickForm()`): Series suggestions from every saved figure,
  the notes counter, a live preview, dirty tracking and a leave-page
  prompt.
- **`sportspickEdit.html`** — `initEditSportspickPage()` loads every
  figure, finds the one matching the URL's `releaseYear` and `figureKey`
  (or shows "Not found" and hides the form), and fills the form with the
  year locked, since it is the partition key.
- **Image** → `browseSportspickImage()` opens the image picker on
  `img/sportspicks/`; **Remove** clears it.
- **Save** → `submitSportspick()` calls **Save a sportspick**
  (`saveSportspick` Lambda) with the Cognito token: a conditional
  `PutCommand` for a new figure, or, with its `figureKey`, a conditional
  update that 404s if the figure is gone. **Delete** (edit page) →
  `deleteSportspick()`, after `cmsConfirm()`, calls **Delete a
  sportspick** (`deleteSportspick` Lambda). Both return to the list and
  clear the rail counts (Save only for a new figure).
