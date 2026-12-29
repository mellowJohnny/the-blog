/** siteSearch.js - the site's search: its page (siteSearch.html) and the slide-out the nav's Search link opens
 * (helper.js loads this file on that first click). Set names come from the review link manifest, review text
 * from the Pagefind index (/pagefind/), players and their cards from the build's player files. */

const SITE_SEARCH_INDEX_URL = "/pagefind/pagefind.js";
const SITE_SEARCH_LIMIT = 20;
const SITE_SEARCH_SET_LIMIT = 5;
const SITE_SEARCH_PLAYER_LIMIT = 5;
const SITE_SEARCH_PLAYERS_URL = "/reviews/player-names.json"; // every player name and card count, written by the build
const SITE_SEARCH_CARDS_URL = "/reviews/player-cards.json"; // every checklist card, likewise
// searchPlayerName: a player's cards when player-cards.json is missing (a local checkout). The build reads this line.
const PLAYER_SEARCH_API_URL = "https://evlsyozjb0.execute-api.us-east-2.amazonaws.com/dev";
const SITE_SEARCH_DEBOUNCE_MS = 300;
const SITE_SEARCH_RECENT_KEY = "siteSearchRecent"; // localStorage: [{ q, at }], newest first
const SITE_SEARCH_RECENT_LIMIT = 5;
const SITE_SEARCH_RECENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let siteSearchIndex = null; // the import() promise, so the index loads once per page
let siteSearchPlayers = null; // the name index promise, likewise fetched once
let siteSearchCards = null; // the card file promise, fetched on the first player opened

// One search box: its input, status line and results area. The page's syncs ?q=; the slide-out's doesn't.
// view: "results" or "player"; saved: the results a player's cards replaced, for Back.
function siteSearchBox(input, status, results, syncUrl) {
  return { input, status, results, syncUrl, run: 0, timer: null, view: "results", saved: null };
}

// Wires a box's form: typing searches after a pause, Enter at once. A player link opens that player's cards
// in place (a modified click still opens the page in a new tab). Enter or a result click saves the search.
function wireSiteSearchForm(form, box) {
  box.results.addEventListener("click", (event) => {
    const player = event.target.closest("a[data-player]");
    const chip = event.target.closest(".site-search-recent-chip");
    if (event.target.closest("a[data-player], .site-search-review, .site-search-checklist")) saveSiteSearchRecent(box.input.value);
    if (player && event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
      event.preventDefault();
      openSiteSearchPlayer(box, player.dataset.player);
    } else if (chip) {
      box.input.value = chip.textContent;
      saveSiteSearchRecent(chip.textContent);
      runSiteSearch(box);
    } else if (event.target.closest(".site-search-recent-clear")) {
      clearSiteSearchRecent();
      box.results.innerHTML = "";
      box.input.focus();
    } else if (event.target.closest(".site-search-back")) {
      leaveSiteSearchPlayer(box);
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(box.timer);
    saveSiteSearchRecent(box.input.value);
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
  box.input.value = new URLSearchParams(location.search).get("q") || "";
  showSiteSearchFromUrl(box);
  window.addEventListener("popstate", () => showSiteSearchFromUrl(box));
}

// The page's address is its state: ?player= shows that player's cards, otherwise ?q='s results
// (with no query, the recent searches).
function showSiteSearchFromUrl(box) {
  const params = new URLSearchParams(location.search);
  const player = params.get("player");
  if (player) {
    showSiteSearchPlayer(box, player);
  } else if (box.view === "player") {
    restoreSiteSearchResults(box);
  } else if (box.input.value.trim()) {
    runSiteSearch(box);
  } else {
    box.results.innerHTML = renderSiteSearchRecent();
  }
}

//********************************* Recent searches **********************************
// This browser's last few searches, kept a week, shown while the box is empty. Storage that's
// unavailable (private browsing, full) just means no list; the search itself never depends on it.

function readSiteSearchRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(SITE_SEARCH_RECENT_KEY) || "[]");
    const since = Date.now() - SITE_SEARCH_RECENT_MAX_AGE_MS;
    return Array.isArray(list)
      ? list.filter((entry) => typeof entry?.q === "string" && entry.at > since).slice(0, SITE_SEARCH_RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

// Puts a search at the front; a repeat (any case) moves up rather than appearing twice.
function saveSiteSearchRecent(query) {
  const q = query.trim();
  if (!q) return;
  const list = [{ q, at: Date.now() },
    ...readSiteSearchRecent().filter((entry) => entry.q.toLowerCase() !== q.toLowerCase())].slice(0, SITE_SEARCH_RECENT_LIMIT);
  try {
    localStorage.setItem(SITE_SEARCH_RECENT_KEY, JSON.stringify(list));
  } catch {
    // Storage full or unavailable: the list just isn't kept
  }
}

function clearSiteSearchRecent() {
  try {
    localStorage.removeItem(SITE_SEARCH_RECENT_KEY);
  } catch {
    // Unavailable storage holds nothing to clear
  }
}

// "Recent searches" with Clear on the right, then a chip per search; nothing when there are none.
function renderSiteSearchRecent() {
  const recent = readSiteSearchRecent();
  if (!recent.length) return "";
  const chips = recent.map((entry) => `
    <li><button type="button" class="site-search-recent-chip">${escapeHtml(entry.q)}</button></li>`).join("");
  return `
    <div class="site-search-recent-head">
      <h2 class="site-search-section">Recent searches</h2>
      <button type="button" class="site-search-recent-clear" aria-label="Clear recent searches">Clear</button>
    </div>
    <ul class="site-search-recent">${chips}</ul>`;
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

// { names, counts: Map(name -> cards) }, fetched once per page. A failure gives no players.
function loadSiteSearchPlayers() {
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
// then every word a prefix (Marc Bureau), then the rest; most cards first within each. Combo names
// ("A / B") get no row: the build counts their cards in each player's total.
async function matchingSiteSearchPlayers(query) {
  const words = siteSearchWords(query);
  const { names, counts } = await loadSiteSearchPlayers();
  const rank = (nameWords) => (words.every((word) => nameWords.includes(word)) ? 2
    : words.every((word) => nameWords.some((w) => w.startsWith(word))) ? 1 : 0);
  return names.filter((name) => !name.includes("/"))
    .map((name) => ({ name, words: siteSearchWords(name), cards: counts.get(name) || 0 }))
    .filter((player) => words.length && words.every((word) => player.words.join(" ").includes(word)))
    .map((player) => ({ ...player, rank: rank(player.words) }))
    .sort((a, b) => (b.rank - a.rank) || (b.cards - a.cards) || a.name.localeCompare(b.name))
    .slice(0, SITE_SEARCH_PLAYER_LIMIT);
}

// { sets, players, reviews, total } for a query, or null when the review index can't load.
async function searchSiteReviews(query) {
  const [sets, players, pagefind, manifest] = await Promise.all([matchingSiteSearchSets(query),
    matchingSiteSearchPlayers(query), loadSiteSearchIndex(), loadReviewLinks()]);
  if (!pagefind) return null;
  const search = await pagefind.search(query);
  const pages = await Promise.all(search.results.slice(0, SITE_SEARCH_LIMIT).map((result) => result.data()));
  // One list of set reviews: sets named by the query first (with Pagefind's excerpt when it found that page
  // too), then the rest of Pagefind's. A named set past the loaded pages may already be in the total.
  const byUrl = new Map(pages.map((page) => [page.url, page]));
  const named = sets.map((set) => {
    const url = `/reviews/${encodeURIComponent(set.seoURLSlug)}/`;
    const page = byUrl.get(url);
    byUrl.delete(url);
    return { url, title: set.setName, excerpt: page?.excerpt || "", indexed: Boolean(page) };
  });
  const rest = [...byUrl.values()].map((page) => ({ url: page.url, title: page.meta.title || page.url, excerpt: page.excerpt }));
  const unindexed = search.results.length > pages.length ? 0 : named.filter((review) => !review.indexed).length;
  // A set whose checklist page has cards (the manifest's checklist flag) also links to it.
  const withChecklist = new Set(manifest.filter((set) => set.checklist && set.seoURLSlug)
    .map((set) => `/reviews/${encodeURIComponent(set.seoURLSlug)}/`));
  const reviews = [...named, ...rest].map((review) =>
    (withChecklist.has(review.url) ? { ...review, checklistUrl: `${review.url}checklist/` } : review));
  return { players, reviews, total: search.results.length + unindexed };
}

// Keeps ?q= in step with the page's box, so a search can be shared or reloaded.
function setSiteSearchQueryParam(query) {
  const url = new URL(location.href);
  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");
  url.searchParams.delete("player");
  history.replaceState(null, "", url);
}

async function runSiteSearch(box) {
  const query = box.input.value.trim();
  const run = ++box.run;
  box.view = "results";
  box.saved = null;
  if (box.syncUrl) setSiteSearchQueryParam(query);
  if (!query) {
    box.status.textContent = "";
    box.results.innerHTML = renderSiteSearchRecent();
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
  if (!total) return `No set reviews match "${query}".`;
  const count = `${total} set review${total === 1 ? "" : "s"} match${total === 1 ? "es" : ""} "${query}"`;
  return total > reviews.length ? `${count}. Showing the top ${reviews.length}.` : `${count}.`;
}

// An excerpt cut off mid-sentence gets a closing ellipsis (styles.css); one ending a sentence doesn't ("card.…").
function siteSearchExcerptClass(excerpt) {
  const text = excerpt.replace(/<[^>]*>/g, "").trim();
  return /[.!?]["'’”)]?$/.test(text) ? "site-search-excerpt" : "site-search-excerpt site-search-excerpt-cut";
}

// Players (a short list), then Set Reviews; a section with nothing in it is left out. Pagefind escapes the
// excerpt itself and adds only <mark> around the matches, so it's inserted as HTML.
function renderSiteSearchResults({ players, reviews }) {
  const playerRows = players.map((player) => `
    <li class="site-search-player"><a href="/siteSearch.html?player=${encodeURIComponent(player.name)}"
      data-player="${escapeHtml(player.name)}">${escapeHtml(player.name)}</a>
      <span class="site-search-count">${player.cards} card${player.cards === 1 ? "" : "s"}</span></li>`).join("");
  const reviewRows = reviews.map((review) => `
    <li class="site-search-result">
      <a class="site-search-review" href="${escapeHtml(review.url)}">${escapeHtml(review.title)}</a>
      ${review.excerpt ? `<p class="${siteSearchExcerptClass(review.excerpt)}">${review.excerpt}</p>` : ""}
      ${review.checklistUrl ? `<a class="site-search-checklist" href="${escapeHtml(review.checklistUrl)}">Checklist<span
        class="visually-hidden"> for ${escapeHtml(review.title)}</span></a>` : ""}
    </li>`).join("");
  return (playerRows ? `<h2 class="site-search-section">Players</h2><ul class="site-search-players">${playerRows}</ul>` : "")
    + (reviewRows ? `<h2 class="site-search-section">Set Reviews</h2><ol class="site-search-results">${reviewRows}</ol>` : "");
}

//********************************* A player's cards **********************************

// The player's card: its name, or one part of a combo ("Pavel Bure / Kevin Stevens"), is theirs. The build's
// count uses the same rule, so the list matches the number on the player's row.
function isSiteSearchPlayerCard(cardName, player) {
  return typeof cardName === "string" && cardName.split("/").some((part) => part.trim() === player);
}

// Every checklist card (player-cards.json); null when it's missing, so the Lambda is asked instead.
function loadSiteSearchCards() {
  siteSearchCards ||= fetch(SITE_SEARCH_CARDS_URL)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (data && Array.isArray(data.sets) && Array.isArray(data.cards) ? data : null))
    .catch(() => null);
  return siteSearchCards;
}

// [{ setName, year, blogCat, setID, cards }] for one player, a set per entry in the file's order (A to Z).
async function siteSearchPlayerCards(player) {
  const data = await loadSiteSearchCards();
  if (data) {
    const bySet = new Map();
    for (const [index, cardNumberDisplay, playerName, notes, , insertSetName] of data.cards) {
      if (!isSiteSearchPlayerCard(playerName, player)) continue;
      if (!bySet.has(index)) bySet.set(index, { ...data.sets[index], cards: [] });
      bySet.get(index).cards.push({ cardNumberDisplay, playerName, notes, insertSetName });
    }
    return [...bySet.values()];
  }
  const response = await fetch(`${PLAYER_SEARCH_API_URL}?q=${encodeURIComponent(player)}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { results } = await response.json();
  return (results || []).map((set) => ({ ...set, cards: (set.cards || []).filter((card) =>
    isSiteSearchPlayerCard(card.playerName, player)) })).filter((set) => set.cards.length);
}

// On the page a player gets their own address (?player=), so the browser's Back returns to the results.
function openSiteSearchPlayer(box, player) {
  if (box.syncUrl) {
    const url = new URL(location.href);
    url.searchParams.set("player", player);
    history.pushState({ siteSearchPlayer: true }, "", url);
  }
  showSiteSearchPlayer(box, player);
}

async function showSiteSearchPlayer(box, player) {
  const run = ++box.run;
  clearTimeout(box.timer);
  if (box.view === "results") {
    box.saved = box.results.innerHTML.trim() ? { html: box.results.innerHTML, status: box.status.textContent, player } : null;
  }
  box.view = "player";
  box.results.innerHTML = renderSiteSearchPlayer(player, []);
  box.status.textContent = "";
  const done = showSpinner(); // helper.js
  try {
    const sets = await siteSearchPlayerCards(player);
    if (run !== box.run) return;
    const cards = sets.reduce((total, set) => total + set.cards.length, 0);
    box.results.innerHTML = renderSiteSearchPlayer(player, sets);
    box.status.textContent = cards
      ? `${cards} card${cards === 1 ? "" : "s"} in ${sets.length} set${sets.length === 1 ? "" : "s"}.`
      : `No cards found for ${player}.`;
    applyReviewLinks(); // helper.js: the set links become /reviews/<slug>/
  } catch (error) {
    console.log("Player cards error:", error);
    if (run === box.run) box.status.textContent = "Something went wrong loading those cards. Please try again.";
  } finally {
    done();
  }
  if (run === box.run) box.results.querySelector(".site-search-back").focus();
}

// Back: on the page after a player click, the browser's own Back (popstate restores the results).
function leaveSiteSearchPlayer(box) {
  if (box.syncUrl && history.state?.siteSearchPlayer) {
    history.back();
    return;
  }
  if (box.syncUrl) {
    const url = new URL(location.href);
    url.searchParams.delete("player");
    history.replaceState(null, "", url);
  }
  restoreSiteSearchResults(box);
}

// The results the player replaced, with focus back on their link; a deep link (?player=) has none, so it searches.
function restoreSiteSearchResults(box) {
  const { saved } = box;
  if (!saved) {
    runSiteSearch(box);
    return;
  }
  box.run++;
  box.view = "results";
  box.saved = null;
  box.results.innerHTML = saved.html;
  box.status.textContent = saved.status;
  box.results.querySelector(`a[data-player="${CSS.escape(saved.player)}"]`)?.focus();
}

// The Back button and the player's name, then a group per set: the set (its review link, or a note that
// it's not reviewed yet) and the cards, combos whole, rookie cards' "RC" called out in red.
function renderSiteSearchPlayer(player, sets) {
  const groups = sets.map((set) => {
    const pageName = set.year && set.blogCat ? getPageNameForYear(set.blogCat, set.year) : null; // helper.js
    const setParam = set.setID ? `&setID=${encodeURIComponent(set.setID)}` : "";
    const href = pageName ? `/waxReviews.html?year=${encodeURIComponent(set.year)}&pageName=${encodeURIComponent(pageName)}`
      + `&blogCat=${encodeURIComponent(set.blogCat)}${setParam}` : null;
    const heading = href
      ? `<a href="${escapeHtml(href)}" data-review-setid="${escapeHtml(set.setID || "")}" data-review-cat="${escapeHtml(set.blogCat)}"
          data-review-year="${escapeHtml(set.year)}">${escapeHtml(set.setName)}</a>`
      : `${escapeHtml(set.setName)} <span class="player-search-no-review">(set not reviewed)</span>`;
    const rows = set.cards.map((card) => {
      const insert = card.insertSetName ? ` — ${escapeHtml(card.insertSetName)}` : "";
      const notesClass = /\bRC\b/.test(card.notes || "") ? "player-search-card-notes player-search-card-notes-rc"
        : "player-search-card-notes";
      const notes = card.notes ? ` <span class="${notesClass}">${escapeHtml(card.notes)}</span>` : "";
      return `<li>${escapeHtml(card.cardNumberDisplay)} ${escapeHtml(card.playerName)}${insert}${notes}</li>`;
    }).join("");
    return `
      <div class="player-search-group">
        <h3 class="player-search-set-name">${heading}</h3>
        <ul class="player-search-card-list">${rows}</ul>
      </div>`;
  }).join("");
  return `<button type="button" class="site-search-back">&larr; Back to results</button>
    <h2 class="site-search-section">${escapeHtml(player)}</h2>${groups}`;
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
        <h2 id="siteSearchDrawerTitle" class="visually-hidden">Search for players or sets</h2>
        <div class="site-search-drawer-head">
          <search class="site-search-drawer-search">
            <form id="siteSearchDrawerForm" class="site-search-box">
              <label class="visually-hidden" for="siteSearchDrawerInput">Search for players or sets</label>
              ${NAV_SEARCH_ICON}
              <input type="search" id="siteSearchDrawerInput" name="q" placeholder="Search for players or sets" autocomplete="off"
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
  // composedPath(), fixed at dispatch: a player or Back click has already replaced (detached) its target.
  dialog.addEventListener("click", (event) => { if (!event.composedPath().includes(sheet)) closeSiteSearchDrawer(); });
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
  // An empty box shows the recent searches, fresh each time (another tab may have added or cleared them).
  if (!drawer.box.input.value.trim() && drawer.box.view === "results") drawer.box.results.innerHTML = renderSiteSearchRecent();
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
