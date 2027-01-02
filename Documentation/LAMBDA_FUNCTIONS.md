# Lambda Functions

**Every live Lambda function has its source checked into this repo**,
under `Lambdas/`, one directory per function, named exactly after its
AWS Lambda function name. As of 2026-12-17 `Lambdas/` holds 45
directories: 43 sit behind API Gateway, and two don't —
`amplifyBuildNotifier` (added 2026-09-29) runs off EventBridge, and
`cardsRebuildTrigger` (added 2026-10-30) off DynamoDB Streams; they are
the only functions here no frontend code ever calls. The newest are
`getMoneyWax`, `saveMoneyWax` and `deleteMoneyWax` (2026-12-13, What's
It Worth?), `getCmsTodos` and `saveCmsTodos` (2026-12-14, the Dashboard's
To Do list) and `deleteCmsImage` (2026-12-16, the CMS Images page),
covered in their own sections below, after the Wax Museum and
Sportspicks trios (2026-11-01 and 11-09). (The history: on
2026-08-15, 30 of the then-34 API Gateway functions were in the repo
and the other 4 were found dead and removed.)
Most were pulled directly
from the live Console via `aws lambda get-function` using the
`amplify-readonly-cli` credential (see `CLAUDE.md` — its actual IAM
scope turned out to be broader than its name suggests: it can read
full Lambda source, though not API Gateway config, and (confirmed
2026-08-24) not DynamoDB or IAM policy introspection either). Thirteen
were already in the repo, hand-built here rather than pulled:
`Lambdas/sendAlertHandler/`, `Lambdas/castVoteHandler/`,
`Lambdas/deleteBlogHandler/`, `Lambdas/deleteCardSetHandler/`, and —
added later, for the checklist-upload feature and its front-end display —
`Lambdas/parseChecklistPdf/`, `Lambdas/saveChecklist/`,
`Lambdas/getChecklistBySetName/`, and — for the player-search feature —
`Lambdas/searchPlayerName/`, and — for the scores ticker and its game
modal — `Lambdas/getNhlScores/`, `Lambdas/getNhlGameDetails/` and
`Lambdas/getPwhlScores/`, and — for the Browse By Set page —
`Lambdas/getPublicCardSets/`, and — for the SMS admin's subscriber
list — `Lambdas/listSubscribers/`. The remaining 4 of the 34
(`getCardIntro`, `getBlogIntro`, `fetchCardSetPreview`,
`invalidateCache`) were pulled in the same pass, confirmed dead, and
removed again the same day — see "Orphaned/dead Lambdas" below.

Deployment is still entirely manual for every one of them, but the
mechanics differ by function: the 42 with no real dependencies
(`dependencies: {}` in `package.json`) just need the updated
`index.mjs` pasted into the Lambda Console's inline code editor and
Deploy clicked — no zip needed. Three need a full `npm install` + zip
(code + `node_modules`) + "Update from a .zip file" upload instead:
`sendAlertHandler` (has `twilio`), `parseChecklistPdf` (has
`pdf-parse`, pinned to its v1 major — see that section below for why)
and `generateSeoDescription` (has `@anthropic-ai/bedrock-sdk`; see
`SEO_DESCRIPTION_GENERATOR.md`) — see their sections for specifics. Per the header comment most files
carry: **never edit any of them directly in the Console without also
updating this repo** — this repo is now the source of truth, and a
Console-only edit made after 2026-08-15 would silently drift out of
sync with what's checked in here.

This doc covers (1) the Lambdas with enough of a story to be worth
prose — either because they're hand-built/heavily modified in this
session, or because pulling in their source revealed something
notable — (2) a compact table of the remaining "plain CRUD" functions,
and (3) the four dead ones, removed again after being briefly checked
in. An older prototype directory, `Lambda Functions/` (with a space),
was deleted from the repo on 2026-08-06 and is no longer documented.

## `Lambdas/amplifyBuildNotifier/` — hand-built in this repo

The only Lambda here that isn't behind API Gateway and isn't called by
any frontend code — EventBridge invokes it, and it emails the site
owner. It replaced Amplify's built-in build notifications, which only
said a build had finished.

- **File**: `Lambdas/amplifyBuildNotifier/index.mjs` (ES module, Node.js).
  Same manual-deploy convention as the others — paste the updated
  `index.mjs` into the Console's inline editor and Deploy. **But see
  the dependency caveat below before assuming that works.**
- **Dependencies** (`package.json`): none listed. It imports
  `@aws-sdk/client-amplify` and `@aws-sdk/client-sns`, both of which
  **are** present in the runtime — confirmed on `nodejs24.x`
  2026-09-29, resolving from `/var/runtime/node_modules/@aws-sdk/`.
  Worth recording because it wasn't a safe assumption going in: AWS
  documents only that the runtime includes "the AWS SDK for JavaScript
  v3", never whether *all* clients are present or a common subset, and
  it recommends bundling the modules you use instead. `client-amplify`
  is obscure enough to have been a real risk. If a future runtime
  version ever drops it, the symptom is `Cannot find module
  '@aws-sdk/client-amplify'` on invocation, and the fix is the zip
  treatment `sendAlertHandler`/`parseChecklistPdf` use: `npm install
  @aws-sdk/client-amplify @aws-sdk/client-sns` in its directory, zip
  code + `node_modules`, upload via Code tab → Update dropdown →
  "Update from a .zip file" — and update the counts in this doc's
  intro, `ARCHITECTURE.md` and `CLAUDE.md` to match.
- **Trigger**: an EventBridge rule on the `aws.amplify` source,
  detail-type "Amplify Deployment Status Change", filtered to finished
  builds only. The event carries just `appId`, `branchName`, `jobId`
  and `jobStatus` — everything else in the email comes from the
  `amplify:GetJob` call.
- **Environment variable**: `SNS_TOPIC_ARN` — the topic to publish to.
  Not in this repo.
- **What it does**: calls `GetJob` for the job's summary and steps,
  then publishes a plain-text email: branch, job number, duration,
  short commit SHA, the commit message's first line, and a per-step
  status/duration list. On a failure it also surfaces the failing
  step's `logUrl`, which is the thing you actually want and would
  otherwise have to dig out of the Amplify Console. If `GetJob` fails
  (IAM, throttling), it logs the error and still sends a reduced email
  from the event data alone — a build that failed *silently* is the
  worst outcome, so the notification is never allowed to depend on the
  enrichment call succeeding.

### AWS setup (one-time, manual)

None of this is provisioned by anything in this repo — there's no IaC
here. In order:

1. **SNS topic + subscription.** Create a standard SNS topic (e.g.
   `amplify-build-notifications`) in `us-east-2`, add an Email
   subscription, and **confirm it from the email AWS sends** — an
   unconfirmed subscription silently delivers nothing.
2. **Lambda.** Create the function (Node.js runtime, `us-east-2`),
   paste in `index.mjs`, and set `SNS_TOPIC_ARN` to the topic ARN from
   step 1. **Use the topic ARN, not the subscription ARN** — the
   console shows the subscription's ARN right after you confirm, and
   it's the same string plus a trailing `:<uuid>`. Publishing to it
   fails with the genuinely unhelpful `InvalidParameterException:
   Invalid parameter: Topic Name`, because SNS reads that UUID as the
   topic name. (Hit during setup, 2026-09-29.)
3. **IAM.** Add `amplify:GetJob` and `sns:Publish` to the function's
   execution role, on top of the basic CloudWatch Logs permissions.
   Scope `sns:Publish` to that one topic ARN.
4. **EventBridge rule.** EventBridge Console → **Event buses** → click
   the **default** bus → its **Rules** tab → Create rule. (Rules live
   inside their bus in the current console, not as a top-level nav
   item — and the "Send events" button on that page is a test harness
   for custom events, not where rules are made. It can't test this
   rule anyway: EventBridge reserves the `aws.` source prefix, so a
   hand-sent `aws.amplify` event is rejected outright.) Use this event
   pattern and target the Lambda, letting the console sort out invoke
   permission:

   ```json
   {
     "source": ["aws.amplify"],
     "detail-type": ["Amplify Deployment Status Change"],
     "detail": {
       "appId": ["d20qsyoicusf3p"],
       "jobStatus": ["SUCCEED", "FAILED"]
     }
   }
   ```

   The `jobStatus` filter is what keeps this to finished builds —
   without it, every `PENDING`/`PROVISIONING`/`RUNNING` transition
   emails too. Amplify's success status is `SUCCEED`, not `SUCCEEDED`.
5. **Turn off Amplify's own build notifications** (Amplify Console →
   the app → Notifications) once a real build proves this works —
   otherwise every build sends two emails.

To test the Lambda alone, invoke it from the Console's Test tab with a
hand-written event carrying a real recent `jobId` — that exercises the
`GetJob` call and sends a real email. To test the whole chain, redeploy
any recent commit from the Amplify Console; that produces a genuine
`SUCCEED` event.

### Verifying the rule actually invokes the function

The rule's **Monitoring** tab is the place to look: `Invocations` vs
`FailedInvocations`. If EventBridge matches an event but can't invoke
the target, the function never runs, so **nothing appears in its
CloudWatch logs** — which looks identical to the event pattern simply
not matching. `FailedInvocations` is what distinguishes the two.

Don't diagnose this from the function's resource-based policy.
EventBridge can invoke a Lambda target either through a resource policy
on the function or through an IAM role it assumes, and the console
chose the role here (`Amazon_EventBridge_Invoke_Lambda_*`, visible in
the Role column of the rule's Targets tab). So `aws lambda get-policy
--function-name amplifyBuildNotifier` returns `ResourceNotFoundException`
even though permissions are correct — an absent resource policy proves
nothing on its own. (Misread exactly this way during setup, 2026-09-29.)

## `Lambdas/sendAlertHandler/` — hand-built in this repo

- **File**: `Lambdas/sendAlertHandler/index.mjs` (ES module, Node.js).
- **Deployment**: manual — the file's own header comment is explicit about this: *"NEVER change this code in the AWS Console. ONLY change in VS Code, then redeploy by uploading the new .zip file (Console → Code tab → Update dropdown → Update from a .zip file)."* A pre-built `sendAlertHandler.zip` sits alongside it in the repo — presumably the last thing actually uploaded; keep it (or regenerate it) in sync with `index.mjs` when you change the code.
- **Dependencies** (`package.json`): `twilio` (^6.0.2), plus `@aws-sdk/client-dynamodb` used in code but not listed in `package.json` `dependencies` — likely available via the Lambda Node.js runtime's bundled AWS SDK v3 layer, but worth double-checking if a fresh `npm install` / redeploy ever fails on it.
- **What it does**: backs the "Send broadcast" button in the Autobus Messaging Platform (`cms/smsAdmin.html`). See `API_ENDPOINTS.md` for the full request/response contract. In short: reads `message` + `mode` (`"test"`/`"live"`) from the request body, scans either `SubscribersTest` or `Subscribers` for `status = "subscribed"`, sends each one an SMS via Twilio (credentials from Lambda environment variables — not in this repo), and returns a per-recipient success/failure list. CORS is hardcoded to allow only `https://www.junkwaxhockey.com`.
- **Lambda Console timeout — hard minimum, do not reset to the default**: per the Confluence "AMP SMS - Platform Core" doc (the source of this Lambda's original write-up, predating this repo's doc workflow), the configured timeout is **1 minute 3 seconds**, and that page calls this out explicitly as a *hard minimum*, not just a comfortable buffer — Twilio's own per-message send time is what requires it. Messages are sent to subscribers **sequentially, one at a time** (not in parallel — see `1.5 Key Design Decisions` on that page: this is deliberate, both to avoid overwhelming the Twilio API and to keep per-recipient result tracking accurate), so total execution time scales with subscriber-list size, and the default Lambda Console timeout (3 seconds) is nowhere close to enough. **If this timeout ever gets reset to the Console default** (e.g. by someone recreating the function, or fat-fingering the Console's General Configuration tab), broadcasts to any list bigger than a handful of subscribers will start failing partway through with a Lambda timeout, likely showing up as `FAILED` results for whichever subscribers hadn't been reached yet when the clock ran out — worth checking this value first if a broadcast to a large list ever comes back with a suspicious cluster of failures near the end of the results list.
- **Full response shape** (per the same Confluence page, and confirmed against `index.mjs` itself): a top-level `mode` field (echoing back which table was actually used, `"live"` or `"test"`) alongside `results`, an array with one entry per subscriber in the target table with `status = "subscribed"`:
  ```json
  {
    "results": [
      {
        "phone": "+16135550123",
        "firstName": "Christian",
        "status": "SUCCESS",
        "error": ""
      },
      {
        "phone": "+16135550124",
        "firstName": "Jane",
        "status": "FAILED",
        "error": "The number is unsubscribed"
      }
    ],
    "mode": "live"
  }
  ```
  `error` is always present in each result entry — an empty string on `SUCCESS`, the caught Twilio error's `message` (or `"Unknown error"` as a fallback) on `FAILED`, except for Twilio error 21610, whose `error` text is fixed (next bullet). An empty subscriber list (zero `status = "subscribed"` items in the target table) still returns `200` with `{ results: [], mode }`, not an error.
- **A Twilio opt-out refusal marks the subscriber `unsubscribed` (added 2026-10-27)**: Twilio, not our table, is the authority on who can be texted — it keeps its own opt-out list per sender number and checks it at send time, and it never learns about our `Subscribers` table. So the two can drift (for example a STOP-type word our inbound handler didn't recognise, or a record set back to `subscribed` by hand). When Twilio refuses a send with error **21610** ("attempt to send to unsubscribed recipient": the person replied STOP or another opt-out word, or the number was reassigned), the per-recipient `catch` calls `markUnsubscribed()`: an `UpdateItem` on the table **that send used** (`Subscribers` live, `SubscribersTest` test) setting `status = "unsubscribed"`, `unsubTimestamp` and `source = "twilio"` (so it can be told apart from `web` and `mobile`), guarded by `attribute_exists(phoneNumber) AND #s = :sub` so it never creates a record or overwrites a status that changed since the scan. The result row stays `FAILED` with `error` = `"Opted out with Twilio (21610) - marked unsubscribed"` (or `"... could not mark unsubscribed"` if the update failed). The marking is best effort: a failure (for example the role lacking `dynamodb:UpdateItem`) never stops the broadcast, and the log line carries only the error name, never a phone number. Because the record is now `unsubscribed`, the next broadcast no longer tries it. Other failures (an invalid number, a network error) never mark anyone. **Requires** `dynamodb:UpdateItem` on both tables on the Lambda's role (`sendAlertHandler-role-bjqsow9p`) in addition to `Scan`. Verified with a live test on 2026-10-27: the first send was refused and the number marked, the second send made no attempt at it, a record hand-reset to `subscribed` was refused and marked again (Twilio still blocked it), and texting START restored delivery. The deploy is the zip route (the `twilio` dependency).
- **Related**: bulk subscriber import (`Lambdas/bulkSubscriberUpload/`) and single-subscriber add (`Lambdas/subscribeHandler/`) are separate Lambdas — see their own sections below. Inbound SMS replies (STOP/START/HELP) are handled by a completely different, previously-undocumented Lambda — see `Lambdas/inboundSMSHandler/` below.

## `Lambdas/castVoteHandler/` — hand-built in this repo

- **File**: `Lambdas/castVoteHandler/index.mjs` (ES module, Node.js). Same
  manual-deploy convention as `Lambdas/sendAlertHandler/` (header comment
  says never edit in the Console without also updating this repo) —
  but unlike `sendAlertHandler`, no zip needed: paste the updated
  `index.mjs` straight into the Lambda Console's inline code editor
  and Deploy.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`, which ships with the Lambda Node.js
  runtime, so there's nothing to `npm install` or bundle.
- **What it does**: backs the thumbs up/down voting feature on
  `waxReviews.html` card set reviews. Takes `{ setName, year,
  voteType }` (`voteType` is `"up"` or `"down"`) and does an atomic
  DynamoDB `UpdateItem` with `ADD upvotes :inc` / `ADD downvotes
  :inc` on the `Cards` table, keyed on `setName` (partition key) +
  `year` (sort key) — see `DATA_MODEL.md`. A `ConditionExpression:
  attribute_exists(setName)` guard returns a 404 instead of silently
  creating a garbage item for a bad/mistyped `setName`+`year` pair.
  Full request/response contract: `API_ENDPOINTS.md`. CORS is
  hardcoded to allow only `https://www.junkwaxhockey.com`, same as
  `Lambdas/sendAlertHandler/`.
- **Frontend**: `castVote()` in `scripts/wax.js` calls it optimistically
  (UI updates immediately on click, rolls back if the request fails)
  and tracks which sets a browser has already voted on via
  `localStorage` (no auth on public pages, so this is a lightweight
  deterrent against repeat votes, not tamper-proof).

## `Lambdas/deleteBlogHandler/` — hand-built in this repo

- **File**: `Lambdas/deleteBlogHandler/index.mjs` (ES module, Node.js). Same
  manual-deploy convention as the other hand-built ones — no zip
  needed, paste `index.mjs` into the Lambda Console's inline code
  editor and Deploy. Deployed 2026-08-14 alongside
  the "Delete Post" button on `cms/blogEdit.html`.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`, which ships with the Lambda Node.js
  runtime, so there's nothing to `npm install` or bundle.
- **What it does**: backs the "Delete entry" button on
  `cms/blogEdit.html` (called "Delete Post" until the 2026-12-14 CMS
  redesign). Takes `{ blogID, blogType, time }` and does a
  DynamoDB `DeleteItem` on the `Blogs` table, keyed on `blogType`
  (partition key, Number) + `time` (sort key, String) — this is the
  first place that key schema was confirmed directly against the
  Console rather than inferred (see `DATA_MODEL.md`). A
  `ConditionExpression: blogID = :blogID` guard requires the `blogID`
  to also match before deleting (returns 404 otherwise), as a safety
  check against a stale or mismatched `blogType`+`time` pair silently
  deleting the wrong post. CORS is hardcoded to allow only
  `https://www.junkwaxhockey.com`, same as the other two.
- **Frontend**: `deleteBlog()` in `scripts/cmsBlog.js` shows a
  `cmsConfirm()` dialog first (this is a destructive, irreversible
  action — no soft-delete/undo), then calls the Lambda and redirects
  to `cms/pickBlog.html` on success.

## `Lambdas/deleteCardSetHandler/` — hand-built in this repo

- **File**: `Lambdas/deleteCardSetHandler/index.mjs` (ES module, Node.js). Same
  manual-deploy convention as the other three — no zip needed, paste
  `index.mjs` into the Lambda Console's inline code editor and Deploy.
  Deployed 2026-08-14 alongside the "Delete Set" button
  on `cms/setEdit.html`.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`, which ships with the Lambda Node.js
  runtime, so there's nothing to `npm install` or bundle.
- **What it does**: backs the "Delete Set" button on `cms/setEdit.html`.
  Takes `{ setID, setName, year }` and does a DynamoDB `DeleteItem` on
  the `Cards` table, keyed on `setName` (partition key, String) +
  `year` (sort key, Number) — see `DATA_MODEL.md`. A
  `ConditionExpression: setID = :setID` guard requires the `setID` to
  also match before deleting (returns 404 otherwise), as a safety
  check against a stale or mismatched `setName`+`year` pair silently
  deleting the wrong set. CORS is hardcoded to allow only
  `https://www.junkwaxhockey.com`, same as the others.
- **Frontend**: none. **Retired 2026-12-14**: the Delete Set button on
  `cms/setEdit.html` (and its `deleteCardSet()`) was removed, because
  sets are never deleted. The function and its API Gateway endpoint
  (`8q5ly5ixej`) are still deployed; its header comment marks both safe
  to delete in AWS, then this directory.

## `Lambdas/parseChecklistPdf/` — hand-built in this repo

- **File**: `Lambdas/parseChecklistPdf/index.mjs`. Same "never edit in
  Console" convention as the others, but deployed via the **.zip**
  path (Console → Code tab → Update dropdown → Update from a .zip
  file) — see the intro above for why.
- **Dependencies** (`package.json`): `pdf-parse`, deliberately pinned to
  its **v1** major rather than the current v2. v2 needs a native
  `@napi-rs/canvas` binary even for plain text extraction, and `npm
  install` on a Mac pulls the macOS binary — wrong for Lambda's Linux
  runtime, and there's no simple way to force the right platform
  binary without a Linux-matching install step. v1 is pure JS, no
  native deps, so a zip built on a Mac just works on Lambda. The code
  also imports `pdf-parse/lib/pdf-parse.js` directly rather than the
  package root — v1's top-level `index.js` has a long-standing bug
  (`isDebugMode = !module.parent`) that misfires under ESM/dynamic
  import (reportedly including AWS Lambda's own module loader) and
  tries to read a nonexistent test fixture file, crashing on load;
  `lib/pdf-parse.js` is the real implementation without that wrapper.
- **What it does**: backs `cms/uploadChecklist.html`'s upload step.
  Takes a base64-encoded PDF, extracts its text, and parses it into
  `{ setName, insertSetName, cards: [{ cardNumber, playerName, notes }], skippedDuplicates }`
  — one row per line matching `<number> <name> [NOTES]`, where a
  trailing token that's uppercase letters and/or digits (2+ characters,
  at least one letter — e.g. `"RC"`, `"UER"`, `"1000PC"`) is treated as
  a note rather than part of the name, with a space inserted at any
  digit/letter boundary before it's stored (`"500GC"` → `"500 GC"`,
  `"SN1000"` → `"SN 1000"`). The card number itself may have a leading
  prefix — either letters-only (e.g. `"R1"`, common for insert sets
  numbered separately from the base set) or digits-then-letters (e.g.
  `"3D-1"`, for a "3D" insert set) — an optional single hyphen *or
  space* between the prefix and the main number (e.g. `"PR-1"`,
  `"McD 1"`, `"3D-1"`), and/or a single trailing letter (e.g. `"165a"`)
  — or be one of three no-digit exceptions: the literal `"NNO"` ("No
  Number"), an all-caps letters-hyphen-letters code (e.g. `"J-AM"`, a
  jersey/memorabilia insert numbered by player initials instead of a
  number), or a bare all-caps 2-4 letter code with no hyphen at all
  (e.g. `"AY"` for Alexei Yashin, `"BH"` for Brett Hull — the same
  player-initials convention, just printed without a separating hyphen;
  seen on high-end on-card autograph inserts, sometimes with an extra
  insert-set-prefix letter or two glued on with no separator either,
  e.g. `"ICDH"` for an "IC" insert set's Dominik Hasek autograph). All
  of these are matched as specific exceptions rather than loosening the
  "at least one digit" requirement generally, which is what keeps the
  regex from matching ordinary prose lines or the set title line (its
  year always contains a hyphen, e.g. `"1997-98"` — the digits before
  that hyphen have no trailing letter, so they can't be absorbed as a
  prefix, and the line correctly fails to match). A letters-then-digits
  prefix joined to the number by a hyphen (e.g. `"GR81-1"`, from a
  "Great Career" insert set) is one more alternative of its own.
  Alternative order matters: the digit-bearing shapes are tried before
  the bare 2-4 letter one, or that one captures just `"McD"` out of
  `"McD 1"`, fails the ALL CAPS check, and the whole line is dropped —
  which is how both McDonald's Upper Deck Ice main-set PDFs came to
  parse to 0 and 9 cards (fixed 2026-10-01). Both letters-only
  shapes additionally require the matched text be ALL CAPS in the
  source, checked in code (`isAllCapsLetterCode()`) rather than in the
  regex itself (which is case-insensitive throughout) — otherwise
  neither can be told apart from an ordinary Title-Case word/hyphenated
  phrase that happens to share the same shape (e.g. `"Self-Titled"`, or
  a short word like `"Over"` wrapped onto its own continuation line).
  A line that doesn't match the `<number> <name>` pattern — or does
  match but is actually a checklist card's own range reference wrapped
  onto its own line (e.g. `"PR-1 - PR-8 CL"`, continuing an `"NNO
  Parkies Checklist #1:"` card; recognized by the remainder starting
  with a bare `-` ) — is either header/title noise before the first card
  (ignored, if none has been seen yet), or, once at least one card
  exists, merged into the *previous* card: run through the same
  name/notes split as a normal line, with the name half appended to
  `playerName` and the note half appended to `notes` (covers both a
  trailing note that wrapped onto its own line, e.g. `"RDM"`/`"Long Shot
  RDM"`, and a title that wrapped mid-sentence, e.g. `"Pittsburgh Wins
  Patrick"` / `"Division"` — there's no reliable way to tell those two
  cases apart from the text alone, so this favors completing the
  name/title as the more common case).
  Duplicate cards are dropped (first occurrence kept, reported in
  `skippedDuplicates`) rather than erroring, since real checklist PDFs
  can have stray duplicate lines (e.g. a sample-card caption repeating a
  number already used in the main grid) — but the dedup key is
  `cardNumber + notes`, not `cardNumber` alone, so two cards that
  legitimately share a printed number but represent different
  parallels/variants (different serial numbering, an error/corrected
  pair) are *not* treated as duplicates and both survive into the
  result — see `saveChecklist` below for how a genuine same-number
  collision is still caught before anything gets written.
  **Never writes to DynamoDB** — returns the parsed result for
  review/correction in the browser; `saveChecklist` below is the only
  one that writes.
  **Print-to-PDF footer artifacts are filtered out before any of the
  above runs**: a checklist sourced from a browser "Print to PDF" of a
  webpage (e.g. tcdb.com's printable checklist view) carries a
  browser-injected footer on every page — a date/time stamp, the page
  title, and the page URL. `pdf-parse` sometimes extracts these with no
  separating newline/space from whatever text preceded them (e.g.
  `"5:22 PM1999-00 Upper Deck..."`), so a line-emptiness check alone
  can't catch it — it's matched by its own distinctive shape
  (`isPrintFooterArtifact()`: a leading `M/D/YY, H:MM AM/PM` timestamp,
  or a bare `http(s)://` URL) and dropped entirely. Left unhandled, this
  text doesn't match the card-line pattern either, so it would fall into
  the wrapped-line merge logic just above and get silently appended onto
  whatever card was last seen — not just on the final page, but at every
  page break in the source PDF, corrupting that card's name each time.
  Same parsing logic as the standalone
  `tools/checklistParser/parse.mjs` script in this repo — kept in sync
  deliberately, see that file's own comments.
- **Permanent special case — "1990-91 Upper Deck"**: this one set's
  high/low-series print run gives almost every card 3-4 lettered
  variants (`1a`/`1b`/`1c`/`1d`, etc.), which would otherwise balloon its
  checklist to ~1970 rows. `collapseUpperDeck9091Variants()` (added
  2026-09-11) collapses that down to one row per base number (550 total,
  keeping the first-seen variant) and strips `"VAR"` out of `notes`
  (comma-separated in this source, e.g. `"SR, RC, VAR"`) while leaving
  every other marker (`RC`, `UER`, etc.) intact — a deliberate,
  permanent choice, not a bug workaround. Gated by an exact `setName`
  match plus `insertSetName` being empty, so it can only ever affect a
  main-set re-upload of this exact set; the set's own insert set
  (`"Superstars Holograms Stickers"`) and every other set's checklist
  are unaffected. Mirrored in `tools/checklistParser/parse.mjs`.
- **Local regression testing**: real checklist source PDFs (the actual
  files being uploaded, one per set/insert set) now live in `checklists/`
  at the repo root — moved there from the site owner's Desktop since
  they're the source of truth for this feature. Every parsing-logic
  change in this session has been verified by invoking `handler()` (or
  the equivalent `parseChecklistText()`) directly against these real
  files and sweeping the whole directory for zero-card results or
  unexpected `skippedDuplicates`, before regenerating the zip. **Naming
  collision to be aware of**: `tools/checklistParser/parse.mjs` (below)
  also defaults to writing its JSON *output* into this same
  `checklists/` directory when run without `--out` — worth passing
  `--out` explicitly, or writing elsewhere, now that the directory holds
  real source PDFs rather than being an empty scratch/output location.
- **`setName`/`insertSetName` derivation**: both come from the
  filename, not PDF content. A comma splits it into the base set name
  and the insert set name (e.g. `"1994-95 Upper Deck,Predictors
  (Retail)).pdf"` → `setName: "1994-95 Upper Deck"`, `insertSetName:
  "Predictors (Retail)"`); no comma means `insertSetName: ""` — a
  main-set upload. The result also has a trailing sport name stripped
  from `setName` (e.g. `"...O-Pee-Chee Hockey"` → `"...O-Pee-Chee"`) —
  checklist source titles often include it, but this site's own
  `Cards.setName` convention doesn't, and `saveChecklist`'s `Cards`
  lookup (see below) depends on an exact match.
- **Memory/timeout**: needed bumping up from Lambda's defaults
  (128MB/3s) to get reliable runs — `pdf-parse`/`pdfjs-dist` isn't
  lightweight, and the defaults caused intermittent 502s (crash/OOM)
  or timeouts on real checklist PDFs even though everything worked
  fine testing the code directly outside Lambda.

## `Lambdas/saveChecklist/` — hand-built in this repo

- **File**: `Lambdas/saveChecklist/index.mjs`. No real dependency —
  inline-paste deployable like most of the others, not zipped.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`/`@aws-sdk/lib-dynamodb`, which ship with
  the Lambda Node.js runtime.
- **What it does**: backs `cms/uploadChecklist.html`'s save step, after
  the parsed result has been reviewed/corrected in the browser. Takes
  `{ setName, insertSetName, extended, cards }` and writes it to the `Checklists`
  table (see `DATA_MODEL.md`) — but as a **full replace, scoped to the
  exact group** (main set, or this one specific insert set), not a
  merge and not the whole `setName` partition: it first `Query`s
  (partition key `setName` + a `begins_with` condition on the group's
  sort-key prefix, not a `Scan`) every existing item in that group,
  deletes them all, and only then writes the new set — same overall
  pattern as `bulkSubscriberUpload`'s delete-all-then-import, but
  scoped down to one group's rows rather than the whole table, since
  main-set and insert-set cards for the same `setName` share the table
  (and can otherwise collide — see `DATA_MODEL.md`'s prefixed-sort-key
  explanation). If the delete step doesn't fully succeed after retries,
  the function aborts before writing anything new, rather than risking
  a mix of old and new rows. `BatchWriteItem`'s `UnprocessedItems`
  (from throttling) are retried a few times with backoff on both the
  delete and write passes. Each written item also gets `type`,
  `insertSetName`, `cardNumberDisplay`, and `sortIndex` — see
  `DATA_MODEL.md` for what each is for. `type` is `"main"` with no name,
  otherwise `"insertSet"`, or `"extendedSet"` when the body has
  `extended: true` (an Extended Set: a mail-away or box set that belongs
  with the main set). Both kinds use the same `INSERT#<name>#` prefix, so
  a group is identified by its name alone and re-saving an insert group
  as extended replaces its rows in place.
- **`hasChecklist` linking (non-critical, but surfaced)**: after a
  successful save, it `Query`s the `Cards` table by the same `setName`
  (Cards' own partition key) and sets `hasChecklist: true` on the
  matching item(s) — this is what `waxReviews.html` checks to show a
  "Full Checklist" row (see `FRONTEND.md`). The same update also sets
  `checklistUpdatedAt` (an ISO timestamp, since 2026-11-19): it changes
  on every save, so the `Cards` stream always starts a site build
  (`cardsRebuildTrigger`), which rewrites the set's checklist page and
  its sitemap date. Setting `hasChecklist: true` again on a set that
  already had it changed nothing, so it started no build. This step has its own
  try/catch, same design principle as `updateCardSet`'s TinyMCE cleanup
  pass below — its failure never fails the checklist save itself, which
  already fully succeeded by this point. It's not silent, though: if
  this step throws, or finds zero matching `Cards` items (e.g. a
  `setName` mismatch — this happened for real with the trailing
  "Hockey" case above, before that strip was added), the success
  message gets a `Warning: ...` suffix explaining it, so a broken link
  shows up in the CMS instead of just quietly never happening.
- **Execution role**: needs `dynamodb:Query` and `dynamodb:BatchWriteItem`
  on `Checklists`, **plus** `dynamodb:Query` and `dynamodb:UpdateItem`
  on `Cards` for the linking step above — easy to accidentally grant
  the `Checklists` permissions to `parseChecklistPdf` instead by
  mistake (it doesn't need any DynamoDB access, since it never touches
  the database).
- **Duplicate-card-number guard**: since `parseChecklistPdf`'s dedup key
  is `cardNumber + notes` (see above), two submitted cards can share a
  `cardNumber` (different parallels/variants of the same slot) — but
  the DynamoDB sort key here is `prefix + cardNumberDisplay` alone, so
  that would collide, and `BatchWriteItem` rejects duplicate keys within
  one request outright (a raw `ValidationException` failing the whole
  batch). Before writing anything, this Lambda checks the submitted
  `cards` array for exactly that collision and returns a `400` naming
  the conflicting card number(s) if found, rather than letting the
  batch write throw — the CMS review table is where the user fixes it
  (edit the Card # field on one of the conflicting rows, e.g. `"125"` →
  `"125 SN250"`).
- **Delete mode.** `POST { setName, insertSetName, cards: [],
  confirmDelete: true }` deletes that one group instead of saving.
  `confirmDelete === true` (strictly `true`, not merely truthy) is the
  only way past the non-empty-`cards` guard, which otherwise protects
  every checklist on the site from a malformed parse arriving as an
  empty array. The branch reuses `getExistingSortKeys()` and
  `batchWriteAll()` — the same helpers the save path's replace step uses
  — and the `prefix` expression is now derived once, above both paths,
  so a delete can never target a different group than a save would.
  Returns **404** when the group has no rows (rather than reporting a
  successful delete of nothing) and **502** if rows remain unprocessed
  after retries, matching the save path's own delete-phase failure.
  This deliberately bends the site's one-Lambda-per-action pattern: a
  separate `deleteChecklist` Lambda would have meant a new API Gateway
  REST API, IAM policy, CORS config and Cognito Authorizer, all by hand,
  for an operation this function already had every permission to perform.
- **`hasChecklist` is cleared only when a set's last group is deleted.**
  After a successful delete the Lambda Querys the partition (`Limit: 1`,
  `hasAnyChecklistRows()`) and writes the result to the matching `Cards`
  item: `hasChecklist` false if nothing remains, which removes the
  "Checklist" link from `waxReviews.html` and the set's checklist page
  from the next build, or true if other groups remain. It writes either
  way (since 2026-11-19), so `checklistUpdatedAt` moves and the build
  rewrites the checklist page without the deleted group. `flagCardsHasChecklist()`
  was generalised to `setCardsHasChecklist(setName, value)` for this —
  before it, nothing anywhere ever set the flag back to false, so a
  deleted checklist would have left a link opening an empty modal.
- **Unnumbered (`NNO`) cards are exempt from that guard**, and get a
  suffixed sort key instead: `prefix + "NNO" + "#" + sortIndex`.
  `"NNO"` is a printed marker, not an identifier — a set can have
  several unnumbered cards — and `parseChecklistPdf` deliberately emits
  one row per unnumbered card (its own dedup skips them, see its
  section above). Until this was added, the saver rejected exactly what
  the parser was designed to produce, and the only workaround was
  hand-editing each `NNO` row to something artificially unique, which
  corrupted the printed number for display. Only the sort key carries
  the suffix; `cardNumberDisplay` stays `"NNO"`, which is what every
  read path actually renders (`wax.js`'s checklist modal and PDF
  export, `siteSearch.js`'s player cards, `searchPlayerName`) — nothing reads the
  raw sort key, and ordering comes from `sortIndex`. No migration was
  needed: `getExistingSortKeys()` scopes its full-replace delete with
  `begins_with(cardNumber, prefix)`, which matches both the old
  unsuffixed `MAIN#NNO` and the new `MAIN#NNO#4`.
- **The catch-all 500 names its error.** Every anticipated failure here
  returns its own specific message (the `400`s above, plus `502`s if the
  delete or write passes exhaust their retries), so reaching the outer
  `try/catch` at all means something unanticipated threw — most likely
  an IAM gap, a `ValidationException`, or throttling. It used to return
  a bare `"Internal error"`, which left the cause visible only in
  CloudWatch; it now appends `err.name` and `err.message`, e.g.
  `Internal error (AccessDeniedException): User ... is not authorized to
  perform: dynamodb:UpdateItem on resource: table/Cards`. That's the
  same thing the `hasChecklist` linking step already did with its own
  error, and safe to expose here because this endpoint sits behind a
  Cognito Authorizer. `scripts/checklistUpload.js` needed no change — it
  already surfaced `data.error` and was faithfully displaying the
  uninformative string the Lambda sent.

## `Lambdas/getChecklistBySetName/` — hand-built in this repo

- **File**: `Lambdas/getChecklistBySetName/index.mjs`. No real
  dependency — inline-paste deployable, not zipped.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`/`@aws-sdk/lib-dynamodb`, which ship with
  the Lambda Node.js runtime.
- **What it does**: backs the "Checklist" link/modal on
  `waxReviews.html` — Step 2 of connecting the `Cards` and `Checklists`
  tables on the public site (Step 1 was just the `hasChecklist` boolean
  and a plain-text row; see `DATA_MODEL.md` and `FRONTEND.md`). Public
  GET, no Cognito Authorizer — deliberately the same trust level as
  `getCardSetsByYear`/`getBlogs`, not the CMS-auth-gated checklist
  *upload* endpoints. Takes `setName` as a query param and does a plain
  `Query` (not `Scan`) against `Checklists` by its partition key,
  returning the raw `Items` array — both main-set and insert-set cards
  together, undifferentiated; the frontend groups and sorts them (see
  `FRONTEND.md`). `Access-Control-Allow-Origin: "*"` and
  `Cache-Control: public, max-age=1800`, matching
  `getCardSetsByYear`'s exact conventions (see the caching note in
  `API_ENDPOINTS.md`). Also used by the CMS: `loadChecklistGroupForEdit()` in
  `checklistUpload.js` reads one group's rows for the upload page's
  edit mode, and `loadSetChecklistSummary()` in `cmsCardSet.js` counts
  a set's cards for `setEdit.html` — reads, so no auth needed and no
  new endpoint.
- **Why a new Lambda rather than reusing `saveChecklist`**: the site
  owner initially proposed reusing `saveChecklist` to also look up a
  matching checklist, to avoid standing up a new Lambda just for a read.
  That would have meant a write-oriented, CMS-auth-gated endpoint also
  serving public reads — the wrong shape for a page-load-time public
  fetch, and a needless mix of concerns. A small, public, read-only
  Lambda matching this site's existing "one Lambda per action" pattern
  was the better fit, and doesn't slow down the page (only fetched on
  demand when the modal is opened, not on initial page load).

## `Lambdas/searchPlayerName/` — hand-built in this repo

- **File**: `Lambdas/searchPlayerName/index.mjs`. No real dependency —
  inline-paste deployable, not zipped.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`/`@aws-sdk/lib-dynamodb`, which ship with
  the Lambda Node.js runtime.
- **What it does**: takes `?q=` (a player
  name or partial name, min 2 characters) and returns every set that
  player appears in across the whole `Checklists` table, grouped by
  `setName`, each with a working link back to that set's review (via a
  `Cards` lookup — see below). It backed `playerSearch.html` until that
  page was retired on 2026-12-28; today `siteSearch.js` calls `?q=` only
  as the fallback for a player's cards when the build's
  `reviews/player-cards.json` is missing, and the build reads `?groups=1`.
- **Each result carries the review's `setID`.** The per-set `Cards`
  query that supplies `year` and `blogCat` also projects `setID`, and it
  is copied into the result, so the frontend can link to that exact
  set instead of the year's top-rated one (see `FRONTEND.md`'s "Linking
  to one specific set"). A set with no matching `Cards` item has no
  `year`, `blogCat` or `setID`, and is shown as "(set not reviewed)".
- **Cards within a set are ordered main, then extended set, then insert
  sets, then by `sortIndex`** — the same field/convention `getChecklistBySetName`'s
  items carry (see `DATA_MODEL.md`'s Checklists table), not raw `Scan`
  order and not a sort on `cardNumberDisplay` itself, which is a display
  string ("T-20", "NNO") that doesn't sort numerically. An earlier
  version omitted `sortIndex` from the trimmed per-card object returned
  here, which left results in whatever order the `Scan` happened to
  return them in — visibly out of numeric order for any set with more
  than ~9 cards (e.g. "22" sorting after "203" as a string). Caught via
  a real Wayne Gretzky search — his large card count made the
  out-of-order results immediately obvious in a screenshot. Fixed by
  carrying `sortIndex` through and sorting each set's `cards` array
  before returning.
- **Full-table `Scan`, matched case-insensitively in code**: `Checklists`
  has no index on `playerName` (its only key is `setName`+`cardNumber`),
  so there's no way to `Query` it by player name — this does a full
  paginated `Scan`, checking `item.playerName.toLowerCase().includes(...)`
  in code rather than a DynamoDB `FilterExpression`, since `contains()`
  is case-sensitive and would give poor search UX. **This is genuinely
  expensive**: cost/latency scale with total `Checklists` table size on
  *every* search, not with the number of matches. It exhausted the
  table's provisioned RCU ceiling under light manual testing the day
  this was built — see `ARCHITECTURE.md`/`DATA_MODEL.md`'s billing-mode
  note; `Checklists` is now On-Demand specifically because of this. A
  GSI (or a stored lowercase mirror field) would be the real fix if this
  table grows much larger; not built yet, since it'd also mean
  backfilling every already-uploaded checklist.
- **`Cards` cross-reference for the review link**: for each distinct
  matching `setName`, a second, cheap `Query` (partition key, not a
  scan) against `Cards` gets `year`/`blogCat`, so the frontend can build
  a working `waxReviews.html` link. `pageName` (the third param that URL
  needs) isn't looked up here — it's a pure UI/nav concept derived from
  `blogCat`+`year`, computed client-side via `getPageNameForYear()` in
  `scripts/helper.js` instead of duplicating that mapping server-side
  too (see `FRONTEND.md`). A `setName` with zero matching `Cards` items
  still shows up in results, just without a link — see the `?audit=1`
  mode below for finding these before a user does.
- **`?audit=1` mode**: a data-integrity check, not part of the search
  feature itself — reuses the same full-`Scan` machinery to enumerate
  every distinct `setName` in `Checklists` and report which ones have no
  matching `Cards` item at all (`{ totalDistinctSetNames, linkedCount,
  unlinkedSetNames, orphans }`). `scanAllChecklistGroups()` does the
  scan (projecting `setName`, `insertSetName` and `type`) and returns,
  per set, each checklist group with its type and card count; a legacy
  item with no `type` or `insertSetName` is classed `main`, or
  `insertSet` when it has an insert name. `orphans` is the flat list of
  those groups for just the unlinked sets: `{ setName, insertSetName,
  type, count }` per **checklist**, sorted by set name then group name
  with the main set (`insertSetName` of `""`) first. It exists so the
  CMS Dashboard can list, tick and delete individual orphaned checklists
  (see `CMS_GUIDE.md`); the three older fields are unchanged, so
  older callers of those fields are unaffected. One Query
  per distinct `setName` against `Cards` decides "linked", since a
  checklist's `setName` is its only link to a review. Added 2026-08-24 specifically to verify the
  assumed 1:1 `Checklists`↔`Cards` relationship holds across every
  already-uploaded checklist, not just whichever ones a given search
  happens to touch — see `DATA_MODEL.md` for what it found and how the
  fix works (deleting every card row under the stale `setName`, not just
  one). No auth on this mode either — same public trust level as the
  rest of this endpoint, so it's not a secret admin flag, just an
  unlinked one.
- **CORS**: `Access-Control-Allow-Origin: "*"` (not restricted to
  `https://www.junkwaxhockey.com`) — deliberately matches
  `getChecklistBySetName`/`getCardSetsByYear`/`getBlogs`, the site's
  other fully-public, read-only, no-auth GET endpoints. Fine here for
  the same reasons: no cookies/auth in play (no CSRF/session risk), and
  it returns data that's already public elsewhere.
- **`?namesOnly=1` mode**: the type-ahead index for the retired
  `playerSearch.html`'s search box; no live page calls it now (the build
  writes `reviews/player-names.json` with the same counting rule,
  `tallyPlayerName()`), but it still works — `scanPlayerNameCounts()` reuses the same full-`Scan`
  machinery (projecting just `playerName` this time) to return
  `{ playerNames: [...], playerCounts: [...] }`: every distinct name in
  `Checklists`, deduped and sorted, and a parallel array of how many
  cards each is on, which the frontend ranks suggestions by.
  `tallyPlayerName()` adds 1 to each card's exact name and, for a combo
  card split on "/", 1 combo credit to each player on it;
  `playerNameCountArrays()` adds that credit only to names that also
  have a card of their own, so combo-only players never become new
  suggestions. The counts come from the same `Scan`, so they add no
  read cost, and no separate lookup table is needed. This is just as expensive a `Scan`
  as `q` mode itself — the point wasn't that it's cheap, it's that the
  old page called it only **once** and filtered the list client-side on
  every keystroke, instead of re-`Scan`ning per keystroke. Search keeps
  that rule with the build's file; see `FRONTEND.md`'s "Search" section.
- **`?groups=1` mode**: the CMS Checklists list (`cms/checklists.html`,
  `scripts/cmsChecklists.js`). The same `scanAllChecklistGroups()` scan
  as `?audit=1`, but for every set, not just the unlinked ones:
  `{ sets: [{ setName, setID, groups: [{ insertSetName, type, count }] }] }`,
  sorted by set name, with the review's `setID` from the same per-set
  `Cards` Query (`null` when there's no review). It added no new endpoint
  or table read pattern, so the list page needed no backend of its own.

## `Lambdas/getPublicCardSets/` — hand-built in this repo

- **File**: `Lambdas/getPublicCardSets/index.mjs`. No real dependency —
  inline-paste deployable, not zipped.
- **Dependencies** (`package.json`): none listed — only uses
  `@aws-sdk/client-dynamodb`/`@aws-sdk/lib-dynamodb`, which ship with
  the Lambda Node.js runtime.
- **What it does**: backs `browseBySet.html`, the review-page generator
  (`tools/generateReviewPages`, run by every Amplify build), the CMS
  Dashboard's Review Pages Check and its Recently edited list with a public list of every live card set:
  `setID`, `setName`, `blogCat`, `year` and `hasChecklist`, plus `now`
  (publish date) and `updatedAt` (last CMS save) for the sitemap's
  `<lastmod>`, and, since 2026-10-30, `stars` (decides a year's default
  set; the generator refuses to run without it), `seoURLSlug` (the page's
  address), `seoPageTitle`, `seoMetaDesc`, `seoTags`, `headerImg` and
  `headerImgName` (the generated page's head), and, since 2026-11-19,
  `checklistUpdatedAt` (the checklist page's sitemap date; written by
  `saveChecklist`). Nothing else: the generator gets each review's text
  from `getCardSetsByYear`, one request per year and category. A
  `?view=links` slim variant was added and removed the same day (public
  pages read the build's static `reviews/index.json` instead).
- **Why a new Lambda**: the CMS's `getCardSets` returns the same sets
  but as full items (including each review's `postBody`) and sits
  behind the Cognito Authorizer. A public page needs neither the bodies
  nor the login, and the alternative — `getCardSetsByYear` once per
  year per category — would have been about 50 requests per page load,
  each returning review bodies from the `Cards` table (which has had
  throughput-cap incidents before).
- **Query**: `blogStatus-year-index`, `blogStatus = "OK"`, with a
  `ProjectionExpression` of `setID, setName, blogCat, #yr, stars,
  hasChecklist, checklistUpdatedAt, #now, updatedAt, seoURLSlug, seoPageTitle, seoMetaDesc,
  seoTags, headerImg, headerImgName` (`year` is a DynamoDB reserved word, hence the
  alias, and `now` is aliased too to be safe). It loops on
  `LastEvaluatedKey` so the list can't be silently truncated at the 1 MB
  page limit as the number of sets grows; an unpaginated read hitting
  that limit is exactly the failure mode `listBlogsForUpdate` is
  theoretically exposed to.
- **Response**: JSON array, `Cache-Control: public, max-age=1800`,
  `Access-Control-Allow-Origin: *`. A failure returns a 500 with a
  generic message (details stay in the logs).
- **AWS setup (manual, like every Lambda here)**: the execution role
  needs `dynamodb:Query` on the `Cards` table and `Cards/index/*`; it is
  exposed as a GET method on its own REST API (CORS on, no authorizer)
  deployed to a stage named `prod`.
- **Redeploying after a code change**: paste `index.mjs` into the
  console's inline editor and Deploy. The projection change that added
  `setID` was deployed this way; the page treats `setID` as optional, so
  the code and the Lambda can be deployed in either order.

## `Lambdas/getNhlScores/` — hand-built in this repo

- **File**: `Lambdas/getNhlScores/index.mjs`. No real dependency —
  inline-paste deployable, not zipped. Uses Node's built-in `fetch`,
  not any `@aws-sdk/*` package: it's the only Lambda on the site that
  touches no AWS service at all.
- **Configuration**: function timeout raised from the default 3s to
  **10s** (confirmed via `get-function`, along with `nodejs24.x`).
  Today's scores come first (capped at 5s with `AbortSignal.timeout()`),
  then the previous day and the `upcoming` lookup run in parallel —
  previous capped at 5s, upcoming's own two calls at 2.5s each — so the
  worst case stays inside 10s; at 3s a slow NHL response would time the
  function out before its own error handling could run.
- **What it does**: backs the scores ticker on the pages that carry it
  (see `FRONTEND.md`). Public GET, no Cognito Authorizer. Fetches
  `https://api-web.nhle.com/v1/score/{date}` for **today's date in
  Eastern time** (`easternDate()`). It used `/score/now` until Oct 12,
  2026, when the NHL's `currentDate` was observed still on Sunday at
  10:21 a.m. Monday — the ticker showed Sunday's finals as "Today" all
  morning. If no game today has started yet — or there are none — it
  also fetches the previous game day's scores and keeps the finished
  games, plus any still live (a late start can run past midnight), as
  `previous`, so the ticker shows last night's results rather than just
  a row of start times. Each game is
  reduced to a small shape of our own by `slimGame()` (see
  `API_ENDPOINTS.md`'s "Get NHL scores"), dropping odds, broadcasts,
  goals and video links. Team logos are swapped from the NHL's `_light`
  SVGs to their `_dark` twins, since the ticker strip is dark.
- **`upcoming`** (no games today): `/v1/schedule/{date}` gives the
  season's `regularSeasonStartDate` — a real game day — and if that's
  still ahead it's "Season starts" with that day's games; otherwise the
  score feed's own `nextDate` (the next **game** day: Dec 26 for every
  day of the 2026 Christmas break) gives "Next game". In summer, before
  the next season is in the API, `nextDate` is empty and the schedule
  still reports the finished season, so `upcoming` is `null` — the
  hand-over to the next season couldn't be observed in October 2026.
  Best effort: a failure here gives `null`, never a `502`. `?date=`
  reads a given day instead of `now`, for testing.
- **Why a proxy at all**: the NHL API sends no CORS headers, so the
  browser can't call it directly. The proxy also absorbs the API being
  undocumented: if the NHL renames a field, `slimGame()` is the one
  place to fix, and the frontend's contract doesn't change. See
  `NHL_API.md` for the full research.
- **Caching**: `Cache-Control: public, max-age=30` while any game
  (today's or the previous day's) is `LIVE`/`CRIT`, `max-age=300`
  otherwise, `max-age=0` on a `502` — and never past midnight Eastern
  (`secondsUntilEasternMidnight()`), so a copy cached at 11:58 p.m.
  can't keep serving yesterday as "today". Like
  every other endpoint here this is a browser-only cache — no API
  Gateway stage cache or CloudFront — so each new visitor still invokes
  the Lambda once. Fine at this site's traffic; the `dev` stage cache
  is the lever now that the ticker is on five pages, since every
  navigation between them fetches again (the browser cache absorbs
  repeats within its `max-age`).
- **Errors**: any upstream failure (timeout, non-2xx, network) returns
  `502 { error }`, and the ticker stays hidden. A cold start was
  measured at ~3.4s, warm calls at 0.3–0.6s — invisible to visitors,
  since the ticker loads after the page.

## `Lambdas/getNhlGameDetails/` — hand-built in this repo

- **File**: `Lambdas/getNhlGameDetails/index.mjs`. No real dependency
  — built-in `fetch` only, inline-paste deployable. Timeout **10s**,
  `nodejs24.x` (both confirmed via `get-function`). Deployed to the
  `prod` stage — see `API_ENDPOINTS.md`'s "Get NHL game details".
- **What it does**: backs the game modal opened from a ticker chip on
  `waxReviews.html` (see `FRONTEND.md`). Validates `?gameId=` (10
  digits, else `400`), then fetches in parallel, each call capped at
  5s:
  - **required** — Game Center `landing` (header, scoring, shootout,
    three stars), `right-rail` (line score, team stats) and `boxscore`
    (goalie W/L decisions). Any failure is a `502`.
  - **optional**, via `Promise.allSettled` — the standings for the
    game date (team records), and NHL.com's content API for the recap
    story and the highlights video. A failure just makes that field
    `null`; the modal still opens.

  Everything is reduced to a stable shape of our own, so an NHL field
  rename is fixed here without touching the frontend. Full source
  details: `NHL_API.md`'s "Game modal sources".
- **Choices worth knowing**:
  - A goalie's OT/shootout loss is recorded as decision `O`, not `L`,
    so the loser lookup accepts both.
  - Only the recap's headline, summary, photo and NHL.com link are
    returned — the full article is NHL.com's copyrighted writing and
    isn't republished on this site.
  - Records come from the standings *as of the game date*, which
    already count that game — matching what nhl.com shows.
  - `Cache-Control` is `600` rather than `3600` for a final whose
    recap isn't published yet, so the first visitor after the final
    horn doesn't cache "no recap" for an hour.
- **Timings**: cold start ~4.5s, warm 0.6–0.9s — the modal shows the
  site's loading spinner meanwhile (`FRONTEND.md`, "Loading spinner").

## `Lambdas/getPwhlScores/` — hand-built in this repo

- **File**: `Lambdas/getPwhlScores/index.mjs`. No real dependency —
  built-in `fetch` only, inline-paste deployable. Timeout **10s**,
  `nodejs24.x`. Deployed to the `prod` stage — see `API_ENDPOINTS.md`'s
  "Get PWHL scores".
- **What it does**: backs the PWHL section of the scores ticker on
  `waxReviews.html`. Fetches HockeyTech's score bar once
  (`numberofdaysback=2&numberofdaysahead=2` — game days, not calendar
  days), keeps today's games and, while none has started, yesterday's
  finals, with "today" and "yesterday" as calendar days in
  `America/Toronto` (the feed has no "current date" of its own). Returns
  **exactly the shape `getNhlScores` returns**, mapping HockeyTech's
  fields onto it (`GameStatus` 1/4 → `FUT`/`OFF`; `PeriodNameShort`
  `OTn` → period `3+n`, so "2OT" works), so the ticker needs no
  league-specific code.
- **Why a proxy at all**: the feed returns an **empty `200`** to any
  request carrying an `Origin` header, and to requests without a
  browser-style `User-Agent` — a browser on this site can never call
  it. The Lambda sends a browser UA and no `Origin`, and treats an
  empty body as a failure (`502`). See `PWHL_API.md`.
- **`upcoming`**: on any day with no games today, it fetches the
  seasons list. If the next game in the main window belongs to a
  regular-season or playoff season (`career` = 1), it's "Next game" —
  without that check, a playoff day-off would announce next season's
  opener once that schedule exists. Otherwise (preseason or nothing
  scheduled) it finds the newest regular season and, if it hasn't
  started, the score bar 40 game days ahead (to find its **first
  game**). The seasons
  list's own `start_date` isn't used for the date: for 2026-27 it says
  Dec 4, the first game is Dec 5. In season, the next game comes from
  the main call's window, no extra call. Either way it also returns
  `games`: every game on that day, grouped by the feed's own `Date`
  (league time) — two of the 2026-27 opener's three games start at
  7:00 p.m. ET, already Dec 6 in UTC, so a UTC grouping would drop
  them. Best effort: if these calls fail, `upcoming` is `null` and the
  response is still `200`.
- **Rate limiting**: a burst of about 30 calls got a client briefly
  blocked during research, so it's one main call per request and
  `Cache-Control: max-age=900` unless a game is live (`60`) — capped,
  like `getNhlScores`, at midnight Eastern. `previous` keeps a game
  still live after midnight as well as finals.
- **Unverified**: live `GameStatus` codes weren't observable in the
  off-season — anything other than 1 or 4 is treated as live. Check
  the first live game of 2026-27; the fix, if needed, is `gameState()`.
- **The key** is the PWHL site's public one, in the code as `SITE_KEY`
  with a comment saying where it comes from — if HockeyTech rotates
  it, take the new one from thepwhl.com's page source.

## `Lambdas/updateCardSet/` — pre-existing, with a real incident behind it

- **File**: `Lambdas/updateCardSet/index.mjs`. This is the "Update card set"
  Lambda (see `API_ENDPOINTS.md`) — backs `updateCardSet()` in
  `scripts/cmsCardSet.js`, used by `cms/setEdit.html`.
- **What it does**: a straightforward DynamoDB `UpdateCommand` on
  `Cards`, keyed on `setName`+`year`, setting every editable field and
  stamping `updatedAt` with the current time (ISO) on every save — the
  only "last edited" date the data has, which the sitemap generator
  publishes as the review's `<lastmod>` (see `DATA_MODEL.md`; the create
  Lambda writes no `updatedAt`, so a never-edited set falls back to its
  publish date `now`).
  Also runs a TinyMCE cleanup pass on `postBody` before saving (strips
  empty `<p>&nbsp;</p>`-style junk TinyMCE tends to leave behind) —
  chiefly the pair `setEdit.html`'s old `selection.setContent()` insert
  added around every body on load (fixed 2026-10-01, see
  `CMS_PAGE_FLOWS.md`). Kept as a safety net, at the cost of also
  stripping any deliberately empty paragraph. The optional fields
  `printRun`, `keyRookies`, `retailPrice`, `waxPack` and `waxPack2` are three-way: a non-blank value
  is `SET`, a blank one is `REMOVE`d, and a payload without the key
  leaves it untouched — so a browser still running an older cached
  `cmsCardSet.js` can't wipe a value it never displayed.
  `optionalFieldClauses()` builds those parts of the update expression
  (one `REMOVE` clause for all of them, since an expression may hold only
  one). `waxPack`/`waxPack2` (2026-11-21 and 2026-11-23, links to The Wax
  Museum) must match `WAX_PACK_PATTERN`, a 4-digit year, a hyphen and a
  `packKey` slug, or the save is a 400.
- **Slug validation and duplicate check (2026-10-30)**: before writing, it
  rejects (400) a missing or malformed `seoURLSlug` (lowercase letters,
  numbers and single hyphens) and, when the save has `blogStatus` "OK", a
  slug another live set already uses (`liveSetUsingSlug()` pages through
  the `blogStatus-year-index` GSI, ignoring this set's own `setName`+`year`).
  That query needs `dynamodb:Query` on
  `arn:aws:dynamodb:us-east-2:339740904141:table/Cards/index/blogStatus-year-index`
  added as an inline policy on the Lambda's role
  (`updateCardSet-role-dxq1vucq`); without it every live save fails in the
  catch-all with "Failed to update card set" (the CloudWatch line is an
  `AccessDeniedException` naming the GSI — this happened on the first
  save after the change). The 400s sit inside the existing `try`, so any
  other failure still ends in that 500. A successful save also starts a
  site build (stream to `cardsRebuildTrigger`).
- **2026-08-15 incident, fixed**: this Lambda used to *also* fire a
  `CreateInvalidationCommand` against a CloudFront distribution
  (`E1ITD1S1KYPTFG`) after every successful save, inside the *same*
  `try`/`catch` as the DynamoDB update. When the site owner deleted
  that (unrelated, apparently-unused) distribution, every subsequent
  card set update started returning a 500 — even though the actual
  DynamoDB write was succeeding every time. The frontend
  (`updateCardSet()` in `cmsCardSet.js`) also had its own bug that masked
  this for a while: it defaulted to displaying `"Update complete."`
  for any response shape it didn't recognize, so the alert looked like
  success even on a genuine failure. Both were fixed together: the
  invalidation code was removed entirely (dead weight now that the
  distribution is gone — see the `## Orphaned cache-related Lambdas`
  section below for two *other* half-finished invalidation attempts
  discovered nearby), and `updateCardSet()` on the frontend now checks
  `data.error` and only defaults to a positive message when
  `response.ok` is actually true.
- **Lesson worth remembering if you add side effects to a Lambda
  later**: a non-critical side effect (cache busting, notifications,
  analytics, etc.) should get its own `try`/`catch` so its failure
  can't fail the primary operation. `deleteBlogHandler`/
  `deleteCardSetHandler` don't have this problem since they don't have
  side effects beyond the delete itself — but if either ever grows one
  (e.g. cleaning up an S3 image on delete), apply the same lesson.

## `Lambdas/subscribeHandler/` — real, live, backs the CMS "Add Subscriber" modal

- **File**: `Lambdas/subscribeHandler/index.mjs`. No real dependency —
  only `@aws-sdk/client-dynamodb`, which ships with the Lambda Node.js
  runtime — so it's inline-paste deployable via the Console's code
  editor, not zipped, same as most of the other hand-built functions
  (see the intro above). Confirmed the file/directory naming here
  already matches the real deployed function exactly (`index.mjs`,
  directory named `subscribeHandler`) — worth calling out because the
  Confluence write-up this section's detail was backported from
  (2026-05-30; it's now the Subscriber Management part of "AMP SMS -
  Platform Core", mirrored in `AMP_SMS_PLATFORM.md`, and predates this
  repo's doc workflow) uses stale labels
  in a couple of places — `subscribeHandler.mjs` as the filename, and
  `bulkUploadSubscribers.mjs` for what's actually
  `Lambdas/bulkSubscriberUpload/` in this repo — neither of which
  reflects the real checked-in source.
- **What it does**: backs the "Add Subscriber" modal on
  `cms/smsAdmin.html` (nav link `add subscriber...`) — adds one new
  subscriber directly, as opposed to `bulkSubscriberUpload`'s full
  truncate-and-reimport flow. Takes `{ phoneNumber, firstName }`,
  requires both fields non-empty (`firstName` missing/empty → 400 `"A
  name is required"`; `phoneNumber` missing → 400 `"A phone number is
  required"`), normalizes the phone number (see below; normalization
  failure → 400 `"Invalid phone number format"`), then writes a new
  item to the live `Subscribers` table (this Lambda always targets
  `Subscribers`, never `SubscribersTest` — there's no test-mode
  concept here the way `sendAlertHandler` has one) via `PutItemCommand`.
  A successful write returns `200` with
  `{ ok: true, message: "Subscription successful", phoneNumber, firstName }`.
  Despite the field being named `firstName` (kept for schema
  consistency with the bulk-import shape), it stores whatever full
  name string the admin typed into the modal's Name field — there's no
  separate last-name field anywhere in this flow.
- **Phone-number normalization** (`normalizePhoneNumber()` in the
  source, confirmed 2026-09-02 against `index.mjs`): strips spaces,
  hyphens, and parentheses first, then tries three patterns in order —
  (1) already 11 digits starting with `1` → prefix with `+` as-is
  (`19055550123` → `+19055550123`); (2) already `+` followed by 10–15
  digits → passed through unchanged (`+19055550123` → `+19055550123`);
  (3) exactly 10 digits → assumed US/Canada, prefixed with `+1`
  (`9055550123` → `+19055550123`, and a formatted input like
  `(905) 555-0123` normalizes the same way once punctuation is
  stripped). Anything that doesn't match any of the three returns
  `null` from the helper, which the handler turns into the 400
  `"Invalid phone number format"` response — e.g. a too-short number
  like `12345`. This is the exact same `normalizePhoneNumber()` logic
  (byte-for-byte, per the source read 2026-09-02) as
  `Lambdas/inboundSMSHandler/` uses on the `From` number of an inbound
  Twilio webhook — see that section below.
- **Duplicate-phone dedup / the 409**: the `PutItemCommand` carries
  `ConditionExpression: "attribute_not_exists(phoneNumber)"` — since
  `phoneNumber` (the normalized E.164 string) is the table's partition
  key, this makes the write atomically fail rather than silently
  overwrite an existing subscriber's record if the (normalized) number
  is already present. The handler catches specifically
  `err.name === "ConditionalCheckFailedException"` from that call and
  turns it into a `409` with
  `{ ok: false, error: "This phone number is already subscribed" }` —
  any other DynamoDB error falls through to the outer catch and a
  generic `500`. This 409 is exactly what the CMS's Add Subscriber
  modal frontend surfaces to the admin as *"This phone number is
  already subscribed"* — see `API_ENDPOINTS.md`'s "Add a single
  subscriber" entry, which documents the same contract from the
  frontend/caller side; that entry and this one should stay in sync if
  either changes.
- **DynamoDB record written** (full shape, all fields sent as typed
  DynamoDB attribute values since this uses `@aws-sdk/client-dynamodb`
  directly rather than the `lib-dynamodb` document client):
  ```json
  {
    "phoneNumber":    { "S": "+19055550123" },
    "firstName":      { "S": "Christian Reid" },
    "status":         { "S": "subscribed" },
    "source":         { "S": "web" },
    "optInTimestamp": { "N": "1234567890000" }
  }
  ```
  `source: "web"` is hardcoded — every subscriber added through this
  Lambda (i.e. through the CMS admin UI) is, by definition,
  web-initiated. This is the same `source` field `inboundSMSHandler`
  sets to `"mobile"` on a START-triggered resubscribe (see below) — the
  two values together give a simple opt-in audit trail (`web` = added
  by an admin via the CMS; `mobile` = subscriber self-managed via SMS
  reply) directly in the DynamoDB record, with no separate logging
  infrastructure needed.
- **Auth**: Cognito Authorizer required (`POST /subscribers`), same as
  every other cardStack/Autobus write endpoint — see `AUTH.md`.
- **CORS**: `Access-Control-Allow-Origin: https://www.junkwaxhockey.com`,
  same restricted-origin convention as `sendAlertHandler` and the other
  CMS-auth-gated POST endpoints.

## `Lambdas/bulkSubscriberUpload/` — real, live, backs the CMS "bulk import" modal

- **File**: `Lambdas/bulkSubscriberUpload/index.mjs`. No real dependency
  (`package.json`: `dependencies: {}`) — inline-paste deployable, not
  zipped, even after gaining its own hand-rolled CSV parser (see below).
- **What it does**: backs the "bulk import" modal on `cms/smsAdmin.html`
  — a full truncate-and-reimport of the target table (`process.env.TABLE_NAME`),
  as opposed to `subscribeHandler`'s single-add flow above. Takes
  `{ csvContent: "<raw CSV text>" }` — the club sign-up CSV export sent
  directly, with no client-side pre-processing (previously this
  required manually converting the CSV into DynamoDB typed-JSON outside
  the system before uploading — removed 2026-09-19).
- **CSV parsing**: a minimal hand-rolled RFC-4180-ish parser
  (`parseCsv()`) handles quoted fields, commas/newlines embedded inside
  quotes, and `""` as an escaped quote — no `csv-parse` (or similar)
  dependency added, specifically to avoid pushing this Lambda into the
  zip-deploy tier (`sendAlertHandler`/`parseChecklistPdf`) for what's a
  small, bounded parsing job. Only the `Name` and `Your mobile number`
  columns are used (matched in the header row, trimmed and
  case-insensitively); every other column is ignored. Missing either
  required header is a `400` before any row or table access.
- **Phone normalization**: reuses `normalizePhoneNumber()` byte-for-byte
  from `Lambdas/subscribeHandler/index.mjs` (see above) — same three-pattern
  E.164 normalization, copied rather than shared since each Lambda
  deploys independently.
- **Per-row validation, whole file first**: `buildSubscriberItems()`
  parses and validates every row *before* `truncateTable()` is ever
  called — a structurally bad file (no valid rows at all) returns a
  `400` with nothing deleted. A row with a missing name, an
  unnormalizable phone number, or a phone number duplicated elsewhere
  in the same file (DynamoDB's `BatchWriteItem` rejects a duplicate key
  within one request — same class of collision `saveChecklist` guards
  against for `Checklists`) is skipped rather than failing the whole
  import, and reported back in `skippedRows: [{ row, reason }]` (`row`
  is the 1-based line number, header counted as row 1, matching what a
  spreadsheet would show). Fully blank lines are silently ignored, not
  reported as skipped.
- **Item shape written per surviving row** — identical to
  `subscribeHandler`'s record shape, including `status: "subscribed"`
  (required so `sendAlertHandler`'s scan picks these subscribers up —
  anything else would silently exclude them from every future
  broadcast) and `source: "web"` (same provenance value as a single
  CMS-admin add, since bulk import is also admin-initiated):
  ```json
  {
    "phoneNumber":    { "S": "+19055550123" },
    "firstName":      { "S": "Christian Reid" },
    "status":         { "S": "subscribed" },
    "source":         { "S": "web" },
    "optInTimestamp": { "N": "1234567890000" }
  }
  ```
- **Truncate/write mechanics unchanged**: `truncateTable()` (paginated
  `Scan` + chunked `BatchWriteItem` deletes) and `batchWriteWithRetry()`
  (25-item chunks, exponential-backoff retry on `UnprocessedItems`) are
  the same logic as before this change — only how the incoming request
  gets turned into DynamoDB items was rewritten.
- **Auth**: Cognito Authorizer required, same as every other
  cardStack/Autobus write endpoint — see `AUTH.md`.
- **CORS**: `Access-Control-Allow-Origin: https://www.junkwaxhockey.com`,
  same restricted-origin convention as `subscribeHandler`/`sendAlertHandler`.

## `Lambdas/inboundSMSHandler/` — real, live, previously completely undocumented

- **File**: `Lambdas/inboundSMSHandler/index.mjs`. Discovered 2026-08-15 while
  pulling in the full Lambda inventory — this was not referenced
  anywhere in `API_ENDPOINTS.md` before now, and isn't called from any
  frontend code in this repo (it can't be — see below). Confirmed
  2026-09-02 that this repo's directory/file naming (`inboundSMSHandler/index.mjs`
  — capital `SMS`, `.mjs` extension) matches the real deployed function;
  the Confluence write-up this section's detail was backported from (2026-05-30;
  now the Subscriber Management part of "AMP SMS - Platform Core") calls it
  `inboundSmsHandler.js` throughout (lowercase `Sms`, `.js` extension) —
  that's a stale/informal label from before the 2026-08-15 sync, not the
  real filename; don't go looking for a `.js` file.
- **What it does**: this is the Twilio *inbound* webhook — the URL
  configured directly in the Twilio Console as the phone number's
  "a message comes in" handler, called by Twilio itself when a
  subscriber texts back, not called from the site at all.
  Handles the SMS keywords that TCPA/carrier compliance requires:
  `STOP`/`STOPALL`/`UNSUBSCRIBE`/`CANCEL`/`END`/`QUIT`/`REVOKE`/`OPTOUT`
  (sets `Subscribers.status = "unsubscribed"`; this is Twilio's full
  default opt-out list — `REVOKE` and `OPTOUT` were added to the handler
  2026-10-27, after Twilio added them to its own list in April 2025; before that a
  text of either word left the record `subscribed` while Twilio blocked
  the number, so broadcasts to it failed with error 21610), `START`/`YES`/`UNSTOP`
  (resubscribes an *existing* subscriber only — a stranger texting
  START to the number gets a "private channel, contact a Ride Leader"
  message rather than being silently added), and `HELP`. Responds with
  Twilio's expected TwiML XML, not JSON.
- **Phone-number normalization**: uses the exact same
  `normalizePhoneNumber()` logic as `Lambdas/subscribeHandler/` (see
  above) on the inbound webhook's `From` field, before doing any
  DynamoDB lookup/update — so a reply from a number Twilio delivers in
  a slightly different format than what's stored still resolves to the
  same E.164 key. If normalization fails (returns `null`), the handler
  short-circuits with a `400` and TwiML body `"Invalid phone number"`
  before touching DynamoDB at all.
- **Exact TwiML reply text per keyword/case** (confirmed 2026-09-02 against
  `index.mjs`, matches `AMP_SMS_PLATFORM.md` exactly): the keyword is
  matched case-insensitively (the inbound `Body` is trimmed and
  uppercased before comparison).
  | Keyword(s) | Condition | DynamoDB update | Exact reply text |
  |---|---|---|---|
  | `STOP`, `STOPALL`, `UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT`, `REVOKE`, `OPTOUT` | — | `#s` → `"unsubscribed"`, `unsubTimestamp` set, `#src` → `"mobile"` | `"You have been unsubscribed. Reply START to resubscribe."` |
  | `START`, `YES`, `UNSTOP` | phone number **found** in `Subscribers` | `#s` → `"subscribed"`, `optInTimestamp` set, `#src` → `"mobile"` | `"You are now subscribed again."` |
  | `START`, `YES`, `UNSTOP` | phone number **not found** in `Subscribers` (a stranger texting in) | none — no write at all | `"This is a private communication channel for Autobus Cycling Club members only. If you are a member please contact a Ride Leader to be added."` |
  | `HELP` | — | none | `"Reply START to subscribe, STOP to unsubscribe."` |
  | anything else (unrecognized text) | — | none | `"Command not recognized. Reply HELP for options."` |
  | (signature validation failure) | — | none — rejected before any DynamoDB access | `403`, plain (non-TwiML-templated) body `"Forbidden"` |
  Every TwiML body (other than the 403 case) is wrapped via a small
  `twiml()` helper in the source that renders
  `<Response><Message>...</Message></Response>` — a `200` with
  `Content-Type: application/xml`, not JSON, in every case including
  the "reject unknown START" and "unrecognized keyword" branches (i.e.
  those aren't error responses from Twilio's perspective — Twilio just
  gets told what to text back to the subscriber).
- **DynamoDB reserved-word aliasing**: both `status` and `source` are
  DynamoDB reserved words and can't be used as bare attribute names in
  an `UpdateExpression`, so the code aliases them via
  `ExpressionAttributeNames`: `status` → `#s`, `source` → `#src`. Both
  the STOP branch and the (existing-subscriber) START branch use the
  same `UpdateExpression` shape: `"SET #s = :<value>, <timestampField> = :ts, #src = :source"`
  — `unsubTimestamp` on the STOP path, `optInTimestamp` on the START
  path — with `#s`/`#src` resolved via the aliases and the actual
  values passed through `ExpressionAttributeValues`.
- **Only the live table**: the table name is hardcoded to `"Subscribers"`
  in every branch, so a STOP or START text never changes
  `SubscribersTest`. A test recipient who texts STOP therefore stays
  `subscribed` in the test table until the next Test Mode broadcast,
  where Twilio refuses it (error 21610) and `sendAlertHandler` marks it
  (see that section). Likewise, texting START doesn't re-subscribe a test
  record: set it back by hand in the DynamoDB console.
- **Security**: validates the inbound request's `X-Twilio-Signature`
  header via HMAC-SHA1 against `process.env.TWILIO_AUTH_TOKEN` (env
  var, not hardcoded — no secret in the source) using
  `crypto.timingSafeEqual`, correctly avoiding a timing side-channel.
  Requests that fail validation get a 403 before any DynamoDB access.
- **Twilio's own STOP/START handling can't be fully disabled — expect
  occasional double replies**: per `AMP_SMS_PLATFORM.md` (Subscriber Management, section
  "2.6 Twilio Duplicate Reply Note"), Twilio's platform has its own
  built-in keyword handling for STOP/START baked in ahead of this
  webhook, and that behavior cannot be fully turned off account-side.
  The practical effect: some phone numbers occasionally get **two**
  reply messages for the same STOP/START text — one auto-generated by
  Twilio itself, and a second one from this Lambda's own TwiML
  response. This is a known, accepted limitation (most visible on the
  "unknown number texts START" edge case) rather than a bug to chase
  down in this codebase — there's no code-side fix available for it,
  since the duplicate originates from Twilio's own platform-level
  keyword interception, upstream of this Lambda ever being invoked.
- **API Gateway URL**: not confirmed — this codebase's read access
  covers Lambda source but not API Gateway (`apigateway:GET` is
  denied for the `amplify-readonly-cli` credential), and this endpoint
  was found via `aws lambda list-functions`, not by grepping frontend
  `fetch()` calls like every other entry in `API_ENDPOINTS.md`. Worth
  adding the real URL to `API_ENDPOINTS.md` next time you're in the
  API Gateway console.

## `Lambdas/listSubscribers/` — hand-built in this repo

- **File**: `Lambdas/listSubscribers/index.mjs` (added 2026-10-25). No real
  dependency (`dependencies: {}`), so deploy by pasting `index.mjs` into
  the Console's inline code editor; the role needs `dynamodb:Scan` on
  `Subscribers`.
- **What it does**: backs the "...list all subscribers" modal on the SMS
  admin page (`cms/smsAdmin.html`, `scripts/adminSMS.js`). A read-only
  `Scan` of the **live `Subscribers` table only**, following
  `LastEvaluatedKey` so a table over 1 MB isn't silently truncated, with a
  `ProjectionExpression` of `phoneNumber, firstName, #s` (`status` is a
  DynamoDB reserved word, so it is aliased). Returns
  `{ ok: true, total, subscribers: [{ firstName, phoneNumber, status }] }`
  sorted case-insensitively by name (the phone number breaks ties; a
  record with no name sorts first and the page shows it as "(no name)"). On any
  error it returns `500 { ok: false, error: "Internal server error" }`.
- **Auth and exposure**: it returns phone numbers, so its API Gateway route
  (`GET /subscribers/list` on the same API as `subscribeHandler`, stage
  `prod`) sits behind the Cognito Authorizer; an unauthenticated request
  gets `401`. The table name is fixed in the code and never read from the
  request. CORS allows only `https://www.junkwaxhockey.com`
  (`GET,OPTIONS`). No `Cache-Control` header: the list has to be current.
- **Meaning of `status`**: it is *our* mirror of who we ask Twilio to text,
  not Twilio's own opt-out list. See `AMP_SMS_PLATFORM.md`'s "Subscriber
  lifecycle" for how the two stay in step.

## `Lambdas/cardsRebuildTrigger/` — hand-built in this repo

- **File**: `Lambdas/cardsRebuildTrigger/index.mjs` (added 2026-10-30). No
  real dependency (`dependencies: {}`; `@aws-sdk/client-amplify` ships with
  the Lambda Node.js runtime), so deploy by pasting `index.mjs` into the
  Console's inline code editor. Runtime Node 24. Not behind API Gateway:
  its trigger is the `Cards` table's DynamoDB Stream, and no frontend code
  calls it.
- **What it does**: starts an Amplify build whenever a live card set
  changes in a way the generated site depends on, so a CMS save needs no
  push and no manual step. It receives a batch of stream records (new and
  old image of each changed item) and starts **one** release job
  (`amplify:StartJob`, app `d20qsyoicusf3p`, branch `main`, job reason
  "Card set change: <set names>") if any record counts.
- **What counts** (`changesStaticOutput()`): an `INSERT` of a live item
  (`blogStatus` "OK"); a `REMOVE` of one; or a `MODIFY` where the old or
  new item is live and any of `blogStatus, setName, year, blogCat, setID,
  stars, seoURLSlug, seoPageTitle, seoMetaDesc, seoTags, headerImg,
  headerImgName, now, updatedAt` differ, or, since 2026-11-19 (when the
  generator began pre-rendering the review and the checklist pages),
  any of `postBody, size, subsets, formats, mfg, author, footerImg,
  footerImgName, printRun, hasChecklist, checklistUpdatedAt`, and since
  2026-12-09 `keyRookies, waxPack, waxPack2` (the wax pack links had
  relied on the `updatedAt` a CMS save also moves), and since 2026-12-11
  `retailPrice`.
- **The `MoneyWax` stream** (since 2026-12-13) points at the same
  function, because What's It Worth? is pre-rendered from that table.
  A record from it is recognised by its `eventSourceARN`
  (`:table/MoneyWax/stream/`); any insert or remove counts, and a modify
  counts when anything but `updatedAt` changed. The job reason then
  includes "Money Wax list change". Its trigger uses the same settings
  as the `Cards` one below, and the role needs read access to that
  stream too.
- **The `WaxPacks` stream** (since 2026-12-19) points here too, because
  the build writes `reviews/wax-packs.json` (The Wax Museum and the
  review's Wax Pack pop-up read it) from that table. It follows Money
  Wax's rule; both are listed in `WHOLE_TABLES`, each with its job reason
  ("Wax pack change"), and a mixed batch names every source. `saveWaxPack`
  always writes a new `updatedAt`, so re-saving an unchanged pack starts
  nothing. Same trigger settings; `AWSLambdaDynamoDBExecutionRole` covers
  the stream. Verified 2026-12-19: a pack edit at 20:53:31 started build
  #3819 at 20:54:24. An edit made at 20:49:43, while push build #3818 was
  running, started no build of its own (#3818 read the list after it, so
  nothing was lost); whether `StartJob` is refused during a running build
  is unconfirmed, and CloudWatch for that minute would say.
  Staged-only changes and vote counts (`upvotes`/`downvotes`) start
  nothing. Every `updateCardSet`
  save moves `updatedAt`, so every CMS save of a live set does start a
  build; that is deliberate, it keeps the sitemap's `<lastmod>` accurate.
  Values are compared in DynamoDB's typed shape, so no unmarshalling.
- **Failure behavior**: if `StartJob` throws the invocation fails and the
  stream retries the batch (3 attempts); rebuilding is idempotent. A
  batch with nothing that counts logs one line and does nothing.
- **What the build does**: runs `tools/generateReviewPages/generate.mjs`
  (`amplify.yml`), which writes the review pages, the checklist pages,
  `reviews/index.json` and `sitemap.xml`. See `REVIEW_PAGES.md`.
- **AWS setup (manual, one time, done 2026-10-30)**:
  1. DynamoDB, `Cards`, Exports and streams: turn on the stream, view type
     **New and old images**.
  2. Create the function, paste `index.mjs`. Role: attach the managed
     policy `AWSLambdaDynamoDBExecutionRole` and add an inline policy
     allowing `amplify:StartJob` on
     `arn:aws:amplify:us-east-2:339740904141:apps/d20qsyoicusf3p/branches/main/jobs/*`.
  3. Add a trigger: DynamoDB, the `Cards` stream, batch size 100, batch
     window 60 seconds (so a burst of saves is one build), starting
     position Latest, retry attempts 3.
- **Verifying**: save a harmless change to a set's SEO description in the
  CMS; within about a minute `aws amplify list-jobs --app-id
  d20qsyoicusf3p --branch-name main --region us-east-2` shows a new job
  (the read-only CLI user can't read this Lambda's logs or the trigger, so
  check CloudWatch `/aws/lambda/cardsRebuildTrigger` in the Console: a
  "Started Amplify job #N" line). Verified 2026-10-30: a save at 15:53 UTC
  started build #3154 at 15:54:04.
- **Cost**: the invocations and the stream reads are free or negligible;
  the cost is the Amplify build minutes (see `REVIEW_PAGES.md`).

## Wax Museum Lambdas — hand-built in this repo

Three small functions behind The Wax Museum (`waxMuseum.html`) and its
CMS pages, all on the `WaxPacks` table (`DATA_MODEL.md`), all on `prod`
stages, all with no dependencies (paste-deploy). Full contracts are in
`API_ENDPOINTS.md`.

- **`getWaxPacks`** — public read: every pack (`Scan`) or one season
  (`Query` on `year`), following `LastEvaluatedKey` so the list is never
  cut at 1 MB, sorted by year then `packKey`. CORS `*`, cached 30
  minutes. Since 2026-12-19 the public pages read the build's copy,
  `reviews/wax-packs.json`, and call this only when that file is
  missing; the CMS still reads it live, and every build reads it once.
- **`saveWaxPack`** — create or edit, one `PutCommand`. It validates
  every field (required name, manufacturer, packaging, `type` of `main`
  or `fast food`, `numCards` 1 to 200, length caps, slug patterns) and
  returns the first problem as a 400. A create slugifies the name into
  `packKey` and is conditioned on `attribute_not_exists` (409 on a
  duplicate); an edit keeps its `packKey` and is conditioned on
  `attribute_exists` (404 if gone), so a rename never creates a second
  item. It stopped writing the old single `notes` field (the CMS form
  carries it into `notesFront`).
- **`deleteWaxPack`** — `DeleteCommand` by `year` + `packKey`,
  conditioned on `attribute_exists` so a stale key is a 404, not a
  silent no-op.

The save and delete calls send the Cognito token and their CORS allows
only the site's origin; their API Gateway methods enforce the token
(a no-token request gets a 401, verified 2026-11-10; see
`API_ENDPOINTS.md`). Their roles need `PutItem`/`DeleteItem` on
`WaxPacks`; `getWaxPacks` needs `Scan` and `Query`.

## Sportspicks Lambdas — hand-built in this repo

Three functions behind the McFarlane page (`mcfarlanesGarage.html`,
public) and the CMS Sportspicks pages, added 2026-11-09. They are
the Wax Museum trio copied onto the `Sportspicks` table (`DATA_MODEL.md`):
same shape, same `prod` stages, no dependencies (paste-deploy). Full
contracts are in `API_ENDPOINTS.md`.

- **`getSportspicks`** — public read: every figure (`Scan`) or one year
  (`Query` on `releaseYear`), following `LastEvaluatedKey`, sorted by
  year then `figureKey`. CORS `*`, cached 30 minutes.
- **`saveSportspick`** — create or edit, one `PutCommand`. It validates
  the fields (whole `releaseYear` 1900 to 2100, required `playerName`
  and `series` up to 100 characters, `variant` up to 60, `image` up to
  200, `notes` up to 1000, and the `figureKey` slug pattern on an edit)
  and returns the first problem as a 400. A create slugifies series,
  player and variant into `figureKey` and is conditioned on
  `attribute_not_exists` (409 on a duplicate); an edit keeps its
  `figureKey` and is conditioned on `attribute_exists` (404 if gone).
  Empty optional fields are left off the item.
- **`deleteSportspick`** — `DeleteCommand` by `releaseYear` +
  `figureKey`, conditioned on `attribute_exists` so a stale key is a
  404.

Save and delete send the Cognito token, their CORS allows only the
site's origin, and their API Gateway methods enforce the token (401
without one, verified 2026-11-10). Their roles need
`PutItem`/`DeleteItem` on `Sportspicks`; `getSportspicks` needs `Scan`
and `Query`.

## Money Wax Lambdas — hand-built in this repo

Three functions behind What's It Worth? (dark-deployed at
`cms/whatsItWorth.html`) and the CMS Money Wax pages, added 2026-12-13,
on the `MoneyWax` table (`DATA_MODEL.md`). Same pattern as the two trios
above: `prod` stages, no dependencies (paste-deploy). Full contracts are
in `API_ENDPOINTS.md`.

- **`getMoneyWax`** — public read: a full `Scan`, following
  `LastEvaluatedKey`, sorted by `setID` then `itemKey`. Set intros
  (`itemKey: "_set"`) are left out unless the request has `?intros=1`
  (the build and the CMS list ask), so any other reader gets just the
  entries. CORS `*`, cached 30 minutes.
- **`saveMoneyWax`** — create or edit, one `PutCommand`.
  `parseMoneyWax()` (exported, so the rules can be run locally) checks
  `setID` (lowercase letters and digits, up to 30), a required title up
  to 100, optional card number (20), notes (200) and image name (200),
  and the two price ranges: each is both ends or neither, low first, 0
  to 1,000,000, and at least one range is required. Prices are rounded to
  the cent. A create slugifies card number and title into `itemKey`,
  conditioned on `attribute_not_exists` (409); an edit keeps its key,
  conditioned on `attribute_exists` (404). A body with `itemKey: "_set"`
  is a set intro instead (`intro` up to 2,000 characters), written with
  no condition.
- **`deleteMoneyWax`** — `DeleteCommand` by `setID` + `itemKey`,
  conditioned on `attribute_exists` so a stale key is a 404. The same
  call deletes a set intro.

Save and delete send the Cognito token, allow only the site's origin,
and are behind a Cognito authorizer (401 without a token, verified
2026-12-17). Their roles need `PutItem`/`DeleteItem` on `MoneyWax`;
`getMoneyWax` needs `Scan`. Every change starts a site build through
the table's stream (see `cardsRebuildTrigger` above).

## To Do Lambdas — hand-built in this repo

Two functions behind the Dashboard's To Do list (`cms/wlcms.html`,
`scripts/cmsTodo.js`), added 2026-12-14, on the one-item `CmsTodos`
table (`DATA_MODEL.md`). `prod` stages, no dependencies (paste-deploy),
both behind a Cognito authorizer (401 without a token, verified
2026-12-17), CORS limited to the site's origin, `Cache-Control:
no-store`.

- **`getCmsTodos`** — `GetCommand` for `listId: "dashboard"`; returns
  `{ todos, updatedAt }`, an empty list and `null` before the first save.
- **`saveCmsTodos`** — replaces the whole list with one `PutCommand`.
  `cleanTodos()` checks it (at most 200 items, unique `id`s matching
  `[a-z0-9-]{1,40}`, trimmed text 1 to 300 characters, a boolean `done`,
  an ISO `doneAt` on a done item) and keeps only those fields. The write
  is **optimistic locking**: it's conditioned on `updatedAt` still being
  the `expectedUpdatedAt` the page sent (or on no item existing, for a
  first save), so a save from a stale window is a 409 rather than a
  silent overwrite of another window's changes. Returns the new
  `updatedAt`, which the page sends with its next save.

Their roles need `GetItem` and `PutItem` on `CmsTodos`.

## `Lambdas/deleteCmsImage/` — hand-built in this repo

- **File**: `Lambdas/deleteCmsImage/index.mjs` (added 2026-12-16), no
  dependencies (paste-deploy), `prod` stage, Cognito authorizer (401
  without a token, verified 2026-12-17), CORS limited to the site's
  origin.
- **What it does**: deletes one image from `mellowjohnny.cc.files` for
  the CMS Images page (`cms/images.html`). The page only offers Delete
  once its "Where it's used" check finds no content using the image; this
  Lambda doesn't repeat that check (it can't see the content), so its own
  guards are about *where*, not *whether*:
  - the key must start with one of the five CMS upload folders
    (`img/cards/`, `img/wax-packs/`, `img/sportspicks/`,
    `img/money-wax/`, `img/blog/`), must not contain `..` and must not
    be a folder: anything else is a 400, so `img/`, `img/cms/` and the
    rest of the bucket stay view-only;
  - `img/blog/waxPacks_Home.webp` is refused with a 403
    (`PROTECTED_KEYS`): site pages hard-code it, which the usage check
    can't see;
  - a missing image is a 404 (a `HeadObject` first).
- **Pairs**: a `-sm.webp` key is mapped to its full-size `.webp`, and a
  `.webp` is deleted together with its `-sm.webp` phone copy in one
  `DeleteObjectsCommand` (a missing phone copy is harmless), so a main
  image and its phone copy never split. Any per-key error is a 500 and is
  logged. Returns `{ message, deleted }`, which the page uses to drop the
  keys from its list.
- **IAM**: `s3:GetObject` (for the `HeadObject`) and `s3:DeleteObject`
  on the bucket.

## Orphaned/dead Lambdas — removed from this repo

Four functions turned out to be unreachable from any live frontend
code, discovered while briefly pulling in the full inventory on
2026-08-15, then removed from the repo the same day once confirmed
dead (they may still exist in AWS — deleting them there, if wanted, is
a separate manual step; see `README.md`'s "Known gaps"). Documented
here for history even though the source itself is gone:

- **`getCardIntro`** — read `introText` from a DynamoDB table called
  `CardIntro` (not previously documented — see `DATA_MODEL.md`),
  keyed by `pageName`. Superseded by `renderCardIntro()` in
  `scripts/wax.js`, which has hardcoded the same copy client-side
  since before this session — its own comment says "moved to a static
  design because it's faster than calling an API for such a small
  piece of content which never changes." Deleted from AWS on
  2026-12-03, along with its API and the `CardIntro` table.
- **`getBlogIntro`** — the blog equivalent of the above, read from a
  `BlogIntro` table via PartiQL. Already known-dead before the
  Lambda-inventory pull: this is the Lambda behind "Get blog intro
  text by type" in `API_ENDPOINTS.md`, whose only frontend caller
  (`fetchBlogIntroByType()`) was removed as dead code on 2026-08-12 in
  favor of the equivalent static `renderBlogIntro()`.
- **`fetchCardSetPreview`** — looked like an earlier, server-side
  attempt at the CMS "Preview" feature: queried staged card sets by
  `year`+`blogCat`. The *current* Preview button (`openPreview()` in
  `scripts/cmsCardSet.js`, documented in `CMS_GUIDE.md`) is purely
  client-side, rendering from the current unsaved form values with no
  API call at all — this Lambda predated that and was never removed
  from AWS.
- **`invalidateCache`** — a second, independent cache-busting attempt
  (separate from the one removed from `Lambdas/updateCardSet/`, see
  above). Took `{ year, pageName }` or `{ blogType }` and just
  re-fetched the corresponding public GET endpoint (`getCardSetsByYear`
  or `getBlogs`) with a `Cache-Control: max-age=0` *request* header.
  That header has no effect here — there's no CDN/shared cache sitting
  in front of either API Gateway endpoint (see the caching note in
  `API_ENDPOINTS.md`), so this call was functionally a no-op GET
  request. Never wired to a frontend caller as far as this repo showed.

None of these four were called from anywhere in this repo's frontend
code, which is why they were removed here rather than kept alongside
the real ones.

## Plain CRUD Lambdas

The remaining functions are straightforward single-purpose DynamoDB/S3
operations with no notable history — full request/response contracts
live in `API_ENDPOINTS.md`, linked here by their `API_ENDPOINTS.md`
section title:

| Function | `API_ENDPOINTS.md` entry | Notes |
|---|---|---|
| `Lambdas/getBlogs/` | Get all blogs of a given type | Converted from PartiQL (`ExecuteStatementCommand`) to a plain `QueryCommand` on `blogType` (partition key) + `FilterExpression` on `published` on 2026-09-04 — matching the pattern every other blog/card-set Lambda already used, and sidestepping a documented AWS bug where PartiQL can fail to evaluate a **numeric** partition key correctly (see `listBlogsForUpdate`'s own header comment). |
| `Lambdas/getBlogByID/` | Get a single blog by ID | Converted 2026-09-04 from `Query` on `blogType` (partition key) + `FilterExpression` on `blogID` (which read every post of that type before filtering) to a direct `Query` against the `blogID-index` GSI — a real efficiency win, same category as `getCardSetByID`'s conversion. `blogType` is no longer sent by the frontend or required by the Lambda at all, since the lookup only ever needed `blogID`. See `DATA_MODEL.md`'s `Blogs` table. |
| `Lambdas/createBlogPost/` | Create blog post | Generates `blogID` via `crypto.randomUUID()`; `time` = `new Date().toISOString()` (the actual sort key). |
| `Lambdas/updateBlogPost/` | Update blog post | Plain `UpdateCommand` keyed on `blogType`+`time`. |
| `Lambdas/listBlogsForUpdate/` | Get all live blogs (for the edit picker) | **Note**: despite the doc's previous description, this does a full unfiltered `Scan` (`published = :p` where `:p = true`) with no `ProjectionExpression` — the response is full blog records under `{items: [...]}`, not just `{title, blogID, blogType}`. `API_ENDPOINTS.md` corrected 2026-08-15. |
| `Lambdas/getStagedBlogsForUpdate/` | Get all staged (draft) blogs | Same correction as above, mirrored: full `Scan` on `published = false`, full records returned, not a narrow projection. |
| `Lambdas/createCardPost/` | Create card set | Despite the AWS function name, this is the "create card set" Lambda (its header comment called itself `createCardSet Lambda Function` until 2026-11-21, when it was corrected to its real name). Generates `setID` via `Math.random().toString(36)` (not a UUID). Hardcodes the S3 image URL prefix (`headerImg`/`footerImg`) server-side — see the CloudFront-migration discussion this repo's git history has around 2026-08-15 for why that matters if image hosting ever moves off direct S3 URLs. Stores the optional `printRun`, `keyRookies`, `retailPrice`, `waxPack` and `waxPack2` only when non-blank, so sets without them get no empty attribute; a `waxPack`/`waxPack2` that isn't a year, a hyphen and a `packKey` slug (`WAX_PACK_PATTERN`) is a 400. Since 2026-10-30 it rejects (400) a missing or malformed `seoURLSlug` and, for `blogStatus` "OK", a slug another live set already uses (a `blogStatus-year-index` query via `liveSetUsingSlug()`; a failing check returns 500), so its role needs an inline `dynamodb:Query` policy on that GSI like `updateCardSet`'s. A live create also starts a site build through the `Cards` stream. Since 2026-11-18 it trims `setName` (a trailing space broke the exact match with the set's checklist), as `createCardSet()` does in the browser. |
| `Lambdas/getCardSets/` | Get all live card sets (for the edit picker) | Queries the `blogStatus-year-index` GSI, `blogStatus = "OK"`. File has old commented-out `ProjectionExpression` variants left in as history of the 2026-08-14 `getStagedCardSets` projection bug fix (see below) — this one already returns full items. |
| `Lambdas/getStagedCardSets/` | Get all staged (draft) card sets | Same GSI, `blogStatus = "staged"`. This is the Lambda whose `ProjectionExpression` bug (only requesting `setName, setID`, silently dropping `blogCat`/`year`) was found and fixed on 2026-08-14 — see `API_ENDPOINTS.md` for the full story. The fixed projection requests `setName, setID, blogCat, year`; `year` is aliased in the expression (e.g. `#y`) since it's a DynamoDB reserved word. It also projects `hasChecklist` (added 2026-09-30) so `cms/uploadChecklist.html`'s Set Name type-ahead can offer only staged sets that have a checklist; `getCardSets` needed no change since it returns full items. It also projects `now` (aliased `#now`) and `updatedAt` so the CMS Dashboard's Recently edited list can show drafts. |
| `Lambdas/getCardSetByID/` | Get a single card set by ID | Converted from PartiQL (`SELECT * FROM Cards WHERE setID=?`, which forced a full-table Scan since `setID` isn't the table's key) to a `QueryCommand` against the `setID-index` GSI on 2026-09-04 — a genuine performance win, not just a style change; see `DATA_MODEL.md`'s `Cards` GSI table. |
| `Lambdas/getCardSetsByYear/` | Get card sets by year | Queries the `blogCat-year-index` GSI. Returns `Cache-Control: public, max-age=1800`; its own comment says "CloudFront cache" but no CloudFront actually sits in front of it (see `API_ENDPOINTS.md`'s caching note) — today this header is browser-only. |
| `Lambdas/cmsImageUploader/` | Get S3 upload URL (presigned PUT) | `getSignedUrl()` for a `PutObjectCommand`, 300s expiry, sets `CacheControl: public, max-age=31536000, immutable` on the eventual S3 object. |
| `Lambdas/cmsImagePicker/` | List images in the bucket | `ListObjectsV2Command` on the whole bucket, following `NextContinuationToken` so it isn't capped at 1,000 keys; no prefix filter server-side (filtering happens client-side in `cmsImageBrowser.js`). |
