# Architecture

## Overview

The site is a static frontend (plain HTML/CSS/JS, no framework; the
Amplify build generates the per-review pages, sitemap and link manifest
and minifies the public scripts and stylesheet — see `REVIEW_PAGES.md`) that talks directly to a set of individual AWS Lambda
functions, each exposed through its own API Gateway REST API. There is
no single backend app or router — every distinct action (get blogs,
create a blog, get a card set by ID, upload an image, send an SMS...)
is its own Lambda + its own API Gateway deployment + its own URL
hardcoded into the relevant frontend script. This is very much a
"one Lambda per verb" architecture, grown organically (see
`Documentation/Creating A New Lambda.txt` for the manual, step-by-step
process used to add each new one).

```
Browser (static HTML/CSS/JS, no framework)
   |
   |-- fetch() -----------> API Gateway (many separate REST APIs, "dev"/"prod" stages)
   |                              |
   |                              v
   |                        AWS Lambda (one function per endpoint)
   |                              |
   |                              v
   |                        DynamoDB (Blogs, Cards, Checklists, WaxPacks, Sportspicks, Subscribers, SubscribersTest)
   |
   |-- <img src>/S3 -----> S3 bucket "mellowjohnny.cc.files" (images, S3 presigned uploads)
   |
   |-- redirect ---------> Cognito Hosted UI (login, only for /cms/*)
   |
   |-- <img src> ---------> assets.nhle.com, media.d3.nhle.com (NHL logos, recap/video images)
   |
   |-- <img src> ---------> assets.leaguestat.com, res.cloudinary.com (PWHL team logos, PWHL wordmark)
   |
   '-- <iframe> ----------> players.brightcove.net (NHL highlights player in the game modal)
```

Content changes also travel a second path, from the CMS to the live
site without a git push (added 2026-10-30; the full explanation is in
`REVIEW_PAGES.md`):

```
CMS save --> DynamoDB Cards --stream--> Lambda cardsRebuildTrigger
         --> amplify:StartJob --> Amplify build (runs the generator)
         --> /reviews/<slug>/ pages + reviews/index.json + sitemap.xml deployed
```

The `MoneyWax` table's stream feeds the same Lambda (since 2026-12-13),
so a Money Wax save rebuilds the What's It Worth? pages the same way,
and so does the `WaxPacks` table's (since 2026-12-19), so a wax pack save
rebuilds `reviews/wax-packs.json`, which The Wax Museum reads.

## Hosting & deployment

The static site is deployed via **AWS Amplify Hosting**,
connected directly to this repo's git history. Until 2026-10-30 no
build config was checked in and Amplify ran its default no-op build
(the app's console build spec is `commands: []`). A root `amplify.yml`
now exists and runs, in order: `npm ci` (installs the two build tools,
`esbuild` and `pagefind`, from the root `package.json`/`package-lock.json`);
`node tools/generateReviewPages/generate.mjs`, which writes the
`/reviews/<slug>/` pages (with the review itself pre-rendered), the
`/reviews/<slug>/checklist/` pages, `reviews/index.json` and
`sitemap.xml` into the build output (all gitignored, never committed)
and pre-renders the nav,
footer, year picker and Browse By Set columns into the build's copy of the
pages; `pagefind` (since 2026-12-27), which indexes the review pages'
`#cardSetDiv` into `/pagefind/`, the site search's review index (fatal
since the search launched on 2026-12-28: a failed index fails the build);
`node tools/minifyAssets/minify.mjs`, which minifies the public
scripts and `styles.css` in place in the build's copy (the repo keeps
readable source; about 67 KB becomes 34.5 KB over the wire);
`rm -rf node_modules`, since the artifact is the whole directory and the
installed packages must not be published; and (since 2026-11-05)
`rm -rf "Old HTML Pages"`, so archived pages stay in git but aren't
published. Everything else in the repo is published as is, including
`Documentation/`, `Lambdas/` source, `tools/` and `CLAUDE.md`.

A root `customHttp.yml` (since 2026-11-05; Amplify reads it at build time,
and the console has no custom headers of its own) gives every `.woff2` file
`Cache-Control: public, max-age=31536000, immutable`. Every other file keeps
Amplify's default (`public, max-age=0, s-maxage=31536000`: cached a year at
the CDN, revalidated by the browser on each visit). The fonts can be cached
that hard because they are self-hosted under versioned filenames (`/fonts/`,
see `FRONTEND.md`, "Typography / fonts"); the site makes no request to Google
Fonts. Otherwise the site is still plain HTML/CSS/JS with no bundler. The
build image is Amazon Linux 2 with Node 16.19 and full git history (read from
a diagnostic build's log), which is why the generator uses `node:https`, not
`fetch`, and why esbuild is pinned to 0.19.12 (the last line that supports
Node 16).

- **Trigger**: two ways to start a build. Any push to the tracked branch (this repo shows `main` as that branch), and a save to a live card set in the CMS: a DynamoDB Stream on `Cards` calls the `cardsRebuildTrigger` Lambda, which starts a release job with `amplify:StartJob` (60 second batching, so a burst of saves is one build). See `REVIEW_PAGES.md`.
- **Process**: Amplify picks up the commit (or the job), runs the generator and the minifier, and deploys straight to production — there's no staging environment or manual promotion step. If either fails (bad slug data, API unreachable, a minified file that lost a top-level name, `npm ci` unable to reach the registry) the build fails and Amplify keeps serving the previous deployment.
- **Notification**: a custom email summary on build completion, sent by `Lambdas/amplifyBuildNotifier/` — an EventBridge rule on "Amplify Deployment Status Change" (filtered to `SUCCEED`/`FAILED`) invokes it, and it calls `amplify:GetJob` for the commit, duration and per-step detail before publishing plain text to an SNS email topic. It replaced Amplify's own built-in build notifications, which said only that a build finished; the failing step's log URL in particular now arrives in the email rather than having to be dug out of the Console. Setup steps and the IAM permissions it needs: `LAMBDA_FUNCTIONS.md`. Still the only build/deploy signal — there's no CI status check, PR gate, or Slack/webhook integration in play.
- **GitHub Pages is off (since 2026-11-10).** It had been switched on for the GitHub repo at some point and was quietly serving a second copy of the site from the repo's raw files, without the Amplify build (so no `/reviews/` pages, unminified files and `Documentation/` included). It surfaced as a "page build failed" email from GitHub after a push, a timeout on GitHub's side. Pages was turned off in the repo settings, and that URL now returns 404. Leave it off: Amplify is the only host.
- **Practical implication**: pushing to `main` ships to the live site. There's no separate preview/staging branch — the `published`/`blogStatus` draft flags in DynamoDB (see `DATA_MODEL.md`) are what stand in for a staging environment at the *content* level, but not at the *code* level. A broken commit to `main` goes live as soon as Amplify's build finishes.

This is separate from Lambda deployment, which is manual per-function
and not automated by this Amplify pipeline at all (see
`LAMBDA_FUNCTIONS.md`). Every live Lambda's source is version-controlled
in this repo under `Lambdas/`, but the deploy mechanics differ by
function: the 42 with no real npm dependency just need the updated
`index.mjs` pasted into the Lambda Console's inline code editor and
Deploy clicked, while `sendAlertHandler` (has `twilio`),
`parseChecklistPdf` (has `pdf-parse`) and `generateSeoDescription` (has
`@anthropic-ai/bedrock-sdk`) need a full `npm install` + zip +
"Update from a .zip file" upload instead.

### Domains, DNS and redirects

The site's address is `https://www.junkwaxhockey.com`, served by the
Amplify app (the bare `junkwaxhockey.com` 301s to `www` through an
Amplify redirect rule). Both domains are registered through Route 53,
so DNS lives in Route 53 hosted zones. Until 2026-10-12 the same app
served `mellowjohnny.cc`.

`mellowjohnny.cc` is **no longer attached to Amplify** and 301s every
path and query string to the same URL on `www.junkwaxhockey.com`.
Amplify can't do that itself: it applies host-based redirect rules for
an apex domain but silently ignores them for a `www` host (even an
exact-path rule on `www.mellowjohnny.cc` did nothing). Instead:

- a CloudFront distribution (`mellowjohnny-redirect`) whose origin is
  never reached, with a viewer-request CloudFront Function that answers
  every request with the 301, rebuilding the URL from the request's URI
  and query string;
- an ACM certificate in **us-east-1** (CloudFront only reads
  certificates from there) covering `mellowjohnny.cc` and
  `www.mellowjohnny.cc`, validated by DNS - **its validation CNAMEs
  must stay in the Route 53 zone or renewal fails**;
- Route 53 alias A records for the apex and `www` pointing at that
  distribution. If `mellowjohnny.cc` gets real content again, repoint
  those two records and delete the distribution - Amplify isn't
  involved.

**Search engines.** The bare-domain rule (`https://junkwaxhockey.com`
to `https://www.junkwaxhockey.com`, path and query kept) must be a
**301**: Amplify's default was a 302, which Google treats as temporary
and can keep the bare domain as the main address. `mellowjohnny.cc` is
also a verified Search Console Domain property (a
`google-site-verification` TXT record at its apex in Route 53), with a
Change of address to `junkwaxhockey.com` submitted on 2026-10-15.
**Keep that TXT record and the old domain's 301s for at least 180 days
(to about 2027-04-13), ideally permanently**: Search Console re-checks
ownership, and the redirects carry old links.

Four places hardcode the domain and fail quietly when it changes (all
four were updated for the move):

- **Cognito**: the callback must match a URL registered on the app
  client exactly (see `AUTH.md`).
- **CORS has two layers**: a Lambda's response
  `Access-Control-Allow-Origin` *and* the API Gateway `OPTIONS`
  (preflight) response must both allow the page's origin. Eight Lambdas
  send a fixed origin, now `https://www.junkwaxhockey.com`
  (`sendAlertHandler`, `subscribeHandler`, `bulkSubscriberUpload`,
  `parseChecklistPdf`, `saveChecklist`, `castVoteHandler`,
  `deleteBlogHandler`, `deleteCardSetHandler`); the other Lambdas send
  `*`, and the routes' `OPTIONS` replies are `*`. A `curl -X OPTIONS`
  with an `Origin` header is a safe way to check a Cognito-protected
  route - never send anything to `/admin/send`, the SMS endpoint.
- **S3 CORS** on `mellowjohnny.cc.files` (the browser's presigned-URL
  uploads) lists both origins.
- **TinyMCE**: the cloud editor's API key only works on domains
  approved in its Tiny account - see "Third-party services" below.

Amplify's CloudFront also caches pages for up to a year (`s-maxage`),
and only a new deploy clears it - editing a redirect rule doesn't flush
pages that were already cached.

### Cost/abuse backstop: AWS Budgets

A $5/month AWS Budget alerts by email if account spend approaches that
threshold — a cheap early-warning signal for runaway costs (e.g. from
API abuse — see `API_ENDPOINTS.md`'s throttling note) that doesn't
depend on actively watching anything. Configured in Billing and Cost
Management → Budgets, not tied to any specific service or region.

### Verifying a deploy from the CLI

As of 2026-07-16, AWS CLI v2 is installed on the primary dev machine,
authenticated as a dedicated IAM user, `amplify-readonly-cli`
(account `339740904141`), scoped to a custom read-only policy
(`AmplifyReadOnly` — nominally `amplify:Get*`/`List*` actions only, no
write access to anything). Its actual scope turned out to be broader
than the name suggests: it can also read full Lambda source
(`aws lambda get-function`/`list-functions`, confirmed 2026-08-15 —
see `LAMBDA_FUNCTIONS.md`), but not API Gateway (`apigateway:GET`
denied) and, as of 2026-08-24, not DynamoDB or IAM policy
introspection either. Still read-only regardless of exact scope — no
write/deploy access to anything; confirm current scope with
`aws iam list-attached-user-policies --user-name amplify-readonly-cli`
before assuming either way. This lets a build be checked without
opening the Amplify console:

```bash
aws sts get-caller-identity                          # confirm auth
aws amplify list-apps --region us-east-2              # find the app ID (currently d20qsyoicusf3p, "the-blog")
aws amplify list-jobs --app-id d20qsyoicusf3p --branch-name main --max-results 3 --region us-east-2
```

Each job entry includes `commitId`, `commitMessage`, and `status`
(`SUCCEED`/`FAILED`/`RUNNING`/etc), so a specific push can be matched
to its build result directly.

**Credential lifecycle**: this was set up via `aws configure` (static
access key + secret in `~/.aws/credentials`), not AWS SSO — see
`AUTH.md`'s discussion of the tradeoff if this pattern gets reused
elsewhere. Practically, that means:
- The credential does **not** expire on its own and does **not** need to be re-entered per session — it persists on disk until manually rotated or deleted.
- To rotate/revoke it: IAM console → Users → `amplify-readonly-cli` → Security credentials → deactivate or delete the access key (and issue a new one via `aws configure` if still needed).
- Being read-only limits the blast radius if the key were ever exposed, but it's still a standing credential sitting on disk indefinitely — worth keeping in mind if the dev machine's disk/backups are ever shared or exposed.

## Frontend

Plain multi-page HTML site, no bundler/framework (the deployed public scripts and stylesheet are minified copies made in the Amplify build; the repo holds the readable source — see `REVIEW_PAGES.md`):

- Every page is a standalone `.html` file at the repo root (`index.html`, `about.html`, `waxReviews.html`, `browseBySet.html`, `checklists.html`, `siteSearch.html`, `lockout.html`, `theJunkWaxYears.html`, `timeline.html`, `waxMuseum.html`, `mcfarlanesGarage.html`) or under `/cms`. `cards.html` and `cardChecker.html` were archived to `Old HTML Pages/` on 2026-08-15, and `tech.html` and `example.html` on 2026-11-05; that folder isn't published — see `FRONTEND.md`.
- Shared behaviour lives in `/scripts/*.js`, included per-page via `<script src>` tags — see `FRONTEND.md` for which script does what.
- Styling is a single `styles/styles.css`.
- Pages read query-string parameters (`?year=`, `?blogType=`, `?pageName=`, `?blogCat=`) to decide what content to fetch and how to render the nav — see `FRONTEND.md`. The exception is the card set reviews: each has a generated page at `/reviews/<slug>/` with those values fixed in the HTML, while the old query-string URLs still work (`REVIEW_PAGES.md`).

## Backend

- **API Gateway**: many independent REST APIs (each with its own random subdomain, e.g. `https://qeb63ean2e.execute-api.us-east-2.amazonaws.com/dev`), each fronting exactly one Lambda. Full inventory in `API_ENDPOINTS.md`. The older endpoints are deployed to a stage named `dev`; the newer ones — the 4 Autobus SMS endpoints, "Get all live sets (public)", the NHL/PWHL ticker endpoints and the three wax pack endpoints, among others (see `API_ENDPOINTS.md`) — are on `prod`. That split is historical, not meaningful — there's no separate dev environment behind either name (no separate Lambda/DynamoDB per stage), and this site has exactly one real target (production; see "Hosting & deployment" above — a push to `main` goes live immediately, no staging step). Not worth renaming the existing 25 to `prod` retroactively, since an API Gateway stage rename changes its invoke URL, which would mean updating every hardcoded URL in `scripts/*.js` plus this doc for a purely cosmetic fix — but any *new* endpoint going forward should be deployed to `prod` from the start, so new work doesn't keep perpetuating the `dev` label.
- **API Gateway compression and caching**: content encoding is a free per-API setting, turned on so far for the two large public reads, "Get card sets by year" (gzip took its response from about 50 KB to 17 KB) and "Get all live sets (public)" (about 45 KB to 7.7 KB), while the stage cache was tried and switched off as too expensive for this site's traffic. The `Cache-Control` headers the public Lambdas send still give repeat visitors browser caching. Details and a one-line check: `API_ENDPOINTS.md` ("Compression").
- **Lambda**: Node.js, using the modern modular `@aws-sdk/*` (v3) packages throughout (e.g. `@aws-sdk/client-dynamodb`), not the legacy `aws-sdk` v2. As of the 2026-08-15 sync, every live function's source is version-controlled in this repo under `Lambdas/`, not just `sendAlertHandler` — see `LAMBDA_FUNCTIONS.md` and the `## Commands` section of `CLAUDE.md` for the sync/deploy workflow.
- **DynamoDB**: at least `Blogs`, `Cards`, `Checklists`, `WaxPacks`, `Sportspicks`, `MoneyWax`, `CmsTodos`, `Subscribers`, `SubscribersTest` tables. See `DATA_MODEL.md`. `Cards` has a DynamoDB Stream turned on (new and old images) since 2026-10-30, and `MoneyWax` one since 2026-12-13; their only consumer is the `cardsRebuildTrigger` Lambda (see "Hosting & deployment" above and `REVIEW_PAGES.md`). **Billing mode**: `Checklists` and `Cards` both run **On-Demand**, not Provisioned — `Checklists` because `searchPlayerName`'s full-table `Scan`-per-search design (see `LAMBDA_FUNCTIONS.md`) exhausted a provisioned RCU ceiling almost immediately; `Cards` for the same reason once the CMS site-health checks (then `cms/admin.html`, now the Dashboard; also `LAMBDA_FUNCTIONS.md`) started making many rapid `Query` calls against it. Both also have an explicit **maximum throughput cap** set (DynamoDB Console → table → Additional settings → Maximum table throughput) — a deliberate middle ground: on-demand alone removes the fixed ceiling that caused the original throttling, but leaves read/write cost technically uncapped, and both tables sit behind fully public, unauthenticated read endpoints. The cap is a coarse, real-time circuit breaker against a runaway/abusive traffic spike, sized well above any known legitimate usage pattern (including bursty admin-tool runs) so it never interferes with normal traffic — complementary to, not a replacement for, the account-wide $5/month AWS Budget alert above, which is after-the-fact rather than preventative. Other tables' billing modes haven't been confirmed either way.
- **S3**: bucket `mellowjohnny.cc.files` serves all content images (`img/blog/`, `img/cards/` with its `v2/` subfolder of CMS-processed card images and their phone copies, `img/wax-packs/`, `img/sportspicks/`, `img/money-wax/`, `img/cms/`) directly over HTTPS (the favicons are in the repo, not S3), and also receives direct browser PUT uploads via presigned URLs generated by a Lambda (see `API_ENDPOINTS.md` → image upload). The CMS Images page can delete from the five upload folders through `deleteCmsImage`.
- **Cognito**: one User Pool, gates the `/cms` authoring tools via its Hosted UI. See `AUTH.md`.

## Third-party services

- **TinyMCE** (cloud-hosted, API key embedded in `cms/*.html`) — WYSIWYG editor used for blog post bodies and card set review bodies in the CMS. The key only works on domains approved in the Tiny account it came from; an unapproved domain gets a "domain is not registered" banner and a disabled editor. The current key is from an account created 2026-10-13, with `junkwaxhockey.com` and `www.junkwaxhockey.com` approved.
- **OpenWeatherMap** — the weather widget (`scripts/blogs.js`), whose only page, `tech.html`, was archived on 2026-11-05, so nothing live calls it now; API key is hardcoded client-side (`49f84d9cdb7907dfd2b02085e270372e`) — this is visible to anyone viewing page source, worth being aware of even though OpenWeather free-tier keys are generally meant to be used this way.
- **NHL API** (`api-web.nhle.com`, plus NHL.com's content API `forge-dapi.d3.nhle.com`) — free, undocumented, no API key. Feeds the scores ticker and the game modal on the ticker pages (Wax Reviews, Browse By Set, Lockout, The Junk Wax Years, Timeline), always through the `getNhlScores`/`getNhlGameDetails` Lambdas because `api-web` sends no CORS headers; only images (`assets.nhle.com`, `media.d3.nhle.com`) load directly in the browser. See `NHL_API.md`.
- **HockeyTech** (`lscluster.hockeytech.com`) — the PWHL's stats provider, no public API. Feeds the PWHL section of the scores ticker, always through the `getPwhlScores` Lambda: the feed returns an empty response to any request with an `Origin` header, so browsers can't call it. Uses the PWHL site's own public key. See `PWHL_API.md`.
- **Brightcove** — the NHL's own video player (`players.brightcove.net`, account `6415718365001`), embedded as an `<iframe>` in the game modal for highlights, loaded only when the visitor clicks play. Plays NHL pre-roll ads.
- **Twilio** — outbound SMS for the Autobus Messaging Platform, called from the `sendAlertHandler` Lambda using account credentials stored as Lambda environment variables (not in this repo).
- **Google Tag Manager** — container `GTM-T8TJF7RQ`, on every public page and the generated review and checklist pages, each with the same loader: the `dataLayer` queue is set up inline and `gtm.js` is injected on `window` `load`, so it never competes with the page's own requests. Google Analytics (`G-JMGVGK09QX`) runs as a tag inside the container rather than as code on the pages. The exact snippet is in `STYLE_GUIDE.md` ("Analytics"); since 2026-11-06 no page uses the old blocking `<script async src>` tag.
- **SweetAlert** (`unpkg.com/sweetalert`) — used for the small utility pages (Card-O-Matic, Quadratic solver) instead of native `alert()`.

## Notable cross-cutting patterns

- **No shared "API client"**: each script builds its own `fetch()` calls with a hardcoded API Gateway URL. Adding/rotating an endpoint means updating the URL string wherever it's called from.
- **Inconsistent response shapes**: several frontend functions defensively unwrap the Lambda response in multiple possible shapes (e.g. `fetchCardSetList()` in `scripts/cmsCardSet.js` checks for `Array.isArray(data)`, `data.body` as a string, `data.body` as an array, and `data.Items` all in the same function). This strongly suggests the underlying Lambdas have been rewritten/tweaked over time without the response contract being fully stabilized.
- **`published: true/false` in `Blogs` and `blogStatus: "OK"/"staged"` in `Cards`** are the site's lightweight draft/publish workflow — see `DATA_MODEL.md` and `CMS_GUIDE.md`.
