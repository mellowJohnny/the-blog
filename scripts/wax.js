/** Global Pagination Variables */
let allCardSets = []; // Used in pagination - holds all the Card Sets so we can paginate through it
let currentPage = 1; // Which Card Set to start with
const pageSize = 1; // how many blogs to display at a time

// A generated /reviews/ page ships its review, title and tags already in the HTML (tools/generateReviewPages).
// Read once as the script runs (deferred, so the page is parsed), before anything redraws the review.
const REVIEW_PRERENDERED = Boolean(document.querySelector("#cardSetDiv .set-details-grid"));

/** **
 * Card Intro Text Render-O-Matic
 * Moved to a static design because it's fatser than calling an API for such a small piece on content which never changes...
 */

function renderCardIntro(pageName) {
  const introEl = document.getElementById("card-intro");
  // A generated /reviews/ page ships it pre-rendered; redrawing it would only repeat the same text.
  if (introEl && !introEl.firstElementChild) introEl.innerHTML = cardIntroHtml(pageName);
}

// DOM-free, so tools/generateReviewPages pre-renders the same intro into each review page.
function cardIntroHtml(pageName) {

  let introHTML = "";

  if (pageName === "classicWax") {
    introHTML = `
       <h2>Classic '80s Sets</h2>
      <p>The O-Pee-Chee sets from the early 1980s set right up to the Roy and Lemieux years defined a classic period of card collecting. The sets from the pre-boom era include not only Roy and Lemieux but also Messier, Bourque, Coffey, Kuri, Savard, Fuhr, Hawerchuck, Carbonneau, Yzerman, Gilmour, and MacInnis. Quite a Hall of Fame class.</p>
    `;
  } else if (pageName === "junkWax") {
    introHTML = `
      <h2>Junk Wax Sets</h2>
      <p>Reviews, checklists and wax packs for just about every Junk Wax era card set, from classic late '80s O-Pee-Chee and Topps to the early '90s newcomers like Pro Set, Score, Pinnacle, Parkhurst and Upper Deck.</p>
    `;
  } else if (pageName === "timmies") {
    introHTML = `
      <h2>Tim Hortons Upper Deck Hockey</h2>
      <p>McDonald's Canada dropped their association with the NHL in 2010, ending almost 20 years of fast food hockey card collecting. That all changed in 2015 when Tim Hortons, the bastion of blue-collar coffee shops, released their very first NHL Hockey set, complete with custom binder and plenty of chase cards.
      Normally released just after the season starts in October, it has become an annual tradition in Canada</p>
    `;
  } else if (pageName === "mcd") {
    introHTML = `
      <h2>McDonald's Canada Hockey</h2>
      <p>McDonald's Canada launched the very first "All Star" set for the 1991-92 NHL season, and continued the tradition (minus the '04-'05 lockout) until the last Upper Deck set was produced for the 2009-10 season.
      Early sets were small All-Star game retrospectives, but slowly grew in size and dropped the All-Star focus, eventually becoming "regular" hockey sets, pushing over 100 cards. A sign of things to come for the Tim Hortons sets which ultimately replaced them. </p>
    `;
  }
  return introHTML;
}

 // One retry after a pause: a single dropped or throttled request (a non-OK
 // reply counts) shouldn't leave a visitor or a crawler with an error page.
 function fetchJsonWithRetry(url) {
    const attempt = () => fetch(url).then(response => {
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        return response.json();
    });
    return attempt().catch(() => new Promise(resolve => setTimeout(resolve, 1500)).then(attempt));
 }

 function fetchCardSetsByYear(year, sortOrder, blogCat, setID) {

    const urlToFetch = `https://a92dwyl3ic.execute-api.us-east-2.amazonaws.com/dev?year=${year}&blogCat=${blogCat}`;
    initSetShelfEarly();
    if (REVIEW_PRERENDERED) applyVotedState();

    // On a generated page (REVIEW_PRERENDERED): no spinner over the review, and a failed or empty
    // reply leaves it showing. The redraw below is identical.
    const prerendered = REVIEW_PRERENDERED;
    const hideSpinner = prerendered ? () => {} : showSpinner(); // helper.js
    fetchJsonWithRetry(urlToFetch)
        .finally(hideSpinner)
        .then(data => {

            // Lambda returns an array, not { Items: [...] }
            if (!Array.isArray(data) || data.length === 0) {
                if (!prerendered) {
                    document.getElementById("cardSetDiv").innerHTML =
                        "...coming soon - this set is not in my collection yet";
                }
                return;
            }

            // Sorting
            if (sortOrder === "last") {
                data.sort(getSortOrder("stars", "last"));
            } else {
                data.sort(compareSetsForDefault); // helper.js - the same rule the year links use
            }

            // Store results for pagination
            allCardSets = data;
            // A setID in the URL opens on that set; unknown or missing, the first.
            const startIndex = setID ? allCardSets.findIndex(set => set.setID === setID) : -1;
            currentPage = startIndex >= 0 ? startIndex + 1 : 1;
            renderCardSetPage();
        })
        .catch(err => {
            if (!prerendered) {
                document.getElementById("cardSetDiv").innerHTML =
                    "...Ah, Houston, we've had a problem...";
            }
            console.log("Something went wrong:", err);
        });

        // Dynamically display the copyright year 
        fetchCopyrightYear();
}

// Puts the shown set's own address in the address bar (replaceState, so paging
// adds no history entries): its /reviews/<slug>/ page, else (no slug yet) its
// setID on multi-set years.
function syncSetIdInUrl(item) {
  if (item.seoURLSlug) {
    history.replaceState(null, "", reviewPath(item));
    return;
  }
  if (allCardSets.length < 2 || !item.setID) return;
  const url = new URL(window.location.href);
  url.searchParams.set("setID", item.setID);
  history.replaceState(null, "", url);
}

/**
 * Used by the pagination method - acts as a middleman to paginate, then for each set to be rendered on the page
 * it calls the original displayCardSet() function to render the set
 */

function renderCardSetPage() {
  const container = document.getElementById("cardSetDiv");
  container.innerHTML = "";

  const start = (currentPage - 1) * pageSize;
  const end = start + pageSize;

  const pageItems = allCardSets.slice(start, end);

  // Before fetchPageTitle() below, which reads the URL for its canonical.
  if (pageItems.length) syncSetIdInUrl(pageItems[0]);

  const shelf = document.getElementById("set-shelf");
  if (shelf && pageItems.length) {
    currentShelfSetID = pageItems[0].setID;
    const here = pageItems[0], decade = document.querySelector("#set-picker [data-decade][aria-current]");
    // A decade's shelf shows its seasons; a season's sets appear only on hover or tap (showSeasonSets()).
    if (decade) showCurrentDecade(decade);
    else shelf.innerHTML = setShelfHtml(allCardSets, currentShelfSetID, reviewHref);
    initSetShelf();
    positionSetShelf();
  }

  // Let's populate card set
  pageItems.forEach(item => {
    displayCardSet(
      item.postBody,
      item.year,
      item.mfg,
      item.size,
      item.subsets,
      item.stars,
      item.formats,
      item.headerImg,
      item.headerImgName,
      item.footerImg,
      item.footerImgName,
      item.setName,
      item.author,
      item.now,
      item.upvotes,
      item.downvotes,
      item.hasChecklist,
      item.printRun,
      item.keyRookies,
      item.retailPrice,
      item.seoURLSlug ? `${reviewPath(item)}checklist/` : "#",
      item.waxPack,
      item.waxPack2
    );
    // Populate the page title, meta tags, and structured data
    fetchPageTitle(item);

  });

  attachPhoneFallbacks(container); // helper.js: a missing phone copy falls back to the full image

  renderPaginationControls();
}

// The set shelf under the year picker: the year's sets, in page order, the current one as a pill. Under a
// decade's seasons, season (a year) tags the row so showSeasonSets() can find it. DOM-free:
// tools/generateReviewPages runs it too. Empty for a one-set year.
function setShelfHtml(sets, currentSetID, hrefFor, season) {
  if (!sets || sets.length < 2) return "";
  const cells = sets.map((set) => {
    const name = escapeHtml(stripYearFromSetName(set.setName));
    return set.setID === currentSetID
      ? `<span aria-current="page">${name}</span>`
      : `<a href="${hrefFor(set)}#year-picker">${name}</a>`;
  }).join("");
  return `<div class="set-shelf-list"${season ? ` data-season="${season}"` : ""}>${cells}</div>`;
}

let currentShelfSetID = null, setShelfReady = false, setShelfTimer = null;
// A picker cell: a year, or a decade on a decades range (McDonald's), whose shelf holds its seasons.
const SHELF_CELL = "[data-year], [data-decade]";

function shelfCellKey(cell) {
  return cell.dataset.year || cell.dataset.decade;
}

// The page's year and category: from its set once the data is back, else from the page's own params,
// so the shelf works before the set-data API replies (a Lambda cold start can take ~2s).
function shelfHere() {
  return allCardSets[0] || { year: Number(year), blogCat: resolveBlogCat(blogCat, pageName) };
}

// Wires the shelf as soon as the picker is drawn, from the page params and the review manifest; the set
// data redraws it (identically on a generated page) when it lands. Called by fetchCardSetsByYear().
function initSetShelfEarly() {
  const shelf = document.getElementById("set-shelf");
  if (!shelf || setShelfReady) return;
  const decade = document.querySelector("#set-picker [data-decade][aria-current]");
  currentShelfSetID = setID || null;
  shelfSetsForYear(shelfHere().year).then((sets) => {
    if (allCardSets.length) return; // the set data beat the manifest and drew the real shelf
    if (!currentShelfSetID && sets[0]) currentShelfSetID = sets[0].setID;
    if (!decade && !shelf.querySelector(".set-shelf-list")) {
      shelf.innerHTML = setShelfHtml(sets, currentShelfSetID, reviewHref);
      positionSetShelf();
    }
  });
  if (decade) showCurrentDecade(decade);
  initSetShelf();
  positionSetShelf();
}

// The shelf for a picker cell: a decade's seasons (links upgraded by applyReviewLinks()), or a year's sets.
async function shelfHtmlForCell(cell) {
  const here = shelfHere();
  if (!here.blogCat) return "";
  if (cell.dataset.decade) {
    return yearShelfHtml(Number(cell.dataset.decade), here.year, here.blogCat, getPageNameForYear(here.blogCat, here.year));
  }
  return setShelfHtml(await shelfSetsForYear(cell.dataset.year), currentShelfSetID, reviewHref);
}

// A year's sets for the shelf, in page order: this page's own list for its year, else the review manifest.
async function shelfSetsForYear(year) {
  const here = shelfHere();
  if (!here.blogCat) return [];
  if (allCardSets.length && String(here.year) === String(year)) return allCardSets;
  const sets = await loadReviewLinks(); // helper.js
  return sets.filter((s) => s.blogCat === here.blogCat && String(s.year) === String(year)).sort(compareSetsForDefault);
}

// Hangs the shelf just under the year row, centred on it: as wide as its sets need, but never wider
// than the review box below. On a touch screen it stays in the flow (it can't open on hover), so it's
// pulled up under the row with a negative margin instead.
function positionSetShelf() {
  const shelf = document.getElementById("set-shelf");
  const cells = [...document.querySelectorAll("#set-picker :is(" + SHELF_CELL + ")")].map((c) => c.getBoundingClientRect());
  if (!shelf || !cells.length) return;
  if (!shelf.querySelector(".set-shelf-list")) { shelf.removeAttribute("style"); return; }
  const box = shelf.parentElement.getBoundingClientRect();
  const review = (document.getElementById("cardSetDiv") || shelf.parentElement).getBoundingClientRect();
  const rowCentre = (Math.min(...cells.map((r) => r.left)) + Math.max(...cells.map((r) => r.right))) / 2;
  const bottom = Math.max(...cells.map((r) => r.bottom)) + 4;
  shelf.style.width = "fit-content";
  shelf.style.maxWidth = `${review.width}px`;
  const width = shelf.getBoundingClientRect().width;
  const left = Math.min(Math.max(rowCentre - width / 2, review.left), review.right - width) - box.left;
  // A decade's seasons shelf is pinned open in the page flow (styles.css), so it's placed like the touch one.
  if (matchMedia("(hover: hover)").matches && !shelf.querySelector(".set-shelf-list [data-year]")) {
    shelf.style.left = `${left}px`;
    shelf.style.top = `${bottom - box.top}px`;
    return;
  }
  shelf.style.marginLeft = `${left}px`;
  shelf.style.marginTop = "0px";
  shelf.style.marginTop = `${bottom - shelf.getBoundingClientRect().top}px`;
}

async function openSetShelf(cell) {
  clearTimeout(setShelfTimer);
  const shelf = document.getElementById("set-shelf"), key = shelfCellKey(cell);
  if (shelf.dataset.cell === key) return;
  shelf.dataset.cell = key;
  const html = await shelfHtmlForCell(cell);
  if (shelf.dataset.cell !== key) return; // the pointer moved on while the manifest loaded
  if (!html) { closeSetShelf(); return; }
  shelf.innerHTML = html;
  if (cell.dataset.decade) applyReviewLinks(); // helper.js
  positionSetShelf();
  shelf.classList.add("open");
}

// The page's own decade of seasons in the shelf, marked as its open cell so hovering that decade is a no-op.
function showCurrentDecade(decade) {
  const here = shelfHere(), shelf = document.getElementById("set-shelf");
  shelf.innerHTML = yearShelfHtml(Number(decade.dataset.decade), here.year, here.blogCat, getPageNameForYear(here.blogCat, here.year));
  shelf.dataset.cell = decade.dataset.decade;
  applyReviewLinks(); // helper.js
}

// A decades page never closes its pinned shelf: it drops a season's sets and goes back to its own decade.
function closeSetShelf() {
  clearTimeout(setShelfTimer);
  const shelf = document.getElementById("set-shelf");
  const decade = document.querySelector("#set-picker [data-decade][aria-current]");
  shelf.dataset.season = "";
  if (!decade) {
    shelf.classList.remove("open");
    shelf.dataset.cell = "";
    return;
  }
  if (shelf.dataset.cell !== decade.dataset.decade) showCurrentDecade(decade);
  else shelf.querySelectorAll(".set-shelf-list[data-season]").forEach((row) => row.remove());
  positionSetShelf();
}

// The short delay lets the pointer cross from a year down into the shelf without it closing.
function closeSetShelfSoon() {
  clearTimeout(setShelfTimer);
  setShelfTimer = setTimeout(closeSetShelf, 150);
}

// In a decade's shelf, swaps the second row for a season's sets. A one-set season changes nothing, so the
// pointer can cross one on its way down to the set links. Resolves true when the season's row is showing.
async function showSeasonSets(year) {
  const shelf = document.getElementById("set-shelf");
  const shown = () => shelf.querySelector(`.set-shelf-list[data-season="${year}"]`);
  if (shown()) return true;
  shelf.dataset.season = year;
  const html = setShelfHtml(await shelfSetsForYear(year), currentShelfSetID, reviewHref, year);
  if (!html || shelf.dataset.season !== String(year) || !shelf.querySelector(`[data-year="${year}"]`)) return false;
  const lists = shelf.querySelectorAll(".set-shelf-list");
  if (lists.length > 1) lists[1].remove();
  lists[0].insertAdjacentHTML("afterend", html);
  positionSetShelf();
  return true;
}

// Seasons of this page's category with 2+ sets, from the manifest, so a tap can decide at once.
let multiSetSeasons = new Set();

// Hover or keyboard focus on a year opens its shelf; leaving the row and the shelf, or Escape, closes it.
// In a decade's shelf, hover/focus on a season shows its sets; on touch a first tap does (static shelf).
function initSetShelf() {
  if (setShelfReady) return;
  setShelfReady = true;
  window.addEventListener("resize", positionSetShelf);
  if (document.fonts) document.fonts.ready.then(positionSetShelf);
  const picker = document.getElementById("set-picker"), shelf = document.getElementById("set-shelf");
  const seasonCell = (event) => event.target.closest && shelf.contains(event.target) && event.target.closest("[data-year]");
  if (!matchMedia("(hover: hover)").matches) {
    loadReviewLinks().then((sets) => { // helper.js
      const cat = shelfHere().blogCat, counts = {};
      sets.filter((s) => s.blogCat === cat).forEach((s) => { counts[s.year] = (counts[s.year] || 0) + 1; });
      multiSetSeasons = new Set(Object.keys(counts).filter((y) => counts[y] > 1).map(String));
    });
    shelf.addEventListener("click", (event) => {
      const cell = seasonCell(event), year = cell && cell.dataset.year;
      if (!year || !multiSetSeasons.has(year) || shelf.querySelector(`.set-shelf-list[data-season="${year}"]`)) return;
      event.preventDefault();
      showSeasonSets(year);
    });
    return;
  }
  const onSeason = (event) => {
    const cell = seasonCell(event);
    if (cell) showSeasonSets(cell.dataset.year);
  };
  shelf.addEventListener("mouseover", onSeason);
  shelf.addEventListener("focusin", onSeason);
  const onYear = (event) => {
    const cell = event.target.closest && event.target.closest(SHELF_CELL);
    if (cell) openSetShelf(cell);
  };
  picker.addEventListener("mouseover", onYear);
  picker.addEventListener("focusin", onYear);
  shelf.addEventListener("mouseenter", () => clearTimeout(setShelfTimer));
  shelf.addEventListener("focusin", () => clearTimeout(setShelfTimer));
  [picker, shelf].forEach((el) => {
    el.addEventListener("mouseleave", closeSetShelfSoon);
    el.addEventListener("focusout", (event) => {
      if (!picker.contains(event.relatedTarget) && !shelf.contains(event.relatedTarget)) closeSetShelfSoon();
    });
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeSetShelf(); });
  picker.addEventListener("keydown", (event) => shelfTabOrder(event, picker, shelf));
  shelf.addEventListener("keydown", (event) => shelfTabOrder(event, picker, shelf));
}

// The shelf comes after the whole year row in the page, so Tab puts it between its year and the next:
// Tab from an open year enters the shelf, Tab off its end goes to the next year, Shift+Tab back to the year.
function shelfTabOrder(event, picker, shelf) {
  if (event.key !== "Tab" || !shelf.classList.contains("open")) return;
  const links = [...shelf.querySelectorAll("a")];
  const cellLinks = [...picker.querySelectorAll(SHELF_CELL)].map((c) => [shelfCellKey(c), c.querySelector("a")]).filter(([, a]) => a);
  const ownLink = (cellLinks.find(([key]) => key === shelf.dataset.cell) || [])[1];
  let target = null;
  if (!event.shiftKey && event.target === ownLink) target = links[0];
  else if (!event.shiftKey && event.target === links[links.length - 1]) {
    target = (cellLinks.find(([key]) => Number(key) > Number(shelf.dataset.cell)) || [])[1];
  } else if (event.shiftKey && event.target === links[0]) target = ownLink;
  if (!target) return;
  event.preventDefault();
  target.focus();
}

// A review's own page, generated per set by tools/generateReviewPages.
function reviewPath(item) {
  return `/reviews/${item.seoURLSlug}/`;
}

// Where a link to a set goes: its own page, else (no slug yet) the query form
// that opens that exact set.
function reviewHref(item) {
  if (item.seoURLSlug) return reviewPath(item);
  const pageName = getPageNameForYear(item.blogCat, item.year);
  const params = new URLSearchParams({ year: item.year });
  if (pageName) params.set("pageName", pageName);
  params.set("blogCat", item.blogCat);
  if (item.setID) params.set("setID", item.setID);
  return `/waxReviews.html?${params}`;
}

// The clean canonical/og:url for one review, built from its own data so extra
// query params or a different param order can't create duplicate canonicals.
// Its /reviews/<slug>/ page; the query form only for a set with no slug yet.
function buildReviewCanonicalUrl(item) {
  if (item.seoURLSlug) return `https://www.junkwaxhockey.com${reviewPath(item)}`;
  const pageName = getPageNameForYear(item.blogCat, item.year)
    || new URLSearchParams(window.location.search).get("pageName");
  const params = new URLSearchParams({ year: item.year });
  if (pageName) params.set("pageName", pageName);
  params.set("blogCat", item.blogCat);
  if (allCardSets.length > 1 && item.setID) params.set("setID", item.setID);
  return `https://www.junkwaxhockey.com/waxReviews.html?${params}`;
}

/* Dynamically create & render the page title, meta tags, and
 * structured data for waxReviews.html/lockout.html, once per set as it loads 
 */
function fetchPageTitle(item)
{
  const {
    setName, year, mfg, headerImg, headerImgName, postBody, stars, author, now,
    seoPageTitle, seoMetaDesc, seoTags
  } = item;

  // The CMS SEO Title overrides the automatic title. Only an old query-string page sets it here: a generated
  // page's head already has the build's title and tags, whose rookie wording needs the checklist data.
  const pageTitle = (seoPageTitle && seoPageTitle.trim()) || reviewPageTitle(setName, { hasChecklist: Boolean(item.hasChecklist) });
  if (!REVIEW_PRERENDERED) document.title = pageTitle;

  // The visible H1 is the set name in the set details (buildCardSetMarkup()); the hidden one the build
  // writes for crawlers that don't run JavaScript goes, so the rendered page has exactly one H1. Only the
  // h1: its hidden wrapper stays, because a .header-style + .flex-container rule spaces the intro below it.
  document.querySelector(".wax-set-name-header h1")?.remove();

  const image = `${headerImg}${headerImgName}`;
  const description = (seoMetaDesc && seoMetaDesc.trim())
    || truncateAtWord(stripHtmlTags(postBody), 155); // helper.js
  const keywords = (seoTags && seoTags.trim()) || undefined;

  if (!REVIEW_PRERENDERED) {
    setPageMeta({
      title: pageTitle,
      description: description,
      keywords: keywords,
      image: image,
      url: buildReviewCanonicalUrl(item),
      type: "article" // as the generated page's head (tools/generateReviewPages)
    });
  }

  renderBreadcrumbs(
    getPageNameForYear(item.blogCat, item.year) || new URLSearchParams(window.location.search).get("pageName"),
    setName,
    buildReviewCanonicalUrl(item)
  ); // helper.js

  // Fixed id (not derived from setName): only one set is ever shown per
  // page at a time (pageSize is 1), so each pagination click should
  // replace this same block, not accumulate a new one alongside it.
  setJsonLd("jsonld-cardset", cardSetJsonLd(item, description, image, keywords));
}

// A set's Product/Review structured data. DOM-free: tools/generateReviewPages writes it into each page's HTML too.
// The author links to the About page (which describes the same Person); SITE_ORIGIN: helper.js.
function cardSetJsonLd({ setName, author, now, updatedAt, stars, mfg, keyRookies }, description, image, keywords) {
  const rookies = String(keyRookies ?? "").trim();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": setName,
    "image": image,
    ...(mfg ? { "brand": { "@type": "Brand", "name": mfg } } : {}),
    ...(keywords ? { "keywords": keywords } : {}),
    ...(rookies ? { "additionalProperty": [{ "@type": "PropertyValue", "name": "Key Rookies", "value": rookies }] } : {}),
    "review": {
      "@type": "Review",
      "author": { "@type": "Person", "name": author, "url": `${SITE_ORIGIN}/about.html` },
      "publisher": { "@type": "Organization", "name": "Junk Wax Hockey", "url": SITE_ORIGIN },
      "datePublished": now,
      "dateModified": updatedAt || now,
      "reviewBody": description,
      "reviewRating": {
        "@type": "Rating",
        "ratingValue": parseInt(stars),
        "bestRating": 5
      }
    }
  };
}

/**
 * Function to FORMAT & DISPLAY card sets
 */

   function displayCardSet(postBody,year,mfg,size,subsets,stars,formats,headerImg,headerImgName,footerImg,footerImgName,setName, author,date,upvotes,downvotes,hasChecklist,printRun,keyRookies,retailPrice,checklistHref,waxPack,waxPack2)
   {

    // This browser's vote on the set ("up", "down" or undefined), from localStorage.
    const votedSets = JSON.parse(localStorage.getItem("votedSets") || "{}");
    const existingVote = votedSets[voteKeyFor(setName, year)];

    // Shared with the CMS preview modal - see buildCardSetMarkup() in helper.js. The tail (pagination row,
    // filled in by renderPaginationControls() right after, and votes) is live-site-only.
    document.getElementById("cardSetDiv").innerHTML += buildCardSetMarkup({
        setName, year, mfg, size, subsets, stars, formats,
        headerImgUrl: `${headerImg}${headerImgName}`,
        footerImgUrl: `${footerImg}${footerImgName}`,
        author, date, postBody, hasChecklist, printRun, keyRookies, retailPrice, checklistHref, waxPack, waxPack2
    }) + reviewTailHtml(setName, year, upvotes, downvotes, existingVote, "");
}

// Votes are keyed by setName+year (the Cards table's key), made safe for DOM ids and localStorage keys.
function voteKeyFor(setName, year) {
  return `${setName}-${year}`.replace(/[^a-zA-Z0-9]+/g, "-");
}

// The thumbs up/down buttons. DOM-free: tools/generateReviewPages pre-renders them (existingVote undefined;
// applyVotedState() marks this browser's vote). Counts are 0 until the set's first vote.
function voteWidgetHtml(setName, year, upvotes, downvotes, existingVote) {
  const voteKey = voteKeyFor(setName, year);
  const button = (type, thumb, label, count) => `
            <button
              class="vote-btn vote-${type} ${existingVote === type ? "voted" : ""}"
              data-set-name="${escapeHtml(setName)}"
              data-year="${year}"
              data-vote-type="${type}"
              onclick="castVote(this)"
              ${existingVote ? "disabled" : ""}>
                <span class="vote-thumb" aria-hidden="true">${thumb}</span>
                <span class="vote-label">${label}</span>
                <span class="vote-count" id="${type}votes-${voteKey}">${count || 0}</span>
            </button>`;
  return `
        <div class="vote-widget" id="vote-widget-${voteKey}">${button("up", "&#128077;", "Love this set!", upvotes)}${button("down", "&#128078;", "Not a fan...", downvotes)}
        </div>`;
}

// Everything under a review: the pagination row (its Back/Next links, paginationHtml()) and the votes.
// DOM-free: displayCardSet() and tools/generateReviewPages both write it, so the two can't drift.
function reviewTailHtml(setName, year, upvotes, downvotes, existingVote, pagination) {
  return `
        <br>
        <hr/>
        <div id="paginationControls" class="pagination-controls">${pagination}</div>
        ${voteWidgetHtml(setName, year, upvotes, downvotes, existingVote)}
        <br><br>
    `;
}

// A pre-rendered review's vote buttons can't know this browser's vote: mark it from localStorage, as
// displayCardSet() does when it draws them.
function applyVotedState() {
  const votedSets = JSON.parse(localStorage.getItem("votedSets") || "{}");
  document.querySelectorAll("#cardSetDiv .vote-widget").forEach((widget) => {
    const first = widget.querySelector(".vote-btn");
    const vote = first && votedSets[voteKeyFor(first.dataset.setName, first.dataset.year)];
    if (!vote) return;
    widget.querySelectorAll(".vote-btn").forEach((btn) => { btn.disabled = true; });
    widget.querySelector(`.vote-${vote}`)?.classList.add("voted");
  });
}

/**
 * Casts a thumbs up/down vote, one per set per browser (localStorage,
 * not tamper-proof - no auth on the public site). Takes the button
 * itself, not setName inline, since it can contain apostrophes.
 */
function castVote(btn) {
  const setName = btn.dataset.setName;
  const year = btn.dataset.year;
  const voteType = btn.dataset.voteType;
  const voteKey = voteKeyFor(setName, year);

  const votedSets = JSON.parse(localStorage.getItem("votedSets") || "{}");
  if (votedSets[voteKey]) return; // already voted - buttons should already be disabled

  const attr = voteType === "up" ? "upvotes" : "downvotes";
  const countEl = document.getElementById(`${attr}-${voteKey}`);
  const widget = document.getElementById(`vote-widget-${voteKey}`);
  const optimisticCount = countEl ? parseInt(countEl.textContent, 10) + 1 : null;

  // Update the UI immediately (optimistic) rather than waiting on the
  // network round trip, then reconcile/roll back once the response lands
  if (countEl && optimisticCount !== null) {
    countEl.textContent = optimisticCount;
  }
  if (widget) {
    widget.querySelectorAll(".vote-btn").forEach(b => b.disabled = true);
    widget.querySelector(`.vote-${voteType}`)?.classList.add("voted");
  }
  votedSets[voteKey] = voteType;
  localStorage.setItem("votedSets", JSON.stringify(votedSets));

  // The new API used to write votes to the card set in DynamoDB
  const VOTE_API_URL = "https://lo07upgip8.execute-api.us-east-2.amazonaws.com/dev";

  fetch(VOTE_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ setName, year: parseInt(year, 10), voteType })
  })
    .then(response => {
      if (!response.ok) throw new Error(`Vote request failed: ${response.status}`);
      return response.json();
    })
    .then(data => {
      // Reconcile with the authoritative server count (in case someone
      // else voted in between the optimistic guess and this response)
      if (countEl && typeof data[attr] === "number") {
        countEl.textContent = data[attr];
      }
    })
    .catch(err => {
      console.log("Vote failed:", err);

      // Roll back the optimistic update so the UI doesn't lie about a vote that was never actually recorded
      if (countEl && optimisticCount !== null) {
        countEl.textContent = optimisticCount - 1;
      }
      if (widget) {
        widget.querySelectorAll(".vote-btn").forEach(b => b.disabled = false);
        widget.querySelector(`.vote-${voteType}`)?.classList.remove("voted");
      }
      delete votedSets[voteKey];
      localStorage.setItem("votedSets", JSON.stringify(votedSets));
    });
}


/**
 * Checklist modal (waxReviews.html) - fetches all cards (main + insert
 * sets) from getChecklistBySetName, then groups by type and sorts by
 * sortIndex, since raw DynamoDB order doesn't group/sort them properly.
 */

const CHECKLIST_API_URL = "https://xbizlwvad5.execute-api.us-east-2.amazonaws.com/dev";

// escapeHtml() now lives in helper.js (shared with playerSearch.js).

// Holds the current set's fetched items so the "Rookies only" checkbox
// (applyChecklistFilters()) can re-render from what's already in
// memory instead of re-querying getChecklistBySetName on every toggle.
let currentChecklistItems = [];

// A checklist's cards: the build's static cards.json when there is one (no Lambda, no cold start), else the
// API, e.g. a checklist uploaded before its build finished. Rejects only if both fail.
function fetchChecklistItems(setName, cardsUrl) {
  const fromApi = () => fetch(`${CHECKLIST_API_URL}?setName=${encodeURIComponent(setName)}`).then(response => {
    if (!response.ok) throw new Error(`Checklist request failed: ${response.status}`);
    return response.json();
  });
  if (!cardsUrl) return fromApi();
  return fetch(cardsUrl)
    .then(response => (response.ok ? response.json() : null))
    .then(items => (Array.isArray(items) ? items : fromApi()), fromApi);
}

// The review's Checklist link points at the set's checklist page; its cards.json sits beside it.
function checklistCardsUrl(link) {
  const href = link.getAttribute("href") || "";
  return /\/checklist\/$/.test(href) ? `${href}cards.json` : null;
}

function openChecklistModal(link) {
  const setName = link.dataset.setName;
  const dialog = document.getElementById("checklistModal");
  const title = document.getElementById("checklistModalTitle");
  const body = document.getElementById("checklistModalBody");
  const insertFilter = document.getElementById("checklistInsertFilter");
  const rookieFilter = document.getElementById("checklistRookieFilter");

  title.textContent = setName;
  // The plain set name, so applyChecklistFilters() can add/remove the filter suffix.
  title.dataset.setName = setName;
  const hideSpinner = showSpinner(body); // helper.js
  // A modal <dialog>: the browser handles focus, Esc, the back gesture and the inert page behind.
  if (!dialog.dataset.closeHooked) {
    dialog.dataset.closeHooked = "on";
    dialog.addEventListener("close", onChecklistModalClosed);
    enableDialogLightDismiss(dialog); // helper.js
  }
  if (!dialog.open) dialog.showModal();
  // Scopes the @media print rules to print only the modal - without
  // this, printing the page normally (modal closed) would print
  // nothing, since those rules would apply unconditionally.
  document.body.classList.add("checklist-modal-open");
  currentChecklistItems = [];
  // The checkboxes are shared across every set's modal - reset them so a
  // filter left on from a previous set doesn't silently carry over.
  if (insertFilter) insertFilter.checked = false;
  if (rookieFilter) rookieFilter.checked = false;

  fetchChecklistItems(setName, checklistCardsUrl(link))
    .finally(hideSpinner)
    .then(items => {
      currentChecklistItems = items;
      // Routes through applyChecklistFilters() instead of
      // rendering `items` directly - a slow fetch leaves a window
      // where the visitor toggles a checkbox before this resolves.
      applyChecklistFilters();
    })
    .catch(err => {
      console.log("Checklist fetch failed:", err);
      body.innerHTML = "<p>Couldn't load the checklist right now - please try again.</p>";
    });
}

// Which of the modal's filters are on. Shared by the screen render and the
// PDF export, so a download always matches what is showing.
function getChecklistFilterState() {
  const insertFilter = document.getElementById("checklistInsertFilter");
  const rookieFilter = document.getElementById("checklistRookieFilter");
  return {
    inserts: !!(insertFilter && insertFilter.checked),
    rookies: !!(rookieFilter && rookieFilter.checked)
  };
}

// Both filters on = the rookies that are in insert sets.
function filterChecklistItems(items) {
  const { inserts, rookies } = getChecklistFilterState();
  return items
    .filter(item => !inserts || item.type === "insertSet")
    .filter(item => !rookies || (item.notes && /\bRC\b/.test(item.notes)));
}

// Names the filters in the title so a printed or downloaded list says it's filtered;
// the rookie filter adds how many cards it found, e.g. " - Rookies (23)".
function checklistFilterSuffix() {
  const { inserts, rookies } = getChecklistFilterState();
  const rookieCount = rookies ? ` (${filterChecklistItems(currentChecklistItems).length})` : "";
  return (inserts ? " - Inserts" : "") + (rookies ? ` - Rookies${rookieCount}` : "");
}

function applyChecklistFilters() {
  const body = document.getElementById("checklistModalBody");
  const title = document.getElementById("checklistModalTitle");
  const insertLabel = document.getElementById("checklistInsertFilterLabel");
  const { inserts, rookies } = getChecklistFilterState();
  const items = filterChecklistItems(currentChecklistItems);

  const offered = checklistFilterAvailability(currentChecklistItems);
  if (insertLabel) insertLabel.hidden = !offered.inserts;
  const rookieLabel = document.getElementById("checklistRookieFilterLabel");
  if (rookieLabel) rookieLabel.hidden = !offered.rookies;

  // data-label: the checklist page's " Checklist" after the set name (the modal has none).
  if (title.dataset.setName) title.textContent = title.dataset.setName + (title.dataset.label || "") + checklistFilterSuffix();

  // renderChecklistGroups()'s own empty-state message ("No checklist
  // data found for this set") would be misleading here - a filtered
  // list with zero cards isn't the same as no checklist existing at all.
  if ((inserts || rookies) && items.length === 0) {
    body.innerHTML = rookies
      ? `<p>No rookie cards found in ${inserts ? "the insert sets" : "this checklist"}.</p>`
      : "<p>No insert sets found in this checklist.</p>";
    return;
  }
  body.innerHTML = renderChecklistGroups(items);
}

function closeChecklistModal() {
  document.getElementById("checklistModal").close();
}

// Runs however the dialog closed: the × button, Esc, the back gesture or a click outside.
function onChecklistModalClosed() {
  document.body.classList.remove("checklist-modal-open");
}

// The review's Wax Pack link: shows the set's one or two packs exactly as The Wax Museum does, each
// flipping front to back, using waxMuseum.js's card builder. data-wax-pack / data-wax-pack2 are
// "<year>-<packKey>"; each distinct year is fetched once. Two packs show one at a time (arrows and dots).
function openWaxPackModal(link) {
  const dialog = document.getElementById("waxPackModal");
  const body = document.getElementById("waxPackModalBody");
  const keys = [link.dataset.waxPack, link.dataset.waxPack2]
    .map((key) => String(key || "").match(/^(\d{4})-(.+)$/))
    .filter(Boolean)
    .map(([, year, packKey]) => ({ year, packKey }));
  if (!dialog.dataset.closeHooked) {
    dialog.dataset.closeHooked = "on";
    enableDialogLightDismiss(dialog); // helper.js
    dialog.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (body.querySelectorAll(".wax-museum-item").length < 2) return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      showWaxPack(Number(body.dataset.current) + step, step);
    });
  }
  dialog.classList.remove("wax-pack-modal-multi");
  const hideSpinner = showSpinner(body); // helper.js
  if (!dialog.open) dialog.showModal();
  if (!keys.length) {
    hideSpinner();
    body.innerHTML = "<p class=\"wax-pack-modal-message\">This wax pack couldn't be found.</p>";
    return;
  }

  const years = [...new Set(keys.map((key) => key.year))];
  Promise.allSettled(years.map((year) => fetch(`${WAX_PACK_GET_URL}?year=${year}`) // waxMuseum.js
    .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))))
    .then((results) => {
      hideSpinner();
      const byYear = {};
      results.forEach((result, i) => {
        if (result.status === "fulfilled" && Array.isArray(result.value)) byYear[years[i]] = result.value;
        else console.log("Wax pack fetch failed:", result.reason);
      });
      const packs = keys.map((key) => (byYear[key.year] || []).find((item) => item.packKey === key.packKey)).filter(Boolean);
      body.innerHTML = "";
      if (packs.length) renderWaxPackCarousel(dialog, body, packs);
      else body.innerHTML = Object.keys(byYear).length
        ? "<p class=\"wax-pack-modal-message\">This wax pack couldn't be found.</p>"
        : "<p class=\"wax-pack-modal-message\">Couldn't load the wax pack right now - please try again.</p>";
    });
}

// One card, or two with prev/next arrows either side and a dot per pack underneath.
function renderWaxPackCarousel(dialog, body, packs) {
  const here = new URL(document.querySelector('link[rel="canonical"]')?.href || location.href).pathname;
  const cards = packs.map((pack) => {
    const card = buildWaxPackCard(pack, 0); // waxMuseum.js
    // The card's "Read the review" link is pointless when it leads back to this same review.
    const review = card.querySelector(".wax-museum-review");
    if (review && new URL(review.href).pathname === here) review.remove();
    return card;
  });
  if (cards.length === 1) {
    body.appendChild(cards[0]);
    return;
  }

  dialog.classList.add("wax-pack-modal-multi");
  // A chevron drawn in SVG (like the back-to-top button), so the arrow needs no font size.
  const navButton = (step, label, path) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `wax-pack-modal-nav wax-pack-modal-${step < 0 ? "prev" : "next"}`;
    button.setAttribute("aria-label", label);
    button.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    button.addEventListener("click", () => showWaxPack(Number(body.dataset.current) + step, step));
    return button;
  };
  // The cards share one cell of a clipped track, so a swipe slides one out as the other slides in.
  const track = document.createElement("div");
  track.className = "wax-pack-modal-track";
  track.append(...cards);
  const stage = document.createElement("div");
  stage.className = "wax-pack-modal-stage";
  stage.append(navButton(-1, "Previous pack", "M15 5l-7 7 7 7"), track, navButton(1, "Next pack", "M9 5l7 7-7 7"));

  const dots = document.createElement("div");
  dots.className = "wax-pack-modal-dots";
  cards.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "wax-pack-modal-dot";
    dot.setAttribute("aria-label", `Pack ${i + 1} of ${cards.length}`);
    dot.addEventListener("click", () => showWaxPack(i, i - Number(body.dataset.current)));
    dots.appendChild(dot);
  });
  body.append(stage, dots);
  showWaxPack(0);
}

// Shows pack i (wrapping either way) and marks its dot; the other card keeps its own flip state.
// A direction (+1 next, -1 previous) swipes: the old card slides out that way as the new one slides in.
function showWaxPack(i, direction = 0) {
  const body = document.getElementById("waxPackModalBody");
  const cards = [...body.querySelectorAll(".wax-museum-item")];
  const current = ((i % cards.length) + cards.length) % cards.length;
  const previous = Number(body.dataset.current);
  cards.forEach((card) => card.getAnimations().forEach((animation) => animation.finish()));   // a quick second click
  const swipe = direction && previous !== current && cards[previous]
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  cards.forEach((card, k) => { card.hidden = k !== current && !(swipe && k === previous); });
  if (swipe) {
    const way = direction > 0 ? 1 : -1;
    const timing = { duration: 320, easing: "ease-in-out" };
    const outgoing = cards[previous];
    outgoing.animate([{ transform: "translateX(0)", opacity: 1 }, { transform: `translateX(${-way * 110}%)`, opacity: 0 }], timing)
      .onfinish = () => { if (Number(body.dataset.current) !== previous) outgoing.hidden = true; };
    cards[current].animate([{ transform: `translateX(${way * 110}%)`, opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], timing);
  }
  body.querySelectorAll(".wax-pack-modal-dot").forEach((dot, k) => {
    dot.classList.toggle("is-current", k === current);
    if (k === current) dot.setAttribute("aria-current", "true"); else dot.removeAttribute("aria-current");
  });
  body.dataset.current = current;
}

function closeWaxPackModal() {
  document.getElementById("waxPackModal").close();
}

// A set's own checklist page (/reviews/<slug>/checklist/, built by tools/generateReviewPages): the list ships
// pre-rendered; this loads the cards the filters and PDF work from, redraws the same list and turns them on.
function initChecklistPage() {
  const title = document.getElementById("checklistModalTitle");
  if (!title || !title.dataset.setName) return;
  fetchChecklistItems(title.dataset.setName, title.dataset.cards)
    .then(items => {
      if (!Array.isArray(items) || items.length === 0) return;
      currentChecklistItems = items;
      applyChecklistFilters();
      document.querySelectorAll("#checklistPanel [disabled]").forEach(control => { control.disabled = false; });
    })
    .catch(err => console.log("Checklist fetch failed:", err)); // the pre-rendered list stays, tools off
}

// Print-only footer text (hidden on screen - see .checklist-modal-print-footer,
// styles.css). Set once here rather than on every openChecklistModal()
// call since the year won't change mid-session.
(() => {
  const printFooter = document.getElementById("checklistModalPrintFooter");
  if (printFooter) {
    printFooter.textContent = `© ${new Date().getFullYear()} www.junkwaxhockey.com`;
  }
})();

// checklist-block:start (tools/generateReviewPages runs this block to pre-render each checklist page; keep it DOM-free)

// Which filters a checklist offers: "Inserts only" when it has insert cards at all,
// "Rookies only" when the main set has an RC card.
function checklistFilterAvailability(items) {
  return {
    inserts: items.some(item => item.type === "insertSet"),
    rookies: items.some(item =>
      item.type !== "insertSet" && item.type !== "extendedSet" && /\bRC\b/.test(item.notes || ""))
  };
}

// Groups/sorts/labels a checklist's items - shared by the HTML
// renderer and the PDF exporter so both stay in sync. Returns
// [{ title, cards }, ...]; title text is raw/unescaped either way.
// A group that belongs with the main set rather than being an insert is saved as an Extended Set.

function buildChecklistGroups(items) {
  if (!items || items.length === 0) return [];

  const byGroup = (a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0);
  const groups = [];

  const isMainCard = item => item.type !== "insertSet" && item.type !== "extendedSet";
  const mainCards = items.filter(isMainCard).sort(byGroup);
  if (mainCards.length > 0) {
    groups.push({ title: "Main Set", cards: mainCards });
  }

  const insertGroups = new Map();
  items
    .filter(item => item.type === "insertSet")
    .forEach(item => {
      const name = item.insertSetName || "Insert Set";
      if (!insertGroups.has(name)) insertGroups.set(name, []);
      insertGroups.get(name).push(item);
    });
  insertGroups.forEach(group => group.sort(byGroup));

  // "MEM" in any card's notes relabels the whole insert group
  // "Memorabilia" instead of "Insert Set" - \b keeps this from
  // matching "MEM" as a substring inside some other token.
  const insertEntries = [...insertGroups.entries()].map(([name, cards]) => ({
    name,
    cards,
    isMemorabilia: cards.some(item => item.notes && /\bMEM\b/.test(item.notes))
  }));

  // Memorabilia sections always render after Insert Set sections -
  // Array#sort is stable, so this only moves Memorabilia groups to the
  // end, without disturbing either category's own relative order.
  insertEntries.sort((a, b) => Number(a.isMemorabilia) - Number(b.isMemorabilia));

  insertEntries.forEach(({ name, cards, isMemorabilia }) => {
    groups.push({ title: `${name} - ${isMemorabilia ? "Memorabilia" : "Insert Set"}`, cards });
  });

  // Extended Sets (mail-away / box sets that belong with the main set) come
  // last, after the insert sets, and are never insert-filtered.
  const extendedGroups = new Map();
  items
    .filter(item => item.type === "extendedSet")
    .forEach(item => {
      const name = item.insertSetName || "Extended Set";
      if (!extendedGroups.has(name)) extendedGroups.set(name, []);
      extendedGroups.get(name).push(item);
    });
  [...extendedGroups.keys()].sort().forEach(name => {
    groups.push({ title: `Extended Set - ${name}`, cards: extendedGroups.get(name).sort(byGroup) });
  });

  return groups;
}

function renderChecklistGroups(items) {
  const groups = buildChecklistGroups(items);
  if (groups.length === 0) {
    return "<p>No checklist data found for this set.</p>";
  }

  let html = `<div class="checklist-modal-cards">`;
  groups.forEach(({ title, cards }) => {
    html += `<div class="checklist-modal-group-title">${escapeHtml(title)}</div>`;
    html += cards.map(renderChecklistCard).join("");
  });
  html += `</div>`;
  return html;
}

function renderChecklistCard(item) {
  const notes = item.notes
    ? ` <span class="checklist-modal-card-notes">${escapeHtml(item.notes)}</span>`
    : "";
  // The checkbox is print-only (hidden on screen) - there's no
  // on-screen "owned" state, it's just there so a printed checklist
  // can be checked off with a pen, matching the source PDFs.
  return `<div class="checklist-modal-card"><span class="checklist-modal-card-checkbox"></span><span class="checklist-modal-card-num">${escapeHtml(item.cardNumberDisplay)}</span> ${escapeHtml(item.playerName)}${notes}</div>`;
}

// checklist-block:end

/**
 * "Download PDF" - alternative to the Print button, using jsPDF +
 * embedded fonts loaded lazily on first use (not static <script> tags),
 * since most visitors who open a checklist never click Download.
 */

let jsPdfLoadPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

function loadJsPdf() {
  if (jsPdfLoadPromise) return jsPdfLoadPromise;

  // The font scripts just define plain EMBEDDED_FONT_* globals (base64
  // data) - no dependency on jsPDF itself, so all four load in
  // parallel rather than a slower sequential chain.
  const sources = [
    "https://cdnjs.cloudflare.com/ajax/libs/jspdf/4.2.1/jspdf.umd.min.js",
    "/scripts/fonts/bebasNeue-normal.js",
    "/scripts/fonts/sourceSans3-normal.js",
    "/scripts/fonts/sourceSans3-bold.js"
  ];

  jsPdfLoadPromise = Promise.all(sources.map(loadScript));

  return jsPdfLoadPromise;
}

function sanitizeFilename(name) {
  return name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "checklist";
}

function exportChecklistPdf() {
  // Same filtering as the screen (filterChecklistItems), so a download
  // taken while a filter is on matches what's actually showing rather
  // than always exporting the full checklist.
  const items = filterChecklistItems(currentChecklistItems);

  const groups = buildChecklistGroups(items);
  // Nothing to export - the modal body already says so, so the button
  // is a silent no-op rather than popping a second message on top.
  if (groups.length === 0) return;

  // The title already carries the filter suffix; the filename builds its own.
  const titleEl = document.getElementById("checklistModalTitle");
  const setName = titleEl.textContent;
  const { inserts, rookies } = getChecklistFilterState();
  const fileBase = (titleEl.dataset.setName || setName) + (inserts ? " Inserts" : "") + (rookies ? " Rookies" : "");

  loadJsPdf()
    .then(() => {
      buildChecklistPdfDocument(setName, groups).save(`${sanitizeFilename(fileBase)}-checklist.pdf`);
    })
    .catch(err => {
      console.log("PDF export failed:", err);
    });
}

// v2: a real 2-column layout matching the on-screen/print view, with
// column-balancing per band - see the column-span comment below.
// (v1 was single-column with jsPDF's own automatic page breaks.)
function buildChecklistPdfDocument(setName, groups) {
  const doc = new jspdf.jsPDF({ unit: "pt", format: "letter" });

  // Fonts are registered per-instance, not globally - jsPDF's VFS/font
  // registry lives on `this` inside addFileToVFS()/addFont(), so it
  // must be redone here rather than once against the shared API object.
  doc.addFileToVFS("BebasNeue-Regular.ttf", EMBEDDED_FONT_BEBAS_NEUE_NORMAL);
  doc.addFont("BebasNeue-Regular.ttf", "BebasNeue", "normal");
  doc.addFileToVFS("SourceSans3-Regular.ttf", EMBEDDED_FONT_SOURCE_SANS3_NORMAL);
  doc.addFont("SourceSans3-Regular.ttf", "SourceSans3", "normal");
  doc.addFileToVFS("SourceSans3-Bold.ttf", EMBEDDED_FONT_SOURCE_SANS3_BOLD);
  doc.addFont("SourceSans3-Bold.ttf", "SourceSans3", "bold");

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const marginTop = 54;
  const marginBottom = 54;
  const contentWidth = pageWidth - marginX * 2;
  const checkboxSize = 9;
  const lineHeight = 14;

  // Continuation pages (2+) reserve a short band above marginTop for
  // the running header (set name), drawn in the per-page pass below -
  // page 1 doesn't need it, already starting well below marginTop.
  const contentTop = marginTop + 30;

  // Same 2-column split .checklist-modal-cards uses on screen/print
  // (styles.css:1538-1541's `columns: 3`/print's 2-column override,
  // gap converted from its 32px to ~24pt).
  const columnGap = 24;
  const columnWidth = (contentWidth - columnGap) / 2;
  function columnX(i) {
    return marginX + i * (columnWidth + columnGap);
  }

  let y = marginTop;

  // Draws `text` offset in outlineColor, then again in fillColor at
  // the true position - approximates .checklist-modal-masthead a's
  // 4-way 1px text-shadow outline. Assumes font/size already set.
  function drawOutlinedText(text, x, textY, outlineColor, fillColor) {
    const offset = 0.75;
    doc.setTextColor(...outlineColor);
    [[-offset, -offset], [offset, -offset], [-offset, offset], [offset, offset]].forEach(([dx, dy]) => {
      doc.text(text, x + dx, textY + dy);
    });
    doc.setTextColor(...fillColor);
    doc.text(text, x, textY);
  }

  // Masthead - matches .checklist-modal-masthead's colored bar +
  // outlined Bebas Neue brand text, drawn once on page 1 only, same
  // as real print output (a static block that doesn't repeat per page).
  const mastheadBarColor = [44, 82, 137]; // --color-masthead-bg
  const mastheadOutlineColor = [2, 70, 153]; // --color-heading-outline
  const mastheadTextColor = [252, 252, 245];
  const mastheadFontSize = 26;
  const mastheadPaddingX = 24;
  const mastheadPaddingY = 12;
  const mastheadBarHeight = mastheadFontSize + mastheadPaddingY * 2;

  doc.setFillColor(...mastheadBarColor);
  doc.rect(marginX, y, contentWidth, mastheadBarHeight, "F");
  doc.setFont("BebasNeue", "normal");
  doc.setFontSize(mastheadFontSize);
  const mastheadBaseline = y + mastheadBarHeight / 2 + mastheadFontSize * 0.35;
  drawOutlinedText("JUNK WAX HOCKEY.COM",marginX + mastheadPaddingX, mastheadBaseline, mastheadOutlineColor, mastheadTextColor);
  doc.setTextColor(0);
  y += mastheadBarHeight + 16;

  // Title (setName)
  doc.setFont("SourceSans3", "bold");
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(setName, contentWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 22 + 22;

  // Matches .checklist-modal-group-title's `column-span: all` - a
  // title spans full width, restarting left-column-first after it.
  // `bandTop` tracks the current column pair's start for mid-group resumes.
  let currentColumn = 0;
  let bandTop = y;
  // Tracks how far each column has filled within the current band - a
  // full-width title must clear whichever column is taller, not just
  // resume from wherever the last-drawn column happened to end.
  let columnBottoms = [bandTop, bandTop];

  function resetBand(top) {
    bandTop = top;
    columnBottoms = [top, top];
  }

  // Orphan control: a title with only 1-2 card rows before the page
  // runs out reads worse than starting fresh next page - so this
  // requires the title plus a minimum row count, not just the title.
  const minRowsAfterTitle = 3;

  function ensureRoomForTitle(titleHeight) {
    const neededHeight = titleHeight + minRowsAfterTitle * lineHeight;
    if (y + neededHeight > pageHeight - marginBottom) {
      doc.addPage();
      y = contentTop;
      resetBand(contentTop);
    }
  }

  function drawRow({ wrapped, rowHeight }) {
    // Print-style checkbox square - same idea as .checklist-modal-card-checkbox
    // in @media print (styles.css), for checking off with a pen.
    const colX = columnX(currentColumn);
    doc.rect(colX, y - checkboxSize + 2, checkboxSize, checkboxSize);
    doc.text(wrapped, colX + checkboxSize + 8, y);
    y += rowHeight;
  }

  groups.forEach(({ title, cards }) => {
    const titleHeight = 26;
    ensureRoomForTitle(titleHeight);

    doc.setFont("SourceSans3", "bold");
    doc.setFontSize(13);
    doc.setTextColor(11, 62, 100); // --color-text-dark
    doc.text(title, marginX, y);
    // Bottom border, matching .checklist-modal-group-title's
    // 2px solid --color-input-border underline.
    doc.setDrawColor(85, 174, 233);
    doc.setLineWidth(1.5);
    doc.line(marginX, y + 6, marginX + contentWidth, y + 6);
    doc.setTextColor(0);
    doc.setDrawColor(0);

    y += titleHeight;
    currentColumn = 0;
    resetBand(y);

    // Pre-measure every row once, up front - both the balance decision
    // below and the actual draw pass reuse the same wrapped text/height.
    doc.setFont("SourceSans3", "normal");
    doc.setFontSize(10.5);
    const availWidth = columnWidth - checkboxSize - 8;
    const rows = cards.map(card => {
      const notesText = card.notes ? `  ${card.notes}` : "";
      const fullLine = `${card.cardNumberDisplay}  ${card.playerName}${notesText}`;
      const wrapped = doc.splitTextToSize(fullLine, availWidth);
      return { wrapped, rowHeight: wrapped.length * lineHeight };
    });
    // Lays the group out one band (one page's two columns) at a time,
    // balancing each band's rows evenly - a large group's last
    // (partial) band has the same short-content problem a short group does.
    let start = 0;
    while (start < rows.length) {
      const availableColumnHeight = pageHeight - marginBottom - bandTop;
      const bandCapacity = availableColumnHeight * 2;

      let end = start;
      let bandHeight = 0;
      // Always take at least one row, even if it alone exceeds the
      // band's capacity (an implausibly long wrapped note) - avoids
      // looping forever on a row that can never "fit."
      while (end < rows.length && (bandHeight + rows[end].rowHeight <= bandCapacity || end === start)) {
        bandHeight += rows[end].rowHeight;
        end++;
      }

      const band = rows.slice(start, end);
      const target = bandHeight / 2;
      let splitIndex = band.length;
      let running = 0;
      for (let i = 0; i < band.length; i++) {
        running += band[i].rowHeight;
        if (running >= target) {
          splitIndex = i + 1;
          break;
        }
      }

      currentColumn = 0;
      y = bandTop;
      band.slice(0, splitIndex).forEach(drawRow);
      columnBottoms[0] = y;

      currentColumn = 1;
      y = bandTop;
      band.slice(splitIndex).forEach(drawRow);
      columnBottoms[1] = y;

      start = end;

      if (start < rows.length) {
        // More of this group still to place - move to a fresh band.
        doc.addPage();
        y = contentTop;
        resetBand(contentTop);
      }
    }

    // Next group's title must clear whichever column ended up taller,
    // not just wherever the last card happened to land.
    y = Math.max(columnBottoms[0], columnBottoms[1]) + 20;
  });

  // Footer (every page) + running header (page 2+) - drawn in a pass
  // over the finished doc rather than inline during layout, since
  // the final page count isn't known until all cards are placed.
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    if (i > 1) {
      // Small running header - just the set name, not the full
      // masthead/title treatment page 1 has, within the contentTop
      // band reserved above.
      doc.setFont("SourceSans3", "normal");
      doc.setFontSize(10);
      doc.setTextColor(90);
      doc.text(setName, marginX, marginTop);
      doc.setDrawColor(200);
      doc.setLineWidth(0.75);
      doc.line(marginX, marginTop + 6, pageWidth - marginX, marginTop + 6);
      doc.setDrawColor(0);
      doc.setTextColor(0);
    }

    // Footer - same copyright text as #checklistModalPrintFooter, plus
    // a page number on the right, on every page.
    doc.setFont("SourceSans3", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(120);
    doc.text(`© ${new Date().getFullYear()} www.junkwaxhockey.com`, marginX, pageHeight - 28);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 28, { align: "right" });
    doc.setTextColor(0);
  }

  return doc;
}

/**
 * Pagination controls - uses currentPage/pageSize globals for where to
 * start/how many to show, and setName for next/previous links.
 */

// Strips a leading "YYYY" or "YYYY-YY" release year off a set name -
// e.g. "1991-92 Pinnacle" -> "Pinnacle". Used for the pagination labels
// (the year picker above already shows the year) and Browse By Set titles.
function stripYearFromSetName(setName) {
  return setName.replace(/^\d{4}(-\d{2,4})?\s+/, "");
}

function renderPaginationControls() {
  document.getElementById("paginationControls").innerHTML = paginationHtml(allCardSets, currentPage - 1, reviewHref);
}

// The Back/Next row for the set at index in sets (one set per page), "" for a one-set year.
// DOM-free: tools/generateReviewPages pre-renders it into each review with the same sets and order.
function paginationHtml(sets, index, hrefFor) {
  const totalPages = sets.length;
  if (totalPages <= 1) return "";

  const prevSet = sets[index - 1];
  const nextSet = sets[index + 1];

  const prevLabel = prevSet
    ? `← Back To: ${escapeHtml(stripYearFromSetName(prevSet.setName))}`
    : "← Previous";
  const nextLabel = nextSet
    ? `Next Up: ${escapeHtml(stripYearFromSetName(nextSet.setName))} →`
    : "Next →";

  // Real links to the neighbouring sets' own pages, like the nav, so crawlers can follow them and
  // Back works; they open at the year picker (#year-picker), not the page top. The end of
  // the list is plain text, not a link.
  const prevLink = prevSet ? `
    <a href="${hrefFor(prevSet)}#year-picker" class="pagination-link">
      ${prevLabel}
    </a>
  ` : "";

  const nextLink = nextSet
    ? `<a href="${hrefFor(nextSet)}#year-picker" class="pagination-link">${nextLabel}</a>`
    : `<span class="pagination-link disabled">${nextLabel}</span>`;

  return `
    ${prevLink}

    <span class="pagination-page">Page ${index + 1} of ${totalPages}</span>

    ${nextLink}
  `;
}
