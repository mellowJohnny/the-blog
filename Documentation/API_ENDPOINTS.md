# API Endpoints

Every endpoint below was found by grepping the frontend `scripts/*.js`
files for `fetch(...)` calls. Each one is its own API Gateway REST API
(own subdomain), fronting its own Lambda — see `ARCHITECTURE.md`. As of
2026-08-15, every one of these Lambdas' source is checked into this
repo (see `LAMBDA_FUNCTIONS.md`) — the **Lambda** field below names the
actual directory. One exception: `Lambdas/inboundSMSHandler/` is a real,
checked-in Lambda but isn't listed as an endpoint here at all, since
it's a Twilio-to-us webhook, not something this frontend calls — see
`LAMBDA_FUNCTIONS.md` for it instead.

All URLs are `https://{id}.execute-api.us-east-2.amazonaws.com/{stage}`.
The stage is `dev` for the older endpoints; newer ones (the Autobus SMS
endpoints, the NHL/PWHL ticker endpoints and "Get all live sets
(public)") are deployed to a stage named `prod`. Each entry below names
its stage in its URL.

## Public site — read APIs

**Throttling**: the original three endpoints in this section — the
ones reachable with no auth at all — have per-stage request throttling
set on their `dev` stage in API Gateway: rate 10 req/s, burst 20. This
is a blunt, account-level-default-is-way-too-permissive mitigation
against basic scripted abuse, not a precise traffic-shaping tool; a
real visitor loading the page normally never gets near it. A request
over the limit gets back `429 Too Many Requests`. Every other endpoint
on the site (CMS reads/writes, SMS) sits behind Cognito instead (see
`AUTH.md`), so throttling matters less there and hasn't been added.
"Get checklist by set name" and "Search players by name" (both added
later, below) are the same public, no-auth trust level as these three,
but their own throttling config hasn't been separately confirmed —
check API Gateway directly if that matters. Worth noting for "Search
players by name" specifically: its `Scan`-per-request design (see
`LAMBDA_FUNCTIONS.md`) is far more expensive per call than any other
endpoint in this section, so it's the one most worth actually confirming
has throttling if traffic ever becomes a concern.

**Caching (added 2026-08-14)**: the highest-traffic endpoints in
this section (this one, "Get card sets by year", "Get checklist by set
name", and "Search players by name") return a
`Cache-Control: public, max-age=...` header — a free, browser-only
cache with no CloudFront in front of API Gateway, so it only helps a
single visitor's repeat requests within the TTL, not cross-visitor
Lambda/DynamoDB load. Every other endpoint on the site (all CMS
reads/writes, voting, SMS) deliberately has no caching header — the
CMS picker pages in particular need to reflect fresh state immediately
after a create/update/delete redirects back to them (see
`CMS_GUIDE.md`'s "Redirect on success"), so don't add caching to those
without changing that expectation first.

**Compression (2026-10-30)**: content encoding is a per-API setting in API
Gateway (Settings, "Content encoding", with a small minimum size, then
redeploy the stage); with it on, a client that sends
`Accept-Encoding: gzip` gets a gzipped body. It is on for the two large
public reads: "Get card sets by year" (a year with eight sets went from
50,793 bytes to about 17,200) and "Get all live sets (public)" (44,991 to
7,697, checked 2026-10-31). Any other API is uncompressed until it is
turned on for it. It costs nothing, unlike API Gateway's stage cache,
which was tried and turned off as too expensive for this site's traffic.
To check an endpoint: `curl -s -D - -o /dev/null -H "Accept-Encoding: gzip"
<url>` should show `content-encoding: gzip`.

### Get all blogs of a given type
- **URL**: `https://qeb63ean2e.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `blogType` (e.g. `98`, the About post; `1`, `3`, `5` were the archived Tech pages')
- **Called from**: `fetchBlogs()` in `scripts/blogs.js` (used by `about.html`; `index.html` is static and `tech.html` is archived)
- **Response**: JSON array of blog objects directly (`postBody`, `author`, `time`, `title`, `img`, `imgCap`) — *not* wrapped in `{Items: [...]}` the way raw DynamoDB `scan`/`query` results are, even though the Lambda now reads via a plain `QueryCommand` (see below) — it unwraps `result.Items` itself before returning. `Cache-Control: public, max-age=600` (10 min) on the success response only — added 2026-08-14, the error responses (400/500) intentionally have no caching header.
- **Lambda**: `Lambdas/getBlogs/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Converted 2026-09-04 from PartiQL to `QueryCommand` on `blogType` (the `Blogs` table's partition key), filtered to `published = true`.

### Get blog intro text by type
- **URL**: `https://0t14dphgwb.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `blogType`
- **Called from**: nothing — `fetchBlogIntroByType()`, the only caller, was dead code (never invoked) and was removed from `scripts/blogs.js` on 2026-08-12. Intro text is rendered client-side by `renderBlogIntro()`/`renderCardIntro()` instead (hardcoded copy per type).
- **Response**: `{ Items: [{ introText }] }`
- **Lambda**: `getBlogIntro` — confirmed orphaned/dead, source briefly checked into this repo on 2026-08-15 then removed once confirmed unused (see `LAMBDA_FUNCTIONS.md`). Read from a `BlogIntro` table via PartiQL — see `DATA_MODEL.md`.

### Get card sets by year
- **URL**: `https://a92dwyl3ic.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `year`, `blogCat`
- **Called from**: `fetchCardSetsByYear()` in `scripts/wax.js` (used by `waxReviews.html`). Each generated `/reviews/<slug>/` page also preloads this exact URL from its `<head>` (`REVIEW_PAGES.md`, "Loading speed"), so keep the URL and parameters identical between `wax.js` and `tools/generateReviewPages/generate.mjs`. Since 2026-11-19 the generator also calls it itself (`fetchFullSets()`, once per year and category with a review, four at a time) to pre-render each review into its page.
- **Response**: JSON array directly (each item has `postBody`, `year`, `mfg`, `size`, `subsets`, `stars`, `formats`, `headerImg`, `headerImgName`, `footerImg`, `footerImgName`, `setName`, `author`, `now`). `Cache-Control: public, max-age=1800` (30 min) on the success response — the Lambda's own comment says "CloudFront cache," but no CloudFront actually sits in front of this endpoint (see the caching note above), so today this is browser-only. Bumped from an original `max-age=300` to `1800` on 2026-08-14, since a published set review essentially never changes and votes are tracked via the separate `castVoteHandler` endpoint, not this one.
- **Lambda**: `Lambdas/getCardSetsByYear/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Queries the `blogCat-year-index` GSI, filtered to `blogStatus = "OK"`.

### Get all live sets (public)
- **URL**: `https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: none
- **Called from**: `initBrowseBySet()` in `scripts/browseBySet.js` (used by `browseBySet.html`, as `BROWSE_SETS_URL`), `tools/generateReviewPages/generate.mjs` (the review-page generator every Amplify build runs: it builds the `/reviews/<slug>/` pages, `reviews/index.json` and `sitemap.xml` from it; it replaced `tools/generateSitemap` 2026-10-30) and `runReviewPagesCheck()` in `scripts/adminTools.js` (`GET_PUBLIC_CARD_SETS_URL`), `loadRecentlyEdited()` in `scripts/cmsDashboard.js` (the CMS Dashboard's Recently edited list, with `cache: "no-store"`), `loadWaxReviews()` in `scripts/cmsWaxPack.js` (`WAX_PACK_REVIEWS_URL`, the wax pack form's review-link dropdown), `loadMoneyWaxSets()` in `scripts/cmsMoneyWax.js` (the Money Wax pages' set list) and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check).
- **Response**: JSON array directly, one small object per live set: `{ setID, setName, blogCat, year, stars, hasChecklist, checklistUpdatedAt, now, updatedAt, seoURLSlug, seoPageTitle, seoMetaDesc, seoTags, headerImg, headerImgName }` (`hasChecklist` is absent on a set that has never had a checklist; `checklistUpdatedAt`, the last checklist save, dates the checklist page in the sitemap and is absent until a checklist is saved after 2026-11-19; `updatedAt` is absent on a set not saved in the CMS since it was introduced; `now`, the publish date, and `updatedAt` feed the sitemap's `<lastmod>`; `stars` decides each year's default set and the generator refuses to run without it; the slug and SEO fields feed the generated pages; `browseBySet.html` uses only `setID`, `setName`, `blogCat`, `year`, `hasChecklist` and `seoURLSlug`). `Cache-Control: public, max-age=1800`, `Access-Control-Allow-Origin: *`. (A `?view=links` slim variant existed briefly on 2026-10-30 and was removed; public pages now read the static `reviews/index.json` instead.)
- **`/reviews/index.json` is not an API** but a static file the Amplify build writes next to the generated pages (gitignored): `[{ setID, setName, blogCat, year, seoURLSlug, stars }]` for every set that has a page, loaded by `loadReviewLinks()` in `scripts/helper.js` to turn year and `setID` links into `/reviews/<slug>/` URLs. See `REVIEW_PAGES.md`.
- **Lambda**: `Lambdas/getPublicCardSets/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Queries the `blogStatus-year-index` GSI for `blogStatus = "OK"` with a projection of just those fields, following `LastEvaluatedKey`. Public, no Cognito Authorizer. It exists because the CMS's "Get all live card sets" (below) is login-only and returns every review's full body; a public page can't use that, and calling "Get card sets by year" once per year per category would have meant about 50 requests, each carrying review bodies.

### Get wax packs (public)
- **URL**: `https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: none returns every pack; `?year=` (a whole number) returns one season. A non-integer `year` is a 400.
- **Called from**: `initWaxMuseum()` in `scripts/waxMuseum.js` (`waxMuseum.html`); `openWaxPackModal()` in `scripts/wax.js` (a review's Wax Pack modal, one `?year=` request per distinct year among the set's one or two linked packs); `loadWaxPacks()` in `scripts/cmsWaxPack.js` (the CMS wax pack pages, fetched with `cache: "no-store"` so an edit shows at once); `loadRecentlyEdited()` in `scripts/cmsDashboard.js` (the CMS Dashboard's Recently edited list, also `no-store`); `loadWaxPackIndex()` in `scripts/cmsCardSet.js` (the card set forms' Wax Pack type-aheads, every pack, fetched once per page load); and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check).
- **Response**: JSON array of `WaxPacks` items (see `DATA_MODEL.md`), sorted by year then `packKey`; the museum re-sorts for display. `Cache-Control: public, max-age=1800`, `Access-Control-Allow-Origin: *`.
- **Lambda**: `Lambdas/getWaxPacks/`. A `Scan` (all) or a `Query` on `year`, following `LastEvaluatedKey`. Public, no auth by design, the same trust level as the other public reads.

### Get sportspicks (public)
- **URL**: `https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: none returns every figure; `?releaseYear=` (a whole number) returns one year. A non-integer `releaseYear` is a 400.
- **Called from**: `initMcfarlanesGarage()` in `scripts/mcfarlanesGarage.js` (the public `mcfarlanesGarage.html`, which also preloads this URL in its head) and `loadSportspicks()` in `scripts/cmsSportspicks.js` (the CMS Sportspicks pages), plus `loadRecentlyEdited()` in `scripts/cmsDashboard.js` (the CMS Dashboard's Recently edited list), and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check). The Garage fetches normally, so it uses the 30-minute cache below; the CMS fetches with `cache: "no-store"`, so a save shows there at once.
- **Response**: JSON array of `Sportspicks` items (see `DATA_MODEL.md`), sorted by `releaseYear` then `figureKey`; the McFarlane page re-sorts for display. `Cache-Control: public, max-age=1800`, `Access-Control-Allow-Origin: *`.
- **Lambda**: `Lambdas/getSportspicks/`. A `Scan` (all) or a `Query` on `releaseYear`, following `LastEvaluatedKey`. Public, no auth by design, like "Get wax packs".

### Get Money Wax (public)
- **URL**: `https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: none returns every entry; `?intros=1` adds each set's intro record (`itemKey: "_set"`, see `DATA_MODEL.md`).
- **Called from**: `tools/generateReviewPages/generate.mjs` (`MONEY_WAX_URL`, with `?intros=1`, to pre-render What's It Worth?; a failure fails the build, since that page is only the list); `loadMoneyWax()` in `scripts/cmsMoneyWax.js` (the CMS Money Wax pages, `cache: "no-store"`; the list page asks for intros); `loadRecentlyEdited()` in `scripts/cmsDashboard.js`; the rail counts in `scripts/cmsShell.js`; and the Images page's "Where it's used" check in `scripts/cmsImageBrowser.js`.
- **Response**: JSON array of `MoneyWax` items, sorted by `setID` then `itemKey`. `Cache-Control: public, max-age=1800`, `Access-Control-Allow-Origin: *`.
- **Lambda**: `Lambdas/getMoneyWax/`. A full `Scan`, following `LastEvaluatedKey`. Public, no auth by design: the prices are published on the site.

### Cast a vote on a card set
- **URL**: `https://lo07upgip8.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ setName, year, voteType }` — `voteType` is `"up"` or `"down"`. `setName`+`year` together are the `Cards` table's actual partition/sort key.
- **Called from**: `castVote()` in `scripts/wax.js` (used by `waxReviews.html`)
- **Response**: `{ upvotes }` or `{ downvotes }` (whichever was incremented) on success; `{ error }` with a 400 (missing/invalid fields) or 404 (no matching card set) on failure.
- **Lambda**: `Lambdas/castVoteHandler/` — source *is* version-controlled in this repo (see `CLAUDE.md`), unlike most other Lambdas. Does an atomic DynamoDB `UpdateItem` with `ADD`, guarded by `ConditionExpression: attribute_exists(setName)` so a bad `setName`/`year` pair 404s instead of silently creating a garbage item.

### Get checklist by set name
- **URL**: `https://xbizlwvad5.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `setName`
- **Called from**: `openChecklistModal()` in `scripts/wax.js` (used by `waxReviews.html`'s "Checklist" link/modal — see `FRONTEND.md`), `initChecklistPage()` in `scripts/wax.js` (each `/reviews/<slug>/checklist/` page, for its filters and PDF), and `tools/generateReviewPages/generate.mjs` (`fetchChecklists()`, once per set with a checklist, two at a time, to pre-render those pages; it reads the URL from `CHECKLIST_API_URL` in `wax.js`). In the CMS: `loadChecklistGroupForEdit()` in `scripts/checklistUpload.js` (`cms/uploadChecklist.html?mode=edit`, with `cache: "reload"`) and `loadSetChecklistSummary()` in `scripts/cmsCardSet.js` (`cms/setEdit.html`'s Checklist card).
- **Response**: raw JSON array of every `Checklists` item for that `setName` (main-set and insert-set cards together, undifferentiated) — `Cache-Control: public, max-age=1800`, same convention as "Get card sets by year" above.
- **Lambda**: `Lambdas/getChecklistBySetName/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). `Query`, not `Scan`, on `Checklists`' partition key. Public, no Cognito Authorizer — built later than the other three endpoints in this section (Step 2 of the checklist feature), but the same public trust level.

### Search players by name
- **URL**: `https://evlsyozjb0.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `q` (a player name or partial name, minimum 2 characters) **or** `audit=1` **or** `namesOnly=1` **or** `groups=1` — mutually exclusive modes, see below.
- **Called from**: `siteSearch.js`'s `siteSearchPlayerCards()` (`q` mode, only as the fallback for a player's cards when the build's `reviews/player-cards.json` is missing; it backed `playerSearch.html` until that page was retired on 2026-12-28); the build's `tools/generateReviewPages/generate.mjs` (`groups=1`, to list every checklist for the player data files); the `groups=1` mode from `fetchChecklistGroups()` in `scripts/cmsChecklists.js` (the CMS Checklists list and the upload page)
- **Response** (`q` mode): `{ query, results: [{ setName, year, blogCat, setID, cards: [{ cardNumberDisplay, playerName, notes, type, insertSetName }] }] }` — grouped by set, sorted alphabetically by `setName`. `setID` comes from the same `Cards` item as `year`/`blogCat` and lets the frontend link to that exact set (it is absent when `year`/`blogCat` are `null`). `year`/`blogCat` are `null` when no matching `Cards` item was found for that `setName` (the frontend shows the set name as plain text instead of a link in that case). `{ error }` with a 400 if `q` is missing or under 2 characters.
- **Response** (`audit=1` mode): `{ totalDistinctSetNames, linkedCount, unlinkedSetNames, orphans }` — a data-integrity check, not part of the search feature itself; enumerates every `setName` in `Checklists` and reports which have no matching `Cards` item (a staged review counts as a match). `orphans` is the same unlinked sets broken down to individual checklists: `[{ setName, insertSetName, type, count }]`, one per group (`insertSetName` is `""` for a set's main checklist, `type` is `main`, `insertSet` or `extendedSet`), sorted by set then group. The CMS Dashboard's Checklist Integrity Check lists and deletes from it; the first three fields are unchanged. The check requests it with `cache: "reload"`, since the response carries a 30-minute cache header. See `DATA_MODEL.md`'s "setName ↔ Cards.setName 1:1 assumption" note.
- **Response** (`namesOnly=1` mode): `{ playerNames: [...], playerCounts: [...] }` — every distinct `playerName` in `Checklists`, deduped and sorted alphabetically, and a parallel array of how many cards each name is on. A player's count includes the combo cards they appear on ("Nick Suzuki / Cole Caufield" counts for both, when each also has a card of their own); a combo name's own count is just the cards with that exact name. It backed the retired `playerSearch.html`'s type-ahead (fetched once, filtered locally per keystroke) and no live page calls it now: Search reads the build's `reviews/player-names.json`, made with the same counting rule (see `FRONTEND.md`'s "Search" section). The counts are tallied during the same `Scan` that collects the names, so they cost nothing extra.
- **Response** (`groups=1` mode): `{ sets: [{ setName, setID, groups: [{ insertSetName, type, count }] }] }` — every set in `Checklists`, sorted by name, with each checklist group (`insertSetName` `""` for the main set; `type` `main`, `insertSet` or `extendedSet`) and its card count, plus the `setID` of the set's review (`null` when it has none). Backs the CMS Checklists list (`cms/checklists.html`) and the upload page's "replaces N cards" summary and set type-ahead. The CMS requests it with `cache: "reload"`, so a fresh save shows despite the 30-minute cache header.
- **Lambda**: `Lambdas/searchPlayerName/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Full paginated `Scan` of `Checklists` (no index on `playerName`), matched case-insensitively in code, plus a per-matched-set `Query` against `Cards`. Public, no Cognito Authorizer — same trust level as "Get checklist by set name" above; `Access-Control-Allow-Origin: "*"`.

### Get NHL scores
- **URL**: `https://kckdcdjqch.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: none in normal use. `date=YYYY-MM-DD` reads that day instead of today — a testing aid.
- **Called from**: `refreshTickerLeague()` in `scripts/ticker.js` (the NHL section of the scores ticker under the masthead on the pages that carry it — see `FRONTEND.md`)
- **Response**: `{ date, games, previous, upcoming }` — today's games ("today" = the calendar date in Eastern time, not the NHL's own `/score/now`), plus the previous game day's finished and still-live games in `previous` until today's first game starts (`[]` after that). With no games today, `upcoming` is `{ kind: "season" | "next", startTimeUTC, games }` — the next game day, or the regular season's opener while it's still ahead — with every game that day; `null` when neither exists (summer) or the lookup fails. Each game is `{ id, state, startTimeUTC, period, periodType, clock, inIntermission, lastPeriodType, away: { abbrev, score, logo }, home: {...} }` — a shape of our own, not the NHL's raw one. `Cache-Control: public, max-age=30` while any game (today's or the previous day's) is live, `max-age=300` otherwise — never past midnight Eastern. On any upstream failure, `502 { error }` with `max-age=0`.
- **Lambda**: `Lambdas/getNhlScores/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). The only endpoint on the site that reads from a third-party API rather than DynamoDB: it proxies the NHL's undocumented `api-web.nhle.com`, which sends no CORS headers — see `NHL_API.md`. Public, no Cognito Authorizer; `Access-Control-Allow-Origin: "*"`. Deployed to `dev`, like the rest of this section.

### Get NHL game details
- **URL**: `https://kx7zuay324.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: `gameId` — the NHL's 10-digit game ID (e.g. `2026020075`); anything else gets `400 { error }`.
- **Called from**: `openNhlGameModal()` in `scripts/ticker.js` (the game modal opened by clicking a ticker chip on any of the ticker pages — see `FRONTEND.md`)
- **Response**: one game in a shape of our own — `{ id, state, startTimeUTC, gameDate, venue, gameCenterUrl, period, periodType, clock, inIntermission, lastPeriodType, away, home, linescore: { periods: [{ label, away, home }], totals }, decisions: { winner, loser } | null, teamStats: [{ label, away, home }], scoring: [{ label, goals: [{ time, team, scorer, scorerTotal, assists: [{ name, total }], strength, emptyNet, awayScore, homeScore }] }], shootout: [{ team, player, result }], threeStars: [{ star, name, team, position }], recap: { headline, summary, imageUrl, url } | null, video: { id, title, duration, thumbnailUrl } | null }`. Each team is `{ abbrev, name, record, score, sog, logo }`. `record`, `recap` and `video` are `null` when that optional source is unavailable. `Cache-Control`: `max-age=30` live, `300` upcoming, `3600` final with a recap, `600` final without one yet (so a recap posted after the game is picked up), `0` on errors. `502 { error }` if a required NHL source fails.
- **Lambda**: `Lambdas/getNhlGameDetails/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Combines six NHL sources — see `NHL_API.md`'s "Game modal sources". Public, no Cognito Authorizer; `Access-Control-Allow-Origin: "*"`. **Deployed to `prod`**, the first non-Autobus endpoint there, per `ARCHITECTURE.md`'s "new endpoints go on `prod`" rule.

### Get PWHL scores
- **URL**: `https://lgk2lrxenb.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Query params**: none in normal use. `date=YYYY-MM-DD` overrides "today" — a testing aid; it only finds games within the feed's ±2-game-day window around the real today.
- **Called from**: `refreshTickerLeague()` in `scripts/ticker.js`, for the PWHL section of the scores ticker on the ticker pages — fetched in parallel with "Get NHL scores"; only its first render waits for the NHL, up to 2.5s (see `FRONTEND.md`)
- **Response**: the same shape as "Get NHL scores" — `{ date, games, previous }` with identical game fields — plus `upcoming`: `{ kind: "season" | "next", startTimeUTC, games } | null` (`games`: every game on that league date, same fields as above), sent on any day with no games today ("Next game" for the next regular-season or playoff game, "Season starts" before the regular season's first game, `null` in summer). `Cache-Control`: `max-age=60` while a game (today's or the previous day's) is live, `900` otherwise — never past midnight Eastern — and `0` on errors. `previous` includes still-live games as well as finals. `502 { error }` if the feed fails — including its signature empty `200`.
- **Lambda**: `Lambdas/getPwhlScores/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Proxies HockeyTech's PWHL feed, which returns an empty body to any request with an `Origin` header, so the browser can't call it — see `PWHL_API.md`. Public, no Cognito Authorizer; `Access-Control-Allow-Origin: "*"`. Deployed to `prod`.

## CMS — blog authoring

### Create blog post
- **URL**: `https://s4ge5t9w06.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ published, title, imgName, imgCap, author, postBody, blogType }`
- **Called from**: `submitBlog()` in `scripts/cmsBlog.js` on `cms/createBlogPost.html` (no entry loaded)
- **Response**: `{ message }`
- **Note**: this exact URL is the worked example in `Documentation/Creating A New Lambda.txt`, so this is likely the very first endpoint built for the site.
- **Auth**: `submitBlog()` sends the Cognito token as an `Authorization` header (via `getAuthToken()`), and the endpoint enforces it with a Cognito Authorizer, like every other cardStack create/update/delete/list endpoint — see `AUTH.md`. (This line used to say no header was sent, which stopped being true once the cardStack endpoints were put behind the authorizer.)
- **Lambda**: `Lambdas/createBlogPost/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Generates `blogID` via `crypto.randomUUID()`; `time` (the actual DynamoDB sort key) is set server-side to `new Date().toISOString()`.

### Update blog post
- **URL**: `https://836pk40tsl.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: PUT
- **Body**: `{ blogID, title, img, imgCap, published, blogType, time, postBody }`
- **Called from**: `submitBlog()` in `scripts/cmsBlog.js` on `cms/blogEdit.html` (an entry loaded)
- **Response**: `{ message }`
- **Lambda**: `Lambdas/updateBlogPost/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Plain `UpdateCommand` keyed on `blogType`+`time`.

### Delete blog post
- **URL**: `https://j9dhm7nwhk.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: DELETE
- **Body**: `{ blogID, blogType, time }`
- **Called from**: `deleteBlog()` in `scripts/cmsBlog.js` (used by `cms/blogEdit.html`, confirmed with the user via `cmsConfirm()` first — see `CMS_GUIDE.md`'s "CMS alert / confirm modals" section)
- **Response**: `{ message }` on success, `{ error }` on failure (404 if the `blogID`/`blogType`/`time` combination doesn't match an existing item, since the Lambda's `DeleteItemCommand` uses `blogType`+`time` as the key with a `ConditionExpression` requiring `blogID` to also match as a safety check)
- **Lambda**: `Lambdas/deleteBlogHandler/` (source in this repo — see `LAMBDA_FUNCTIONS.md`)

### Get all live blogs (for the edit picker)
- **URL**: `https://pqf303gfq6.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Called from**: `initBlogList()` in `scripts/cmsBlog.js` (used by `cms/pickBlog.html`), and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check)
- **Response**: `{ items: [...full blog records...] }`. **Corrected 2026-08-15**: previously documented as `{ blogs: [{ title, blogID, blogType }] }`, a narrow projection — the real Lambda (`Lambdas/listBlogsForUpdate/`) does a full unfiltered `Scan` on `Blogs` (`published = true`) with no `ProjectionExpression` at all, so every field comes back, not just `title`/`blogID`/`blogType`. The frontend just doesn't use the extra fields.
- **Lambda**: `Lambdas/listBlogsForUpdate/` (source in this repo — note the AWS function name doesn't match the endpoint's API name, `getBlogsForUpdate`; see `LAMBDA_FUNCTIONS.md`).

### Get all staged (draft) blogs
- **URL**: `https://sh8girwnxg.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Called from**: `initBlogList()` in `scripts/cmsBlog.js` (used by `cms/pickBlog.html`), and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js`
- **Response**: `{ items: [...full blog records...] }`. **Corrected 2026-08-15**: same story as "Get all live blogs" above — full `Scan` (`published = false`), full records, not a narrow projection.
- **Lambda**: `Lambdas/getStagedBlogsForUpdate/` (source in this repo — see `LAMBDA_FUNCTIONS.md`).

### Get a single blog by ID
- **URL**: `https://gcd40hir88.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `blogID` only — `blogType` used to also be required but was dropped 2026-09-04 once the Lambda no longer needed it (see below); `cms/blogEdit.html` reads `blogType` from the loaded entry for its update and delete requests, it just no longer gets sent to this specific endpoint.
- **Called from**: `initEditBlogPage()` in `scripts/cmsBlog.js` (used by `cms/blogEdit.html`)
- **Response**: `{ item: { postBody, published, blogType, time, title, img, imgCap, ... } }`
- **Lambda**: `Lambdas/getBlogByID/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Converted 2026-09-04 to a `Query` against the `blogID-index` GSI (404 if no match) — previously queried `blogType` (partition key) with a `FilterExpression` on `blogID`, reading every post of that type before filtering. See `DATA_MODEL.md`'s `Blogs` table.

## CMS — card set authoring

### Create card set
- **URL**: `https://05uss9ffij.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ blogStatus, seoPageTitle, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, postBody, mfg, headerImgName, footerImgName, blogCat, printRun, keyRookies, retailPrice, waxPack, waxPack2 }` — `printRun`, `keyRookies`, `retailPrice`, `waxPack` and `waxPack2` are optional and only stored when non-blank. `waxPack`/`waxPack2` are `"<year>-<packKey>"` links to The Wax Museum (see `DATA_MODEL.md`); a value that isn't a 4-digit year, a hyphen and a slug is a **400** `{ error: "A wax pack must be a pack's year and key, like 1990-o-pee-chee" }`.
- **Called from**: `createCardSet()` in `scripts/cmsCardSet.js` (used by `cms/createCardSet.html`)
- **Response**: `{ message }` on success; `{ error, details }` on failure (frontend reads `response.ok` to distinguish). Since 2026-10-30 a **400** `{ error }` comes back when `seoURLSlug` is missing or not lowercase letters, numbers and single hyphens, or (for `blogStatus` "OK") when another live set already uses the slug ("... is already used by the live set ..."); a **500** `{ error: "Could not check the SEO Friendly URL is unique" }` when that duplicate check itself fails (the Lambda's role needs `dynamodb:Query` on the `blogStatus-year-index` GSI). A live save also starts a site build through the `Cards` stream (`REVIEW_PAGES.md`).
- **Lambda**: `Lambdas/createCardPost/` (source in this repo — note the AWS function name doesn't match the frontend's `createCardSet()` caller name, see `LAMBDA_FUNCTIONS.md`). Generates `setID` via `Math.random().toString(36)` (not a UUID). Hardcodes the S3 image URL prefix (`headerImg`/`footerImg`) server-side — worth knowing if image hosting ever moves off direct S3 URLs (a CloudFront-fronted image bucket was explored and shelved around 2026-08-15).

### Update card set
- **URL**: `https://bb8yehibjb.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: PUT
- **Body**: `{ blogStatus, seoPageTitle, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, postBody, headerImgName, footerImgName, mfg, printRun, keyRookies, retailPrice, waxPack, waxPack2 }` — `printRun`, `keyRookies`, `retailPrice`, `waxPack` and `waxPack2` are each three-way: a non-blank value is set, a blank one removes the attribute, and a body without the key leaves it untouched (so an older cached CMS script can't wipe it). A malformed `waxPack`/`waxPack2` is a **400**, with the same message as Create card set.
- **Called from**: `updateCardSet()` in `scripts/cmsCardSet.js` (used by `cms/setEdit.html`)
- **Side effect**: the Lambda also sets `updatedAt` to the current time on every save (the request body doesn't carry it); the sitemap generator publishes it as the review's `<lastmod>`. Every save also changes `updatedAt`, so a save to a live set starts a site build via the `Cards` stream and `cardsRebuildTrigger` (`REVIEW_PAGES.md`).
- **Validation (since 2026-10-30)**: **400** `{ error }` when `seoURLSlug` is missing or malformed, or (for `blogStatus` "OK") already used by another live set; the Lambda's role needs `dynamodb:Query` on the `blogStatus-year-index` GSI for that check, and without it every live save fails with the catch-all "Failed to update card set" 500.
- **Response**: accepted in several shapes — a plain string, `{ message }`, or `{ body }` (itself either a JSON string to parse or plain text). See `updateCardSet()` in `scripts/cmsCardSet.js` for the exact unwrapping logic.
- **Lambda**: `Lambdas/updateCardSet/` (source in this repo — see `LAMBDA_FUNCTIONS.md` for a real incident this Lambda caused on 2026-08-15: an unrelated CloudFront cache-invalidation side effect, sharing a try/catch with the actual DynamoDB update, started throwing 500s on every save after its target distribution was deleted — fixed by removing that side effect entirely).

### Delete card set
- **URL**: `https://8q5ly5ixej.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: DELETE
- **Body**: `{ setID, setName, year }`
- **Called from**: nothing. **Retired 2026-12-14**: `cms/setEdit.html`'s Delete Set button was removed, because sets are never deleted. The route and the Lambda are still deployed behind their Cognito Authorizer; the Lambda's header marks it safe to delete in AWS (function and API `8q5ly5ixej`), then its directory here.
- **Response**: `{ message }` on success, `{ error }` on failure (404 if the `setID`/`setName`/`year` combination doesn't match an existing item, since the Lambda's `DeleteItemCommand` uses `setName`+`year` as the key with a `ConditionExpression` requiring `setID` to also match as a safety check)
- **Lambda**: `Lambdas/deleteCardSetHandler/` (source in this repo — see `LAMBDA_FUNCTIONS.md`)

### Get all live card sets (for the edit picker)
- **URL**: `https://tx7romovbd.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Called from**: `fetchCardSetList()` in `scripts/cmsCardSet.js` (`initCardSetList()`, `cms/pickCardSet.html`, which also reads `hasChecklist` for its Checklist column).
- **Response**: tolerant of several shapes — a raw array, `{ body: "<json array>" }`, `{ body: [...] }`, or `{ Items: [...] }`.
- **Lambda**: `Lambdas/getCardSets/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Queries the `blogStatus-year-index` GSI, `blogStatus = "OK"`, projecting only `setName, setID, blogCat, hasChecklist, year` (it returned full items, including every review body, until the picker was slow enough to notice).

### Get all staged (draft) card sets
- **URL**: `https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Called from**: `fetchCardSetList()` in `scripts/cmsCardSet.js` (`cms/pickCardSet.html`), and `loadImageUsageIndex()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check, which then reads each set in full through **Get a single card set by ID**), and `loadRecentlyEdited()` in `scripts/cmsDashboard.js` (the Dashboard's Recently edited list, with the Cognito token and `cache: "no-store"`).
- **Response**: same tolerant unwrapping as above; items include `setID`, `setName`, `blogCat`, `year`, `hasChecklist`, `now` and `updatedAt` (the last two for the Dashboard's dates). `hasChecklist` was added to the projection (2026-09-30) for a checklist type-ahead since removed; the Card Sets list now reads it for its Checklist column, and it is absent on a set that has never had one. **Fixed 2026-08-14**: the `getStagedCardSets` Lambda's `ProjectionExpression` originally only requested `setName, setID` from the `blogStatus-year-index` GSI, so `blogCat`/`year` came back `undefined` on every item — this silently broke both category grouping (everything fell back to "Other") and sort order (`year` comparisons were `NaN`). Fixed by expanding the projection to `setName, setID, blogCat, #yr` with `year` aliased via `ExpressionAttributeNames` (`year` is a DynamoDB reserved word, can't appear unescaped in a `ProjectionExpression`). `cardSetRow()` in `scripts/cmsCardSet.js` also keeps a defensive fallback — a staged set with no `blogCat` but a `mfg` value is treated as `"reg"` — kept intentionally in case a record is ever created directly in DynamoDB without going through the CMS form.
- **Lambda**: `Lambdas/getStagedCardSets/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Same GSI as `Lambdas/getCardSets/`, filtered to `blogStatus = "staged"`.

### Generate an SEO meta description (Claude)
- **URL**: `https://1el471sn04.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: POST (plus OPTIONS for CORS), Cognito Authorizer, bearer token in `Authorization`
- **Body**: `{ setName, reviewText, mfg?, size?, stars?, subsets? }` — `setName` up to 200 characters, `reviewText` up to 20,000
- **Called from**: `requestSeoDescription()` in `scripts/cmsFormUI.js`, via `generateSeoDescription()` (the "Generate with Claude" button on `cms/createCardSet.html` and `cms/setEdit.html`)
- **Response**: `{ description }` (at most 160 characters) on success; `{ error }` with 400 for bad input or 502 when Bedrock fails or declines
- **Lambda**: `Lambdas/generateSeoDescription/` (zip deploy, needs `@anthropic-ai/bedrock-sdk`). Calls Claude Haiku 4.5 on Amazon Bedrock. Full explanation in `SEO_DESCRIPTION_GENERATOR.md`.

### Get a single card set by ID
- **URL**: `https://733bwunxq6.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Query params**: `setID`
- **Called from**: `fetchCardSetByID()` in `scripts/cmsCardSet.js` (used by `cms/setEdit.html`), and `loadUsageCardSets()` in `scripts/cmsImageBrowser.js` (the Images page's "Where it's used" check reads every set in full, three requests at a time, since images also sit in a review's body)
- **Response**: array of one item (again tolerant of `{items:[...]}` / raw array / `{body:...}` / `{Items:[...]}`), containing `blogStatus, seoPageTitle, seoMetaDesc, seoURLSlug, seoTags, author, postBody, year, mfg, size, subsets, stars, formats, setName, headerImgName, footerImgName`.
- **Lambda**: `Lambdas/getCardSetByID/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Converted 2026-09-04 from a PartiQL `SELECT * FROM Cards WHERE setID=?` (a non-key `WHERE` clause, so it forced a full-table Scan under the hood) to a `QueryCommand` against the `setID-index` GSI — a real efficiency win, not just a style change. See `DATA_MODEL.md`'s `Cards` GSI table.

## CMS — wax packs (The Wax Museum)

Both back the CMS wax pack pages (`newWaxPack.html`, `waxPackEdit.html`,
via `scripts/cmsWaxPack.js`). Both send the Cognito ID token in an
`Authorization` header (`getAuthToken()`), and each Lambda's CORS
allows only `https://www.junkwaxhockey.com`. API Gateway enforces the
token (verified 2026-11-10; it had been unverified since a no-token
probe was blocked in the 2026-11-05 docs session): a request with no
token gets API Gateway's own 401 `{"message":"Unauthorized"}` before the
Lambda runs, on both. Reads use the public "Get wax packs" above.

### Save a wax pack (create or edit)
- **URL**: `https://b3qn1kny99.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: POST
- **Body**: `{ year, name, manufacturer, packaging, type, numCards, price?, frontImg?, backImg?, notesFront?, notesBack?, reviewSlug?, packKey? }`. With no `packKey` it creates (the key is slugified from `name`); with a `packKey` it edits that item.
- **Called from**: `submitWaxPack()` in `scripts/cmsWaxPack.js`.
- **Response**: 200 `{ message, year, packKey }`; 400 naming the first invalid field; 409 if a create's key already exists for that year; 404 if an edit's item doesn't exist (both through a `ConditionExpression`).
- **Lambda**: `Lambdas/saveWaxPack/` (`PutCommand` on `WaxPacks`).

### Delete a wax pack
- **URL**: `https://y4hs1e712l.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: DELETE
- **Body**: `{ year, packKey }`
- **Called from**: `deleteWaxPack()` in `scripts/cmsWaxPack.js` (after a `cmsConfirm()`).
- **Response**: 200 `{ message }`; 400 for a missing key; 404 if no such pack.
- **Lambda**: `Lambdas/deleteWaxPack/` (`DeleteCommand` with `attribute_exists(packKey)`).

## CMS — Sportspicks (the McFarlane page)

Both back the CMS Sportspicks pages (`newSportspick.html`,
`sportspickEdit.html`, via `scripts/cmsSportspicks.js`). Both send the
Cognito ID token in an `Authorization` header (`getAuthToken()`), and
each Lambda's CORS allows only `https://www.junkwaxhockey.com`. API
Gateway enforces the token (verified 2026-11-10): a request with no
token gets a 401 `{"message":"Unauthorized"}` before the Lambda runs.
Reads use the public "Get sportspicks" above.

### Save a sportspick (create or edit)
- **URL**: `https://ogga6wveok.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: POST
- **Body**: `{ releaseYear, playerName, series, variant?, image?, notes?, figureKey? }`. With no `figureKey` it creates (the key is slugified from series, player and variant); with a `figureKey` it edits that item.
- **Called from**: `submitSportspick()` in `scripts/cmsSportspicks.js`.
- **Response**: 200 `{ message, releaseYear, figureKey }`; 400 naming the first invalid field; 409 if a create's key already exists for that year; 404 if an edit's item doesn't exist (both through a `ConditionExpression`).
- **Lambda**: `Lambdas/saveSportspick/` (`PutCommand` on `Sportspicks`).

### Delete a sportspick
- **URL**: `https://4ucf8sbc65.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: DELETE
- **Body**: `{ releaseYear, figureKey }`
- **Called from**: `deleteSportspick()` in `scripts/cmsSportspicks.js` (after a `cmsConfirm()`).
- **Response**: 200 `{ message }`; 400 for a missing key; 404 if no such figure.
- **Lambda**: `Lambdas/deleteSportspick/` (`DeleteCommand` with `attribute_exists(figureKey)`).

## CMS — Money Wax (What's It Worth?)

Both back the CMS Money Wax pages (`newMoneyWax.html`, `moneyWaxEdit.html`,
and the set-intro dialog on `pickMoneyWax.html`, via `scripts/cmsMoneyWax.js`).
Both send the Cognito ID token in an `Authorization` header
(`getAuthToken()`), each Lambda's CORS allows only
`https://www.junkwaxhockey.com`, and API Gateway enforces the token (a
no-token request gets a 401 before the Lambda runs, verified
2026-12-17). Reads use the public "Get Money Wax" above. Every save or
delete starts a site build through the `MoneyWax` table's stream.

### Save a Money Wax entry or set intro (create or edit)
- **URL**: `https://8ul66e5wm0.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: POST
- **Body**: an entry, `{ setID, title, cardNumber?, notes?, image?, ungradedLow?, ungradedHigh?, gradedLow?, gradedHigh?, itemKey? }` (prices as numbers or numeric strings; with no `itemKey` it creates, the key slugified from card number and title; with one it edits that item). Or a set's intro, `{ setID, itemKey: "_set", intro }`, which is created or replaced.
- **Called from**: `submitMoneyWax()` (entries) and `sendMoneyWaxIntro()` (intros) in `scripts/cmsMoneyWax.js`.
- **Response**: 200 `{ message, setID, itemKey }`; 400 naming the first problem (a range with only one end, or low above high, or neither range given, or a field too long); 409 if a create's key already exists in that set; 404 if an edit's item doesn't exist (both through a `ConditionExpression`; an intro has no condition).
- **Lambda**: `Lambdas/saveMoneyWax/` (`PutCommand` on `MoneyWax`).

### Delete a Money Wax entry or set intro
- **URL**: `https://gznof2yl2b.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: DELETE
- **Body**: `{ setID, itemKey }` (`itemKey: "_set"` deletes the set's intro, leaving its entries).
- **Called from**: `deleteMoneyWax()` (after a `cmsConfirm()`) and `sendMoneyWaxIntro()` in `scripts/cmsMoneyWax.js`.
- **Response**: 200 `{ message }`; 400 for a missing key; 404 if no such item.
- **Lambda**: `Lambdas/deleteMoneyWax/` (`DeleteCommand` with `attribute_exists(itemKey)`).

## CMS — Dashboard To Do list

The Dashboard's To Do list (`cms/wlcms.html`, `scripts/cmsTodo.js`).
Both send the Cognito ID token, allow only the site's origin, and are
behind a Cognito authorizer (401 without a token, verified 2026-12-17).
Both answer `Cache-Control: no-store`.

### Get the To Do list
- **URL**: `https://2j31ewyxzg.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: GET
- **Called from**: `loadTodos()` in `scripts/cmsTodo.js` (fetched with `cache: "no-store"`).
- **Response**: 200 `{ todos: [...], updatedAt }` (`[]` and `null` before the first save).
- **Lambda**: `Lambdas/getCmsTodos/` (`GetCommand` on `CmsTodos`, key `listId: "dashboard"`).

### Save the To Do list
- **URL**: `https://f09taxd95b.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: POST
- **Body**: `{ todos: [{ id, text, done, doneAt? }], expectedUpdatedAt }` — the whole list, every time; `expectedUpdatedAt` is the `updatedAt` the page last loaded or saved (`null` for a first save).
- **Called from**: `saveTodos()` in `scripts/cmsTodo.js`, debounced 600ms after any add, tick, edit, move or delete.
- **Response**: 200 `{ updatedAt }`; 400 naming the problem (more than 200 items, a bad or repeated `id`, text not 1 to 300 characters, a done item without `doneAt`); **409** if the list changed since `expectedUpdatedAt` (another window saved first), which the page reports with a Reload button rather than overwriting.
- **Lambda**: `Lambdas/saveCmsTodos/` (`PutCommand` conditioned on `updatedAt = :expected`, or `attribute_not_exists(listId)` for a first save).

## CMS — checklist upload

Both endpoints back `cms/uploadChecklist.html` (`scripts/checklistUpload.js`)
— upload a checklist PDF, review/correct the parsed result, then save.
The list of stored checklists (`cms/checklists.html`) comes from "Search
players by name" in its `groups=1` mode, above.
See `DATA_MODEL.md`'s `Checklists` table and `LAMBDA_FUNCTIONS.md` for
the full picture, including why `parseChecklistPdf` needs the .zip
deploy treatment (a real `pdf-parse` dependency) while `saveChecklist`
doesn't.

### Parse a checklist PDF
- **URL**: `https://uurjs2v7i0.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ fileName, fileContent }` — `fileContent` is the PDF, base64-encoded client-side via `FileReader`. No S3 round-trip; checklist PDFs are small enough (a few hundred KB) to send directly in the request body.
- **Called from**: `handleChecklistFile()` in `scripts/checklistUpload.js`, as soon as a PDF is chosen or dropped
- **Response**: `{ setName, insertSetName, cards: [{ cardNumber, playerName, notes }], skippedDuplicates }` on success. `setName`/`insertSetName` are derived from the filename unless overridden (a comma splits base set name from insert set name; `insertSetName` is `""` for a main-set upload) — see `LAMBDA_FUNCTIONS.md` for the exact filename convention, including the trailing-sport-name strip. `skippedDuplicates` lists any duplicate-numbered lines the parser dropped (kept the first occurrence). Never writes to DynamoDB itself — purely parse-and-return, so a bad parse can be corrected in the browser before anything is saved.
- **Lambda**: `Lambdas/parseChecklistPdf/` (source in this repo — see `LAMBDA_FUNCTIONS.md`).

### Save a reviewed checklist
- **URL**: `https://w46hwbexed.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ setName, insertSetName, extended, cards: [{ cardNumber, playerName, notes }] }` — the parsed result, after any hand-editing in the review table (add/delete rows, fix a name, etc). `insertSetName` is optional/empty for a main-set save. `extended` is a boolean, honoured only when `insertSetName` is non-blank (and only when strictly `true`): it saves the group as an Extended Set (`type: "extendedSet"`) instead of an insert set.
- **Called from**: `saveChecklist()` in `scripts/checklistUpload.js` (both a new upload and `?mode=edit`, which re-saves a stored group's hand-corrected rows the same way)
- **Response**: `{ message }` on success (e.g. `"Replaced 0 existing card(s) with 264 new card(s) for \"...\" (main set)."`) — the message can also carry a `Warning:` suffix if the (non-fatal) Cards-table linking step failed or found no matching set, so the checklist itself still saved but won't show a checklist link on `waxReviews.html` yet. `{ error }` on a validation failure (400 — missing fields, or two cards sharing the same card number within this group; see `DATA_MODEL.md`'s "Sort-key collision guard") or a partial DynamoDB failure after retries (502).
- **Lambda**: `Lambdas/saveChecklist/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Full-replace semantics, scoped to the exact group (main set, or one specific insert set) being saved — deletes every existing item in that group before writing the new set. Also flips `hasChecklist: true` on the matching `Cards` item — see `DATA_MODEL.md`.

### Delete a checklist group
- **URL**: same as "Save a reviewed checklist" above — `https://w46hwbexed.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ setName, insertSetName, cards: [], confirmDelete: true }` — `insertSetName` empty means the main set. `confirmDelete` must be strictly `true`; it's the only way past the endpoint's non-empty-`cards` guard, so an accidental empty submit still 400s rather than deleting anything.
- **Called from**: `deleteChecklistGroup()` in `scripts/cmsChecklists.js` (a group's Delete button on the CMS Checklists list, `cms/checklists.html`), and `deleteChecklistGroupRequest()` in `scripts/adminTools.js` (the orphaned-checklist Delete in the Dashboard's Site health panel, `cms/wlcms.html`, one call per ticked checklist, with the same bearer token)
- **Response**: `{ message }` on success, naming the group (e.g. `Deleted the "Ice Gems" checklist from the 2023-24 Upper Deck Tim Hortons set.`), plus a note when the set's last group was removed and its `hasChecklist` link cleared. `{ error }` on **404** (no rows for that group — nothing was deleted), **400** (missing `setName`), or **502** (rows still unprocessed after retries, leaving the group partially removed).
- **Lambda**: same `Lambdas/saveChecklist/`. Reuses that function rather than adding a `deleteChecklist` endpoint: it already holds every needed permission, and a new endpoint would mean standing up an API Gateway REST API, IAM policy, CORS and Cognito Authorizer by hand. Deleting the set's **last** group also clears `hasChecklist` on the matching `Cards` item; deleting one group of several leaves it set.
- **Listing what's deletable**: the Checklists list gets every set's groups from the **public** "Search players by name" in `groups=1` mode — no auth, no new endpoint.

## CMS — image management (S3)

### Get S3 upload URL (presigned PUT)
- **URL**: `https://k95rdenpn5.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: POST
- **Body**: `{ fileName, directory, contentType }` — `directory` is the folder the picker is open on (`img/cards/` plus `v2/` in the file name for card sets, `img/wax-packs/`, `img/sportspicks/`, `img/money-wax/` or `img/blog/`).
- **Called from**: `putCmsImageFile()` in `scripts/cmsImageBrowser.js`, for the shared image picker on every CMS form with an image and the Images page's Upload (a phone copy is sent first, then the main file)
- **Auth**: none, and no authorizer: the one CMS gap left (see `AUTH.md`).
- **Response**: `{ uploadUrl, finalUrl }` — `uploadUrl` is a presigned S3 PUT URL the browser then uploads the raw file bytes to directly (bypassing this Lambda for the actual file transfer); `finalUrl` is the resulting public S3 URL.
- **Lambda**: `Lambdas/cmsImageUploader/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). 300s presign expiry; sets `CacheControl: public, max-age=31536000, immutable` on the eventual S3 object itself (unrelated to the API response's own caching, if any).

### List images in the bucket
- **URL**: `https://y3d5n8hq61.execute-api.us-east-2.amazonaws.com/dev`
- **Method**: GET
- **Called from**: `loadCmsImageFiles()` in `scripts/cmsImageBrowser.js` (the image picker and the Images page, once per page load, `cache: "no-store"`) and the rail counts in `scripts/cmsShell.js`
- **Response**: `{ files: [...] }` — full flat list of every object key in the bucket; the frontend filters client-side by folder.
- **Lambda**: `Lambdas/cmsImagePicker/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). `ListObjectsV2Command` on the whole bucket, no server-side prefix filter, following `NextContinuationToken`, so the list isn't capped at 1,000 keys.

### Delete an image
- **URL**: `https://oku49y7oo6.execute-api.us-east-2.amazonaws.com/prod`
- **Method**: DELETE
- **Body**: `{ key }` — the full S3 key, e.g. `img/cards/v2/1990-91_Pro_Set_header_edf20e.webp`.
- **Called from**: `sendImageDelete()` in `scripts/cmsImageBrowser.js` (the Images page's Delete, offered only after its "Where it's used" check finds the image unused, then a `cmsConfirm()`). Sends the Cognito token; behind a Cognito authorizer (401 without one, verified 2026-12-17); CORS allows only the site's origin.
- **Response**: 200 `{ message, deleted: [keys] }`; **400** if the key isn't in one of the five upload folders (`img/cards/`, `img/wax-packs/`, `img/sportspicks/`, `img/money-wax/`, `img/blog/`) or contains `..`; **403** for `img/blog/waxPacks_Home.webp`, which site pages hard-code where the usage check can't see it; **404** if the image doesn't exist; 500 if any file failed to delete.
- **Lambda**: `Lambdas/deleteCmsImage/`. A `-sm.webp` key is turned into its full-size key first, and a `.webp` is deleted together with its `-sm.webp` phone copy in one `DeleteObjectsCommand`, so the pair never splits. The role needs `s3:GetObject` (for the `HeadObject` existence check) and `s3:DeleteObject` on the bucket.

## Autobus Messaging Platform (SMS)

All four of these send an `Authorization` header carrying the raw
Cognito ID token from `getAuthToken()` (`scripts/auth.js`) — see
`AUTH.md`. These are also the only endpoints on the whole site that do
so.

### Send broadcast
- **URL**: `https://yzivv3xuw2.execute-api.us-east-2.amazonaws.com/prod/admin/send`
- **Method**: POST
- **Body**: `{ message, mode }` — `mode` is `"test"` or `"live"`. Per Confluence's "AMP SMS - Platform Core" page (the pre-repo doc for this Lambda), if `mode` is missing or anything other than `"live"` the Lambda defaults to `"test"` — a deliberate safeguard against an accidental live send, not just the frontend's Test Mode checkbox default.
- **Called from**: `sendBroadcast()` in `scripts/adminSMS.js` (used by `cms/smsAdmin.html`)
- **Response**: `{ results: [{ phone, firstName, status: "SUCCESS"|"FAILED", error }], mode }`. `SUCCESS` means Twilio accepted the request, not that the text was delivered (delivery status lives in Twilio's own logs). When Twilio refuses a number because the recipient opted out (error 21610), that row is `FAILED` with `error` = `"Opted out with Twilio (21610) - marked unsubscribed"`, and the Lambda also sets that number's `status` to `unsubscribed` in the table the send used, so the next broadcast skips it (see `LAMBDA_FUNCTIONS.md`).
- **Lambda**: `Lambdas/sendAlertHandler/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Per the same Confluence page: `mode: "live"` scans `Subscribers`, `mode: "test"` scans `SubscribersTest`, and either way only records where `status = "subscribed"` are included. Sends are sequential (one SMS at a time, not parallel) with each send wrapped in its own try/catch, so one recipient's failure is recorded as `FAILED` in the `results` array without aborting the rest of the broadcast. The Lambda's configured timeout is 1 minute 3 seconds specifically to allow for Twilio's per-message send time across the whole batch.

### Bulk import subscribers
- **URL**: `https://05b6ofo7i1.execute-api.us-east-2.amazonaws.com/prod/subscribers/bulk-upload`
- **Method**: POST
- **Body**: `{ csvContent: "<raw CSV text>" }` — the raw club sign-up CSV export, sent as-is (no client-side parsing or pre-processing, and no base64 encoding since CSV is plain text). The Lambda extracts the `Name`/`Your mobile number` columns itself — see `LAMBDA_FUNCTIONS.md`.
- **Called from**: `uploadBtn` click handler in `scripts/adminSMS.js`
- **Response**: `{ deletedCount, importedCount, skippedRows }` on success (200) — `skippedRows` is `[{ row, reason }]` for any CSV row skipped (missing name, unnormalizable phone number, or a duplicate phone number within the file), empty array if none. A structurally bad file (missing required headers, no data rows) returns 400 with `{ message, skippedRows }` and imports nothing. **Destructive**: a successful call deletes *all* existing subscribers before importing the new list (confirmed with the user via `cmsConfirm()` first — see `CMS_GUIDE.md`'s "CMS alert / confirm modals" section) — but the whole CSV is parsed and validated *before* anything is deleted, so a bad file never leaves the table empty. Every imported row is written as `status: "subscribed"`, and the deleted records include anyone added by hand and anyone who had unsubscribed. The import does not touch Twilio, so a number that had texted STOP stays blocked by Twilio (a later broadcast gets error 21610 for it, and the broadcast Lambda re-marks it `unsubscribed`). The list is meant to be uploaded once per season, so in practice the import is the season's opt-in event: see `AMP_SMS_PLATFORM.md`'s "Subscriber lifecycle".
- **Lambda**: `Lambdas/bulkSubscriberUpload/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Which table it truncates/imports into is set via `process.env.TABLE_NAME`, not hardcoded to `Subscribers`/`SubscribersTest` in the source — check the Lambda's environment config in the Console to confirm which one it currently targets.

### Add a single subscriber
- **URL**: `https://05b6ofo7i1.execute-api.us-east-2.amazonaws.com/prod/subscribers`
- **Method**: POST
- **Body**: `{ firstName, phoneNumber }`. Per the Subscriber Management part of Confluence's "AMP SMS - Platform Core" page (mirrored in `AMP_SMS_PLATFORM.md`), `phoneNumber` is accepted in several common formats — bare 10-digit (`9055550123`), 11-digit with leading `1` (`19055550123`), already-E.164 (`+19055550123`), or human-formatted (`(905) 555-0123`) — and normalized server-side to E.164; an unparseable number is rejected with `400`.
- **Called from**: `addSubscriberSaveBtn` click handler in `scripts/adminSMS.js`
- **Response**: 2xx on success; `{ error }` on failure (e.g. duplicate phone number, per the in-app copy). Per the same Confluence page's response-codes table, the exact shapes are: `200` → `{ ok: true, message, phoneNumber, firstName }`; `400` → `{ ok: false, error }`, either for a missing/invalid phone number or for a missing name (`error: "A name is required"`); `409` → `{ ok: false, error: "This phone number is already subscribed" }` on duplicate; `500` → `{ ok: false, error: "Internal server error" }` on unexpected failure.
- **Lambda**: `Lambdas/subscribeHandler/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). `ConditionExpression: attribute_not_exists(phoneNumber)` (409 on duplicate); sets `source: "web"` on the new record. Per Confluence, the full DynamoDB item written is `{ phoneNumber, firstName, status: "subscribed", source: "web", optInTimestamp }` — `firstName` here stores the full name as entered (the field is named `firstName` only for schema consistency with the bulk-import path, per that page's design-decisions note).

### List all subscribers
- **URL**: `https://05b6ofo7i1.execute-api.us-east-2.amazonaws.com/prod/subscribers/list` (same API as the two subscriber endpoints above; `prod` stage)
- **Method**: GET
- **Called from**: `openListSubscribersModal()` in `scripts/adminSMS.js` (the "...list all subscribers" link on `cms/smsAdmin.html`); fetched fresh on every open
- **Response**: `{ ok: true, total, subscribers: [{ firstName, phoneNumber, status }] }`, sorted case-insensitively by name; `status` is `"subscribed"` or `"unsubscribed"`. `500 { ok: false, error: "Internal server error" }` on failure. No caching header.
- **Auth**: Cognito Authorizer (`401` without a token). It returns phone numbers, so the authorizer is not optional.
- **Lambda**: `Lambdas/listSubscribers/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Read-only `Scan` of the live `Subscribers` table only (never `SubscribersTest`), following `LastEvaluatedKey`. The `status` shown is our own record of who we ask Twilio to text, not Twilio's opt-out list.

### Inbound SMS webhook (not called from this frontend)
- **URL**: not confirmed — see the note below.
- **Method**: POST (Twilio's webhook convention)
- **Called from**: nothing in this repo. This is the Twilio-to-us direction: the URL is configured directly in the Twilio Console as the phone number's inbound-message webhook, and Twilio calls it when a subscriber texts the number back. Discovered 2026-08-15 via the full Lambda inventory sync, not via the usual "grep frontend `fetch()` calls" method this whole document was built with — which is also why the URL isn't confirmed here; this codebase's AWS access covers Lambda source but not API Gateway config.
- **Body**: Twilio's standard inbound-SMS webhook form-encoded payload (`From`, `Body`, etc.), validated via `X-Twilio-Signature`.
- **Response**: TwiML XML, not JSON.
- **Lambda**: `Lambdas/inboundSMSHandler/` (source in this repo — see `LAMBDA_FUNCTIONS.md`). Handles `STOP`/`START`/`HELP` and related keywords for SMS opt-out/opt-in compliance (the opt-out words are Twilio's full default list, including `REVOKE` and `OPTOUT`). It only ever reads and writes the live **`Subscribers`** table: a STOP or START text never changes `SubscribersTest`.
