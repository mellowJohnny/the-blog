/** Money Wax CMS (cards and sets worth money, shown on whatsItWorth.html): pickMoneyWax.html (the list),
 *  with a dialog for a set's intro, newMoneyWax.html (add) and moneyWaxEdit.html (update/delete). */

const MONEY_WAX_SAVE_URL = "https://8ul66e5wm0.execute-api.us-east-2.amazonaws.com/prod"; // saveMoneyWax API
const MONEY_WAX_DELETE_URL = "https://gznof2yl2b.execute-api.us-east-2.amazonaws.com/prod"; // deleteMoneyWax API
const MONEY_WAX_GET_URL = "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod"; // getMoneyWax API
const MONEY_WAX_SETS_URL = "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod"; // getPublicCardSets API

const MONEY_WAX_LIST_URL = "/cms/pickMoneyWax.html";
const MONEY_WAX_PRICE_IDS = ["mwUngradedLow", "mwUngradedHigh", "mwGradedLow", "mwGradedHigh"];

let _moneyWaxBeingEdited = null;
let moneyWaxDirty = false;

// The list page's data and filters; closed holds the setIDs folded by hand, kept across re-renders.
const moneyWaxList = { groups: [], filters: { q: "", season: "", noImage: false }, closed: new Set() };

function moneyWaxField(id) {
  return document.getElementById(id);
}

/** "#16 Joe Nieuwendyk RC", or just the title for a whole set, box or pack. */
function moneyWaxEntryName(item) {
  return `${item.cardNumber ? `#${item.cardNumber} ` : ""}${item.title}`;
}

// A set's stored year is its season's first year: 1990 -> "1990-91" (browseSeasonLabel(), browseBySet.js).
function moneyWaxSeason(year) {
  return typeof year === "number" ? `${year}-${String((year + 1) % 100).padStart(2, "0")}` : "";
}

/************************************* Loading *************************************/

/** Every item (with each set's intro record too when asked), or null if the request fails.
 *  no-store: the public endpoint is browser-cached for 30 minutes. */
async function loadMoneyWax(withIntros = false) {
  try {
    const response = await fetch(withIntros ? `${MONEY_WAX_GET_URL}?intros=1` : MONEY_WAX_GET_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Money Wax load error:", error);
    return null;
  }
}

/** Live sets with a review page, oldest season first; [] if the request fails. */
async function loadMoneyWaxSets() {
  try {
    const response = await fetch(MONEY_WAX_SETS_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sets = await response.json();
    return sets.filter((set) => set.seoURLSlug).sort((a, b) => a.year - b.year || a.setName.localeCompare(b.setName));
  } catch (error) {
    console.log("Money Wax set list error:", error);
    return [];
  }
}

/************************************* The list (pickMoneyWax.html) *************************************/

async function initMoneyWaxList() {
  const status = moneyWaxField("moneyWaxListStatus");
  const [records, sets] = await Promise.all([loadMoneyWax(true), loadMoneyWaxSets()]);
  if (!records) {
    status.textContent = "Could not load the Money Wax list. Reload the page to try again.";
    return;
  }
  const items = records.filter((item) => !worthIsSetIntro(item));
  const intros = new Map(records.filter(worthIsSetIntro).map((record) => [record.setID, record.intro]));
  setCmsRailCount("moneyWax", items.length);

  // One group per set (one with only an intro too), oldest season first, as the public page orders them;
  // a set that isn't live is listed last.
  const setsById = new Map(sets.map((set) => [set.setID, set]));
  const bySet = new Map([...intros.keys()].map((setID) => [setID, []]));
  items.forEach((item) => {
    if (!bySet.has(item.setID)) bySet.set(item.setID, []);
    bySet.get(item.setID).push(item);
  });
  moneyWaxList.groups = [...bySet].map(([setID, entries]) => {
    const set = setsById.get(setID);
    return { setID, set, live: Boolean(set), year: set?.year, season: moneyWaxSeason(set?.year),
      setName: set?.setName || `Set ${setID} (not live)`, entries: sortMoneyWax(entries), intro: intros.get(setID) || "" };
  }).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.setName.localeCompare(b.setName));

  const seasonSelect = moneyWaxField("moneyWaxSeason");
  [...new Set(moneyWaxList.groups.map((group) => group.season).filter(Boolean))]
    .forEach((season) => seasonSelect.add(new Option(season, season)));

  moneyWaxField("moneyWaxSearch").addEventListener("input", (event) => setMoneyWaxFilter("q", event.target.value));
  seasonSelect.addEventListener("change", (event) => setMoneyWaxFilter("season", event.target.value));
  moneyWaxField("moneyWaxNoImage").addEventListener("click", (event) => {
    const pressed = event.currentTarget.getAttribute("aria-pressed") !== "true";
    event.currentTarget.setAttribute("aria-pressed", String(pressed));
    setMoneyWaxFilter("noImage", pressed);
  });
  moneyWaxField("moneyWaxSets").addEventListener("click", (event) => {
    const button = event.target.closest("[data-intro-set]");
    if (button) openMoneyWaxIntro(button.dataset.introSet);
  });
  initMoneyWaxIntroDialog();
  moneyWaxField("moneyWaxExpand").addEventListener("click", () => setMoneyWaxExpanded(true));
  moneyWaxField("moneyWaxCollapse").addEventListener("click", () => setMoneyWaxExpanded(false));
  initCmsFold("moneyWaxSets", "moneyWaxExpand", "moneyWaxCollapse");
  // toggle doesn't bubble, so it's caught on the way down; it records hand-folded sets.
  moneyWaxField("moneyWaxSets").addEventListener("toggle", (event) => {
    const setID = event.target.dataset?.setId;
    if (setID === undefined) return;
    if (event.target.open) moneyWaxList.closed.delete(setID);
    else moneyWaxList.closed.add(setID);
  }, true);

  renderMoneyWaxList();
}

function setMoneyWaxFilter(key, value) {
  moneyWaxList.filters[key] = value;
  renderMoneyWaxList();
}

/** The groups and entries the filters leave; a set-name match keeps all of that set's entries.
 *  A set with only an intro shows until a search or the no-image filter narrows the list. */
function moneyWaxFilteredGroups() {
  const { q, season, noImage } = moneyWaxList.filters;
  const query = q.trim().toLowerCase().replace(/^#/, "");
  return moneyWaxList.groups.filter((group) => !season || group.season === season).map((group) => {
    const setMatches = query && group.setName.toLowerCase().includes(query);
    const entries = group.entries.filter((item) => (!noImage || !item.image) && (!query || setMatches ||
      `${item.cardNumber || ""} ${item.title}`.toLowerCase().includes(query)));
    return { ...group, entries };
  }).filter((group) => group.entries.length || (!query && !noImage && group.intro));
}

function renderMoneyWaxList() {
  const status = moneyWaxField("moneyWaxListStatus");
  const groups = moneyWaxFilteredGroups();
  const filtering = Boolean(moneyWaxList.filters.q.trim() || moneyWaxList.filters.noImage);
  moneyWaxField("moneyWaxSets").innerHTML = groups.map((group) => moneyWaxSetHtml(group, filtering)).join("");

  const total = moneyWaxList.groups.length;
  status.textContent = !total ? "Nothing listed yet. Add the first entry with “+ New entry”."
    : !groups.length ? "No entries match."
    : `Showing ${groups.length} of ${total} ${total === 1 ? "set" : "sets"}`;
}

/** One set: a <details> (open unless folded by hand; always open while a search or filter narrows it). */
function moneyWaxSetHtml(group, filtering) {
  const open = filtering || !moneyWaxList.closed.has(group.setID);
  const count = `${group.entries.length} ${group.entries.length === 1 ? "entry" : "entries"}`;
  const id = encodeURIComponent(group.setID);
  const add = group.live
    ? `<a class="cms-group-add" href="newMoneyWax.html?setID=${id}">+ Add to this set</a>` +
      `<button type="button" class="cms-link-btn cms-group-add" data-intro-set="${escapeHtml(group.setID)}">${group.intro ? "Edit set intro" : "+ Add set intro"}</button>` : "";
  const table = group.entries.length
    ? `<table class="cms-list-table cms-list-table-mw"><caption class="visually-hidden">Entries in ${escapeHtml(group.setName)}</caption>` +
      `<thead><tr><th scope="col"><span class="visually-hidden">Image</span></th><th scope="col">Entry</th>` +
      `<th scope="col" class="cms-num">Ungraded</th><th scope="col" class="cms-num">PSA 9+</th><th scope="col">Updated</th></tr></thead>` +
      `<tbody>${group.entries.map(moneyWaxRowHtml).join("")}</tbody></table>`
    : `<p class="cms-muted">No entries yet, so the set isn't on What's It Worth? until one is added.</p>`;
  return `<details class="cms-group" data-set-id="${escapeHtml(group.setID)}"${open ? " open" : ""}>` +
    `<summary><span class="cms-group-name">${escapeHtml(group.setName)}</span> <span class="cms-list-sub">${count}</span></summary>` +
    `<div class="cms-group-body">${add}${table}</div></details>`;
}

/** One entry's row; its thumb has empty alt text, as the entry's name sits beside it. */
function moneyWaxRowHtml(item) {
  const href = `moneyWaxEdit.html?setID=${encodeURIComponent(item.setID)}&itemKey=${encodeURIComponent(item.itemKey)}`;
  const thumb = item.image
    ? `<img src="${worthImageUrl(item.image)}" alt="" width="36" height="48" loading="lazy" decoding="async">`
    : `<span class="cms-thumb-none">None</span>`;
  return `<tr><td class="cms-thumb">${thumb}</td>` +
    `<th scope="row"><a href="${href}">${escapeHtml(moneyWaxEntryName(item))}</a></th>` +
    `<td class="cms-num">${formatWorthRange(item.ungradedLow, item.ungradedHigh)}</td>` +
    `<td class="cms-num">${formatWorthRange(item.gradedLow, item.gradedHigh)}</td>` +
    `<td>${formatWorthDate(item.updatedAt)}</td></tr>`;
}

/** Expand all / Collapse all: sets every shown set, and remembers it for the next re-render. */
function setMoneyWaxExpanded(open) {
  document.querySelectorAll(".cms-group").forEach((details) => { details.open = open; });
  moneyWaxList.closed = open ? new Set() : new Set(moneyWaxList.groups.map((group) => group.setID));
}

/************************************* The form (newMoneyWax.html, moneyWaxEdit.html) *************************************/

/** Shared wiring: submit (both buttons), live preview, dirty tracking and the leave-page prompt. */
function initMoneyWaxForm() {
  const form = moneyWaxField("moneyWaxForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitMoneyWax(event.submitter?.value === "another");
  });
  form.addEventListener("input", (event) => {
    moneyWaxDirty = true;
    if (event.target.id === "mwNotes") autosizeTextarea(event.target);
    if (MONEY_WAX_PRICE_IDS.includes(event.target.id)) moneyWaxField("mwSaveStatus").textContent = "";
    updateMoneyWaxPreview();
  });
  form.addEventListener("change", () => { moneyWaxDirty = true; });
  window.addEventListener("beforeunload", (event) => {
    if (moneyWaxDirty) event.preventDefault();
  });
}

async function initNewMoneyWaxPage() {
  initMoneyWaxForm();
  updateMoneyWaxPreview();
  const sets = await loadMoneyWaxSets();
  const select = moneyWaxField("mwSet");
  if (!sets.length) {
    moneyWaxField("errorDiv").textContent = "Could not load the card sets. Reload the page to try again.";
    return;
  }
  sets.forEach((set) => select.add(new Option(set.setName, set.setID)));
  // "+ Add to this set" on the list passes its set.
  const setID = new URLSearchParams(document.location.search).get("setID");
  if (setID && sets.some((set) => set.setID === setID)) select.value = setID;
}

async function initEditMoneyWaxPage() {
  initMoneyWaxForm();
  const [items, sets] = await Promise.all([loadMoneyWax(), loadMoneyWaxSets()]);
  const params = new URLSearchParams(document.location.search);
  const item = (items || []).find((entry) => entry.setID === params.get("setID") && entry.itemKey === params.get("itemKey"));
  if (!item) {
    moneyWaxField("errorDiv").textContent = items
      ? "Couldn't find that entry. It may have been deleted."
      : "Could not load the Money Wax list. Reload the page to try again.";
    moneyWaxField("mwHeading").textContent = "Not found";
    moneyWaxField("mwCrumbEntry").textContent = "Not found";
    moneyWaxField("moneyWaxForm").hidden = true;
    return;
  }
  const set = sets.find((entry) => entry.setID === item.setID);
  populateMoneyWaxForm(item, set);
}

/** Fills the edit form from a saved item; the set (the table's partition key) can't change. */
function populateMoneyWaxForm(item, set) {
  _moneyWaxBeingEdited = item;
  const setName = set?.setName || `Set ${item.setID} (not live)`;
  const name = moneyWaxEntryName(item);
  document.title = `cardStack cms - ${name}`;
  moneyWaxField("mwHeading").textContent = name;
  moneyWaxField("mwCrumbSet").textContent = setName;
  moneyWaxField("mwCrumbEntry").textContent = name;
  moneyWaxField("mwSetName").value = setName;

  moneyWaxField("mwCardNumber").value = item.cardNumber || "";
  moneyWaxField("mwTitle").value = item.title;
  [item.ungradedLow, item.ungradedHigh, item.gradedLow, item.gradedHigh]
    .forEach((value, i) => { moneyWaxField(MONEY_WAX_PRICE_IDS[i]).value = value ?? ""; });
  moneyWaxField("mwNotes").value = item.notes || "";
  autosizeTextarea(moneyWaxField("mwNotes"));
  moneyWaxField("mwImage").value = item.image || "";
  showMoneyWaxImage();

  if (item.updatedAt) {
    moneyWaxField("mwLastUpdated").textContent =
      `Last updated ${formatWorthDate(item.updatedAt)}. Saving sets it to today and starts a site build.`;
  }
  // Its season's page on What's It Worth? (dark-deployed under /cms for now).
  if (set) moneyWaxField("mwPreviewLink").href = worthSeasonPath(set.year, moneyWaxSeason);
  updateMoneyWaxPreview();
}

/** The form's values, prices still as typed. */
function moneyWaxFormValues() {
  const value = (id) => moneyWaxField(id).value.trim();
  return {
    setID: _moneyWaxBeingEdited ? _moneyWaxBeingEdited.setID : value("mwSet"),
    cardNumber: value("mwCardNumber"),
    title: value("mwTitle"),
    ungradedLow: moneyWaxPriceValue("mwUngradedLow"),
    ungradedHigh: moneyWaxPriceValue("mwUngradedHigh"),
    gradedLow: moneyWaxPriceValue("mwGradedLow"),
    gradedHigh: moneyWaxPriceValue("mwGradedHigh"),
    notes: value("mwNotes"),
    image: value("mwImage")
  };
}

/** A price box's value for the payload: "$1,200" -> "1200"; the Lambda checks it's a number. */
function moneyWaxPriceValue(id) {
  return moneyWaxField(id).value.replace(/[$,\s]/g, "");
}

// A typed price as a number, undefined when blank, NaN when not a usable price.
function moneyWaxPrice(text) {
  if (text === "") return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : NaN;
}

/** The Lambda's range rules, checked first: { problem, field } for the first one broken, or null. */
function moneyWaxRangeProblem(values) {
  const ranges = [["Ungraded", "mwUngradedLow", values.ungradedLow, values.ungradedHigh],
    ["PSA Graded 9+", "mwGradedLow", values.gradedLow, values.gradedHigh]];
  for (const [label, lowId, lowText, highText] of ranges) {
    const [low, high] = [moneyWaxPrice(lowText), moneyWaxPrice(highText)];
    const highId = lowId.replace("Low", "High");
    if (Number.isNaN(low)) return { problem: `${label}: the low price must be a number, like 0.50 or 12.`, field: lowId };
    if (Number.isNaN(high)) return { problem: `${label}: the high price must be a number, like 0.50 or 12.`, field: highId };
    if ((low === undefined) !== (high === undefined)) {
      return { problem: `${label} needs both a low and a high price, or neither.`, field: low === undefined ? lowId : highId };
    }
    if (low > high) return { problem: `${label}: the low price is above the high price.`, field: lowId };
  }
  if (values.ungradedLow === "" && values.gradedLow === "") {
    return { problem: "Give an Ungraded or a PSA Graded 9+ range.", field: "mwUngradedLow" };
  }
  return null;
}

/** "On the page": the entry as What's It Worth? shows it, through the public page's own worthItemHtml(). */
function updateMoneyWaxPreview() {
  const values = moneyWaxFormValues();
  const range = (low, high) => {
    const [a, b] = [moneyWaxPrice(low), moneyWaxPrice(high)];
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : [undefined, undefined];
  };
  const [ungradedLow, ungradedHigh] = range(values.ungradedLow, values.ungradedHigh);
  const [gradedLow, gradedHigh] = range(values.gradedLow, values.gradedHigh);
  // Saving stamps today's date, so that's the date shown.
  const card = { cardNumber: values.cardNumber, title: values.title || "Title appears here…", notes: values.notes,
    image: values.image, ungradedLow, ungradedHigh, gradedLow, gradedHigh, updatedAt: new Date().toISOString() };
  moneyWaxField("mwPreview").innerHTML = worthItemHtml(card, 0);
}

/************************************* A set's intro (the dialog on pickMoneyWax.html) *************************************/

// The open set's list group, whether its text has changed, and which question the confirm row is asking.
const moneyWaxIntro = { group: null, dirty: false, asking: "" };

function initMoneyWaxIntroDialog() {
  const dialog = moneyWaxField("mwIntroDialog");
  const box = moneyWaxField("mwIntroText");
  moneyWaxField("mwIntroForm").addEventListener("submit", (event) => {
    event.preventDefault();
    saveMoneyWaxIntro();
  });
  box.addEventListener("input", () => {
    moneyWaxIntro.dirty = true;
    autosizeTextarea(box);
    hideMoneyWaxIntroConfirm();
    updateMoneyWaxIntroPreview();
  });
  // Esc, ×, and Cancel all ask to close; unsaved text gets a "discard?" first.
  const requestClose = () => (dialog.requestClose ? dialog.requestClose() : closeMoneyWaxIntroUnlessDirty());
  moneyWaxField("mwIntroClose").addEventListener("click", requestClose);
  moneyWaxField("mwIntroCancel").addEventListener("click", requestClose);
  dialog.addEventListener("cancel", (event) => {
    if (!moneyWaxIntro.dirty) return;
    event.preventDefault();
    askMoneyWaxIntro("discard");
  });
  moneyWaxField("mwIntroDelete").addEventListener("click", () => askMoneyWaxIntro("delete"));
  moneyWaxField("mwIntroKeep").addEventListener("click", () => {
    hideMoneyWaxIntroConfirm();
    box.focus();
  });
  moneyWaxField("mwIntroGo").addEventListener("click", () => {
    if (moneyWaxIntro.asking === "delete") {
      deleteMoneyWaxIntro();
    } else {
      moneyWaxIntro.dirty = false;
      dialog.close();
    }
  });
}

// Where requestClose() is missing: the same check the cancel event makes.
function closeMoneyWaxIntroUnlessDirty() {
  if (moneyWaxIntro.dirty) askMoneyWaxIntro("discard");
  else moneyWaxField("mwIntroDialog").close();
}

function openMoneyWaxIntro(setID) {
  const group = moneyWaxList.groups.find((entry) => entry.setID === setID);
  if (!group?.set) return;
  Object.assign(moneyWaxIntro, { group, dirty: false });
  moneyWaxField("mwIntroTitle").textContent = `Set intro: ${group.set.setName}`;
  moneyWaxField("mwIntroText").value = group.intro || "";
  moneyWaxField("mwIntroDelete").hidden = !group.intro;
  moneyWaxField("mwIntroStatus").textContent = "";
  hideMoneyWaxIntroConfirm();
  updateMoneyWaxIntroPreview();
  moneyWaxField("mwIntroDialog").showModal();
  autosizeTextarea(moneyWaxField("mwIntroText")); // measurable only once the dialog is showing
}

/** "On the page": the set's heading and intro through the public page's own worthSetHtml(). The season page
 *  drops the year from the heading, as stripYearFromSetName() (wax.js) does. */
function updateMoneyWaxIntroPreview() {
  const label = (entry) => entry.setName.replace(/^\d{4}(-\d{2,4})?\s+/, "");
  const intro = moneyWaxField("mwIntroText").value || "The intro appears here…";
  moneyWaxField("mwIntroPreview").innerHTML = worthSetHtml(moneyWaxIntro.group.set, [], label, () => 0, intro);
}

// The confirm row keeps its space while hidden, so asking never moves the buttons under the pointer.
function askMoneyWaxIntro(kind) {
  moneyWaxIntro.asking = kind;
  const [text, keep, go] = kind === "delete"
    ? ["Delete this set's intro? Its cards stay. Can't be undone.", "Keep", "Delete"]
    : ["Discard your changes to this intro?", "Keep editing", "Discard"];
  moneyWaxField("mwIntroConfirmText").textContent = text;
  moneyWaxField("mwIntroKeep").textContent = keep;
  moneyWaxField("mwIntroGo").textContent = go;
  moneyWaxField("mwIntroConfirm").dataset.shown = "";
  moneyWaxField("mwIntroKeep").focus();
}

function hideMoneyWaxIntroConfirm() {
  moneyWaxIntro.asking = "";
  delete moneyWaxField("mwIntroConfirm").dataset.shown;
}

// POST or DELETE the set's intro record; the error text, or "" when it worked.
async function sendMoneyWaxIntro(method, intro) {
  const body = { setID: moneyWaxIntro.group.setID, itemKey: WORTH_SET_KEY, ...(method === "POST" ? { intro } : {}) };
  try {
    const token = await getAuthToken();
    const response = await fetch(method === "POST" ? MONEY_WAX_SAVE_URL : MONEY_WAX_DELETE_URL, {
      method, headers: { "Content-Type": "application/json", "Authorization": token }, body: JSON.stringify(body)
    });
    if (response.ok) return "";
    const data = await response.json().catch(() => ({}));
    return data.error || `The server answered ${response.status}.`;
  } catch (error) {
    console.log("Money Wax intro error:", error);
    return "Network error. Check the connection and try again.";
  }
}

// The dialog's own status line carries errors: the CMS alert can't show above a modal dialog.
async function saveMoneyWaxIntro() {
  const status = moneyWaxField("mwIntroStatus");
  const box = moneyWaxField("mwIntroText");
  if (!box.value.trim()) {
    status.textContent = "Write the intro first, or use Delete intro to remove it.";
    box.focus();
    return;
  }
  await finishMoneyWaxIntro(sendMoneyWaxIntro("POST", box.value), box.value.replace(/\r\n?/g, "\n").trim(),
    "Saved. The site rebuilds in a few minutes.");
}

async function deleteMoneyWaxIntro() {
  hideMoneyWaxIntroConfirm();
  await finishMoneyWaxIntro(sendMoneyWaxIntro("DELETE"), "", "Intro deleted. The site rebuilds in a few minutes.");
}

// After a save or delete: on success, close, redraw the list with the new intro and say so; else show the error.
async function finishMoneyWaxIntro(request, intro, message) {
  const status = moneyWaxField("mwIntroStatus");
  const buttons = [...moneyWaxField("mwIntroDialog").querySelectorAll("button")];
  buttons.forEach((button) => { button.disabled = true; });
  status.textContent = "Saving…";
  const error = await request;
  buttons.forEach((button) => { button.disabled = false; });
  if (error) {
    status.textContent = error;
    return;
  }
  const { setID } = moneyWaxIntro.group;
  moneyWaxIntro.group.intro = intro;
  moneyWaxIntro.dirty = false;
  moneyWaxField("mwIntroDialog").close();
  renderMoneyWaxList();
  await cmsAlert(message, { success: true });
  // The redraw replaced the button that opened the dialog, so focus goes to its replacement.
  document.querySelector(`[data-intro-set="${CSS.escape(setID)}"]`)?.focus();
}

/************************************* Image *************************************/

/** Opens the shared image browser (cmsImageBrowser.js) on the Money Wax folder; uploads are cropped like wax packs. */
function browseMoneyWaxImage() {
  openImageBrowser("mwImage", (fileName) => {
    moneyWaxField("mwImage").value = fileName;
    moneyWaxDirty = true;
    showMoneyWaxImage();
    updateMoneyWaxPreview();
  }, WORTH_IMAGE_DIR, processWaxPackImage, "Choose the item image");
}

/** Fills the slot: the image (hidden when empty or broken), its file name and the button's label. */
function showMoneyWaxImage() {
  const name = moneyWaxField("mwImage").value.trim();
  const img = moneyWaxField("mwImagePreview");
  moneyWaxField("mwImageName").textContent = name;
  moneyWaxField("mwImageButton").textContent = name ? "Change" : "Choose or upload";
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (name) {
    img.src = worthImageUrl(name);
  } else {
    img.hidden = true;
    img.removeAttribute("src");
  }
}

/************************************* Save and delete *************************************/

/** Creates an item (new page) or updates the loaded one (edit page). "Save and add another" stays on the
 *  new page with the set kept; every other save returns to the list. */
async function submitMoneyWax(addAnother = false) {
  const status = moneyWaxField("mwSaveStatus");
  const values = moneyWaxFormValues();
  const range = moneyWaxRangeProblem(values);
  if (range) {
    status.textContent = range.problem;
    moneyWaxField(range.field).focus();
    return;
  }
  const payload = { ...values };
  if (_moneyWaxBeingEdited) payload.itemKey = _moneyWaxBeingEdited.itemKey;

  const buttons = [...document.querySelectorAll("#moneyWaxForm [type=submit]")];
  buttons.forEach((button) => { button.disabled = true; });
  status.textContent = "Saving…";
  try {
    const token = await getAuthToken();
    const response = await fetch(MONEY_WAX_SAVE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = "";
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    moneyWaxDirty = false;
    if (!_moneyWaxBeingEdited) clearCmsRailCounts();
    if (addAnother) {
      resetMoneyWaxForm();
      status.textContent = `Saved ${moneyWaxEntryName(payload)}. The site rebuilds in a few minutes. Add the next one.`;
      return;
    }
    status.textContent = "";
    await cmsAlert(_moneyWaxBeingEdited ? "Updated. The site rebuilds in a few minutes." : "Saved. The site rebuilds in a few minutes.", { success: true });
    window.location.href = MONEY_WAX_LIST_URL;
  } catch (error) {
    console.log("Money Wax save error:", error);
    status.textContent = "";
    await cmsAlert("Network error saving the item.");
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

/** After "Save and add another": every field but the set is cleared, and focus goes back to Card #. */
function resetMoneyWaxForm() {
  ["mwCardNumber", "mwTitle", "mwNotes", "mwImage", ...MONEY_WAX_PRICE_IDS].forEach((id) => { moneyWaxField(id).value = ""; });
  autosizeTextarea(moneyWaxField("mwNotes"));
  showMoneyWaxImage();
  updateMoneyWaxPreview();
  moneyWaxField("mwCardNumber").focus();
}

async function deleteMoneyWax() {
  if (!_moneyWaxBeingEdited) return;
  if (!await cmsConfirm("Delete this from What's It Worth? This cannot be undone.")) return;

  try {
    const token = await getAuthToken();
    const response = await fetch(MONEY_WAX_DELETE_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ setID: _moneyWaxBeingEdited.setID, itemKey: _moneyWaxBeingEdited.itemKey })
    });
    const data = await response.json();
    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    moneyWaxDirty = false;
    clearCmsRailCounts();
    await cmsAlert(data.message || "Item deleted.", { success: true });
    window.location.href = MONEY_WAX_LIST_URL;
  } catch (error) {
    console.log("Money Wax delete error:", error);
    await cmsAlert("Network error deleting the item.");
  }
}
