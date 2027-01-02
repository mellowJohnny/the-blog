

/** CMS create/update/delete functions for card set reviews. Split from
 * the old cms.js monolith - see cmsBlog.js (blog posts) and
 * cmsImageBrowser.js/cmsFormUI.js (shared image-picker/form helpers). */

// Where a set's header/footer image names live (a set stores the name, e.g. "v2/x.webp", under this base).
const CARD_SET_IMAGE_BASE = "https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/img/cards/";

/** The Header/Footer image buttons: the image browser, with a new upload resized for its slot
 * ("header" or "footer") by processCardSetImage() in cmsImageProcessor.js. A pick or upload fills the
 * hidden field and refreshes its slot. */
function browseCardSetImage(fieldId, slot) {
  openImageBrowser(fieldId, (fileName) => {
    document.getElementById(fieldId).value = fileName;
    showCardSetImagePreview(fieldId);
  }, "img/cards/", (file) => processCardSetImage(file, slot), `Choose the ${slot} image`);
}

/** Fills the field's slot: its image (#<fieldId>Preview, hidden when empty or broken), its file name
 * and its button's label. The slot's empty look comes from CSS (.cms-img-slot). */
function showCardSetImagePreview(fieldId) {
  const img = document.getElementById(`${fieldId}Preview`);
  if (!img) return;
  const name = document.getElementById(fieldId).value.trim();
  document.getElementById(`${fieldId}Name`).textContent = name;
  document.getElementById(`${fieldId}Button`).textContent = name ? "Change" : "Choose or upload";
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (!name) {
    img.hidden = true;
    img.removeAttribute("src");
    return;
  }
  img.src = CARD_SET_IMAGE_BASE + name;
}

//*------------------------------------------ Wax Pack link (type-ahead) --------------------------------------*
// A set can link to up to two packs in The Wax Museum (#waxPack, #waxPack2); the review opens them in a
// modal (wax.js). Each is stored as "<year>-<packKey>" in its hidden input; the visible <id>Search field
// only searches and shows the name. Every function takes the field's id, so both fields share them.

const CARD_SET_WAX_PACKS_URL = "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod"; // getWaxPacks
const WAX_PACK_FIELDS = ["waxPack", "waxPack2"];
let waxPackIndexPromise = null;

const waxPackKey = (pack) => `${pack.year}-${pack.packKey}`;
// Pack names usually start with their season ("1990-91 Bowman"); the year is added only when one doesn't.
const waxPackLabel = (pack) => String(pack.name).startsWith(String(pack.year)) ? pack.name : `${pack.name} (${pack.year})`;

// Every pack, fetched once per page; a failed fetch clears the promise so the next keystroke retries.
// no-store: the public endpoint is browser-cached for 30 minutes, which would hide newly added packs.
function loadWaxPackIndex() {
  if (!waxPackIndexPromise) {
    waxPackIndexPromise = fetch(CARD_SET_WAX_PACKS_URL, { cache: "no-store" })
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

// Every pack matching the search, names starting with it first; all of them, as the list scrolls.
async function searchWaxPacks(query) {
  return (await loadWaxPackIndex())
    .filter((pack) => waxPackLabel(pack).toLowerCase().includes(query))
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(query);
      const bStarts = b.name.toLowerCase().startsWith(query);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.year - b.year || a.name.localeCompare(b.name);
    });
}

// Wires one Wax Pack field (initCmsTypeahead(), cmsFormUI.js). Typing starts a new search, so the old link
// is dropped until a pack is picked; emptying the field (or its own clear button) unlinks the pack.
function initWaxPackField(id) {
  const input = document.getElementById(`${id}Search`);
  const list = document.getElementById(`${id}Suggestions`);
  if (!input || !list) return;
  initCmsTypeahead({
    input, list, search: searchWaxPacks, label: waxPackLabel,
    onPick: (pack) => setWaxPackField(waxPackKey(pack), id),
    onType: (query) => {
      document.getElementById(id).value = "";
      showWaxPackNote(id, query ? "Pick a pack from the list to link it." : "No wax pack linked.");
    }
  });
}

document.addEventListener("DOMContentLoaded", () => WAX_PACK_FIELDS.forEach(initWaxPackField));

//*------------------------------------------ Create New Card Set --------------------------------------*

  /**
   * Creates a new card set review - called from wlcms.html, hits the
   * createCardSet API.
   */

  // NOTE: We don't pass in the textarea content from the form anymore, we call the TinyMCE API to get it
  async function createCardSet(blogStatus, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, headerImgName, footerImgName, mfg, blogCat, printRun, keyRookies, retailPrice, waxPack, waxPack2, checklistSetName) {

  // Basic client-side validation - setName and year are marked required in
  // the HTML, but the Submit button is type="button" (not type="submit"),
  // so native HTML5 required validation never actually fires; enforce it here instead
  if (!setName || !setName.trim()) {
    await cmsAlert("Set name is required.");
    document.getElementById("setName").focus();
    return;
  }
  // Saved trimmed: a stray space would stop the set matching its checklist (looked up by exact name).
  // Only here: the name is part of the set's key, so an edit can't change it.
  setName = setName.trim();

  if (!year || !String(year).trim()) {
    await cmsAlert("Release year is required.");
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
    await cmsAlert("The review is required.");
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
    waxPack2,
    checklistSetName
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
      clearCmsRailCounts();
      await cmsAlert(data.message || "Success, but no message returned from server.", { success: true });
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

async function updateCardSet(blogStatus, seoMetaDesc, seoURLSlug, seoTags, author, setName, size, subsets, stars, formats, year, headerImgName, footerImgName, mfg, printRun, keyRookies, retailPrice, waxPack, waxPack2, checklistSetName)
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
    waxPack2,
    checklistSetName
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

      // A status change moves a set between live and draft, which can change the Checklists count
      if (response.ok) clearCmsRailCounts();
      await cmsAlert(message, { success: response.ok });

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


//*---------------------------------- The card set forms (createCardSet.html, setEdit.html) ----------------------------*

const CARD_SET_CHECKLIST_URL = "https://xbizlwvad5.execute-api.us-east-2.amazonaws.com/dev"; // getChecklistBySetName, as in wax.js

const CARD_SET_MFGS = ["O-Pee-Chee", "Topps", "Upper Deck", "Score", "Pro Set", "Fleer", "Leaf", "Pinnacle", "Pacific", "Ultimate"];

const cardSetFieldValue = (id) => document.getElementById(id).value;

// Both forms' Manufacturer drop-down; a saved value missing from the list is kept as an extra option.
function fillCardSetMfgs(current = "") {
  const names = current && !CARD_SET_MFGS.includes(current) ? [...CARD_SET_MFGS, current] : CARD_SET_MFGS;
  document.getElementById("mfg").replaceChildren(...names.map((name) => new Option(name, name, false, name === current)));
}
const cardSetRadioValue = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value ?? "";

/** Starts a card set form: "new" (createCardSet.html) or "edit" (setEdit.html, which loads ?setID=). */
function initCardSetForm(mode) {
  initTinyEditor("#postBody", { cardImageBlocks: true, reviewStarter: mode === "new", width: "100%" });
  fillCardSetMfgs();
  initStarRatingWidget();
  initPreviewDialog();
  document.getElementById("seoURLSlug").addEventListener("input", showSlugAddress);
  updateSeoCharCounts();
  initSetChecklistCard();
  if (mode === "new") document.querySelectorAll('input[name="blogStatus"]').forEach((radio) => radio.addEventListener("change", labelNewSetButton));
  if (mode === "edit") fetchCardSetByID(new URLSearchParams(location.search).get("setID"));
}

// createCardSet.html's submit button follows the Status picker: "Save draft" or "Publish live".
// Also updates the label cmsButtonSubmit() saved, so a failed save resets to the right one.
function labelNewSetButton() {
  const button = document.getElementById("cmsSubmitButton");
  const label = cardSetRadioValue("blogStatus") === "OK" ? "Publish live" : "Save draft";
  if (button.dataset.label) button.dataset.label = label;
  if (!button.style.backgroundColor) button.textContent = label;
}

// Under the Page address field: where the review will live once it's built.
function showSlugAddress() {
  const slug = cardSetFieldValue("seoURLSlug").trim();
  const path = document.getElementById("seoURLSlugPath");
  path.textContent = slug ? `/reviews/${slug}/` : "";
  path.hidden = !slug;
}

/** The Create/Save button: gathers every field for createCardSet()/updateCardSet(). */
function saveCardSetForm(mode) {
  const v = cardSetFieldValue;
  const common = [cardSetRadioValue("blogStatus"), v("seoMetaDesc"), v("seoURLSlug"), v("seoTags"), v("author"),
    v("setName"), v("size"), v("subsets"), v("stars"), v("formats"), v("year"), v("headerImgName"), v("footerImgName"), v("mfg")];
  const extras = [v("printRun"), v("keyRookies"), v("retailPrice"), v("waxPack"), v("waxPack2"), v("checklistSetName")];
  if (mode === "new") createCardSet(...common, cardSetRadioValue("blogCat"), ...extras);
  else updateCardSet(...common, ...extras);
}

/** setEdit.html's heading, breadcrumb, status badge, View live review link and Last saved date. */
function showCardSetEditHead(set) {
  const row = cardSetRow(set, set.blogStatus === "staged" ? "draft" : "live");
  document.getElementById("editSetName").textContent = row.setName;
  document.getElementById("editSetCrumb").textContent = row.setName;
  document.title = `cardStack cms - ${row.setName}`;
  const badge = document.getElementById("editSetBadge");
  badge.textContent = row.status === "live" ? "Live" : "Draft";
  badge.className = `cms-badge cms-badge-${row.status}`;
  badge.hidden = false;

  const link = document.getElementById("editLiveLink");
  if (row.status === "live") {
    link.href = cardSetReviewHref(row);
    link.dataset.reviewSetid = row.setID;
    link.hidden = false;
    applyReviewLinks();
  }

  const saved = set.updatedAt || set.now;
  if (saved) {
    const date = new Date(saved).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" });
    document.getElementById("lastSaved").textContent = `Last saved ${date}`;
  }
  renderSetChecklistCard();
}

//*------------------------------------------ The Checklist card --------------------------------------*
// The set's own checklist (Manage checklist), another set's it uses through #checklistSetName (Remove link),
// or none (Add checklist, a picker of the existing checklists). A link is saved with the form's Save button.

let _loadedSetOwnChecklist = false;   // the loaded set has a checklist under its own name
let _loadedChecklistSetName = "";     // ...or the checklist it links to, as saved

function initSetChecklistCard() {
  const input = document.getElementById("checklistLinkSearch");
  if (!input) return;
  initCmsTypeahead({
    input, list: document.getElementById("checklistLinkSuggestions"),
    search: searchChecklistNames, label: (name) => name,
    onPick: (name) => { input.value = ""; linkSetChecklist(name); }
  });
  renderSetChecklistCard();
}

// Every checklist (fetchChecklistGroups(), cmsChecklists.js) but the set's own, names starting with the search first.
async function searchChecklistNames(query) {
  const own = cardSetFieldValue("setName").trim();
  const sets = await fetchChecklistGroups().catch((error) => { console.log("Checklist list error:", error); return []; });
  return sets.map((set) => set.setName).filter((name) => name && name !== own && name.toLowerCase().includes(query))
    .sort((a, b) => {
      const aStarts = a.toLowerCase().startsWith(query);
      if (aStarts !== b.toLowerCase().startsWith(query)) return aStarts ? -1 : 1;
      return a.localeCompare(b);
    })
    .slice(0, 8);
}

function showSetChecklistPicker() {
  document.getElementById("checklistLinkPicker").hidden = false;
  document.getElementById("addChecklistButton").hidden = true;
  document.getElementById("checklistLinkSearch").focus();
}

// name "" removes the link. Either way it takes effect when the set is saved.
function linkSetChecklist(name) {
  document.getElementById("checklistSetName").value = name;
  renderSetChecklistCard();
  document.getElementById(name ? "unlinkChecklistButton" : "addChecklistButton").focus();
}

function renderSetChecklistCard() {
  const el = (id) => document.getElementById(id);
  const link = cardSetFieldValue("checklistSetName");
  const own = _loadedSetOwnChecklist;
  const unsaved = link !== _loadedChecklistSetName ? " · Save to apply." : "";
  el("manageChecklistLink").hidden = !own;
  el("unlinkChecklistButton").hidden = own || !link;
  el("addChecklistButton").hidden = own || Boolean(link);
  el("checklistLinkPicker").hidden = true;
  const upload = el("uploadChecklistLink");   // setEdit.html only: a new set has nothing to attach an upload to
  if (upload) {
    upload.hidden = own || Boolean(link);
    upload.href = `/cms/uploadChecklist.html?${new URLSearchParams({ set: cardSetFieldValue("setName").trim() })}`;
  }
  const summary = el("setChecklistSummary");
  if (own) loadSetChecklistSummary(cardSetFieldValue("setName").trim());
  else if (!link) summary.textContent = `No checklist${unsaved || " yet."}`;
  else if (unsaved) summary.textContent = `Uses the ${link} checklist${unsaved}`;
  else loadSetChecklistSummary(link, `Uses the ${link} checklist: `);
}

// The Checklist card: base cards, rookies and insert cards, from the public checklist endpoint.
async function loadSetChecklistSummary(setName, prefix = "") {
  const out = document.getElementById("setChecklistSummary");
  try {
    const response = await fetch(`${CARD_SET_CHECKLIST_URL}?setName=${encodeURIComponent(setName)}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const items = await response.json();
    if (items.length === 0) {
      out.textContent = `${prefix || "The checklist: "}no cards. It may have been deleted.`;
      return;
    }
    const inserts = items.filter((item) => item.type === "insertSet").length;
    const rookies = items.filter((item) => item.notes && /\bRC\b/.test(item.notes)).length;
    out.textContent = prefix + [`${items.length - inserts} cards`, `${rookies} rookies`, inserts && `${inserts} insert cards`]
      .filter(Boolean).join(" · ");
  } catch (error) {
    console.log("Checklist summary error:", error);
    out.textContent = "Couldn't load the checklist.";
  }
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
// opened: the "<cat>:<year>" season groups opened by hand, kept across re-renders (as on the Wax Packs list).
const cardSetList = { rows: [], shown: CARD_SET_PAGE, filters: { cat: "", q: "" },
  opened: new Set(), wasFiltering: false };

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

// One set as the list (and the edit page's head) shows it; status is "live" or "draft".
function cardSetRow(set, status) {
  // Sets created before blogCat existed have none; a manufacturer means a regular set.
  const blogCat = set.blogCat || (set.mfg ? "reg" : "");
  const year = Number(set.year);
  const pageName = getPageNameForYear(blogCat, year);
  return { setID: set.setID, setName: set.setName || "(no name)", status, year, blogCat, pageName,
    season: year ? `${year}-${String(year + 1).slice(-2)}` : "", catLabel: CARD_SET_CATEGORIES[pageName] || "Other",
    hasChecklist: Boolean(set.hasChecklist) };
}

// A live set's review by its query address, which always works; applyReviewLinks() swaps in /reviews/<slug>/.
function cardSetReviewHref(row) {
  const enc = encodeURIComponent;
  return `/waxReviews.html?year=${row.year}&pageName=${enc(row.pageName || "")}&blogCat=${enc(row.blogCat)}&setID=${enc(row.setID)}`;
}

// Live and draft sets as one sorted list: drafts first, then by year, then by name.
function cardSetRows(live, draft) {
  return [...(draft || []).map((s) => cardSetRow(s, "draft")), ...(live || []).map((s) => cardSetRow(s, "live"))]
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "draft" ? -1 : 1)
      || a.year - b.year || a.setName.localeCompare(b.setName));
}

async function initCardSetList() {
  const params = new URLSearchParams(location.search);
  Object.keys(cardSetList.filters).forEach((key) => { cardSetList.filters[key] = params.get(key) || ""; });

  const [live, draft] = await Promise.all([fetchCardSetList(CARD_SET_LIST_URLS.live), fetchCardSetList(CARD_SET_LIST_URLS.draft)]);
  cardSetList.rows = cardSetRows(live, draft);
  cardSetList.failed = [live === null && "live sets", draft === null && "draft sets"].filter(Boolean);
  if (live && draft) setCmsRailCount("cardSets", cardSetList.rows.length);

  document.getElementById("setSearch").value = cardSetList.filters.q;
  document.querySelectorAll("#categoryPills button").forEach((btn) => {
    btn.addEventListener("click", () => setCardSetFilter("cat", btn.dataset.cat));
  });
  let searchTimer;
  document.getElementById("setSearch").addEventListener("input", (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => setCardSetFilter("q", event.target.value.trim()), 200);
  });
  document.getElementById("setListMore").addEventListener("click", () => {
    cardSetList.shown += CARD_SET_PAGE;
    renderCardSetList();
  });
  renderCardSetList();
  initCmsFold("setGroups", "setListExpand", "setListCollapse", setCardSetExpanded);
}

// A filter change starts the list over at one page and is written to the address (Back returns here).
function setCardSetFilter(key, value) {
  cardSetList.filters[key] = value;
  cardSetList.shown = CARD_SET_PAGE;
  const params = new URLSearchParams(Object.entries(cardSetList.filters).filter(([, v]) => v));
  history.replaceState(null, "", params.size ? `?${params}` : location.pathname);
  renderCardSetList();
}

// "All" is one flat, paged table; a category pill shows every match in season groups instead.
function renderCardSetList() {
  const { cat, q } = cardSetList.filters;
  const needle = q.toLowerCase();
  const matches = cardSetList.rows.filter((r) => (!cat || r.pageName === cat) && (!needle || r.setName.toLowerCase().includes(needle)));

  document.querySelectorAll("#categoryPills button").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.cat === cat));
  });
  document.getElementById("setListTable").hidden = Boolean(cat);
  document.getElementById("setGroups").hidden = !cat;
  document.getElementById("setListFold").hidden = !cat;

  const failed = cardSetList.failed.length ? ` Could not load the ${cardSetList.failed.join(" or ")}.` : "";
  let summary;
  if (cat) {
    summary = renderCardSetGroups(matches);
    document.getElementById("setListMore").hidden = true;
  } else {
    const shown = matches.slice(0, cardSetList.shown);
    document.getElementById("setListBody").innerHTML = shown.map((r) => `<tr>${cardSetCellsHtml(r, true)}</tr>`).join("");
    summary = `Showing ${shown.length} of ${matches.length}.`;
    document.getElementById("setListMore").hidden = shown.length >= matches.length;
  }
  document.getElementById("setListStatus").textContent = matches.length ? `${summary}${failed}` : `No card sets match.${failed}`;
  applyReviewLinks();
}

// One set's cells; the flat table also has Season and Category, which a season group's heading and pill already say.
function cardSetCellsHtml(r, withSeason) {
  const review = r.status === "live"
    ? `<a href="${escapeHtml(cardSetReviewHref(r))}" data-review-setid="${escapeHtml(r.setID)}" target="_blank" rel="noopener">View page</a>` : "";
  return `<th scope="row"><a href="setEdit.html?setID=${encodeURIComponent(r.setID)}">${escapeHtml(r.setName)}</a></th>` +
    (withSeason ? `<td>${r.season}</td><td>${r.catLabel}</td>` : "") +
    `<td>${r.hasChecklist ? "Yes" : `<span class="cms-muted">Not yet</span>`}</td>` +
    `<td><span class="cms-badge cms-badge-${r.status}">${r.status === "live" ? "Live" : "Draft"}</span></td><td>${review}</td>`;
}

// Draws the season groups and returns the status line. Groups stay as opened by hand, and all open while narrowed.
function renderCardSetGroups(matches) {
  const { cat, q } = cardSetList.filters;
  if (!cardSetList.wasFiltering) {
    document.querySelectorAll("#setGroups .cms-group").forEach((d) => {
      cardSetList.opened[d.open ? "add" : "delete"](d.dataset.key);
    });
  }
  const filtering = Boolean(q);
  cardSetList.wasFiltering = filtering;

  const seasons = new Map();
  [...matches].sort((a, b) => a.year - b.year).forEach((r) => {
    if (!seasons.has(r.year)) seasons.set(r.year, []);
    seasons.get(r.year).push(r);
  });
  document.getElementById("setGroups").innerHTML = [...seasons]
    .map(([year, rows]) => cardSetSeasonHtml(`${cat}:${year}`, rows, filtering)).join("");

  const total = cardSetList.rows.filter((r) => r.pageName === cat).length;
  return filtering ? `Showing ${matches.length} of ${total}.`
    : `${total} ${total === 1 ? "set" : "sets"} in ${seasons.size} ${seasons.size === 1 ? "season" : "seasons"}.`;
}

// One season: rows keep cardSetRows()' order, so drafts come first, then by name.
function cardSetSeasonHtml(key, rows, filtering) {
  const { season, catLabel } = rows[0];
  const open = filtering || cardSetList.opened.has(key);
  return `<details class="cms-group" data-key="${key}"${open ? " open" : ""}>` +
    `<summary><span class="cms-group-name">${season}</span> <span class="cms-list-sub">${rows.length} ${rows.length === 1 ? "set" : "sets"}</span></summary>` +
    `<div class="cms-group-body"><table class="cms-list-table cms-list-table-sets">` +
    `<caption class="visually-hidden">${catLabel} card sets from ${season}</caption>` +
    `<thead><tr><th scope="col">Set</th><th scope="col">Checklist</th><th scope="col">Status</th>` +
    `<th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>` +
    `<tbody>${rows.map((r) => `<tr>${cardSetCellsHtml(r, false)}</tr>`).join("")}</tbody></table></div></details>`;
}

// Expand all / Collapse all: sets every shown season, and every category's seasons for the next re-render
// (a saved choice is applied while the All table shows no groups).
function setCardSetExpanded(open) {
  document.querySelectorAll("#setGroups .cms-group").forEach((details) => { details.open = open; });
  cardSetList.opened = open ? new Set(cardSetList.rows.map((r) => `${r.pageName}:${r.year}`)) : new Set();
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
      // site's rendering - see cardSetPreviewMarkup(). The live site reads the
      // date off `now`, not `date` (see DATA_MODEL.md on field naming).
      _loadedSetDate = set.now;
      _loadedChecklistSetName = set.checklistSetName || "";
      _loadedSetOwnChecklist = Boolean(set.hasChecklist) && !_loadedChecklistSetName;
      document.getElementById("checklistSetName").value = _loadedChecklistSetName;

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
      showCardSetEditHead(set);
    })
    .catch(err => {
      document.getElementById("errorDiv").innerHTML =
        `...Ah, Houston, we've had a problem...`;
      console.log("Something went wrong:", err);
    });
}

//**************************************** Star Rating widget (createCardSet.html/setEdit.html) **********************************

// Fills every star up to `value` and checks that star's radio, leaving the hidden #stars input
// (read by saveCardSetForm() and cardSetPreviewMarkup()) as the one source of the rating.
function paintStarRating(value, containerId = "starRatingWidget") {
  const container = document.getElementById(containerId);
  if (!container) return;
  const numeric = Number(value) || 0;
  container.querySelectorAll(".star-rating-icon").forEach(icon => {
    icon.classList.toggle("selected", Number(icon.dataset.value) <= numeric);
  });
}

// Each star is a radio, so clicks and arrow keys both choose; hovering previews a rating
// and leaving shows the chosen one again. Call once per page on load.
function initStarRatingWidget(containerId = "starRatingWidget", hiddenInputId = "stars") {
  const container = document.getElementById(containerId);
  const hiddenInput = document.getElementById(hiddenInputId);
  if (!container || !hiddenInput) return;

  container.addEventListener("change", (event) => {
    hiddenInput.value = event.target.value;
    paintStarRating(hiddenInput.value, containerId);
  });
  container.querySelectorAll(".star-rating-icon").forEach(icon => {
    icon.addEventListener("mouseenter", () => paintStarRating(icon.dataset.value, containerId));
  });
  container.addEventListener("mouseleave", () => paintStarRating(hiddenInput.value, containerId));
  setStarRating(hiddenInput.value, containerId);
}

// Sets the rating from code (a loaded set): the radio and the painted stars.
function setStarRating(value, containerId = "starRatingWidget") {
  document.querySelectorAll(`#${containerId} input`).forEach((radio) => {
    radio.checked = Number(radio.value) === Number(value);
  });
  paintStarRating(value, containerId);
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
  // Status: anything but "staged" is live
  document.querySelector(`input[name="blogStatus"][value="${blogStatus === "staged" ? "staged" : "OK"}"]`).checked = true;

  // Populate the rest of the fields
  document.getElementById("year").value = year;
  document.getElementById("seoMetaDesc").value = seoMetaDesc;
  document.getElementById("seoURLSlug").value = seoURLSlug;
  document.getElementById("seoTags").value = seoTags;
  document.getElementById("author").value = author;
  fillCardSetMfgs(mfg);
  document.getElementById("size").value = size;
  document.getElementById("subsets").value = subsets;
  document.getElementById("stars").value = stars;
  setStarRating(stars);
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
  updateSeoCharCounts(); // refits the multi-line boxes, Key rookies included
  showSlugAddress();
  setWaxPackField(waxPack || "", "waxPack");
  setWaxPackField(waxPack2 || "", "waxPack2");

  // The fetch can beat tinymce.init(), so wait for the editor (cmsFormUI.js).
  tinyEditorReady.then((editor) => {
    editor.setContent(postBody);
    fillMiddleImageSizes(editor); // cmsFormUI.js
  });
}


//********************************************* Preview dialog *********************************************
// The Preview button's dialog (#previewModal) on both card set forms: render, Desktop/Phone, close.

// Set by fetchCardSetByID() on setEdit.html. Stays null on
// createCardSet.html, where the set doesn't exist yet.
let _loadedSetDate = null;

// The Preview button: renders the form as the live review, in the dialog, at desktop width.
function openPreview() {
  const container = document.getElementById("cardSetDiv"); // the live page's wrappers, as phonePreviewDoc() uses
  container.innerHTML = cardSetPreviewMarkup(stripEditorOnlyMarkup(tinymce.get("postBody").getContent()));
  attachPhoneFallbacks(container); // helper.js, as on the live page
  document.getElementById("previewSetName").textContent = cardSetFieldValue("setName").trim() || "New card set";
  setPreviewWidth("desktop");
  document.getElementById("previewModal").showModal();
  startPreviewEditor();
}


// The review text in the preview is editable in place (an inline TinyMCE
// on its table cell). Edits flow back to the main editor when the preview
// closes, so #postBody stays the one source of truth that Update saves.
let _previewEditor = null;
let _previewInitialContent = "";

function startPreviewEditor() {
  const bodyCell = document.querySelector("#cardSetDiv table.set-details-author tr:last-child td");
  if (!bodyCell) return;

  // TinyMCE won't go inline on a table cell, only a block element, so the
  // cell's contents get a layout-neutral wrapper (the shared markup builder is untouched).
  const editable = document.createElement("div");
  editable.id = "previewBody";
  editable.append(...bodyCell.childNodes);
  bodyCell.appendChild(editable);

  initPreviewEditor(editable, { uiContainer: "#previewModal", toolbarContainer: "#previewToolbar" }).then((editor) => {
    // The dialog may have been closed before TinyMCE finished starting.
    if (!document.getElementById("previewModal").open) {
      editor.remove();
      return;
    }
    _previewEditor = editor;
    _previewInitialContent = editor.getContent();
  });
}


// The form as the live review, with the given review text. Same builder the live site uses (helper.js),
// so the preview can't drift from production; interactive:false leaves the Checklist and Wax Pack links inert.
function cardSetPreviewMarkup(postBody) {
  const v = cardSetFieldValue;
  return buildCardSetMarkup({
    setName: v("setName"), year: v("year"), mfg: v("mfg"), size: v("size"), subsets: v("subsets"),
    stars: v("stars"), formats: v("formats"),
    headerImgUrl: `${CARD_SET_IMAGE_BASE}${v("headerImgName")}`,
    footerImgUrl: `${CARD_SET_IMAGE_BASE}${v("footerImgName")}`,
    author: v("author"),
    date: _loadedSetDate || Date.now(),
    postBody,
    hasChecklist: _loadedSetOwnChecklist || Boolean(v("checklistSetName")),
    printRun: v("printRun"), keyRookies: v("keyRookies"), retailPrice: v("retailPrice"),
    waxPack: v("waxPack"), waxPack2: v("waxPack2"),
    interactive: false
  });
}

// Phone width needs the site's own max-width: 600px rules, which only a narrow window triggers, so
// Phone shows the review in a 390px frame: the live page's wrappers, stylesheet and helper.js.
function phonePreviewDoc(markup) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${location.origin}/">`
    + `<link rel="stylesheet" href="/styles/styles.css"><script src="/scripts/helper.js"></script></head>`
    + `<body><div class="flex-container"><div class="blog-entry" id="cardSetDiv">${markup}</div></div></body></html>`;
}

/** The dialog's Desktop/Phone buttons. Phone shows the text as edited so far, read-only. */
function setPreviewWidth(width) {
  const phone = width === "phone";
  document.querySelectorAll("#previewWidth button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.width === width));
  });
  document.getElementById("previewDesktop").hidden = phone;
  document.getElementById("previewToolbar").hidden = phone;
  document.getElementById("previewHint").textContent = phone
    ? "Phone shows the 390px layout, with the phone copies of the images. Switch to Desktop to edit."
    : "Click the review text (dashed) to edit it. Edits go back to the editor when you press Done.";

  const frame = document.getElementById("previewPhone");
  frame.hidden = !phone;
  if (!phone) {
    frame.removeAttribute("srcdoc");
    return;
  }
  const body = _previewEditor ? _previewEditor.getContent() : tinymce.get("postBody").getContent();
  frame.onload = () => frame.contentWindow.attachPhoneFallbacks?.(frame.contentDocument.body);
  frame.srcdoc = phonePreviewDoc(cardSetPreviewMarkup(stripEditorOnlyMarkup(body)));
}

// The Done button. Every way out (Done, Escape) then runs onPreviewClosed().
function closePreview() {
  document.getElementById("previewModal").close();
}

function onPreviewClosed() {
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

  document.getElementById("cardSetDiv").innerHTML = "";
  document.getElementById("previewPhone").removeAttribute("srcdoc");
}

// Wires the dialog: Escape closes it, unless it is closing one of TinyMCE's own menus or dialogs.
function initPreviewDialog() {
  const dialog = document.getElementById("previewModal");
  dialog.addEventListener("close", onPreviewClosed);
  dialog.addEventListener("cancel", (event) => {
    if (document.querySelector(".tox-menu, .tox-dialog, .tox-pop")) event.preventDefault();
  });
  document.querySelectorAll("#previewWidth button").forEach((button) => {
    button.addEventListener("click", () => setPreviewWidth(button.dataset.width));
  });
}
