# Data Model (DynamoDB)

None of this was read directly from the DynamoDB console — it's
reverse-engineered from the fields the frontend sends/reads and from
the query/scan code in `Lambdas/`. Field types are best
guesses. Verify against the actual table definitions when you get
console access back.

## `Blogs` table

Holds every blog post across all blog "types" (tech, Mach-E, Raspberry
Pi, SYNC updates, hockey cards, and the homepage intro/tagline
entries). One flat table for all blog content, distinguished by
`blogType`.

**Key schema (confirmed against the DynamoDB console, 2026-08-14)**:
partition key `blogType` (Number), sort key `time` (String). `blogID`
is a regular (non-key) attribute on the base table — but it's not a
full-table Scan to look one up: a `blogID-index` GSI (partition key
`blogID` (String), no sort key) exists specifically for that, and
`getBlogByID` was converted to `Query` it directly on 2026-09-04
(previously it queried `blogType` and filtered the results down to the
matching `blogID`, reading every post of that type first). The update
and delete calls (`submitBlog()`, `deleteBlog()`) still operate on `blogType`+`time` under the
hood, though, which is why every blog-editing call in the CMS still
carries `time` around alongside `blogID`, even though it's just
displayed read-only in a disabled form field.

**Global secondary indexes**: just the one, `blogID-index` (partition
key `blogID`, no sort key) — see above.

| Field | Type | Notes |
|---|---|---|
| `blogID` | String | The item's human-facing identifier — used as the lookup key by `getBlogByID`, which queries the `blogID-index` GSI directly (see `API_ENDPOINTS.md`), but is *not* the DynamoDB table's own primary key (see above). Early sample data (`Documentation/BlogArchive.txt`) used a millisecond timestamp string as `id`, e.g. `"1640119360299"` — `blogID` is likely the same idea, possibly renamed. |
| `blogType` | Number | Partition key. `1`=Tech, `2`=Hockey Cards (per the `createBlogPost.html` dropdown, though card content actually goes to the `Cards` table, not `Blogs`), `3`=Mach-E, `4`=SYNC Updates, `5`=Raspberry Pi, `98`=About (exactly one post, shown by `about.html`), `99`=Home Page (no longer read — `index.html` is static HTML now, so this post is inert and the CMS no longer offers the type for new posts). See `BLOG_TYPE_LABELS` in `scripts/cmsBlog.js`. |
| `title` | String | Post title. |
| `author` | String | Free text; CMS forms currently only offer "Christian Couillard". |
| `postBody` | String | HTML content, authored via TinyMCE. |
| `img` | String | Full image URL (or `"none"`, the sentinel `displayBlog()` in `blogs.js` checks for to skip rendering an `<img>` tag at all) — field is called `imgName` in the CMS form/create payload but stored/read back as `img` (see `submitBlog()` / `populateBlogForm()` in `scripts/cmsBlog.js` — this rename is a real inconsistency worth knowing about, not a mistake in this doc). `createBlogPost.html`'s image field defaults to `"none"`; some older posts instead have a bare S3 folder prefix with no filename (`.../img/blog/`) from before that default was fixed — `blogs.js` still tries to render those (so a network request briefly fails, silently caught by an `onerror` handler), functionally the same "no image" outcome, just not as clean. See CMS_GUIDE.md's "Image picker / uploader" section. |
| `imgCap` | String | Image caption, rendered under the image. |
| `time` | String (ISO 8601) | Sort key. Creation timestamp, used for sort order (`getSortOrder()` in `scripts/helper.js`) and displayed via `fixDate()`. |
| `published` | Boolean | `true` = live, `false` = staged/draft. Drives the "live blogs" vs "staged blogs" split in `cms/pickBlog.html`. |

## `Cards` table

Holds every hockey card set review.

**Confirmed key schema** (per the site owner, resolving the "confirm which
GSI pattern is live" question this doc used to raise): partition key
`setName` (String), sort key `year` (Number). `setID` below is a separate,
non-key attribute used only by the `setID-index` GSI lookup path.

**Global secondary indexes** (three, all queried by live Lambdas):

| Index | Partition key | Sort key | Used by |
|---|---|---|---|
| `blogCat-year-index` | `blogCat` (String) | `year` (Number) | `Lambdas/getCardSetsByYear/` |
| `blogStatus-year-index` | `blogStatus` (String) | `year` (Number) | `Lambdas/getCardSets/`, `Lambdas/getStagedCardSets/`, `Lambdas/getPublicCardSets/`, plus `Lambdas/createCardPost/` and `Lambdas/updateCardSet/` (the duplicate-slug check) |
| `setID-index` | `setID` (String) | *(none)* | `Lambdas/getCardSetByID/` — converted from a PartiQL scan to a direct `Query` against this index on 2026-09-04, see `LAMBDA_FUNCTIONS.md` |

**Billing mode**: On-Demand, with a maximum-throughput cap set — see
`ARCHITECTURE.md`'s billing-mode note for why (both this table and
`Checklists` moved off Provisioned after real throttling incidents).

| Field | Type | Notes |
|---|---|---|
| `setID` | String | Randomly generated (`Math.random().toString(36)`) in `Lambdas/createCardPost/`; used as the lookup key by `getCardSetByID`, which queries the `setID-index` GSI directly (see the GSI table above). It is also the public identifier in review URLs (`waxReviews.html?...&setID=`): `getCardSetsByYear` already returns it, and `getPublicCardSets` and `searchPlayerName` project it so Browse By Set and the search's player card list can link to one exact set. |
| `upvotes` / `downvotes` | Number | Added for the thumbs up/down voting feature (`Lambdas/castVoteHandler/`). Not present on older items until the first vote is cast — DynamoDB creates the attribute on first `ADD`, no migration needed. |
| `setName` | String | e.g. `"1991-92 Upper Deck Hockey"`. |
| `year` | Number | Release year, e.g. `1991`. Drives the year-picker on `waxReviews.html` (`renderSetPicker()` in `scripts/helper.js`). |
| `mfg` | String | Manufacturer — one of O-Pee-Chee, Topps, Upper Deck, Score, Pro Set, Fleer, Leaf, Pinnacle, Pacific (per the `createCardSet.html` dropdown). Since 2026-12-11 it isn't shown as a set-details row (Retail Pack Price, `retailPrice`, took its place), but it is still required in the CMS and still used, out of sight: the header and footer image alt text, the `brand` in the review's `Product` JSON-LD, the Claude SEO description, the automatic SEO keywords, and the default alt text for images in the review body. |
| `size` | String/Number | Set size, e.g. "660 cards". |
| `subsets` | String | Free-text description of inserts/subsets. |
| `stars` | Number (1-5) | The "Rating" shown on the review page (labelled "Hella Rating" until 2026-10-29, and briefly "Collectability" on 2026-11-23) — rendered as star emoji, sortable via `getSortOrder()` (`scripts/helper.js`; consolidated from the formerly-separate `cardSetSorter()` on 2026-08-12). The CMS forms label the same field **Collectability** (since 2026-11-23). |
| `formats` | String | e.g. "Wax, Rack, Cello". |
| `blogCat` | String | `"reg"` (regular O-Pee-Chee/junk-wax sets), `"tims"` (Tim Hortons), `"mcd"` (McDonald's). Drives which nav/year-picker range applies (`renderSetPicker()`, `categoryRanges` in `scripts/helper.js`). |
| `blogStatus` | String | `"OK"` = live, `"staged"` = draft. Every live Lambda reads and writes it as `blogStatus` (`createCardPost`, `updateCardSet`, and the three that query the `blogStatus-year-index` GSI). The name `status` belonged to a prototype Lambda that has since been deleted. |
| `postBody` | String | HTML review content, authored via TinyMCE. |
| `headerImg` / `headerImgName` | String | Header image. `createCardPost` writes the fixed bucket *prefix* (`.../img/cards/`) into `headerImg`/`footerImg` server-side, and the filename the CMS form collects goes into `headerImgName`/`footerImgName`; the frontend concatenates prefix + filename at render time (`displayCardSet()` in `scripts/wax.js`). |
| `footerImg` / `footerImgName` | String | Footer/"winners" image, same pattern as above. |
| `author` | String | |
| `seoPageTitle`, `seoMetaDesc`, `seoTags` | String | SEO fields (see `CMS_GUIDE.md`). `seoPageTitle` is always `""`: the forms have no field for it and every save sends it blank (all were cleared on 2026-11-19), so the page gets the automatic title the build makes from the set's checklist (`reviewPageTitle()`, `helper.js`); the build would still honour a non-blank value as an override. `seoMetaDesc` and `seoTags`, filled by hand or with the form's **Generate** buttons, become the meta description, social descriptions and keywords tag; an empty value falls back to a description built in code (`FRONTEND.md`, "SEO and social tags"). |
| `seoURLSlug` | String | The review's **address**, `/reviews/<slug>/` (since 2026-10-30; before that it was stored but read by nothing). **Required** on the create and edit forms (the Generate button writes a slug of the set name) and enforced by `createCardPost` and `updateCardSet`: lowercase letters, numbers and single hyphens, and unique among live (`blogStatus` OK) sets. The page generator that every Amplify build runs (`tools/generateReviewPages`) writes one page per live set at this slug and refuses to run if any live set has none, an invalid one or a duplicate; the nav, year picker, search and Browse By Set links, the canonical and the sitemap all use it. Changing it after publishing moves the set to a new address with no redirect from the old one. See `REVIEW_PAGES.md`. |
| `now` / `date` | String | Passed through as `item.now` in `wax.js`'s `renderCardSetPage()` and used as the review's displayed date. It is the **publish** date (ISO timestamp, written once at create time) and is never changed by an edit. |
| `updatedAt` | String | ISO timestamp, written by `updateCardSet` on every CMS save; absent on a set not saved since it was introduced (2026-10-29). The sitemap generator publishes it as the review's `<lastmod>`, falling back to `now` when absent. Returned, with `now`, by `getPublicCardSets` (see `API_ENDPOINTS.md`). Because it moves on every save, it is also one of the fields whose change makes `cardsRebuildTrigger` start a site build (see below). |
| `hasChecklist` | Boolean | Set by `saveChecklist` (see the `Checklists` table below) the first time a checklist is successfully uploaded for this set's exact `setName` — not present at all until then. Drives the "Checklist" link on `waxReviews.html` (`displayCardSet()` in `scripts/wax.js`), which opens a modal fetching and displaying the full checklist, and whether the build writes the set's `/reviews/<slug>/checklist/` page — see `FRONTEND.md`. Not written by any CMS create/update form directly. |
| `checklistUpdatedAt` | String (ISO timestamp) | Added 2026-11-19. Written by `saveChecklist` together with `hasChecklist` on every checklist save or delete, so the `Cards` stream starts a build that rewrites the set's checklist page; also that page's sitemap `<lastmod>` (with the set's own date). Absent until a checklist is saved after that date. Returned by `getPublicCardSets`. |
| `printRun` | String | Optional free text, e.g. "13.4 million packs" — only some sets have one (the Tim Hortons sets). Set from the Print Run field on `cms/createCardSet.html`/`cms/setEdit.html`: `createCardPost` stores it only when non-blank, and `updateCardSet` removes it when the field is cleared. When present, `buildCardSetMarkup()` (`scripts/helper.js`) adds a "Print Run" row under Set Size on `waxReviews.html`; missing or blank means no row at all. |
| `keyRookies` | String | Added 2026-12-09. Optional free text naming the set's key rookie cards, e.g. "Eric Lindros, Jaromir Jagr". The set details show surnames only ("Lindros, Jagr": each name loses its first word, so "Mark Van Vliet" shows as "Van Vliet"), to keep a long list short; the JSON-LD keeps the full names. Set from the Key Rookies field on `cms/createCardSet.html`/`cms/setEdit.html` and stored like `printRun` (`createCardPost` only when non-blank; `updateCardSet` sets, removes on blank, or leaves alone when the key is missing). When present, `buildCardSetMarkup()` adds a "Key Rookies" row after Set Size (and Print Run), and `cardSetJsonLd()` adds it to the set's `Product` JSON-LD as an `additionalProperty` `PropertyValue` named "Key Rookies" — names in the pre-rendered HTML and structured data, for rookie-card searches. |
| `retailPrice` | String | Added 2026-12-11. Optional free text: what a pack cost at retail when the set came out, written "35¢" under a dollar and "$1.99" from a dollar up. Set from the Retail Pack Price field on `cms/createCardSet.html`/`cms/setEdit.html` and stored like `printRun` (`createCardPost` only when non-blank; `updateCardSet` sets, removes on blank, or leaves alone when the key is missing). When present, `buildCardSetMarkup()` adds a "Retail Pack Price" row between Inserts and Formats, where Manufacturer used to be. It is not in the JSON-LD: schema.org's `offers`/`price` means "on sale now at this price", which a 1987 pack price isn't. It is the authority for a pack's price: a linked `WaxPacks` item's `price` should match it. |
| `waxPack` / `waxPack2` | String | Added 2026-11-21 (`waxPack2` 2026-11-23). Optional links to the set's packs in The Wax Museum (the second is for a set with two packs, such as Series 1 and 2 or low and high series), each `"<year>-<packKey>"`, the `WaxPacks` item's two keys joined by a hyphen (for example `1990-o-pee-chee`). Set from the CMS's Wax Pack and Second Wax Pack type-aheads (see `CMS_GUIDE.md`, "Wax pack links"). `createCardPost` stores each only when non-blank and `updateCardSet` treats them like `printRun` (a value sets it, a blank removes it, a body without the key leaves it alone); both return 400 for a value that isn't a 4-digit year, a hyphen and a slug. Not a foreign key: a deleted or re-keyed pack leaves the link pointing at nothing, and the review's modal then says the pack couldn't be found. When either is set, `buildCardSetMarkup()` adds a "Wax Pack" (or "Wax Packs") link under the Checklist link, which opens the packs in a modal (`FRONTEND.md`, "Wax Pack modal"). |

**The `Cards` stream (2026-10-30).** `Cards` has a DynamoDB Stream (new and old images) whose only consumer is the `cardsRebuildTrigger` Lambda, which starts an Amplify build when a live item changes in a way that reaches the generated pages or sitemap: `blogStatus`, `setName`, `year`, `blogCat`, `setID`, `stars`, `seoURLSlug`, `seoPageTitle`, `seoMetaDesc`, `seoTags`, `headerImg`, `headerImgName`, `now` or `updatedAt`, and since 2026-11-19 (when the build began pre-rendering the review and each checklist page) `postBody`, `size`, `subsets`, `formats`, `mfg`, `author`, `footerImg`, `footerImgName`, `printRun`, `hasChecklist` or `checklistUpdatedAt`, and since 2026-12-09 `keyRookies`, `waxPack` or `waxPack2` (the wax pack links were left off before, relying on the `updatedAt` every CMS save also moves), and since 2026-12-11 `retailPrice`. Only `upvotes`/`downvotes` writes are ignored. `stars` is also what decides a year's default set (the one a year link opens): highest first, ties by `setName`. See `REVIEW_PAGES.md`.

### `cmsContent/` directory (removed)

This directory no longer exists in the repo. It formerly held
`cmsContent/*.html` files (e.g. `93_94_Proset.html`) — a static,
file-based archive of card set review bodies, likely a backup/seed of
what's now stored as `postBody` in DynamoDB — and
`cmsContent/cardSetChecklist/*.json` (e.g. `1990-91_OPC_Prem.json`), a
different, more granular format holding full card-by-card checklists
(`set` + repeated `card` objects with `number`, `playerName`, `team`,
`isRookie`, `isShortPrint`, `subset`). Neither was ever read by any
live page or script; the groundwork they represented for a "full
checklist per set" feature was since built independently and
differently (PDF upload rather than this JSON format), as the live
`Checklists` table below.

## `Checklists` table

Full card-by-card checklists per set — one item per card, not one item
per set. Populated via `cms/uploadChecklist.html`, which parses an
uploaded checklist PDF and lets the result be reviewed/corrected before
anything is written (see `CMS_GUIDE.md` and `LAMBDA_FUNCTIONS.md`).

Partition key `setName` (String — always the *base* set name, e.g.
`"1986-87 O-Pee-Chee"`, whether the item is a main-set card or belongs
to one of that set's insert sets; a checklist source's title commonly
adds the sport name on the end (e.g. "...O-Pee-Chee Hockey"), which
`parseChecklistPdf` strips so this matches the `Cards` table's
`setName` exactly — see `LAMBDA_FUNCTIONS.md`), sort key `cardNumber`
(String).

| Field | Type | Notes |
|---|---|---|
| `setName` | String | Partition key. Matches the `Cards` table's `setName` exactly — not an enforced foreign key, just a matching string convention that `saveChecklist`'s `hasChecklist` linkage (see `Cards` above) depends on. |
| `cardNumber` | String | Sort key. **Not the human-readable card number** — see `cardNumberDisplay` below. Prefixed by group for uniqueness/safe scoped-replace: `MAIN#<cardNumber>` for a main-set card, `INSERT#<insertSetName>#<cardNumber>` for an insert-set card (main and insert cards can otherwise collide, e.g. both numbered starting at "1"/"R1"). Never shown to a user. |
| `cardNumberDisplay` | String | The actual printed card number/designation, e.g. `"76"`, `"R1"`/`"PR-1"` (insert sets are commonly numbered with a letter prefix, sometimes hyphenated), `"165a"`, or `"NNO"` ("No Number" — a standard checklist designation for unnumbered cards; a set can have several distinct `NNO` cards, so this value alone is never treated as unique — see `saveChecklist` below). String rather than Number since these are often alphanumeric. **Not guaranteed unique within a group on its own** — see the sort-key collision note below. |
| `playerName` | String | Searchable by name across every set through the site's search (`siteSearch.js`, from the build's `reviews/player-names.json`/`player-cards.json`) — see `FRONTEND.md`'s "Search" and `LAMBDA_FUNCTIONS.md`'s `searchPlayerName` entry. A combo card's name ("A / B") counts toward each player on it. |
| `notes` | String | Trailing markers from the source checklist (e.g. `"RC"`, `"UER"`, `"RC, UER"`, alphanumeric parallels like `"1000 PC"`/`"SN 250"` — `parseChecklistPdf` inserts a space at the digit/letter boundary of these even when the source has none), plus anything from a note that wrapped onto its own line in the source PDF instead of staying on the card's line (e.g. `"RDM"`, `"Long Shot RDM"`, or a checklist card's own range reference like `"PR-1 - PR-8 CL"` — `parseChecklistPdf` reattaches a non-matching line to the card immediately before it; see `LAMBDA_FUNCTIONS.md` for the full parsing-logic history). Empty string, not omitted, when there are none. |
| `type` | String | `"main"`, `"insertSet"` or `"extendedSet"`. `"main"` when the upload had no name (see `insertSetName` below); otherwise `"insertSet"`, or `"extendedSet"` when the CMS's "Extended Set" box was ticked (a mail-away or box set that belongs with the main set, not an insert). An item with no `extendedSet` type behaves as before, so existing checklists needed no migration. What the checklist-display feature (`waxReviews.html`, see `FRONTEND.md`) groups by. |
| `insertSetName` | String | The insert set's name (e.g. `"Predictors (Retail)"`), derived from the checklist PDF's filename — a comma splits it into base set name + insert set name (e.g. `"1994-95 Upper Deck,Predictors (Retail).pdf"`). Also holds an Extended Set's name (e.g. `"Rookie and Traded"`), and shares the `INSERT#<name>#` sort-key prefix with insert sets, so a group is identified by its name alone and re-saving an insert group as extended replaces its rows in place. Empty string for main-set cards. |
| `sortIndex` | Number | This card's position (0-based) in the reviewed table at save time, within its own group (main, or this one insert set) — the review table preserves the PDF's printed order, and rows can be freely reordered/added/deleted there before saving. Deliberately separate from the `cardNumber` sort key above, which doesn't sort numerically or group main-before-insert on its own (plain string comparison — `"INSERT#"` sorts before `"MAIN#"`, and `"10"` sorts before `"2"`). The checklist-display feature (`waxReviews.html`, see `FRONTEND.md`) groups by `type`/`insertSetName` then orders by this. |

**Full-replace on every save, scoped to the group**: `saveChecklist`
queries and deletes every existing item matching that exact `setName` +
group (main, or this one insert set — via a `begins_with` condition on
the prefixed sort key) before writing the new set, rather than merging.
This is scoped deliberately to just that group, not the whole `setName`
partition — uploading/replacing one insert set never touches the main
set's rows, or a different insert set's rows, even though they all
share the same `setName`.

**Billing mode**: On-Demand, with a maximum-throughput cap set — see
`ARCHITECTURE.md`'s billing-mode note (a full-table `Scan`-per-search
design in `searchPlayerName` — see `LAMBDA_FUNCTIONS.md` — exhausted a
provisioned RCU ceiling almost immediately under light testing; `Cards`
moved off Provisioned for the same underlying reason).

**The `setName` ↔ `Cards.setName` 1:1 assumption, and how to verify
it**: every `Checklists` item's `setName` is expected to match exactly
one `Cards` item's `setName` (see `saveChecklist`'s `hasChecklist`
linking above, and `searchPlayerName`'s per-set `Cards` lookup - see
`LAMBDA_FUNCTIONS.md`) - but nothing *enforces* this; it's a
string-matching convention, and a typo'd or pre-fix (missing the
trailing-"Hockey" strip) filename at upload time can silently produce a
`Checklists` partition with no matching `Cards` item. `searchPlayerName`'s
`?audit=1` mode is the tool for checking this across every uploaded
checklist at once - it enumerates every `setName` in `Checklists` and
reports any with zero matching `Cards` items (staged reviews live in
the same `Cards` table, so a staged review counts as a match). Put
another way, `setName` is the foreign key from `Checklists` to `Cards`
without any enforcement: DynamoDB has no constraint, so a checklist can
point at nothing. The audit's `orphans` list names each such checklist
individually (set, group, type, card count) and is what the Dashboard's
Checklist Integrity Check builds its delete list from. Two such
mismatches were found and fixed this way on 2026-08-24 (a hyphenation
difference and a double-space filename typo, both requiring every item
under that stale `setName` partition to be deleted, not just one row -
`Checklists` is one item *per card*, not one item per set, so a
"delete the bad set" cleanup means deleting every card row sharing that
`setName`). The Checklist Integrity Check on the CMS Dashboard is a
second entry point into this same `?audit=1` mode - see `CMS_GUIDE.md`.

**Sort-key collision guard**: `parseChecklistPdf` intentionally keeps
two entries with the same printed card number as separate cards when
their `notes` differ — real checklists sometimes reuse a card number
across distinct parallels/variants sharing the same base slot (e.g. two
different serial-numbered autograph runs, or an error/corrected pair —
see `LAMBDA_FUNCTIONS.md`). But the DynamoDB sort key here is
`prefix + cardNumberDisplay` alone, with no room for that distinction —
so two cards sharing a `cardNumberDisplay` within the same group would
otherwise collide, and `BatchWriteItem` rejects duplicate keys within
one request outright. `saveChecklist` checks for this before writing
and returns a `400` naming the conflicting card number(s) if found —
the fix is editing the Card # field for one of the conflicting rows in
the CMS review table (e.g. `"125"` → `"125 SN250"`) before saving.

## `Subscribers` / `SubscribersTest` tables

Back the Autobus SMS Messaging Platform (`cms/smsAdmin.html`).

| Field | Type | Notes |
|---|---|---|
| `phoneNumber` | String | Partition key (per `cms/smsAdmin.html`'s bulk-import instructions: "each record must already be in DynamoDB typed JSON format with `phoneNumber` as the partition key"). E.164 format. |
| `firstName` | String | |
| `status` | String | `sendAlertHandler`'s broadcast Lambda filters on `status = "subscribed"`. **Confirmed 2026-08-15** (via `Lambdas/inboundSMSHandler/`, the Twilio inbound-reply webhook — see `LAMBDA_FUNCTIONS.md`): the other value is `"unsubscribed"`, set when a subscriber texts STOP (also stamps `unsubTimestamp`); resubscribing via START sets it back to `"subscribed"` and stamps `optInTimestamp`. Both keyword-triggered writes set `source: "mobile"`; `Lambdas/subscribeHandler/`'s single-add endpoint instead sets `source: "web"` when a subscriber signs up through the site, and so does the bulk import (every imported row is `subscribed`). A third writer, added 2026-10-27, is `sendAlertHandler`: when Twilio refuses a number with error 21610 (the recipient opted out with Twilio), it sets `status = "unsubscribed"`, stamps `unsubTimestamp` and sets `source: "twilio"`. |

`status` is **our own record of who we ask Twilio to text**, not the
source of truth on consent. Twilio keeps its own opt-out list per sending
number and checks it at send time; it never learns about these tables.
Twilio's list wins: a number can be `subscribed` here and still be
refused. `AMP_SMS_PLATFORM.md`'s "Subscriber lifecycle" walks through the
whole cycle.

`Subscribers` is the live/production list; `SubscribersTest` is a
parallel table used when "Test Mode" is checked in the SMS admin tool,
so test broadcasts never reach real members. **Opting out only affects
`Subscribers`, never `SubscribersTest`:** the inbound-text Lambda
(`inboundSMSHandler`) has the table name `Subscribers` hardcoded, so a
STOP or START text changes only the live list. A test recipient who
texts STOP stays `subscribed` in `SubscribersTest` until the next Test
Mode broadcast, where Twilio refuses the number and `sendAlertHandler`
marks that test record `unsubscribed`; texting START afterwards doesn't
flip a test record back, so set it to `subscribed` by hand in the
DynamoDB console.

A record that is **deleted** (rather than marked `unsubscribed`) can't be
brought back by texting START: the START handler only updates a number
that already has a record, and replies "private communication channel"
to strangers. A deleted subscriber has to be re-added with the SMS
admin's "add subscriber" (or a new bulk import). To take someone off the
list, set `status` to `unsubscribed` instead of deleting the item.

## `WaxPacks` table

Backs The Wax Museum (`waxMuseum.html`), added 2026-11-01 to 11-03; one
item per wax pack, written from the CMS wax pack pages. Its DynamoDB
Stream (new and old images, since 2026-12-19) feeds `cardsRebuildTrigger`,
so any change but a bare `updatedAt` starts a site build, which writes
the list to `reviews/wax-packs.json` for the public pages (see
`LAMBDA_FUNCTIONS.md`).

**Keys** (as the Lambdas use them, not checked in the console):
partition key `year` (Number, the season's first year), sort key
`packKey` (String). `packKey` is a slug made once from the pack name at
creation (`saveWaxPack`) and kept when the name is edited later, so a
rename doesn't orphan the item.

| Field | Type | Notes |
|---|---|---|
| `year` | Number | Partition key. 1900 to 2100. |
| `packKey` | String | Sort key; lowercase letters, numbers and single hyphens. |
| `name` | String | Required, up to 100 characters (for example "1992-93 Parkhurst Series 2 Jumbo"). The museum's sort reads the set, "Series N" and "Low"/"High" out of it. |
| `manufacturer` | String | Required, up to 60. The CMS offers a fixed list (O-Pee-Chee, Topps, Upper Deck, Pinnacle, Score, Pro Set, Fleer, Leaf, Pacific). |
| `packaging` | String | Required, up to 40. Fixed list: Wax Pack, Flow Pack, Jumbo Flow Pack, Foil Pack, Cello Pack, Blister Pack. |
| `type` | String | Required: `main` or `fast food`. |
| `numCards` | Number | Required, cards per pack, 1 to 200. |
| `price` | String | Optional, up to 20 (as printed, for example "50¢": "xx¢" under a dollar, "$1.99" from a dollar up). For a pack linked from a review (`Cards.waxPack`/`waxPack2`), the review's `retailPrice` is the authority, and this should match it. |
| `frontImg` / `backImg` | String | Optional file names under S3 `img/wax-packs/`. |
| `notesFront` / `notesBack` | String | Optional, up to 1000 each. An older single `notes` field is no longer written; the edit form loads it into `notesFront`, so a save carries it over. |
| `reviewSlug` | String | Optional: the `seoURLSlug` of the set's review, which the museum links to. |
| `updatedAt` | String | ISO timestamp of the last save. |

A "format" field existed briefly and was removed on 2026-11-03.
Optional fields are omitted rather than stored empty.

## `Sportspicks` table

Backs the McFarlane page (`mcfarlanesGarage.html`, McFarlane's Garage until 2027-01-01, public since
2026-11-14), added 2026-11-09; one item per McFarlane Sportspicks figure, written from
the CMS Sportspicks pages. Modelled on `WaxPacks`.

**Keys** (as the Lambdas use them, not checked in the console):
partition key `releaseYear` (Number), sort key `figureKey` (String).
`figureKey` is a slug made once at creation from series, player and
variant (`saveSportspick`) and kept when any of them is edited later, so
an edit doesn't orphan the item. The release year can't change after
creation: the edit form locks it, because it's the partition key. The
slug keeps only `a-z` and `0-9`, so an accented letter becomes a hyphen
("Giguère" gives `jean-sebastien-gigu-re`). That's harmless, since the
key is never shown, but don't expect to rebuild a key from a name.

| Field | Type | Notes |
|---|---|---|
| `releaseYear` | Number | Partition key; the year the figure came out. 1900 to 2100. |
| `figureKey` | String | Sort key; lowercase letters, numbers and single hyphens (for example `series-1-patrick-roy-nhlpa-repaint`). |
| `playerName` | String | Required, up to 100 characters. |
| `series` | String | Required, up to 100 (for example "Series 1"). The McFarlane page sorts it numeric-aware. |
| `variant` | String | Optional, up to 60. Any value gives the figure the "Chase!" sticker on the McFarlane page. |
| `image` | String | Optional file name under S3 `img/sportspicks/`. |
| `notes` | String | Optional, up to 1000. The McFarlane page's card fits two lines, about 110 characters, which the CMS counts as a soft limit. |
| `updatedAt` | String | ISO timestamp of the last save. |

Optional fields are omitted rather than stored empty. A create that
would reuse an existing year and key (same series, player and variant)
is refused with a 409.

## `MoneyWax` table

Backs What's It Worth? (`cms/whatsItWorth.html` and its season pages,
dark-deployed; see `FRONTEND.md`), added 2026-12-13: the junk-wax cards
and sets that still sell for real money, each with a price range. One
item per entry, written from the CMS Money Wax pages
(`saveMoneyWax`/`deleteMoneyWax`), read by `getMoneyWax`.

**Keys** (as the Lambdas use them, not checked in the console):
partition key `setID` (String, the `Cards.setID` of the set the entry
belongs to), sort key `itemKey` (String). `itemKey` is a slug of card
number and title, made once at creation and kept when either is edited,
so an edit doesn't orphan the item. The set can't change after creation
(the edit form locks it), because it's the partition key.

| Field | Type | Notes |
|---|---|---|
| `setID` | String | Partition key: lowercase letters and digits, up to 30. Links the entry to its review; an entry whose set has no live review page is left off the page (a build warning). |
| `itemKey` | String | Sort key; lowercase letters, numbers and single hyphens. `_set` is reserved for the set's intro (below). |
| `title` | String | Required, up to 100 (for example "Joe Nieuwendyk RC", or "Factory Set" for a whole set). |
| `cardNumber` | String | Optional, up to 20. Entries sort by it, numeric-aware ("2" before "10"), whole-set entries (no number) last. |
| `notes` | String | Optional, up to 200. |
| `image` | String | Optional file name under S3 `img/money-wax/` (a 900x1200 WebP, processed like a wax pack photo). |
| `ungradedLow` / `ungradedHigh` | Number | Optional price range in dollars, rounded to the cent, 0 to 1,000,000. Both ends or neither, low first. |
| `gradedLow` / `gradedHigh` | Number | Optional range for a PSA 9 or better copy, same rules. An entry needs at least one of the two ranges. |
| `updatedAt` | String | ISO timestamp of the last save; the page's "Updated On" date. |

**A set's intro** is its own item under the reserved key `itemKey:
"_set"`, with just an `intro` field (plain text, up to 2,000 characters,
paragraphs split by blank lines) and `updatedAt`. It's written from the
intro dialog on `pickMoneyWax.html`, through the same save and delete
Lambdas. `getMoneyWax` leaves intros out unless asked (`?intros=1`), so
only the site build and the CMS read them. An intro alone doesn't list a
set on the page: it needs at least one entry.

Optional fields are omitted rather than stored empty. A create that
would reuse an existing set and key (same card number and title) is
refused with a 409.

**Stream**: the table has a DynamoDB Stream (new and old images) whose
trigger is `cardsRebuildTrigger`, so any change starts a site build that
re-renders the What's It Worth? pages. See `LAMBDA_FUNCTIONS.md`.

## `CmsTodos` table

Backs the To Do list on the CMS Dashboard (`cms/wlcms.html`,
`scripts/cmsTodo.js`), added 2026-12-14. It holds **one item**: partition
key `listId` (String), always `"dashboard"`, with the whole list in it, so
the list is the same in every browser.

| Field | Type | Notes |
|---|---|---|
| `listId` | String | Partition key, `"dashboard"`. |
| `todos` | List | Up to 200 entries, in saved order: `{ id, text, done: false }` or `{ id, text, done: true, doneAt }`. `id` is lowercase letters, digits and hyphens (a `crypto.randomUUID()`), `text` 1 to 300 characters, `doneAt` an ISO timestamp. |
| `updatedAt` | String | ISO timestamp of the last save. Every save must send the `updatedAt` it loaded (`expectedUpdatedAt`), so a save from a stale copy is refused with a 409 instead of overwriting another window's changes. |

Read by `getCmsTodos`, written by `saveCmsTodos`; both are behind the
Cognito authorizer. See `LAMBDA_FUNCTIONS.md`.

## `BlogIntro` table — dead, backing an orphaned Lambda

Discovered 2026-08-15 while briefly pulling the full Lambda inventory
into the repo (see `LAMBDA_FUNCTIONS.md`). A simple lookup table
(`blogType` → `introText`) that predates the current approach of
hardcoding intro copy client-side in `renderBlogIntro()`
(`scripts/blogs.js`). Its backing Lambda, `getBlogIntro`, was
confirmed dead (nothing in this repo's frontend calls it) and removed
from the repo the same day, but both it and the table are still live
in AWS. Not otherwise documented here since nothing reads from it.

Its card equivalent, the `CardIntro` table (`pageName` → `introText`,
superseded by `cardIntroHtml()` in `scripts/wax.js`), was deleted from
AWS on 2026-12-03, together with its `getCardIntro` Lambda and API.

## S3 bucket: `mellowjohnny.cc.files`

Not a database, but worth documenting here since it's the other
persistent store the site depends on:

- `img/blog/` — blog post images.
- `img/cards/` — card set header/footer/middle images, keyed loosely by convention as `{year}_hero.webp`, `{setSlug}_Middle.webp`, etc.
- `img/cards/v2/` — card set images processed in the CMS since 2026-11-18, named `<Set_Name>_<slot>_<code>.webp` (for example `1990-91_Pro_Set_header_edf20e.webp`), each header, middle and footer image with a 750px phone copy beside it (`<name>-sm.webp`). The older `img/cards/` files are being replaced set by set and then deleted. A `Cards` item's `headerImgName`/`footerImgName` holds `v2/<name>` for these. See `CMS_GUIDE.md`'s "Image picker / uploader".
- `img/wax-packs/` — Wax Museum pack images, front and back (`frontImg`/`backImg` in `WaxPacks`).
- `img/sportspicks/` — the McFarlane page's figure images (`image` in `Sportspicks`): 900x1200 WebPs with a transparent background.
- `img/money-wax/` — What's It Worth? entry images (`image` in `MoneyWax`): 900x1200 WebPs on white.
- `img/cms/` — CMS-only UI assets (e.g. the Autobus nameplate logo).
- `img/favicon2.ico` — the CMS's old favicon, no longer linked. The site's favicons, CMS included, are in the repo, not S3 (see `FRONTEND.md`'s "Favicons and home-screen icons").

Uploads happen via the browser doing a direct `PUT` to a presigned URL
obtained from a Lambda (see `API_ENDPOINTS.md` → "Get S3 upload URL").
Images are deleted from the CMS Images page through `deleteCmsImage`,
which only touches the five upload folders (`img/cards/`,
`img/wax-packs/`, `img/sportspicks/`, `img/money-wax/`, `img/blog/`)
and always removes a `.webp` together with its `-sm.webp` phone copy.
