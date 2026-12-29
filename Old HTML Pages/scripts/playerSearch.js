/** playerSearch.js - searches Checklists by player name
 * (searchPlayerName Lambda), rendering results grouped by set with a
 * link back to each set's review on waxReviews.html. */

const PLAYER_SEARCH_API_URL = "https://evlsyozjb0.execute-api.us-east-2.amazonaws.com/dev";

// Each build writes Player Search's data (tools/generateReviewPages), so searching needs no Lambda and no
// Checklists scan; the API is the fallback when they're missing (a local checkout).
const PLAYER_NAMES_URL = "/reviews/player-names.json";
const PLAYER_CARDS_URL = "/reviews/player-cards.json";

// Type-ahead index: every player name and its card count (player-names.json, else ?namesOnly=1), kept in
// localStorage for 30 minutes. The promise is shared, so the load prefetch and first keystroke never fetch twice.
const PLAYER_NAME_INDEX_STORAGE_KEY = "playerNameIndexCache3";   // "3": now from the build's file
const PLAYER_NAME_INDEX_TTL_MS = 30 * 60 * 1000;
let playerNameIndexPromise = null;

// { names, counts: Map(name -> cards) }; a response without counts (an older Lambda) counts every name as 0.
function playerNameIndexFrom(names, counts) {
  const list = Array.isArray(names) ? names : [];
  const tally = Array.isArray(counts) ? counts : [];
  return { names: list, counts: new Map(list.map((name, i) => [name, tally[i] || 0])) };
}

function readCachedPlayerNameIndex() {
  try {
    const cached = JSON.parse(localStorage.getItem(PLAYER_NAME_INDEX_STORAGE_KEY) || "null");
    if (cached && Array.isArray(cached.names) && Date.now() - cached.fetchedAt < PLAYER_NAME_INDEX_TTL_MS) {
      return playerNameIndexFrom(cached.names, cached.counts);
    }
  } catch {
    // Corrupt/unreadable cache - fall through to a real fetch
  }
  return null;
}

function writeCachedPlayerNameIndex(names, counts) {
  try {
    localStorage.setItem(PLAYER_NAME_INDEX_STORAGE_KEY, JSON.stringify({ names, counts, fetchedAt: Date.now() }));
  } catch {
    // Storage full/unavailable (e.g. private browsing) - not fatal
  }
}

function loadPlayerNameIndex() {
  if (!playerNameIndexPromise) {
    const cached = readCachedPlayerNameIndex();
    if (cached) {
      playerNameIndexPromise = Promise.resolve(cached);
    } else {
      const fromApi = () => fetch(`${PLAYER_SEARCH_API_URL}?namesOnly=1`)
        .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)));
      playerNameIndexPromise = fetch(PLAYER_NAMES_URL)
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => (data && Array.isArray(data.playerNames) ? data : fromApi()), fromApi)
        .then((data) => {
          writeCachedPlayerNameIndex(data.playerNames || [], data.playerCounts || []);
          return playerNameIndexFrom(data.playerNames, data.playerCounts);
        })
        .catch((err) => {
          console.log("Player name index fetch failed:", err);
          playerNameIndexPromise = null; // allow a retry on the next call
          return playerNameIndexFrom([], []);
        });
    }
  }
  return playerNameIndexPromise;
}

// Every card for searching in the browser (player-cards.json), fetched once per page load at low priority, since
// the page prefetches it before anyone searches; null when it's missing, so the search falls back to the API.
let playerCardsPromise = null;
function loadPlayerCards() {
  playerCardsPromise ||= fetch(PLAYER_CARDS_URL, { priority: "low" })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (data && Array.isArray(data.sets) && Array.isArray(data.cards) ? data : null))
    .catch(() => null);
  return playerCardsPromise;
}

// What searchPlayerName's ?q= returns, from player-cards.json: a case-insensitive substring match on the
// player's name, one result per set (in the file's order: A to Z), its matching cards in the file's order.
function searchPlayerCards(data, query) {
  const needle = query.toLowerCase();
  const bySet = new Map();
  for (const [index, cardNumberDisplay, playerName, notes, type, insertSetName, sortIndex] of data.cards) {
    if (typeof playerName !== "string" || !playerName.toLowerCase().includes(needle)) continue;
    if (!bySet.has(index)) bySet.set(index, { ...data.sets[index], cards: [] });
    bySet.get(index).cards.push({ cardNumberDisplay, playerName, notes, type, insertSetName, sortIndex });
  }
  return { query, results: [...bySet.values()] };
}

let currentSuggestions = [];
let activeSuggestionIndex = -1;
let suggestionAnnounceTimer;

// Says text through the page's polite status region (#playerSearchStatus), the one place screen readers hear updates.
function announcePlayerSearch(text) {
  const status = document.getElementById("playerSearchStatus");
  if (status) status.textContent = text;
}

// The input is the combobox: aria-expanded mirrors the list, and the highlighted option is cleared whenever it changes.
function setSuggestionsExpanded(expanded) {
  const input = document.getElementById("playerSearchInput");
  input.setAttribute("aria-expanded", String(expanded));
  input.removeAttribute("aria-activedescendant");
}

function renderSuggestions(matches) {
  const list = document.getElementById("playerSearchSuggestions");
  currentSuggestions = matches;
  activeSuggestionIndex = -1;
  clearTimeout(suggestionAnnounceTimer);

  if (matches.length === 0) {
    list.style.display = "none";
    list.innerHTML = "";
    setSuggestionsExpanded(false);
    return;
  }

  list.innerHTML = matches.map((name, i) =>
    `<li class="player-search-suggestion" role="option" aria-selected="false" id="player-search-suggestion-${i}">${escapeHtml(name)}</li>`
  ).join("");
  list.style.display = "block";
  setSuggestionsExpanded(true);
  // Only once typing pauses, so a screen reader isn't handed a new count on every keystroke.
  suggestionAnnounceTimer = setTimeout(() => announcePlayerSearch(
    `${matches.length} suggestion${matches.length === 1 ? "" : "s"}. Use the up and down arrows to choose.`), 600);
}

function hideSuggestions() {
  const list = document.getElementById("playerSearchSuggestions");
  list.style.display = "none";
  list.innerHTML = "";
  currentSuggestions = [];
  activeSuggestionIndex = -1;
  clearTimeout(suggestionAnnounceTimer);
  setSuggestionsExpanded(false);
}

// Fills the box only; the search runs when the button is clicked (or Enter submits the form).
function selectSuggestion(name) {
  const input = document.getElementById("playerSearchInput");
  input.value = name;
  hideSuggestions();
  input.focus();
}

// Highlights suggestion `activeSuggestionIndex + delta` (wrapping),
// used by the ArrowUp/ArrowDown keydown handling in
// initPlayerSearchTypeahead() below.
function moveSuggestionActive(delta) {
  if (currentSuggestions.length === 0) return;
  activeSuggestionIndex = (activeSuggestionIndex + delta + currentSuggestions.length) % currentSuggestions.length;
  document.querySelectorAll(".player-search-suggestion").forEach((el, i) => {
    el.classList.toggle("active", i === activeSuggestionIndex);
    el.setAttribute("aria-selected", String(i === activeSuggestionIndex));
  });
  const activeId = `player-search-suggestion-${activeSuggestionIndex}`;
  // Focus stays in the input; aria-activedescendant tells a screen reader which option the arrows reached
  document.getElementById("playerSearchInput").setAttribute("aria-activedescendant", activeId);
  document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
}

// Ranks a matched player name for relevance to `query` (lower is
// better) - otherwise names.filter().slice(8) would just take the
// first 8 alphabetically, burying an exact player like "Wayne Gretzky"
// under multi-player combo cards ("Brett Hull / Wayne Gretzky") that
// happen to sort earlier but are a weaker match.
function rankPlayerNameMatch(nameLower, query) {
  if (nameLower === query) return 0;

  const words = nameLower.split(/[^a-z0-9]+/);
  if (words.includes(query)) return 1;
  if (nameLower.startsWith(query)) return 2;
  if (words.some((word) => word.startsWith(query))) return 3;
  return 4;
}

async function onPlayerSearchInputChanged() {
  const input = document.getElementById("playerSearchInput");
  const query = input.value.trim().toLowerCase();

  if (query.length < 2) {
    hideSuggestions();
    return;
  }

  const { names, counts } = await loadPlayerNameIndex();
  // The input may have changed (or emptied) while the very first
  // index fetch was still in flight - don't render a stale result.
  if (input.value.trim().toLowerCase() !== query) return;

  // Match quality, then single players before combo cards ("Nick Suzuki / Cole Caufield"), then more
  // cards first (Cole Caufield before Jay Caufield), then the shorter name.
  const matches = names
    .filter((name) => name.toLowerCase().includes(query))
    .sort((a, b) => {
      const rankDiff = rankPlayerNameMatch(a.toLowerCase(), query) - rankPlayerNameMatch(b.toLowerCase(), query);
      if (rankDiff !== 0) return rankDiff;
      const comboDiff = Number(a.includes("/")) - Number(b.includes("/"));
      if (comboDiff !== 0) return comboDiff;
      const countDiff = (counts.get(b) || 0) - (counts.get(a) || 0);
      if (countDiff !== 0) return countDiff;
      if (a.length !== b.length) return a.length - b.length;
      return a.localeCompare(b);
    })
    .slice(0, 8);

  renderSuggestions(matches);
}

// Wires the type-ahead dropdown to #playerSearchInput. Call once on
// page load.
function initPlayerSearchTypeahead() {
  const input = document.getElementById("playerSearchInput");
  const list = document.getElementById("playerSearchSuggestions");
  if (!input || !list) return;

  input.addEventListener("input", onPlayerSearchInputChanged);

  input.addEventListener("keydown", (e) => {
    if (list.style.display === "none") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSuggestionActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSuggestionActive(-1);
    } else if (e.key === "Enter") {
      if (activeSuggestionIndex >= 0) {
        e.preventDefault();
        selectSuggestion(currentSuggestions[activeSuggestionIndex]);
      }
      // else: let the form's own submit handler run the typed query
    } else if (e.key === "Escape") {
      hideSuggestions();
    }
  });

  list.addEventListener("click", (e) => {
    const li = e.target.closest(".player-search-suggestion");
    if (li) selectSuggestion(li.textContent);
  });

  document.addEventListener("click", (e) => {
    if (list.style.display !== "none" && !input.contains(e.target) && !list.contains(e.target)) {
      hideSuggestions();
    }
  });
}

function renderPlayerSearchMessage(message) {
  const container = document.getElementById("playerSearchResults");
  container.innerHTML = `<p class="player-search-message">${escapeHtml(message)}</p>`;
  announcePlayerSearch(message);
}

function renderPlayerSearchResults(query, results) {
  const container = document.getElementById("playerSearchResults");

  if (results.length === 0) {
    renderPlayerSearchMessage(`No sets found with a player matching "${query}".`);
    return;
  }

  const groups = results.map((result) => {
    const pageName = (result.year && result.blogCat)
      ? getPageNameForYear(result.blogCat, result.year)
      : null;
    // setID opens that exact set in a multi-set year (waxReviews.html would
    // otherwise open the top-rated one); a response without it still links.
    const setParam = result.setID ? `&setID=${encodeURIComponent(result.setID)}` : "";
    const href = pageName
      ? `/waxReviews.html?year=${encodeURIComponent(result.year)}&pageName=${encodeURIComponent(pageName)}&blogCat=${encodeURIComponent(result.blogCat)}${setParam}`
      : null;

    const setHeading = href
      ? `<a href="${escapeHtml(href)}" data-review-setid="${escapeHtml(result.setID || "")}" data-review-cat="${escapeHtml(result.blogCat)}" data-review-year="${escapeHtml(result.year)}">${escapeHtml(result.setName)}</a>`
      : `${escapeHtml(result.setName)} <span class="player-search-no-review">(set not reviewed)</span>`;

    const cardRows = result.cards.map((card) => {
      const insertNote = card.insertSetName ? ` — ${escapeHtml(card.insertSetName)}` : "";
      // "RC" (Rookie Card) is the most sought-after marker in notes -
      // called out visually instead of blending in with other markers
      // (UER, LL, VAR). \b avoids matching "RC" as a substring.
      const isRookieCard = card.notes && /\bRC\b/.test(card.notes);
      const notesClass = isRookieCard ? "player-search-card-notes player-search-card-notes-rc" : "player-search-card-notes";
      const noteSpan = card.notes ? ` <span class="${notesClass}">${escapeHtml(card.notes)}</span>` : "";
      return `<li>${escapeHtml(card.cardNumberDisplay)} ${escapeHtml(card.playerName)}${insertNote}${noteSpan}</li>`;
    }).join("");

    return `
      <div class="player-search-group">
        <h2 class="player-search-set-name"> ${setHeading}</h2>
        <ul class="player-search-card-list">${cardRows}</ul>
      </div>
    `;
  }).join("");

  const cardCount = results.reduce((total, result) => total + result.cards.length, 0);
  const cardWord = cardCount === 1 ? "card" : "cards";
  const summary = `Found ${cardCount} ${query} ${cardWord}`;
  container.innerHTML = `
    <p class="player-search-summary">Found ${cardCount} <em>${escapeHtml(query)}</em> ${cardWord}:</p>
    ${groups}
  `;
  announcePlayerSearch(`${summary}.`);
  applyReviewLinks(); // helper.js
}

async function runPlayerSearch(rawQuery) {
  const query = (rawQuery || "").trim();

  if (query.length < 2) {
    renderPlayerSearchMessage("Enter at least 2 characters to search.");
    return;
  }

  // Keep the search shareable/bookmarkable without a full page reload.
  const url = new URL(window.location.href);
  url.searchParams.set("q", query);
  history.replaceState(null, "", url);

  // The build's card file is searched in the browser; only without it does the Lambda's slow Scan run.
  document.getElementById("playerSearchResults").innerHTML = "";
  const hideSpinner = showSpinner(); // helper.js

  try {
    const cards = await loadPlayerCards();
    if (cards) {
      const local = searchPlayerCards(cards, query);
      renderPlayerSearchResults(local.query, local.results);
      return;
    }
    const response = await fetch(`${PLAYER_SEARCH_API_URL}?q=${encodeURIComponent(query)}`);
    const data = await response.json();

    if (!response.ok) {
      renderPlayerSearchMessage(data.error || "Something went wrong with that search - please try again.");
      return;
    }

    renderPlayerSearchResults(data.query, data.results || []);
  } catch (err) {
    console.error("Player search failed:", err);
    renderPlayerSearchMessage("Something went wrong with that search - please try again.");
  } finally {
    hideSpinner();
  }
}
