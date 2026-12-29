/** siteSearch.js - Search the Reviews: the search page (cms/siteSearch.html while dark-deployed) and the
 * slide-out the nav's Search link opens (helper.js loads this file on that first click). Set names come from
 * the review link manifest, review text from the Pagefind index the Amplify build writes to /pagefind/. */

const SITE_SEARCH_INDEX_URL = "/pagefind/pagefind.js";
const SITE_SEARCH_LIMIT = 20;
const SITE_SEARCH_SET_LIMIT = 5;
const SITE_SEARCH_PLAYER_LIMIT = 5;
const SITE_SEARCH_PLAYERS_URL = "/reviews/player-names.json"; // Player Search's name index, written by the build
const SITE_SEARCH_DEBOUNCE_MS = 300;
let siteSearchIndex = null; // the import() promise, so the index loads once per page
let siteSearchPlayers = null; // the name index promise, likewise fetched once

// One search box: its input, status line and results area. The page's syncs ?q=; the slide-out's doesn't.
function siteSearchBox(input, status, results, syncUrl) {
  return { input, status, results, syncUrl, run: 0, timer: null };
}

// Wires a box's form: typing searches after a pause, Enter or the button at once.
function wireSiteSearchForm(form, box) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(box.timer);
    runSiteSearch(box);
  });
  box.input.addEventListener("input", () => {
    clearTimeout(box.timer);
    box.timer = setTimeout(() => runSiteSearch(box), SITE_SEARCH_DEBOUNCE_MS);
  });
  box.input.addEventListener("focus", () => { loadSiteSearchIndex(); loadSiteSearchPlayers(); }, { once: true });
}

// The search page.
function initSiteSearch() {
  const box = siteSearchBox(document.getElementById("siteSearchInput"), document.getElementById("siteSearchStatus"),
    document.getElementById("siteSearchResults"), true);
  wireSiteSearchForm(document.getElementById("siteSearchForm"), box);
  const query = new URLSearchParams(location.search).get("q") || "";
  if (query.trim()) {
    box.input.value = query;
    runSiteSearch(box);
  }
}

// Pagefind's module, loaded on first use; null when it can't load (no index in a local checkout, or a failed build step).
function loadSiteSearchIndex() {
  if (!siteSearchIndex) {
    siteSearchIndex = import(SITE_SEARCH_INDEX_URL).then(async (pagefind) => {
      await pagefind.options({ excerptLength: 30 });
      await pagefind.init();
      return pagefind;
    }).catch((error) => {
      console.log("Search index load error:", error);
      return null;
    });
  }
  return siteSearchIndex;
}

// Lower case, apostrophes dropped and other punctuation spaced, so "mcdonalds" finds "McDonald's".
function siteSearchWords(text) {
  return text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
}

// Live sets whose name holds every word of the query, from the link manifest (loadReviewLinks(), helper.js).
async function matchingSiteSearchSets(query) {
  const words = siteSearchWords(query);
  const sets = await loadReviewLinks();
  return sets.filter((set) => set.seoURLSlug && words.every((word) => siteSearchWords(set.setName).join(" ").includes(word)))
    .sort((a, b) => a.setName.localeCompare(b.setName))
    .slice(0, SITE_SEARCH_SET_LIMIT);
}

// { names, counts: Map(name -> cards) }. On Player Search its own loadPlayerNameIndex() is used, so the
// index is never fetched twice on one page; elsewhere it's fetched once. A failure gives no players.
function loadSiteSearchPlayers() {
  if (typeof loadPlayerNameIndex === "function") return loadPlayerNameIndex();
  siteSearchPlayers ||= fetch(SITE_SEARCH_PLAYERS_URL)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      const names = Array.isArray(data?.playerNames) ? data.playerNames : [];
      const counts = Array.isArray(data?.playerCounts) ? data.playerCounts : [];
      return { names, counts: new Map(names.map((name, i) => [name, counts[i] || 0])) };
    })
    .catch((error) => {
      console.log("Player name index load error:", error);
      return { names: [], counts: new Map() };
    });
  return siteSearchPlayers;
}

// Players whose name holds every word of the query. Ranked: every word whole ("bure" -> Valeri Bure),
// then every word a prefix (Marc Bureau), then the rest; most cards first within each.
async function matchingSiteSearchPlayers(query) {
  const words = siteSearchWords(query);
  const { names, counts } = await loadSiteSearchPlayers();
  const rank = (nameWords) => (words.every((word) => nameWords.includes(word)) ? 2
    : words.every((word) => nameWords.some((w) => w.startsWith(word))) ? 1 : 0);
  return names.map((name) => ({ name, words: siteSearchWords(name), cards: counts.get(name) || 0 }))
    .filter((player) => words.length && words.every((word) => player.words.join(" ").includes(word)))
    .map((player) => ({ ...player, rank: rank(player.words) }))
    .sort((a, b) => (b.rank - a.rank) || (b.cards - a.cards) || a.name.localeCompare(b.name))
    .slice(0, SITE_SEARCH_PLAYER_LIMIT);
}

// { sets, players, reviews, total } for a query, or null when the review index can't load.
async function searchSiteReviews(query) {
  const [sets, players, pagefind] = await Promise.all([matchingSiteSearchSets(query), matchingSiteSearchPlayers(query),
    loadSiteSearchIndex()]);
  if (!pagefind) return null;
  const search = await pagefind.search(query);
  const reviews = await Promise.all(search.results.slice(0, SITE_SEARCH_LIMIT).map((result) => result.data()));
  return { sets, players, reviews, total: search.results.length };
}

// Keeps ?q= in step with the page's box, so a search can be shared or reloaded.
function setSiteSearchQueryParam(query) {
  const url = new URL(location.href);
  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");
  history.replaceState(null, "", url);
}

async function runSiteSearch(box) {
  const query = box.input.value.trim();
  const run = ++box.run;
  if (box.syncUrl) setSiteSearchQueryParam(query);
  if (!query) {
    box.status.textContent = "";
    box.results.innerHTML = "";
    return;
  }

  const done = showSpinner(); // helper.js
  try {
    const found = await searchSiteReviews(query);
    if (run !== box.run) return;
    if (!found) {
      box.status.textContent = "Search isn't available right now.";
      return;
    }
    box.results.innerHTML = renderSiteSearchResults(found);
    box.status.textContent = siteSearchSummary(found, query);
  } catch (error) {
    console.log("Search error:", error);
    if (run === box.run) box.status.textContent = "Something went wrong with that search. Please try again.";
  } finally {
    done();
  }
}

function siteSearchSummary({ total, reviews }, query) {
  if (!total) return `No reviews mention "${query}".`;
  const count = `${total} review${total === 1 ? "" : "s"} mention${total === 1 ? "s" : ""} "${query}"`;
  return total > reviews.length ? `${count}. Showing the top ${reviews.length}.` : `${count}.`;
}

// Sets, Players, then Reviews; a section with nothing in it is left out. Pagefind escapes the excerpt
// itself and adds only <mark> around the matches, so it's inserted as HTML.
function renderSiteSearchResults({ sets, players, reviews }) {
  const setRows = sets.map((set) => `
    <li class="site-search-set"><a href="/reviews/${encodeURIComponent(set.seoURLSlug)}/">${escapeHtml(set.setName)}</a></li>`).join("");
  const playerRows = players.map((player) => `
    <li class="site-search-player"><a href="/playerSearch.html?q=${encodeURIComponent(player.name)}">${escapeHtml(player.name)}</a>
      <span class="site-search-count">${player.cards} card${player.cards === 1 ? "" : "s"}</span></li>`).join("");
  const reviewRows = reviews.map((page) => `
    <li class="site-search-result">
      <a class="site-search-review" href="${escapeHtml(page.url)}">${escapeHtml(page.meta.title || page.url)}</a>
      <p class="site-search-excerpt">${page.excerpt}</p>
    </li>`).join("");
  return (setRows ? `<h2 class="site-search-section">Sets</h2><ul class="site-search-sets">${setRows}</ul>` : "")
    + (playerRows ? `<h2 class="site-search-section">Players</h2><ul class="site-search-sets">${playerRows}</ul>` : "")
    + (reviewRows ? `<h2 class="site-search-section">Reviews</h2><ol class="site-search-results">${reviewRows}</ol>` : "");
}

//********************************* The slide-out **********************************
// A modal <dialog> holding a horizontal scroll-snap strip: a full-width spacer, then the sheet at the right edge.
// Scrolled to 0 it's closed (sheet off-screen); scrolled to the end it's open, so a swipe right closes it.

let siteSearchDrawer = null; // { dialog, scroller, sheet, box, trigger, shown }

function buildSiteSearchDrawer() {
  const dialog = document.createElement("dialog");
  dialog.className = "site-search-drawer";
  dialog.setAttribute("aria-labelledby", "siteSearchDrawerTitle");
  // showModal() focuses the dialog itself, not the off-screen input (Safari would scroll the strip open to show it);
  // openSiteSearchDrawer() then moves focus to the input without scrolling.
  dialog.autofocus = true;
  dialog.innerHTML = `
    <div class="site-search-drawer-scroller">
      <div class="site-search-drawer-sheet">
        <h2 id="siteSearchDrawerTitle" class="visually-hidden">Search the reviews</h2>
        <div class="site-search-drawer-head">
          <search class="site-search-drawer-search">
            <form id="siteSearchDrawerForm" class="site-search-drawer-form">
              <label class="visually-hidden" for="siteSearchDrawerInput">Search the reviews</label>
              ${NAV_SEARCH_ICON}
              <input type="search" id="siteSearchDrawerInput" name="q" placeholder="Search the reviews" autocomplete="off"
                autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="search">
            </form>
          </search>
          <button type="button" class="checklist-modal-close site-search-drawer-close" aria-label="Close search">&times;</button>
        </div>
        <p class="site-search-status" role="status"></p>
        <div class="site-search-drawer-results"></div>
      </div>
    </div>`;
  document.body.appendChild(dialog);

  const sheet = dialog.querySelector(".site-search-drawer-sheet");
  const box = siteSearchBox(dialog.querySelector("input"), dialog.querySelector(".site-search-status"),
    dialog.querySelector(".site-search-drawer-results"), false);
  wireSiteSearchForm(dialog.querySelector("form"), box);
  siteSearchDrawer = { dialog, scroller: dialog.querySelector(".site-search-drawer-scroller"), sheet, box, trigger: null };

  dialog.querySelector(".site-search-drawer-close").addEventListener("click", closeSiteSearchDrawer);
  // A tap on the dimmed strip: the dialog covers the screen, so closedby="any" would skip the slide-out.
  dialog.addEventListener("click", (event) => { if (!sheet.contains(event.target)) closeSiteSearchDrawer(); });
  dialog.addEventListener("cancel", (event) => {
    if (!event.cancelable) return;
    event.preventDefault();
    closeSiteSearchDrawer();
  });
  dialog.addEventListener("close", onSiteSearchDrawerClosed);

  // The sheet's visibility is the open/closed state, however it moved (button, Escape, tap or swipe).
  // shown: it has fully slid in, so the first "not visible" report while it's still sliding in is ignored.
  const threshold = 1 / window.innerWidth;
  new IntersectionObserver((entries) => {
    const ratio = entries.at(-1).intersectionRatio;
    if (ratio >= 0.99) siteSearchDrawer.shown = true;
    else if (ratio < threshold && siteSearchDrawer.shown && dialog.open) dialog.close();
  }, { root: dialog, threshold: [threshold, 0.99] }).observe(sheet);

  if (!CSS.supports("animation-timeline: scroll()")) {
    const scroller = siteSearchDrawer.scroller;
    scroller.addEventListener("scroll", () => {
      dialog.style.setProperty("--drawer-backdrop", String(Math.min(1, scroller.scrollLeft / sheet.offsetWidth)));
    });
  }
  return siteSearchDrawer;
}

// trigger: the nav link, which gets aria-expanded and focus back on close.
async function openSiteSearchDrawer(trigger) {
  const drawer = siteSearchDrawer || buildSiteSearchDrawer();
  if (drawer.dialog.open) return;
  drawer.trigger = trigger || null;
  drawer.shown = false;
  drawer.dialog.showModal();
  drawer.trigger?.setAttribute("aria-expanded", "true");
  // The strip opens at scrollLeft 0, the closed stop (no scroll-initial-target needed on this side);
  // two frames let that commit, so the scroll below slides the sheet in. preventScroll keeps focus from jumping it open.
  drawer.scroller.scrollTo({ left: 0, behavior: "instant" });
  drawer.box.input.focus({ preventScroll: true });
  drawer.box.input.select();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  drawer.scroller.scrollTo({ left: drawer.scroller.scrollWidth, behavior: siteSearchDrawerMotion() });
  loadSiteSearchIndex();
  loadSiteSearchPlayers();
}

// Smooth unless the visitor reduces motion. Passed explicitly: Safari ignores the CSS scroll-behavior on the first open.
function siteSearchDrawerMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}

// Slides the sheet out; the IntersectionObserver closes the dialog once it's gone, so the animation shows.
function closeSiteSearchDrawer() {
  if (siteSearchDrawer) siteSearchDrawer.scroller.scrollTo({ left: 0, behavior: siteSearchDrawerMotion() });
}

function onSiteSearchDrawerClosed() {
  const { trigger } = siteSearchDrawer;
  if (!trigger) return;
  trigger.setAttribute("aria-expanded", "false");
  // On a phone the link sits in the hamburger menu, closed by now, so focus goes to the menu button.
  const target = trigger.offsetParent ? trigger : document.querySelector(".hamburger");
  target?.focus();
}
