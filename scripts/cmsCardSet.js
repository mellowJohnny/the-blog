

/** CMS create/update/delete functions for card set reviews. Split from
 * the old cms.js monolith - see cmsBlog.js (blog posts) and
 * cmsImageBrowser.js/cmsFormUI.js (shared image-picker/form helpers). */

// Where a set's header/footer image names live (a set stores the name, e.g. "v2/x.webp", under this base).
const CARD_SET_IMAGE_BASE = "https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/img/cards/";

/** The Header/Footer Browse buttons: the image browser, with a new upload resized for its slot
 * ("header" or "footer") by processCardSetImage() in cmsImageProcessor.js. A pick or upload fills the
 * field and refreshes its preview. */
function browseCardSetImage(fieldId, slot) {
  openImageBrowser(fieldId, (fileName) => {
    document.getElementById(fieldId).value = fileName;
    showCardSetImagePreview(fieldId);
  }, "img/cards/", (file) => processCardSetImage(file, slot));
}

/** Shows the field's image under it (#<fieldId>Preview), or hides it when empty or the name doesn't load. */
function showCardSetImagePreview(fieldId) {
  const img = document.getElementById(`${fieldId}Preview`);
  if (!img) return;
  const name = document.getElementById(fieldId).value.trim();
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (!name) {
    img.hidden = true;
    img.removeAttribute("src");
    return;
  }
  img.src = CARD_SET_IMAGE_BASE + name;
}

// Typing or pasting a name updates its preview too.
document.addEventListener("DOMContentLoaded", () => {
  ["headerImgName", "footerImgName"].forEach((id) => {
    const field = document.getElementById(id);
    if (field) field.addEventListener("input", () => showCardSetImagePreview(id));
  });
});

//*------------------------------------------ Wax Pack link (type-ahead) --------------------------------------*
// A set can link to up to two packs in The Wax Museum (#waxPack, #waxPack2); the review opens them in a
// modal (wax.js). Each is stored as "<year>-<packKey>" in its hidden input; the visible <id>Search field
// only searches and shows the name. Every function takes the field's id, so both fields share them.

const CARD_SET_WAX_PACKS_URL = "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod"; // getWaxPacks
const WAX_PACK_FIELDS = ["waxPack", "waxPack2"];
let waxPackIndexPromise = null;
const waxPackPicker = {};   // per field: { suggestions, active }
const waxPackState = (id) => (waxPackPicker[id] ||= { suggestions: [], active: -1 });

const waxPackKey = (pack) => `${pack.year}-${pack.packKey}`;
// Pack names usually start with their season ("1990-91 Bowman"); the year is added only when one doesn't.
const waxPackLabel = (pack) => String(pack.name).startsWith(String(pack.year)) ? pack.name : `${pack.name} (${pack.year})`;

// Every pack, fetched once per page; a failed fetch clears the promise so the next keystroke retries.
function loadWaxPackIndex() {
  if (!waxPackIndexPromise) {
    waxPackIndexPromise = fetch(CARD_SET_WAX_PACKS_URL)
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((packs) => (Array.isArray(packs) ? packs : []).filter((pack) => pack.packKey && pack.name))
      .catch((err) => {
        console.log("Wax pack index fetch failed:", err);
        waxPackIndexPromise = null;
        return [];
      });
  }
  return waxPackIndexPromise;
}

// The note under the field says which pack the set links to, so a half-typed search isn't mistaken for one.
function showWaxPackNote(id, text) {
  const note = document.getElementById(`${id}Note`);
  if (note) note.textContent = text;
}

// Sets a field's stored key and shows its pack's name (or the bare key, if that pack has since been deleted).
function setWaxPackField(key, id = "waxPack") {
  const search = document.getElementById(`${id}Search`);
  if (!search) return;
  document.getElementById(id).value = key;
  if (!key) {
    search.value = "";
    showWaxPackNote(id, "No wax pack linked.");
    return;
  }
  search.value = key;
  showWaxPackNote(id, `Links to ${key}.`);
  loadWaxPackIndex().then((packs) => {
    const pack = packs.find((item) => waxPackKey(item) === key);
    if (!pack || document.getElementById(id).value !== key) return;
    search.value = waxPackLabel(pack);
    showWaxPackNote(id, `Links to ${waxPackLabel(pack)}.`);
  });
}

function renderWaxPackSuggestions(id, matches) {
  const list = document.getElementById(`${id}Suggestions`);
  const state = waxPackState(id);
  state.suggestions = matches;
  state.active = -1;
  list.innerHTML = "";
  if (matches.length === 0) {
    list.style.display = "none";
    return;
  }
  matches.forEach((pack, i) => {
    const li = document.createElement("li");
    li.className = "checklist-typeahead-suggestion";
    li.setAttribute("role", "option");
    li.id = `${id}-suggestion-${i}`;
    li.dataset.index = i;
    li.textContent = waxPackLabel(pack);
    list.appendChild(li);
  });
  list.style.display = "block";
}

function hideWaxPackSuggestions(id) {
  const list = document.getElementById(`${id}Suggestions`);
  list.style.display = "none";
  list.innerHTML = "";
  Object.assign(waxPackState(id), { suggestions: [], active: -1 });
}

function moveWaxPackActive(id, delta) {
  const state = waxPackState(id);
  if (state.suggestions.length === 0) return;
  state.active = (state.active + delta + state.suggestions.length) % state.suggestions.length;
  document.querySelectorAll(`#${id}Suggestions .checklist-typeahead-suggestion`).forEach((el, i) => {
    el.classList.toggle("active", i === state.active);
  });
  document.getElementById(`${id}-suggestion-${state.active}`)?.scrollIntoView({ block: "nearest" });
}

function selectWaxPackSuggestion(id, pack) {
  hideWaxPackSuggestions(id);
  setWaxPackField(waxPackKey(pack), id);
}

// Typing starts a new search, so the old link is dropped until a pack is picked from the list.
async function onWaxPackSearchInput(id) {
  const input = document.getElementById(`${id}Search`);
  const query = input.value.trim().toLowerCase();
  document.getElementById(id).value = "";
  showWaxPackNote(id, query ? "Pick a pack from the list to link it." : "No wax pack linked.");
  if (query.length < 2) {
    hideWaxPackSuggestions(id);
    return;
  }
  const packs = await loadWaxPackIndex();
  if (input.value.trim().toLowerCase() !== query) return;   // the field moved on while the index loaded

  const matches = packs
    .filter((pack) => waxPackLabel(pack).toLowerCase().includes(query))
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(query);
      const bStarts = b.name.toLowerCase().startsWith(query);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.year - b.year || a.name.localeCompare(b.name);
    });
  renderWaxPackSuggestions(id, matches);   // every match: the list scrolls (max-height in .checklist-typeahead-suggestions)
}

// Wires one Wax Pack field: typing, keys, list clicks, click-outside and its Clear button.
function initWaxPackField(id) {
  const input = document.getElementById(`${id}Search`);
  const list = document.getElementById(`${id}Suggestions`);
  if (!input || !list) return;
  const state = waxPackState(id);

  input.addEventListener("input", () => onWaxPackSearchInput(id));
  input.addEventListener("keydown", (e) => {
    if (list.style.display === "none") return;
    if (e.key === "ArrowDown") { e.preventDefault(); moveWaxPackActive(id, 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveWaxPackActive(id, -1); }
    else if (e.key === "Enter" && state.active >= 0) {
      e.preventDefault();
      selectWaxPackSuggestion(id, state.suggestions[state.active]);
    } else if (e.key === "Escape") hideWaxPackSuggestions(id);
  });
  list.addEventListener("click", (e) => {
    const li = e.target.closest(".checklist-typeahead-suggestion");
    if (li) selectWaxPackSuggestion(id, state.suggestions[Number(li.dataset.index)]);
  });
  document.addEventListener("click", (e) => {
    if (list.style.display !== "none" && !input.contains(e.target) && !list.contains(e.target)) hideWaxPackSuggestions(id);
  });
  document.getElementById(`${id}Clear`)?.addEventListener("click", () => {
    hideWaxPackSuggestions(id);
    setWaxPackField("", id);
  });
}

document.addEventListener("DOMContentLoaded", () => WAX_PACK_FIELDS.forEach(initWaxPackField));

//*------------------------------------------ Create New Card Set --------------------------------------*

  /**
   * Creates a new card set review - called from wlcms.html, hits the
   * createCardSet API.
   */

  // NOTE: We don't pass in the textarea content from the form anymore, we call the TinyMCE API to get it
  async function createCardSet(blogStatus, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, headerImgName, footerImgName, mfg, blogCat, printRun, keyRookies, retailPrice, waxPack, waxPack2) {

  // Basic client-side validation - setName and year are marked required in
  // the HTML, but the Submit button is type="button" (not type="submit"),
  // so native HTML5 required validation never actually fires; enforce it here instead
  if (!setName || !setName.trim()) {
    await cmsAlert("Set Name is required.");
    document.getElementById("setName").focus();
    return;
  }
  // Saved trimmed: a stray space would stop the set matching its checklist (looked up by exact name).
  // Only here: the name is part of the set's key, so an edit can't change it.
  setName = setName.trim();

  if (!year || !String(year).trim()) {
    await cmsAlert("Release Year is required.");
    document.getElementById("year").focus();
    return;
  }

  const slugProblem = seoSlugProblem(seoURLSlug); // cmsFormUI.js
  if (slugProblem) {
    await cmsAlert(slugProblem);
    document.getElementById("seoURLSlug").focus();
    return;
  }

  // Call the Tiny API to fetch the content from the editor... stripped
  // of the noneditable-block markers the card-image-insert buttons add
  // (see stripEditorOnlyMarkup(), cmsFormUI.js) - editor-only, never saved.
  const tinyBody = stripEditorOnlyMarkup(tinymce.get("postBody").getContent());
  const tinyBodyText = tinymce.get("postBody").getContent({ format: "text" }).trim();

  // The untouched starter body (reviewStarterText, cmsFormUI.js) counts as empty
  if (!tinyBodyText || tinyBodyText === reviewStarterText) {
    await cmsAlert("Set Review Text is required.");
    tinymce.get("postBody").focus();
    return;
  }

  // Let's change the state of the button, now that we've clicked it...
  cmsButtonSubmit();

  // Now start a timer and change the button state to reflect the submit event, waiting X milliseconds
  // Because the timer is longer, usually, then the amount of time it takes to call the API (which then waits for the result)
  // this makes it look like the button is waiting for the modal to close first :-)
  cmsCreateButtonReset();

  const payload = {
    blogStatus,
    seoPageTitle: "", // no form field: blank gives the build's automatic title (reviewPageTitle(), helper.js)
    seoMetaDesc,
    seoURLSlug,
    seoTags,
    author,
    setName,
    size,
    subsets,
    stars,
    formats,
    year,
    postBody: tinyBody,
    mfg,
    headerImgName,
    footerImgName,
    blogCat,
    printRun,
    keyRookies,
    retailPrice,
    waxPack,
    waxPack2
  };

  // make API call to cardPost endpoint with parameters and use promises to get response
  getAuthToken().then(token => fetch("https://05uss9ffij.execute-api.us-east-2.amazonaws.com/dev", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": token },
    body: JSON.stringify(payload)
  }))
    .then(async response => {
      // Parse JSON safely
      let data;
      try {
        data = await response.json();
      } catch {
        await cmsAlert("Unexpected server response.");
        return;
      }

      // If Lambda returned an error status, show the error
      if (!response.ok) {
        // Lambda error format: { error: "...", details: "..." }
        const errMsg = data.error || data.message || "An unknown error occurred.";
        await cmsAlert(errMsg);
        return;
      }

      // SUCCESS: Lambda decides the message
      // Lambda always returns: { message: "..." }
      await cmsAlert(data.message || "Success, but no message returned from server.");
      window.location.href = "/cms/pickCardSet.html";
    })
    .catch(async error => {
      console.log("Create error:", error);
      await cmsAlert("Network error creating the card set.");
    });
}



//*------------------------------------------------- Update Card Set ----------------------------------------------- *

/**
 * Updates an existing card set review via the updateCardSet API.
 */

async function updateCardSet(blogStatus, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, headerImgName, footerImgName, mfg, printRun, keyRookies, retailPrice, waxPack, waxPack2)
{
  const slugProblem = seoSlugProblem(seoURLSlug); // cmsFormUI.js
  if (slugProblem) {
    await cmsAlert(slugProblem);
    document.getElementById("seoURLSlug").focus();
    return;
  }

  cmsButtonSubmit();
  cmsUpdateButtonReset();

  const tinyBody = stripEditorOnlyMarkup(tinymce.get("postBody").getContent());

  const payload = {
    blogStatus,
    seoPageTitle: "", // no form field: blank gives the build's automatic title (reviewPageTitle(), helper.js)
    seoMetaDesc,
    seoURLSlug,
    seoTags,
    author,
    setName,
    size,
    subsets,
    stars,
    formats,
    year,
    postBody: tinyBody,
    headerImgName,
    footerImgName,
    mfg,
    printRun,
    keyRookies,
    retailPrice,
    waxPack,
    waxPack2
  };

  getAuthToken().then(token => fetch("https://bb8yehibjb.execute-api.us-east-2.amazonaws.com/dev", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "Authorization": token },
    body: JSON.stringify(payload)
  }))
    .then(async response => {
      let data;
      try {
        data = await response.json();
      } catch {
        data = {};
      }

      let message;

      // Normalize all possible shapes
      if (typeof data === "string") {
        message = data;
      } else if (data.message) {
        message = data.message;
      } else if (data.error) {
        message = data.error;
      } else if (data.body) {
        try {
          const parsed = JSON.parse(data.body);
          message = parsed.message || parsed.error || data.body;
        } catch {
          message = data.body;
        }
      }

      // Only default to a positive message when the request actually
      // succeeded - an unrecognized error shape should never silently
      // read as "Update complete."
      if (!message) {
        message = response.ok
          ? "Update complete."
          : `Update failed (status ${response.status}).`;
      }

      await cmsAlert(message);

      // Only leave the page once the update is confirmed successful
      if (response.ok) {
        window.location.href = "/cms/pickCardSet.html";
      }
    })
    .catch(async error => {
      console.log("Update error:", error);
      await cmsAlert("Something went wrong updating the card set.");
    });
}


//* ---------------------------------------------------------------- Delete Card Set ------------------------------------------------------ *

/**
 * Deletes a card set review (confirmed first - irreversible). Cards'
 * key is setName+year, both required; setID also sent as a Lambda-side
 * safety check before deleting.
 */

async function deleteCardSet(setID, setName, year) {
  const ok = await cmsConfirm("Delete this card set? This cannot be undone.");
  if (!ok) return;

  const payload = {
    setID: setID,
    setName: setName,
    year: Number(year)
  };

  getAuthToken().then(token => fetch("https://8q5ly5ixej.execute-api.us-east-2.amazonaws.com/dev", { // deleteCardSetHandler API
    method: "DELETE",
    headers: { "Content-Type": "application/json", "Authorization": token },
    body: JSON.stringify(payload)
  }))
    .then(response => response.json())
    .then(async result => {
      await cmsAlert(result.message || "Card set deleted.");
      window.location.href = "/cms/pickCardSet.html";
    })
    .catch(async error => {
      console.log("Error deleting card set:", error);
      await cmsAlert("Error deleting card set.");
    });
}


/*********************************************************************************************
 ****************************************** Helper Functions *********************************
 *********************************************************************************************/


//********************************* The Card Sets list (pickCardSet.html) **********************************

const CARD_SET_LIST_URLS = {
  live: "https://tx7romovbd.execute-api.us-east-2.amazonaws.com/dev", // getCardSets API
  draft: "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev" // getStagedCardSets API
};
// Keyed by the pageName getPageNameForYear() (helper.js) gives a set's blogCat + year.
const CARD_SET_CATEGORIES = { classicWax: "Classic 80s", junkWax: "Junk Wax", mcd: "McDonald's", timmies: "Tim Hortons" };
const CARD_SET_PAGE = 25;
const cardSetList = { rows: [], shown: CARD_SET_PAGE, filters: { cat: "", q: "", season: "", status: "" } };

// One list as an array, whichever shape the Lambda wraps it in; null if it fails.
async function fetchCardSetList(url) {
  try {
    const token = await getAuthToken();
    const response = await fetch(url, { headers: { "Authorization": token } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (Array.isArray(data)) return data;
    if (typeof data.body === "string") return JSON.parse(data.body);
    if (Array.isArray(data.body)) return data.body;
    if (Array.isArray(data.Items)) return data.Items;
    return [];
  } catch (error) {
    console.log("Card set list error:", url, error);
    return null;
  }
}

// Live and draft sets as one sorted list: drafts first, then by year, then by name.
function cardSetRows(live, draft) {
  const row = (set, status) => {
    // Sets created before blogCat existed have none; a manufacturer means a regular set.
    const blogCat = set.blogCat || (set.mfg ? "reg" : "");
    const year = Number(set.year);
    const pageName = getPageNameForYear(blogCat, year);
    return { setID: set.setID, setName: set.setName || "(no name)", status, year, blogCat, pageName,
      season: year ? `${year}-${String(year + 1).slice(-2)}` : "", catLabel: CARD_SET_CATEGORIES[pageName] || "Other",
      hasChecklist: Boolean(set.hasChecklist) };
  };
  return [...(draft || []).map((s) => row(s, "draft")), ...(live || []).map((s) => row(s, "live"))]
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "draft" ? -1 : 1)
      || a.year - b.year || a.setName.localeCompare(b.setName));
}

async function initCardSetList() {
  const params = new URLSearchParams(location.search);
  Object.keys(cardSetList.filters).forEach((key) => { cardSetList.filters[key] = params.get(key) || ""; });

  const [live, draft] = await Promise.all([fetchCardSetList(CARD_SET_LIST_URLS.live), fetchCardSetList(CARD_SET_LIST_URLS.draft)]);
  cardSetList.rows = cardSetRows(live, draft);
  cardSetList.failed = [live === null && "live sets", draft === null && "draft sets"].filter(Boolean);

  const seasons = [...new Set(cardSetList.rows.map((r) => r.season).filter(Boolean))].sort();
  document.getElementById("seasonFilter").insertAdjacentHTML("beforeend",
    seasons.map((s) => `<option value="${s}">${s}</option>`).join(""));

  const { filters } = cardSetList;
  document.getElementById("setSearch").value = filters.q;
  document.getElementById("seasonFilter").value = filters.season;
  document.getElementById("statusFilter").value = filters.status;
  document.querySelectorAll("#categoryPills button").forEach((btn) => {
    btn.addEventListener("click", () => setCardSetFilter("cat", btn.dataset.cat));
  });
  let searchTimer;
  document.getElementById("setSearch").addEventListener("input", (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => setCardSetFilter("q", event.target.value.trim()), 200);
  });
  document.getElementById("seasonFilter").addEventListener("change", (event) => setCardSetFilter("season", event.target.value));
  document.getElementById("statusFilter").addEventListener("change", (event) => setCardSetFilter("status", event.target.value));
  document.getElementById("setListMore").addEventListener("click", () => {
    cardSetList.shown += CARD_SET_PAGE;
    renderCardSetList();
  });
  renderCardSetList();
}

// A filter change starts the list over at one page and is written to the address (Back returns here).
function setCardSetFilter(key, value) {
  cardSetList.filters[key] = value;
  cardSetList.shown = CARD_SET_PAGE;
  const params = new URLSearchParams(Object.entries(cardSetList.filters).filter(([, v]) => v));
  history.replaceState(null, "", params.size ? `?${params}` : location.pathname);
  renderCardSetList();
}

function renderCardSetList() {
  const { cat, q, season, status } = cardSetList.filters;
  const needle = q.toLowerCase();
  const matches = cardSetList.rows.filter((r) => (!cat || r.pageName === cat) && (!season || r.season === season)
    && (!status || r.status === status) && (!needle || r.setName.toLowerCase().includes(needle)));
  const shown = matches.slice(0, cardSetList.shown);
  const enc = encodeURIComponent;

  document.querySelectorAll("#categoryPills button").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.cat === cat));
  });
  document.getElementById("setListBody").innerHTML = shown.map((r) => `<tr>
      <th scope="row"><a href="setEdit.html?setID=${enc(r.setID)}">${escapeHtml(r.setName)}</a></th>
      <td>${r.season}</td>
      <td>${r.catLabel}</td>
      <td>${r.hasChecklist ? "Yes" : `<span class="cms-muted">Not yet</span>`}</td>
      <td><span class="cms-badge cms-badge-${r.status}">${r.status === "live" ? "Live" : "Draft"}</span></td>
      <td>${r.status === "live" ? `<a href="/waxReviews.html?year=${r.year}&amp;pageName=${enc(r.pageName || "")}&amp;blogCat=${enc(r.blogCat)}&amp;setID=${enc(r.setID)}" data-review-setid="${escapeHtml(r.setID)}" target="_blank" rel="noopener">View page</a>` : ""}</td>
    </tr>`).join("");

  const failed = cardSetList.failed.length ? ` Could not load the ${cardSetList.failed.join(" or ")}.` : "";
  document.getElementById("setListStatus").textContent = matches.length
    ? `Showing ${shown.length} of ${matches.length}.${failed}`
    : `No card sets match.${failed}`;
  document.getElementById("setListMore").hidden = shown.length >= matches.length;
  applyReviewLinks();
}

//**************************** Fetch Card Set by ID - Populates the CMS Form For Update **************************

  /**
   * Fetches one card set by ID (getCardSetByID API), then hands it to
   * populateCardSet() to fill in setEdit.html's form.
   */

  function fetchCardSetByID(id) {
  const urlToFetch = `https://733bwunxq6.execute-api.us-east-2.amazonaws.com/dev?setID=${id}`;

  getAuthToken().then(token => fetch(urlToFetch, { headers: { "Authorization": token } }))
    .then(response => response.json())
    .then(data => {

     // console.log("RAW CARD SET BY ID:", data);

      // Normalize the Lambda response
      let items = [];

      if (Array.isArray(data.items)) {
        items = data.items;
      } else if (Array.isArray(data)) {
        items = data;
      } else if (typeof data.body === "string") {
        items = JSON.parse(data.body);
      } else if (Array.isArray(data.body)) {
        items = data.body;
      } else if (Array.isArray(data.Items)) {
        items = data.Items;
      }

      if (!items || items.length === 0) {
        document.getElementById("errorDiv").innerHTML =
          `these aren't the Droids you're looking for...`;
        return;
      }

      // Populate the form with the first (and only) card set
      const set = items[0];

      // Not form fields, but the preview needs them to match the live
      // site's rendering - see renderPreview(). The live site reads the
      // date off `now`, not `date` (see DATA_MODEL.md on field naming).
      _loadedSetDate = set.now;
      _loadedSetHasChecklist = set.hasChecklist;

      populateCardSet(
        set.blogStatus,
        set.seoMetaDesc,
        set.seoURLSlug,
        set.seoTags,
        set.author,
        set.postBody,
        set.year,
        set.mfg,
        set.size,
        set.subsets,
        set.stars,
        set.formats,
        set.setName,
        set.headerImgName,
        set.footerImgName,
        set.printRun,
        set.keyRookies,
        set.retailPrice,
        set.waxPack,
        set.waxPack2
      );
    })
    .catch(err => {
      document.getElementById("errorDiv").innerHTML =
        `...Ah, Houston, we've had a problem...`;
      console.log("Something went wrong:", err);
    });
}

//**************************************** Star Rating widget (createCardSet.html/setEdit.html) **********************************

// Paints .selected on every star up to `value`, leaving the hidden
// #stars input (read by createCardSet()/updateCardSet()/renderPreview())
// as the single source of truth for the actual rating.
function paintStarRating(value, containerId = "starRatingWidget") {
  const container = document.getElementById(containerId);
  if (!container) return;
  const numeric = Number(value) || 0;
  container.querySelectorAll(".star-rating-icon").forEach(icon => {
    icon.classList.toggle("selected", Number(icon.dataset.value) <= numeric);
  });
}

// Wires click (locks in the rating) and hover (previews it, reverting
// to the locked-in value on mouse-out) for the star widget. Call once
// per page on load.
function initStarRatingWidget(containerId = "starRatingWidget", hiddenInputId = "stars") {
  const container = document.getElementById(containerId);
  const hiddenInput = document.getElementById(hiddenInputId);
  if (!container || !hiddenInput) return;

  container.querySelectorAll(".star-rating-icon").forEach(icon => {
    icon.addEventListener("click", () => {
      hiddenInput.value = icon.dataset.value;
      paintStarRating(hiddenInput.value, containerId);
    });
    icon.addEventListener("mouseenter", () => paintStarRating(icon.dataset.value, containerId));
  });

  container.addEventListener("mouseleave", () => paintStarRating(hiddenInput.value, containerId));

  // Paints whatever the hidden input already holds - "1" baked into
  // createCardSet.html's markup, or whatever populateCardSet() set by
  // the time this runs on setEdit.html.
  paintStarRating(hiddenInput.value, containerId);
}

//**************************************** populateCardSet Helper Function **********************************

  /**
   * Pre-populates setEdit.html's form fields for a given card set -
   * called by fetchCardSetByID().
   */
  function populateCardSet(
  blogStatus,
  seoMetaDesc,
  seoURLSlug,
  seoTags,
  author,
  postBody,
  year,
  mfg,
  size,
  subsets,
  stars,
  formats,
  setName,
  headerImgName,
  footerImgName,
  printRun,
  keyRookies,
  retailPrice,
  waxPack,
  waxPack2
) {
  // Populate the blogStatus dropdown
  const statusOptions = document.getElementById("blogStatus");

  if (blogStatus === "staged") {
    statusOptions.innerHTML = `
      <option id="staged" value="staged" selected>Staging</option>
      <option id="live" value="OK">Live</option>
    `;
  } else {
    statusOptions.innerHTML = `
      <option id="live" value="OK" selected>Live</option>
      <option id="staged" value="staged">Staging</option>
    `;
  }

  // Populate the rest of the fields
  document.getElementById("year").value = year;
  document.getElementById("seoMetaDesc").value = seoMetaDesc;
  document.getElementById("seoURLSlug").value = seoURLSlug;
  document.getElementById("seoTags").value = seoTags;
  updateSeoCharCounts();
  document.getElementById("author").value = author;
  document.getElementById("mfg").value = mfg;
  document.getElementById("size").value = size;
  document.getElementById("subsets").value = subsets;
  document.getElementById("stars").value = stars;
  // initStarRatingWidget() already painted once on page load, before
  // this async data arrived - repaint now against the real loaded value.
  paintStarRating(stars);
  document.getElementById("formats").value = formats;
  document.getElementById("setName").value = setName;
  document.getElementById("headerImgName").value = headerImgName;
  document.getElementById("footerImgName").value = footerImgName;
  showCardSetImagePreview("headerImgName");
  showCardSetImagePreview("footerImgName");
  // Optional attribute - most sets don't have one, so avoid "undefined".
  document.getElementById("printRun").value = printRun || "";
  document.getElementById("keyRookies").value = keyRookies || "";
  document.getElementById("retailPrice").value = retailPrice || "";
  setWaxPackField(waxPack || "", "waxPack");
  setWaxPackField(waxPack2 || "", "waxPack2");

  // The fetch can beat tinymce.init(), so wait for the editor (cmsFormUI.js).
  tinyEditorReady.then((editor) => {
    editor.setContent(postBody);
    fillMiddleImageSizes(editor); // cmsFormUI.js
  });
}


//********************************************* Preview Modal Functions *********************************************
// - Open / close the modal, and render the preview

// Set by fetchCardSetByID() on setEdit.html. Stay null on
// createCardSet.html, where the set doesn't exist yet.
let _loadedSetDate = null;
let _loadedSetHasChecklist = false;

function openPreview() {

  // Let's set up the some constants to hold the current values in the form
  const year = document.getElementById("year").value;
  const author = document.getElementById("author").value;
  const mfg = document.getElementById("mfg").value;
  const size = document.getElementById("size").value;
  const subsets = document.getElementById("subsets").value;
  const stars = document.getElementById("stars").value;
  const formats = document.getElementById("formats").value;
  const setName = document.getElementById("setName").value;
  const headerImg = document.getElementById("headerImgName").value;
  const footerImg = document.getElementById("footerImgName").value;
  const printRun = document.getElementById("printRun").value;
  const keyRookies = document.getElementById("keyRookies").value;
  const retailPrice = document.getElementById("retailPrice").value;
  const waxPack = document.getElementById("waxPack").value;
  const waxPack2 = document.getElementById("waxPack2").value;
  // Get TinyMCE content
  const cardBody = stripEditorOnlyMarkup(tinymce.get("postBody").getContent());

  // Call the render function
  renderPreview(year,author,mfg,size,subsets,stars,formats,setName,headerImg,footerImg,cardBody,printRun,keyRookies,retailPrice,waxPack,waxPack2);

  document.getElementById("previewModal").style.display = "block";
  startPreviewEditor();
}


// The review text in the preview is editable in place (an inline TinyMCE
// on its table cell). Edits flow back to the main editor when the preview
// closes, so #postBody stays the one source of truth that Update saves.
let _previewEditor = null;
let _previewInitialContent = "";

function startPreviewEditor() {
  const bodyCell = document.querySelector("#previewContainer table.set-details-author tr:last-child td");
  if (!bodyCell) return;

  // TinyMCE won't go inline on a table cell, only a block element, so the
  // cell's contents get a layout-neutral wrapper (the shared markup builder is untouched).
  const editable = document.createElement("div");
  editable.id = "previewBody";
  editable.append(...bodyCell.childNodes);
  bodyCell.appendChild(editable);

  initPreviewEditor(editable, { uiContainer: "#previewModal", toolbarContainer: "#previewToolbar" }).then((editor) => {
    // The modal may have been closed before TinyMCE finished starting.
    if (document.getElementById("previewModal").style.display !== "block") {
      editor.remove();
      return;
    }
    _previewEditor = editor;
    _previewInitialContent = editor.getContent();
  });
}


function renderPreview(year,author,mfg,size,subsets,stars,formats,setName,headerImg,footerImg,body,printRun,keyRookies,retailPrice,waxPack,waxPack2) {

  // Write into previewContainer instead of cardSetDiv
  const container = document.getElementById("previewContainer");

  // Same builder the live site uses (helper.js), so the preview can't
  // drift from production. interactive:false leaves the Checklist link
  // inert - openChecklistModal() lives in wax.js, not loaded here.
  container.innerHTML += buildCardSetMarkup({
    setName, year, mfg, size, subsets, stars, formats,
    headerImgUrl: `${CARD_SET_IMAGE_BASE}${headerImg}`,
    footerImgUrl: `${CARD_SET_IMAGE_BASE}${footerImg}`,
    author,
    date: _loadedSetDate || Date.now(),
    postBody: body,
    hasChecklist: _loadedSetHasChecklist,
    printRun,
    keyRookies,
    retailPrice,
    waxPack,
    waxPack2,
    interactive: false
  }) + `
    <br>
    <hr/>
    <br><br>
  `;
  attachPhoneFallbacks(container); // helper.js, as on the live page
}

function closePreview() {
  const editor = _previewEditor;
  _previewEditor = null;

  if (editor) {
    const edited = editor.getContent();
    if (edited !== _previewInitialContent) {
      // One undo step: Ctrl+Z in the main editor reverts the whole session.
      // add() first: the page loads the text without an undo level, so undo
      // would otherwise land on a blank editor.
      const main = tinymce.get("postBody");
      main.undoManager.add();
      main.undoManager.transact(() => main.setContent(stripEditorOnlyMarkup(edited)));
    }
    editor.remove();
  }

  document.getElementById("previewModal").style.display = "none";
  document.getElementById("previewContainer").innerHTML = ""; // Clear the modal
}

// Escape closes the preview, unless it is closing one of TinyMCE's own menus or dialogs.
document.addEventListener("keydown", (e) => {
  const modal = document.getElementById("previewModal");
  if (e.key !== "Escape" || !modal || modal.style.display !== "block") return;
  if (document.querySelector(".tox-menu, .tox-dialog, .tox-pop")) return;
  closePreview();
});
