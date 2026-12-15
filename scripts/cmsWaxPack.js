/** Wax Pack Museum CMS: pickWaxPack.html (the list), newWaxPack.html (add) and waxPackEdit.html (update/delete).
 *  All three also load the public waxMuseum.js: its sortWaxPacks() orders the list, its buildWaxPackCard()
 *  draws the form's preview, and its WAX_PACK_GET_URL and WAX_PACK_IMAGE_BASE are used here. */

const WAX_PACK_SAVE_URL = "https://b3qn1kny99.execute-api.us-east-2.amazonaws.com/prod"; // saveWaxPack API
const WAX_PACK_DELETE_URL = "https://y4hs1e712l.execute-api.us-east-2.amazonaws.com/prod"; // deleteWaxPack API
const WAX_PACK_REVIEWS_URL = "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod"; // getPublicCardSets API
const WAX_PACK_IMAGE_DIR = "img/wax-packs/";
const WAX_PACK_LIST_URL = "/cms/pickWaxPack.html";
// Soft limits for the notes (initCharCount(), cmsFormUI.js): the front's fill two lines of a desktop card, the back has about six
const WAX_PACK_NOTES_FRONT_SOFT_MAX = 110;
const WAX_PACK_NOTES_BACK_SOFT_MAX = 300;
const WAX_PACK_FIRST_SEASON = 1970; // the New page's Season list starts at 1970-71

// The form's fixed dropdown lists, in the owner's chosen order.
const WAX_PACK_MANUFACTURERS = ["O-Pee-Chee", "Topps", "Upper Deck", "Pinnacle", "Score", "Pro Set", "Fleer", "Leaf", "Pacific"];
const WAX_PACK_PACKAGING = ["Wax Pack", "Flow Pack", "Jumbo Flow Pack", "Foil Pack", "Cello Pack", "Blister Pack"];

let _waxPackBeingEdited = null;
let waxPackDirty = false;

// The list page's packs and filters; opened holds the seasons opened by hand, kept across re-renders.
const waxPackList = { packs: [], filters: { q: "", manufacturer: "", type: "", noBack: false, noReview: false, noNotes: false },
  opened: new Set(), wasFiltering: false };

function waxPackField(id) {
  return document.getElementById(id);
}

// A pack's stored year is its season's first year: 1990 -> "1990-91".
function waxPackSeason(year) {
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

/************************************* Loading *************************************/

/** Every pack, or null if the request fails. no-store: the public endpoint is browser-cached for 30 minutes. */
async function loadWaxPacks() {
  try {
    const response = await fetch(WAX_PACK_GET_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Wax pack load error:", error);
    return null;
  }
}

/** Live reviews for the "Related review" dropdown, A to Z; [] (the form still works) if the request fails. */
async function loadWaxReviews() {
  try {
    const response = await fetch(WAX_PACK_REVIEWS_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sets = await response.json();
    return sets.filter((set) => set.seoURLSlug).sort((a, b) => a.setName.localeCompare(b.setName) || a.year - b.year);
  } catch (error) {
    console.log("Wax pack review list error:", error);
    return [];
  }
}

/************************************* The list (pickWaxPack.html) *************************************/

// The three gap filters: each pill's test, and the label its count is added to.
const WAX_PACK_GAPS = {
  noBack: { test: (pack) => !pack.backImg, id: "waxPackNoBack", label: "No back image" },
  noReview: { test: (pack) => !pack.reviewSlug, id: "waxPackNoReview", label: "No linked review" },
  noNotes: { test: (pack) => !(pack.notesFront || pack.notes || pack.notesBack), id: "waxPackNoNotes", label: "No notes" }
};

async function initWaxPackList() {
  const status = waxPackField("waxPackListStatus");
  const packs = await loadWaxPacks();
  if (!packs) {
    status.textContent = "Could not load the wax packs. Reload the page to try again.";
    return;
  }
  waxPackList.packs = sortWaxPacks(packs);
  setCmsRailCount("waxPacks", packs.length);

  // Manufacturers in the owner's order, then any older ones A to Z; only those with packs.
  const present = new Set(packs.map((pack) => pack.manufacturer).filter(Boolean));
  const makers = [...WAX_PACK_MANUFACTURERS.filter((name) => present.has(name)),
    ...[...present].filter((name) => !WAX_PACK_MANUFACTURERS.includes(name)).sort()];
  const makerSelect = waxPackField("waxPackMaker");
  makers.forEach((name) => makerSelect.add(new Option(name, name)));

  Object.entries(WAX_PACK_GAPS).forEach(([key, gap]) => {
    const button = waxPackField(gap.id);
    button.textContent = `${gap.label} (${packs.filter(gap.test).length})`;
    button.addEventListener("click", () => {
      const pressed = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(pressed));
      setWaxPackFilter(key, pressed);
    });
  });
  document.querySelectorAll("#waxPackTypes button").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("#waxPackTypes button").forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
    setWaxPackFilter("type", button.dataset.type);
  }));
  waxPackField("waxPackSearch").addEventListener("input", (event) => setWaxPackFilter("q", event.target.value));
  makerSelect.addEventListener("change", (event) => setWaxPackFilter("manufacturer", event.target.value));
  waxPackField("waxPackExpand").addEventListener("click", () => setWaxPackExpanded(true));
  waxPackField("waxPackCollapse").addEventListener("click", () => setWaxPackExpanded(false));

  renderWaxPackList();
}

function setWaxPackFilter(key, value) {
  waxPackList.filters[key] = value;
  renderWaxPackList();
}

function waxPackFiltering() {
  const { q, manufacturer, type, noBack, noReview, noNotes } = waxPackList.filters;
  return Boolean(q.trim() || manufacturer || type || noBack || noReview || noNotes);
}

function waxPackMatches(pack) {
  const { q, manufacturer, type } = waxPackList.filters;
  const query = q.trim().toLowerCase();
  return (!query || pack.name.toLowerCase().includes(query)) &&
    (!manufacturer || pack.manufacturer === manufacturer) &&
    (!type || (pack.type || "main") === type) &&
    Object.entries(WAX_PACK_GAPS).every(([key, gap]) => !waxPackList.filters[key] || gap.test(pack));
}

function renderWaxPackList() {
  // An unfiltered list shows every season as you left it, so its open ones are the ones to remember.
  if (!waxPackList.wasFiltering) {
    waxPackList.opened = new Set([...document.querySelectorAll("#waxPackSeasons .cms-group[open]")].map((d) => d.dataset.year));
  }
  waxPackList.wasFiltering = waxPackFiltering();
  const shown = waxPackList.packs.filter(waxPackMatches);
  const seasons = new Map();
  shown.forEach((pack) => {
    if (!seasons.has(pack.year)) seasons.set(pack.year, []);
    seasons.get(pack.year).push(pack);
  });
  const filtering = waxPackList.wasFiltering;
  waxPackField("waxPackSeasons").innerHTML = [...seasons]
    .map(([year, packs]) => waxPackSeasonHtml(year, packs, filtering)).join("");

  const total = waxPackList.packs.length;
  const totalSeasons = new Set(waxPackList.packs.map((pack) => pack.year)).size;
  waxPackField("waxPackListStatus").textContent = !total ? "No wax packs yet. Add the first with “+ New wax pack”."
    : !shown.length ? "No packs match."
    : filtering ? `Showing ${shown.length} of ${total} packs`
    : `${total} ${total === 1 ? "pack" : "packs"} in ${totalSeasons} ${totalSeasons === 1 ? "season" : "seasons"}`;
}

/** One season: a <details>, closed unless opened by hand, and always open while a filter narrows the list. */
function waxPackSeasonHtml(year, packs, filtering) {
  const season = waxPackSeason(year);
  const open = filtering || waxPackList.opened.has(String(year));
  const count = `${packs.length} ${packs.length === 1 ? "pack" : "packs"}`;
  return `<details class="cms-group" data-year="${year}"${open ? " open" : ""}>` +
    `<summary><span class="cms-group-name">${season}</span> <span class="cms-list-sub">${count}</span></summary>` +
    `<div class="cms-group-body"><a class="cms-group-add" href="newWaxPack.html?year=${year}">+ Add a ${season} pack</a>` +
    `<table class="cms-list-table cms-list-table-wp"><caption class="visually-hidden">Wax packs from ${season}</caption>` +
    `<thead><tr><th scope="col">Front / back</th><th scope="col">Pack</th><th scope="col">Packaging</th>` +
    `<th scope="col" class="cms-num">Cards</th><th scope="col" class="cms-num">Price</th><th scope="col">Review</th></tr></thead>` +
    `<tbody>${packs.map(waxPackRowHtml).join("")}</tbody></table></div></details>`;
}

/** One pack's row; the thumbs have empty alt text, as the pack's name sits beside them. */
function waxPackRowHtml(pack) {
  const thumb = (fileName) => fileName
    ? `<img src="${WAX_PACK_IMAGE_BASE}${encodeURIComponent(fileName)}" alt="" width="36" height="48" loading="lazy" decoding="async">`
    : `<span class="cms-thumb-none">None</span>`;
  const href = `waxPackEdit.html?year=${pack.year}&packKey=${encodeURIComponent(pack.packKey)}`;
  const tag = pack.backImg ? "" : ` <span class="cms-tag">No back image</span>`;
  const review = pack.reviewSlug
    ? `<a href="/reviews/${encodeURIComponent(pack.reviewSlug)}/" target="_blank" rel="noopener">Linked <span aria-hidden="true">↗</span><span class="visually-hidden">(opens in a new tab)</span></a>`
    : `<span class="cms-muted">—</span>`;
  return `<tr><td class="cms-thumb"><span class="cms-thumbs">${thumb(pack.frontImg)}${thumb(pack.backImg)}</span></td>` +
    `<th scope="row"><a href="${href}">${escapeHtml(pack.name)}</a>${tag}<span class="cms-list-sub">${escapeHtml(pack.manufacturer || "")}</span></th>` +
    `<td>${escapeHtml(pack.packaging || "")}</td><td class="cms-num">${pack.numCards ?? ""}</td>` +
    `<td class="cms-num">${escapeHtml(pack.price || "—")}</td><td>${review}</td></tr>`;
}

/** Expand all / Collapse all: sets every shown season, and remembers it for the next re-render. */
function setWaxPackExpanded(open) {
  document.querySelectorAll("#waxPackSeasons .cms-group").forEach((details) => { details.open = open; });
  waxPackList.opened = open ? new Set(waxPackList.packs.map((pack) => String(pack.year))) : new Set();
}

/************************************* The form (newWaxPack.html, waxPackEdit.html) *************************************/

/** Shared wiring: the fixed dropdowns, counters, submit, live preview, dirty tracking and the leave-page prompt. */
function initWaxPackForm(reviews) {
  fillWaxPackSelect("wpManufacturer", WAX_PACK_MANUFACTURERS.map((name) => [name, name]), "Choose…");
  fillWaxPackSelect("wpPackaging", WAX_PACK_PACKAGING.map((name) => [name, name]), "Choose…");
  fillWaxPackSelect("wpReviewSlug", reviews.map((set) => [set.seoURLSlug, set.setName]), "None");
  initCharCount("wpNotesFront", WAX_PACK_NOTES_FRONT_SOFT_MAX);
  initCharCount("wpNotesBack", WAX_PACK_NOTES_BACK_SOFT_MAX);

  const form = waxPackField("waxPackForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitWaxPack();
  });
  form.addEventListener("input", (event) => {
    waxPackDirty = true;
    if (event.target.tagName === "TEXTAREA") autosizeTextarea(event.target);
    updateWaxPackPreview();
  });
  // Selects and radios fire input too, so change only marks the form dirty; re-rendering on it would
  // un-flip the preview when a text box loses focus.
  form.addEventListener("change", () => { waxPackDirty = true; });
  window.addEventListener("beforeunload", (event) => {
    if (waxPackDirty) event.preventDefault();
  });
}

async function initNewWaxPackPage() {
  // Seasons from 1970-71 to this one, newest first; "+ Add a 1990-91 pack" on the list passes its year.
  const select = waxPackField("wpYear");
  for (let year = new Date().getFullYear(); year >= WAX_PACK_FIRST_SEASON; year--) select.add(new Option(waxPackSeason(year), year));
  const year = new URLSearchParams(document.location.search).get("year");
  if (year && [...select.options].some((option) => option.value === year)) select.value = year;

  initWaxPackForm(await loadWaxReviews());
  updateWaxPackPreview();
}

async function initEditWaxPackPage() {
  const [packs, reviews] = await Promise.all([loadWaxPacks(), loadWaxReviews()]);
  initWaxPackForm(reviews);
  const params = new URLSearchParams(document.location.search);
  const pack = (packs || []).find((item) => item.year === Number(params.get("year")) && item.packKey === params.get("packKey"));
  if (!pack) {
    waxPackField("errorDiv").textContent = packs
      ? "Couldn't find that pack. It may have been deleted."
      : "Could not load the wax packs. Reload the page to try again.";
    waxPackField("wpHeading").textContent = "Not found";
    waxPackField("wpCrumbSeason").textContent = "Not found";
    waxPackField("wpCrumbPack").hidden = true;
    waxPackField("waxPackForm").hidden = true;
    return;
  }
  populateWaxPackForm(pack);
}

function fillWaxPackSelect(selectId, options, placeholder) {
  const select = waxPackField(selectId);
  select.innerHTML = "";
  select.add(new Option(placeholder, ""));
  options.forEach(([value, label]) => select.add(new Option(label, value)));
}

/** Selects a saved value; one that is no longer in the list (older data) is kept as an extra option so saving doesn't drop it. */
function setWaxPackSelect(selectId, value) {
  const select = waxPackField(selectId);
  if (value && ![...select.options].some((option) => option.value === value)) {
    select.add(new Option(value, value));
  }
  select.value = value;
}

/** Fills the edit form from a saved pack; the season (the table's partition key) can't change. */
function populateWaxPackForm(pack) {
  _waxPackBeingEdited = pack;
  const season = waxPackSeason(pack.year);
  document.title = `cardStack cms - ${pack.name}`;
  waxPackField("wpHeading").textContent = pack.name;
  waxPackField("wpCrumbSeason").textContent = season;
  waxPackField("wpCrumbPack").textContent = pack.name;
  waxPackField("wpSeason").value = season;

  waxPackField("wpName").value = pack.name;
  const type = document.querySelector(`input[name="wpType"][value="${pack.type || "main"}"]`);
  if (type) type.checked = true;
  setWaxPackSelect("wpReviewSlug", pack.reviewSlug || "");
  setWaxPackSelect("wpManufacturer", pack.manufacturer);
  setWaxPackSelect("wpPackaging", pack.packaging);
  waxPackField("wpNumCards").value = pack.numCards ?? "";
  waxPackField("wpPrice").value = pack.price || "";
  waxPackField("wpFrontImg").value = pack.frontImg || "";
  waxPackField("wpBackImg").value = pack.backImg || "";
  // Packs saved before the notes were split have only "notes", which counts as the front note.
  waxPackField("wpNotesFront").value = pack.notesFront || pack.notes || "";
  waxPackField("wpNotesBack").value = pack.notesBack || "";
  refreshCharCounts();
  ["wpNotesFront", "wpNotesBack"].forEach((id) => autosizeTextarea(waxPackField(id)));
  showWaxPackImage("Front");
  showWaxPackImage("Back");
  if (pack.updatedAt) {
    waxPackField("wpLastUpdated").textContent =
      `Last updated ${formatWorthDate(pack.updatedAt)}. The Wax Museum picks up changes within 30 minutes.`;
  }
  updateWaxPackPreview();
}

/** The form's values, as the save request sends them. */
function waxPackFormValues() {
  const value = (id) => waxPackField(id).value.trim();
  return {
    year: _waxPackBeingEdited ? _waxPackBeingEdited.year : parseInt(value("wpYear"), 10),
    name: value("wpName"),
    reviewSlug: value("wpReviewSlug"),
    manufacturer: value("wpManufacturer"),
    packaging: value("wpPackaging"),
    type: document.querySelector('input[name="wpType"]:checked')?.value || "",
    numCards: parseInt(value("wpNumCards"), 10),
    price: value("wpPrice"),
    frontImg: value("wpFrontImg"),
    backImg: value("wpBackImg"),
    notesFront: value("wpNotesFront"),
    notesBack: value("wpNotesBack")
  };
}

/** "In The Wax Museum": the museum's own card (buildWaxPackCard(), waxMuseum.js) for what's in the form. */
function updateWaxPackPreview() {
  const values = waxPackFormValues();
  const pack = { ...values, name: values.name || "Pack name appears here…",
    numCards: Number.isInteger(values.numCards) ? values.numCards : "" };
  // Index 1: the front loads now, without the museum's high priority for its first card.
  waxPackField("wpPreview").replaceChildren(buildWaxPackCard(pack, 1));
  updateWaxPackPriceWarning(values);
}

// "$1.99", "59¢", "¢0.59" (written for 59¢) or "¢59" -> cents, or null for anything else.
function waxPackCents(text) {
  const match = /^\$\s*(\d+(?:\.\d{1,2})?)$|^(\d+(?:\.\d+)?)\s*¢$|^¢\s*(\d*\.?\d+)$/.exec(text.trim());
  if (!match) return null;
  if (match[1]) return Math.round(Number(match[1]) * 100);
  const cents = Number(match[2] ?? match[3]);
  return cents < 1 ? Math.round(cents * 100) : Math.round(cents);
}

/** Flags a front note that names a price the Price field doesn't; a nudge only, never blocks a save. */
function updateWaxPackPriceWarning(values) {
  const warning = waxPackField("wpPriceWarning");
  const fieldCents = waxPackCents(values.price);
  const mentioned = values.notesFront.match(/\$\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d+)?\s*¢|¢\s*\d*\.?\d+/g) || [];
  const mismatch = fieldCents !== null && mentioned.length && !mentioned.some((text) => waxPackCents(text) === fieldCents);
  warning.textContent = mismatch ? `This note says ${mentioned[0]} but the Price field says ${values.price}. Worth a check.` : "";
}

/************************************* Front and back images *************************************/

/** Opens the shared image browser (cmsImageBrowser.js) on the wax pack folder and fills that side with the pick. */
function browseWaxPackImage(side) {
  openImageBrowser(`wp${side}Img`, (fileName) => {
    waxPackField(`wp${side}Img`).value = fileName;
    waxPackDirty = true;
    showWaxPackImage(side);
    updateWaxPackPreview();
  }, WAX_PACK_IMAGE_DIR, processWaxPackImage, `Choose the ${side.toLowerCase()} image`);
}

function removeWaxPackImage(side) {
  waxPackField(`wp${side}Img`).value = "";
  waxPackDirty = true;
  showWaxPackImage(side);
  updateWaxPackPreview();
  waxPackField(`wp${side}Button`).focus();
}

/** Fills one side's slot: the image (hidden when empty or broken), its file name, and its buttons. */
function showWaxPackImage(side) {
  const name = waxPackField(`wp${side}Img`).value.trim();
  const img = waxPackField(`wp${side}Preview`);
  waxPackField(`wp${side}Name`).textContent = name;
  waxPackField(`wp${side}Button`).textContent = name ? "Change" : "Choose or upload";
  waxPackField(`wp${side}Remove`).hidden = !name;
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (name) {
    img.src = WAX_PACK_IMAGE_BASE + encodeURIComponent(name);
  } else {
    img.hidden = true;
    img.removeAttribute("src");
  }
}

/************************************* Save and delete *************************************/

/** Creates a pack (new page) or updates the loaded one (edit page); both return to the list. The browser's own
 *  checks (required fields, 1 to 200 cards) have passed by the time the form's submit event gets here. */
async function submitWaxPack() {
  const status = waxPackField("wpSaveStatus");
  const payload = waxPackFormValues();
  if (_waxPackBeingEdited) payload.packKey = _waxPackBeingEdited.packKey;

  const button = waxPackField("cmsSubmitButton");
  button.disabled = true;
  status.textContent = "Saving…";
  try {
    const token = await getAuthToken();
    const response = await fetch(WAX_PACK_SAVE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    status.textContent = "";
    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    waxPackDirty = false;
    if (!_waxPackBeingEdited) clearCmsRailCounts();
    await cmsAlert(_waxPackBeingEdited ? "Wax pack updated." : "Wax pack saved.", { success: true });
    window.location.href = WAX_PACK_LIST_URL;
  } catch (error) {
    console.log("Wax pack save error:", error);
    status.textContent = "";
    await cmsAlert("Network error saving the wax pack.");
  } finally {
    button.disabled = false;
  }
}

async function deleteWaxPack() {
  if (!_waxPackBeingEdited) return;
  if (!await cmsConfirm("Delete this wax pack? This cannot be undone.")) return;

  try {
    const token = await getAuthToken();
    const response = await fetch(WAX_PACK_DELETE_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ year: _waxPackBeingEdited.year, packKey: _waxPackBeingEdited.packKey })
    });
    const data = await response.json();
    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    waxPackDirty = false;
    clearCmsRailCounts();
    await cmsAlert(data.message || "Wax pack deleted.", { success: true });
    window.location.href = WAX_PACK_LIST_URL;
  } catch (error) {
    console.log("Wax pack delete error:", error);
    await cmsAlert("Network error deleting the wax pack.");
  }
}
