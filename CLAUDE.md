# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

junkwaxhockey.com — a hockey card site: an extensive vintage/junk-wax set review section
with checklists, a site search (players and set reviews), The Wax Museum (a wax pack gallery),
a Junk Wax timeline and a live NHL/PWHL scores ticker, plus a private
CMS and a small SMS broadcast tool for a cycling club. The original
blog (Tech and Mustang Mach-E) is still in the database, but its page
(`tech.html`) is archived in `Old HTML Pages/` and not published. It also
serves as the owner's AWS playground (Lambda, DynamoDB, Amplify), and
a place to use Claude Code.

**Full architecture, data model, API inventory, and CMS docs live in
`Documentation/` — start with `Documentation/README.md`.** It was
constructed by reading this codebase and is kept up to date; treat it as the primary
reference and this file as the short orientation on top of it.

## Commands

There is no linter or test suite for the site itself — it's plain static
HTML/CSS/JS with no bundler. Edit files directly and open them in a
browser (or push to deploy — see below). There is nothing to `npm install`
or `npm run` for local development: the root `package.json` exists only for
the Amplify build, whose `npm ci` installs two dev dependencies (`esbuild`
and `pagefind`, pinned in `package-lock.json`). The build steps run only in Amplify, in this
order (`amplify.yml`): (1) `node tools/generateReviewPages/generate.mjs`,
which writes `reviews/<slug>/index.html` (one page per live card set),
`reviews/index.json` and `sitemap.xml` into the build output, and
pre-renders the nav, footer, year picker and Browse By Set columns into the
build's copy of the pages; (2) `pagefind`, which indexes the generated
review pages' `#cardSetDiv` into `/pagefind/` for the site search (fatal on
failure; elements marked `data-pagefind-ignore`, the byline, Back/Next row
and votes, stay out of it); (3)
`node tools/minifyAssets/minify.mjs`, which minifies the public scripts and
`styles/styles.css` in place in the build's copy; (4) `rm -rf node_modules`,
so the installed packages aren't published; (5) `rm -rf "Old HTML Pages"`,
so archived pages aren't published either (everything else in the repo is,
including `Documentation/`, `Lambdas/` and this file). The generated files are
gitignored and never committed, so a local checkout has no `/reviews/` until
you run the generator yourself (optional, for a preview). Full explanation:
`Documentation/REVIEW_PAGES.md`.

**Minified assets (added 2026-10-30)**: the repo always holds readable
source; the deployed `scripts/{helper,wax,ticker,blogs,browseBySet,timeline,waxMuseum,mcfarlanesGarage,siteSearch}.js`
and `styles/styles.css` are minified copies with a linked source map
(`x.js.map`) beside each, so a production console error shows minified
lines unless dev tools are open. Never edit the minified output, and never
run `minify.mjs` on a working copy: it overwrites files in place, so it
refuses to run unless `AWS_APP_ID` (set by Amplify) or `--force-in-place`
is given (`--root <dir>` points it at a scratch copy). A new public script
or stylesheet must be added to the list in `tools/minifyAssets/minify.mjs`.
Keep top-level `function`/`let`/`const`/`var` declarations at the start of a
line: the tool checks that every such name survives minification (inline
`onclick` handlers and cross-file calls depend on them) and fails the build
otherwise, which leaves the previous deployment live. The minifier must run
after the generator, which reads the readable `helper.js`. The CMS scripts
and `scripts/fonts/*` are not minified. esbuild is pinned to 0.19.12 because
that is the last line supporting the build image's Node 16.

The exception is the **Lambdas** — every AWS Lambda function behind
this site's API Gateway endpoints now has its source checked into this
repo (as of 2026-08-15), one directory per function, named exactly
after its AWS Lambda function name (e.g. `Lambdas/sendAlertHandler/`,
`Lambdas/getBlogs/`, `Lambdas/updateCardSet/`). One function there is
*not* API-Gateway-backed: `amplifyBuildNotifier` runs off an
EventBridge rule and emails Amplify build results, and
`cardsRebuildTrigger` runs off the `Cards` table's DynamoDB Stream and
starts an Amplify build when a live card set changes — no frontend code
calls either. Each has its own minimal
`package.json` — three functions have a real dependency,
`sendAlertHandler` (`twilio`), `parseChecklistPdf` (`pdf-parse`,
deliberately pinned to its v1 major — see `Documentation/LAMBDA_FUNCTIONS.md`
for why) and `generateSeoDescription` (`@anthropic-ai/bedrock-sdk`); every
other function uses only `@aws-sdk/*` packages,
which ship with the Lambda Node.js runtime, so `dependencies` is
empty. None of them is deployed via any command here — edit the code
in this repo, then redeploy manually. **How you redeploy depends on
whether the function has a real dependency**: the 42 with empty
`dependencies` just need the updated `index.mjs` pasted directly into
the Lambda Console's inline code editor (Code tab) and Deploy clicked
— no zip needed, since there's nothing to bundle. The three with a
dependency need the full zip treatment instead: `npm
install` inside their directory, zip the code plus `node_modules`,
upload via Code tab → Update dropdown → "Update from a .zip file" —
pasting just the code into the inline editor would break it (`Cannot
find module` at runtime). Per the header comment most files carry:
**never edit any of them directly in the AWS Console without also
updating this repo** — this repo is the source of truth. One caveat:
most of these were pulled from the live Console on 2026-08-15 via `aws
lambda get-function`, not authored with that workflow in mind from the
start — if a function's behavior in production ever doesn't match what's
in its file here, someone edited it in the Console after that date
without syncing back; check `LastModified` via `aws lambda
get-function --function-name X` against this repo's git history for
that file.

**Deployment of the static site itself**: AWS Amplify Hosting
auto-builds and deploys on every push to `main` — there is no staging
branch or preview environment, so a push to `main` goes live as soon
as Amplify's build finishes. Amplify emails on build completion. A save
to a live card set in the CMS also starts a build (the `Cards` table's
DynamoDB Stream calls the `cardsRebuildTrigger` Lambda, which calls
`amplify:StartJob`), so new and edited sets reach the site with no push.
See `Documentation/ARCHITECTURE.md` and `Documentation/REVIEW_PAGES.md`
for details.

**Review pages, the sitemap and the link manifest are generated, not
committed, and never run by hand**: each Amplify build runs
`tools/generateReviewPages/generate.mjs` (via `amplify.yml`), which reads
the live `getPublicCardSets` endpoint and writes `reviews/<slug>/index.html`
for every live set (using `waxReviews.html` as the template, between its
`review-head` and `review-params` marker comments — keep those markers
intact; it also fills `year-picker`, `nav` and `footer`
markers there, the `nav`/`footer` markers of 11 static pages named by their
`data-nav-page`, the `year-picker` marker in `lockout.html` (the year
picker is one block, `yearPickerHtml()`, on both pages: never hand-copy its
markup), the `browse-*` markers in `browseBySet.html` and
`checklists.html` (the Checklists hub) and the
`wax-lcp` marker in `waxMuseum.html` (optional, a warning if it fails), by
running the browser's own `navHtml()`/`footerHtml()`/`yearPickerHtml()`/
`yearShelfHtml()`/`setShelfHtml()`/`browseColumnHtml()`/`checklistColumnHtml()`/
`browseItemListJsonLd()` (the `browse-jsonld` head marker) in a
sandbox, so keep the `// nav-block`/`// footer-block` sentinels in
`helper.js` and those functions DOM-free; a local run also rewrites those
tracked static pages, so discard that). Since 2026-11-19 it also
pre-renders the review itself into each page (`review-body`,
`card-intro` and `breadcrumbs` markers, plus both JSON-LD blocks in the
head), running `buildCardSetMarkup()`, `cardIntroHtml()`,
`cardSetJsonLd()` and the breadcrumb functions with each set's full
record from `getCardSetsByYear`, and writes
`reviews/<slug>/checklist/index.html` for each set with a checklist from
`tools/generateReviewPages/checklistTemplate.html`, running the
`// checklist-block` slice of `wax.js`: keep all of those, and what
they call, DOM-free. A checklist that fails to load fails the build.
Since 2026-12-19 it also writes each checklist's cards as
`reviews/<slug>/checklist/cards.json` (read by the checklist page and the
review's pop-up) and Search's player data, `reviews/player-names.json` and
`reviews/player-cards.json` (every checklist, reviewed or not, so a new
unreviewed checklist shows there after the next build), plus
`reviews/wax-packs.json` (The Wax Museum and the Wax Pack pop-up; optional,
a warning if it fails); each page falls back to its Lambda when its file is
missing.
It also writes `reviews/index.json` (what the nav, year picker and Search
read to link to `/reviews/<slug>/` pages) and `sitemap.xml` (one URL per
set and per checklist page, plus the static pages, each with a `<lastmod>`). `/reviews/` and
`/sitemap.xml` are in `.gitignore`. The generator exits without writing,
and so fails the build (Amplify then keeps the previous deployment), if
a live set has a missing, invalid or duplicate `seoURLSlug`, if
`getPublicCardSets` returns no `stars`, or if it can't find
`categoryRanges` in `scripts/helper.js` (it reads the year ranges from
there; keep that a plain object literal ending in `};`). It runs on
Node 16 in the build image, so it uses `node:https`, not `fetch`. Each
generated head also preloads the set's header image (the page's LCP) and
the set-data request; the data URL is the `SETS_BY_YEAR_URL` constant in
the generator and must stay identical to the one `fetchCardSetsByYear()`
builds in `scripts/wax.js` (see `Documentation/REVIEW_PAGES.md`, "Loading
speed").
`seoURLSlug` is a required CMS field, enforced by `seoSlugProblem()` and
by the `createCardPost`/`updateCardSet` Lambdas (which also reject a slug
another live set uses; their roles need `dynamodb:Query` on the
`blogStatus-year-index` GSI). The CMS Dashboard's "Review Pages Check" lists
live sets whose page isn't deployed. See `Documentation/REVIEW_PAGES.md`
and `Documentation/FRONTEND.md` ("Sitemap", "Linking to one specific
set").

**Checking Amplify build status from the CLI**: AWS CLI v2 is
installed, and a read-only IAM user (`amplify-readonly-cli`) is
configured in `~/.aws/credentials` on this machine — no setup needed,
just run e.g.:
```
aws amplify list-jobs --app-id d20qsyoicusf3p --branch-name main --max-results 3 --region us-east-2
```
That credential is long-lived (`aws configure`-style, not SSO) and
persists across sessions/machines-state until manually rotated — see
`Documentation/ARCHITECTURE.md` for details and where to rotate it.
**Its actual scope is broader than its name suggests**: despite being
named for Amplify, it can also read full Lambda source
(`aws lambda get-function`/`list-functions` both work — this is how
every Lambda's source got synced into this repo on 2026-08-15) — but
NOT API Gateway (`apigateway:GET` is denied). Confirm current scope
with `aws iam list-attached-user-policies --user-name
amplify-readonly-cli` before assuming either way; this is still a
read-only credential regardless of scope, no write/deploy access to
anything.

## Style guide: binding for public pages

Any new or changed public-page markup, CSS or script-built HTML **must**
follow `Documentation/STYLE_GUIDE.md`: colours only from the `:root`
tokens, the four fonts, the type scale, headings through the shared h2/h3
rules with no skipped levels, existing components reused, no inline
styles. Reuse before inventing; a deviation needs the owner's approval
first and is then recorded in the guide. Before calling a UI change
done, run its pre-flight checklist and `node tools/styleCheck/check.mjs`
(checks lines changed since the last commit; it must report nothing;
`--all` lists the whole backlog). The check is a local tool, never a
build step. `/cms` pages aren't bound by the public rules or checked by
the tool; the guide's own "The CMS" section is their design reference
(the shell, rail, Dashboard components, colours and type).

**New public pages: dark deploy first, always.** A new public page ships
behind the CMS login while it's iterated on: the file lives under `/cms`
(with `auth.js` first in its head and the `noindex, nofollow` robots tag,
otherwise the public page's own head and skeleton), is linked only from the
CMS nav, and is left out of the public nav, the footer and the sitemap
(`STATIC_PAGES`). It launches only when the owner says so: move it to the
repo root, drop `auth.js` and the robots tag, add its nav/footer link and its
sitemap entry. `cms/whatsItWorth.html` is the first.

**Modern web guidance: always.** Every CSS or HTML change, new or edited,
however small (markup built in JS and the generator templates included,
public pages and `/cms` alike), must be checked against the
`modern-web-guidance` skill: search, retrieve the relevant guides and
cross-check the change before calling it done (in Plan Mode, while
planning). Reusing an existing pattern is no exemption.

## Planning workflow

Before making any multi-file change, non-trivial refactor, or anything 
touching auth, data migrations, or shared/core modules, enter Plan Mode 
first (do not edit files until a plan has been reviewed and approved).

In Plan Mode:
- Read and analyze relevant files before proposing anything.
- Ask clarifying questions if requirements, architecture, or intended 
  approach are ambiguous — don't guess and proceed.
- Present a concrete plan: which files will change, in what order, and 
  why. Call out any assumptions explicitly (e.g. "I will reuse the 
  existing X type" — flag this so I can correct it if wrong).
- Wait for explicit approval before executing.

Exceptions — skip Plan Mode for: typos, single-line fixes, small copy 
edits, renames, or throwaway prototypes.

If, during execution, reality doesn't match the approved plan (you 
discover something the plan didn't account for), stop and return to 
Plan Mode with a revised plan rather than improvising a fix.

## Testing safety: never trigger a real SMS send

`cms/smsAdmin.html`'s "Send broadcast" button, when the **Test Mode**
checkbox is unchecked, sends a real SMS via Twilio to every subscriber
in the live `Subscribers` table (not `SubscribersTest`) — this is not a
sandbox and there is no dry-run mode. **Never click Send, and never
drive it via Playwright or any other automation, with Test Mode off** —
not even to verify a UI/styling change. Test Mode is checked by
default, so the risk only exists if it's been explicitly unchecked;
leave it checked for anything that isn't a deliberate, human-confirmed
real send. The `cmsConfirm()` "⚠️ LIVE MODE" warning this action
requires (see `Documentation/CMS_GUIDE.md`'s "CMS alert / confirm
modals" section) exists specifically to catch this — don't route around
it by clicking through it during a test.

If the send flow itself needs testing (e.g. verifying the confirm
modal, button states, or request payload), mock the `fetch()` call
instead of letting it hit the real Twilio-backed endpoint — the same
approach already used this session to test `cmsAlert()`/`cmsConfirm()`
against the other CMS delete/create/update endpoints without touching
real data.

## Architecture, in brief

- **Domains**: `www.junkwaxhockey.com` is the Amplify app (the bare domain 301s to `www`). `mellowjohnny.cc` was moved off Amplify and 301s everything to the new domain through a CloudFront Function. The origin is hardcoded where it fails quietly - Cognito callback, 8 Lambdas' CORS plus API Gateway OPTIONS, S3 CORS, TinyMCE's approved domains - see `Documentation/ARCHITECTURE.md` ("Domains, DNS and redirects") before changing it again.
- **Frontend**: one standalone `.html` file per page at the repo root and under `/cms`, no framework. Shared logic lives in `scripts/*.js` and is wired up per-page via `<script src>` tags. Pages coordinate via URL query params (`?year=`, `?blogType=`, `?pageName=`, `?blogCat=`) rather than client-side routing, except card set reviews, which each also have a generated page at `/reviews/<slug>/` with those values fixed in the HTML (the old query-string URLs still work). Details: `Documentation/FRONTEND.md`, `Documentation/REVIEW_PAGES.md`.
- **Backend**: "one Lambda + one API Gateway REST API per action" — there is no shared backend app/router. Every distinct operation (get blogs, create a blog post, get a card set by ID, get an S3 upload URL, send an SMS...) has its own hardcoded API Gateway URL, called directly from whichever `scripts/*.js` file needs it. Full inventory with request/response shapes: `Documentation/API_ENDPOINTS.md`.
- **Every live Lambda's source is version-controlled**, under `Lambdas/` — one directory per function, matching its exact AWS Lambda function name; see the `## Commands` section above for the sync/deploy workflow. Four turned out to be dead/orphaned (not called by any live frontend code) when the full inventory was pulled in on 2026-08-15, and were removed again once confirmed — see `Documentation/LAMBDA_FUNCTIONS.md` for which. A separate, older prototype directory, `Lambda Functions/` (note the space — a different thing from the no-space `Lambdas/`), no longer exists in this repo at all (deleted 2026-08-06, unrelated to the 2026-08-15 sync) — some docs still reference specific files that used to live there for historical context, even though those files are gone. Details: `Documentation/LAMBDA_FUNCTIONS.md`.
- **Data**: DynamoDB tables `Blogs` (all blog post types, including the hockey-card-adjacent ones, distinguished by `blogType`), `Cards` (card set reviews, distinguished by `blogCat`; a `hasChecklist` flag drives a "Checklist" link on `waxReviews.html` once a set has one, opening a modal that fetches and displays the full checklist via `getChecklistBySetName`, and the build gives each such set a static `/reviews/<slug>/checklist/` page that Browse By Set links to), `Checklists` (full card-by-card checklists per set, one item per card, uploaded via `cms/uploadChecklist.html` — see `Documentation/CMS_GUIDE.md`; searchable by player name across every set via Search, `siteSearch.html` and the nav's slide-out, which reads the build's player files, with `searchPlayerName` as its fallback; `playerSearch.html` was retired 2026-12-28 and 301s to `siteSearch.html`), `WaxPacks` (The Wax Museum's packs, keyed `year` + `packKey`, edited in the CMS wax pack pages, read by `getWaxPacks`; its stream also starts a site build), `Sportspicks` (McFarlane figures for the public `mcfarlanesGarage.html`, the McFarlane page, keyed `releaseYear` + `figureKey`, edited in the CMS Sportspicks pages, read by `getSportspicks`), `MoneyWax` (price ranges for the dark-deployed What's It Worth?, keyed `setID` + `itemKey`, edited in the CMS Money Wax pages; its stream also starts a site build), `CmsTodos` (the Dashboard's To Do list), and `Subscribers`/`SubscribersTest` (SMS opt-in list, real vs. test). `Checklists` and `Cards` both run On-Demand billing with a maximum-throughput cap (see `Documentation/ARCHITECTURE.md`) after real Provisioned-throughput exhaustion incidents — worth knowing before assuming either table can absorb an unbounded burst of requests (e.g. a script hitting a public read endpoint in a tight loop). Field-naming is inconsistent across older and newer code paths (e.g. `img` vs `imgName`, `status` vs `blogStatus`) — see `Documentation/DATA_MODEL.md` before assuming a field name. The real source checklist PDFs (one per set/insert set — the actual files uploaded via `cms/uploadChecklist.html`) live in `checklists/` at the repo root — this is the source of truth for them, not any local Desktop folder.
- **Images**: served from S3 bucket `mellowjohnny.cc.files` (`img/blog/`, `img/cards/`, `img/wax-packs/`, `img/sportspicks/`, `img/money-wax/`, `img/cms/`; browsed, checked and deleted on the CMS Images page). The CMS uploads new images via a Lambda-issued presigned URL, PUT directly from the browser to S3 (wax pack and figure photos are cropped and converted to WebP in the browser first; card set images are resized, sharpened and converted to WebP into `img/cards/v2/`, with a 750px `-sm.webp` phone copy that the live pages serve at 600px and below — see `Documentation/CMS_GUIDE.md`).
- **Fonts**: four families, all self-hosted from `fonts/` and declared once at the top of `styles/styles.css` — Nunito (nav, footer, picker), Source Sans 3 (all text, with real italics), Bebas Neue (masthead), Special Elite (review set details). No page loads Google Fonts. `customHttp.yml` gives `.woff2` files a one-year immutable cache, so a font update needs a new filename. See `Documentation/FRONTEND.md` ("Typography / fonts").
- **Auth**: Cognito Hosted UI gates page access to everything under `/cms` (`scripts/auth.js`). Note that this only gates the *page*. All four Autobus SMS endpoints, all 12 cardStack create/update/delete/list endpoints (blog posts, card sets — `scripts/cmsBlog.js` and `scripts/cmsCardSet.js`), and both checklist-upload endpoints (`scripts/checklistUpload.js`) attach a bearer token via `getAuthToken()`, and (confirmed 2026-08-20 for the first 15, checklist endpoints added after) genuinely enforce it server-side too, via a Cognito Authorizer on each of their API Gateway routes — not just a client-side courtesy. The wax pack and Sportspicks save/delete endpoints (`scripts/cmsWaxPack.js`, `scripts/cmsSportspicks.js`) also send the token, and their authorizers were verified 2026-11-10 (401 with no token); so do the Money Wax save/delete, To Do get/save and image delete endpoints (`saveMoneyWax`, `deleteMoneyWax`, `getCmsTodos`, `saveCmsTodos`, `deleteCmsImage`), verified 2026-12-17. Image upload/list (`cmsImageUploader`, `cmsImagePicker`) are the one remaining *gap* — no token sent, no authorizer. `getChecklistBySetName` (public checklist display on `waxReviews.html`) and `searchPlayerName` (Search's fallback for a player's cards, the build's checklist list, and the Dashboard's `?audit=1` data-integrity check) also have no auth, but that's *by design*, not a gap — same public trust level as the other read-only public GETs (`getBlogs`, `getCardSetsByYear`), not a CMS endpoint. `robots.txt` + a `noindex, nofollow` meta tag on every `/cms` page reduce discoverability but don't affect any of the above. See `Documentation/AUTH.md`.
- **Two unrelated tools share `/cms`**: the "cardStack" content CMS (blog posts + card set reviews, TinyMCE-based, plus a separate checklist-PDF-upload page not TinyMCE-based) and the "Autobus Messaging Platform" (Twilio SMS broadcast tool for a cycling club, nothing to do with blog/card content). cardStack's pages share one shell (a header bar plus a left rail built by `scripts/cmsShell.js`'s `CMS_RAIL`); `cms/wlcms.html` is its Dashboard, which also holds a growing set of self-service site-health checks (broken images, checklist-to-review linkage; formerly the separate `cms/admin.html`) that run client-side against the site's own public read APIs — no new backend involved. See `Documentation/CMS_GUIDE.md`.
- **`/cms` HTML page conventions**: all 22 pages under `/cms` follow a
  consistent `<head>` element order, script-tag placement (everything
  in `<head>`, nothing after it or at the bottom of `<body>`), and
  markup hygiene (no dead script tags/commented-out markup/unused
  `id`s, no self-closing void elements). Follow these for any new
  `/cms` page or edit to an existing one — see `Documentation/CMS_GUIDE.md`'s
  "HTML conventions for `/cms` pages" section for the specifics. This
  is scoped to `/cms`; the public pages at the repo root have their
  own established, different head structure.
- **Response-shape defensiveness**: frontend code that reads from several of these APIs (especially in `scripts/cmsBlog.js` and `scripts/cmsCardSet.js`) unwraps the response in multiple possible shapes (raw array, `{body: "...json..."}`, `{body: [...]}`, `{Items: [...]}`) in the same function — a sign the underlying Lambdas' contracts have shifted over time. When touching this code, check what shape the *current* Lambda actually returns rather than assuming the frontend's existing unwrap logic is exhaustive or correct.

## Legacy/orphaned files

`Old HTML Pages/` holds archived pages (including `tech.html` and
`example.html` since 2026-11-05). The Amplify build deletes the folder
before deploy, so nothing in it is published or read by any live code
path — see `Documentation/FRONTEND.md` for what each one actually is
before assuming it's dead weight to delete.
