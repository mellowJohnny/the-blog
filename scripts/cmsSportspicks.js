/** Figures (Sportspicks) CMS: pickSportspick.html (the list), newSportspick.html (add) and sportspickEdit.html (update/delete).
 *  All three also load the public mcfarlanesGarage.js: its sortFigures() orders the list, its buildFigureCard()
 *  draws the form's preview, and its SPORTSPICK_GET_URL and SPORTSPICK_IMAGE_BASE are used here. */

const SPORTSPICK_SAVE_URL = "https://ogga6wveok.execute-api.us-east-2.amazonaws.com/prod"; // saveSportspick API
const SPORTSPICK_DELETE_URL = "https://4ucf8sbc65.execute-api.us-east-2.amazonaws.com/prod"; // deleteSportspick API
const SPORTSPICK_IMAGE_DIR = "img/sportspicks/";
const SPORTSPICK_LIST_URL = "/cms/pickSportspick.html";
const SPORTSPICK_NOTES_SOFT_MAX = 110; // fills two lines of a desktop McFarlane's Garage card (initCharCount(), cmsFormUI.js)
const SPORTSPICK_FIRST_YEAR = 1990; // the New page's lowest release year

let _sportspickBeingEdited = null;
let sportspickDirty = false;

// The list page's figures and filters; opened holds the years opened by hand, kept across re-renders.
const sportspickList = { figures: [], dupes: new Set(), filters: { q: "", series: "", chase: false, noNotes: false, longNotes: false, dupes: false },
  opened: new Set(), wasFiltering: false };

function sportspickField(id) {
  return document.getElementById(id);
}

/************************************* Loading *************************************/

/** Every figure, or null if the request fails. no-store: the public endpoint is browser-cached for 30 minutes. */
async function loadSportspicks() {
  try {
    const response = await fetch(SPORTSPICK_GET_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Sportspicks load error:", error);
    return null;
  }
}

// Same year, player, series and variant (case and spacing ignored): two of these can't be told apart on the Garage.
function sportspickDupeKey(figure) {
  const norm = (text) => String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
  return [figure.releaseYear, norm(figure.playerName), norm(figure.series), norm(figure.variant)].join("|");
}

/************************************* The list (pickSportspick.html) *************************************/

// The four filter pills: each one's test, and the label its count is added to.
const SPORTSPICK_GAPS = {
  chase: { test: (figure) => Boolean((figure.variant || "").trim()), id: "figChase", label: "Chase variants" },
  noNotes: { test: (figure) => !(figure.notes || "").trim(), id: "figNoNotes", label: "No notes" },
  longNotes: { test: (figure) => (figure.notes || "").length > SPORTSPICK_NOTES_SOFT_MAX, id: "figLongNotes", label: `Notes over ${SPORTSPICK_NOTES_SOFT_MAX}` },
  dupes: { test: (figure) => sportspickList.dupes.has(sportspickDupeKey(figure)), id: "figDupes", label: "Possible duplicates" }
};

async function initSportspickList() {
  const status = sportspickField("figListStatus");
  const figures = await loadSportspicks();
  if (!figures) {
    status.textContent = "Could not load the figures. Reload the page to try again.";
    return;
  }
  sportspickList.figures = sortFigures(figures);
  setCmsRailCount("figures", figures.length);

  const seen = new Set();
  figures.forEach((figure) => {
    const key = sportspickDupeKey(figure);
    if (seen.has(key)) sportspickList.dupes.add(key);
    seen.add(key);
  });

  const seriesSelect = sportspickField("figSeries");
  [...new Set(figures.map((figure) => figure.series).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .forEach((series) => seriesSelect.add(new Option(series, series)));

  Object.entries(SPORTSPICK_GAPS).forEach(([key, gap]) => {
    const button = sportspickField(gap.id);
    button.textContent = `${gap.label} (${figures.filter(gap.test).length})`;
    button.addEventListener("click", () => {
      const pressed = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(pressed));
      setSportspickFilter(key, pressed);
    });
  });
  sportspickField("figSearch").addEventListener("input", (event) => setSportspickFilter("q", event.target.value));
  seriesSelect.addEventListener("change", (event) => setSportspickFilter("series", event.target.value));
  sportspickField("figExpand").addEventListener("click", () => setSportspickExpanded(true));
  sportspickField("figCollapse").addEventListener("click", () => setSportspickExpanded(false));
  initCmsFold("figYears", "figExpand", "figCollapse");

  renderSportspickList();
}

function setSportspickFilter(key, value) {
  sportspickList.filters[key] = value;
  renderSportspickList();
}

function sportspickFiltering() {
  const { q, series } = sportspickList.filters;
  return Boolean(q.trim() || series || Object.keys(SPORTSPICK_GAPS).some((key) => sportspickList.filters[key]));
}

function sportspickMatches(figure) {
  const { q, series } = sportspickList.filters;
  const query = q.trim().toLowerCase();
  return (!query || `${figure.playerName} ${figure.series}`.toLowerCase().includes(query)) &&
    (!series || figure.series === series) &&
    Object.entries(SPORTSPICK_GAPS).every(([key, gap]) => !sportspickList.filters[key] || gap.test(figure));
}

function renderSportspickList() {
  // An unfiltered list shows every year as you left it, so its open ones are the ones to remember.
  if (!sportspickList.wasFiltering) {
    sportspickList.opened = new Set([...document.querySelectorAll("#figYears .cms-group[open]")].map((d) => d.dataset.year));
  }
  sportspickList.wasFiltering = sportspickFiltering();
  const shown = sportspickList.figures.filter(sportspickMatches);
  const years = new Map();
  shown.forEach((figure) => {
    if (!years.has(figure.releaseYear)) years.set(figure.releaseYear, []);
    years.get(figure.releaseYear).push(figure);
  });
  const filtering = sportspickList.wasFiltering;
  sportspickField("figYears").innerHTML = [...years]
    .map(([year, figures]) => sportspickYearHtml(year, figures, filtering)).join("");

  const total = sportspickList.figures.length;
  const totalYears = new Set(sportspickList.figures.map((figure) => figure.releaseYear)).size;
  sportspickField("figListStatus").textContent = !total ? "No figures yet. Add the first with “+ New figure”."
    : !shown.length ? "No figures match."
    : filtering ? `Showing ${shown.length} of ${total} figures`
    : `${total} ${total === 1 ? "figure" : "figures"} in ${totalYears} release ${totalYears === 1 ? "year" : "years"}`;
}

/** One release year: a <details>, closed unless opened by hand, and always open while a filter narrows the list. */
function sportspickYearHtml(year, figures, filtering) {
  const open = filtering || sportspickList.opened.has(String(year));
  const count = `${figures.length} ${figures.length === 1 ? "figure" : "figures"}`;
  const dupeNote = figures.some(SPORTSPICK_GAPS.dupes.test)
    ? `<p class="cms-form-note">Same player and series with no variant to tell them apart. Add a variant to one, or delete the extra.</p>` : "";
  return `<details class="cms-group" data-year="${year}"${open ? " open" : ""}>` +
    `<summary><span class="cms-group-name">${year}</span> <span class="cms-list-sub">${count}</span></summary>` +
    `<div class="cms-group-body"><a class="cms-group-add" href="newSportspick.html?year=${year}">+ Add a ${year} figure</a>` +
    `<table class="cms-list-table cms-list-table-fig"><caption class="visually-hidden">Figures released in ${year}</caption>` +
    `<thead><tr><th scope="col">Photo</th><th scope="col">Player</th><th scope="col">Series</th>` +
    `<th scope="col" class="cms-num">Notes</th></tr></thead>` +
    `<tbody>${figures.map(sportspickRowHtml).join("")}</tbody></table>${dupeNote}</div></details>`;
}

/** One figure's row; the thumb has empty alt text, as the player's name sits beside it. */
function sportspickRowHtml(figure) {
  const thumb = figure.image
    ? `<img src="${SPORTSPICK_IMAGE_BASE}${encodeURIComponent(figure.image)}" alt="" width="36" height="48" loading="lazy" decoding="async">`
    : `<span class="cms-thumb-none">None</span>`;
  const href = `sportspickEdit.html?releaseYear=${figure.releaseYear}&figureKey=${encodeURIComponent(figure.figureKey)}`;
  const variant = (figure.variant || "").trim();
  const tags = (variant ? ` <span class="cms-tag">Chase</span>` : "") +
    (SPORTSPICK_GAPS.dupes.test(figure) ? ` <span class="cms-tag">Possible duplicate</span>` : "");
  const length = (figure.notes || "").length;
  const notes = !(figure.notes || "").trim() ? `<span class="cms-muted">None</span>`
    : length > SPORTSPICK_NOTES_SOFT_MAX ? `<span class="cms-over">${length} / ${SPORTSPICK_NOTES_SOFT_MAX}</span>`
    : `${length} / ${SPORTSPICK_NOTES_SOFT_MAX}`;
  return `<tr><td class="cms-thumb cms-thumb-check">${thumb}</td>` +
    `<th scope="row"><a href="${href}">${escapeHtml(figure.playerName)}</a>${tags}` +
    `${variant ? `<span class="cms-list-sub">${escapeHtml(variant)}</span>` : ""}</th>` +
    `<td>${escapeHtml(figure.series || "")}</td><td class="cms-num">${notes}</td></tr>`;
}

/** Expand all / Collapse all: sets every shown year, and remembers it for the next re-render. */
function setSportspickExpanded(open) {
  document.querySelectorAll("#figYears .cms-group").forEach((details) => { details.open = open; });
  sportspickList.opened = open ? new Set(sportspickList.figures.map((figure) => String(figure.releaseYear))) : new Set();
}

/************************************* The form (newSportspick.html, sportspickEdit.html) *************************************/

/** Shared wiring: the series suggestions, notes counter, submit, live preview, dirty tracking and the leave-page prompt. */
function initSportspickForm(figures) {
  const list = sportspickField("spSeriesList");
  [...new Set((figures || []).map((figure) => figure.series).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .forEach((series) => list.appendChild(new Option(series)));
  initCharCount("spNotes", SPORTSPICK_NOTES_SOFT_MAX);

  const form = sportspickField("sportspickForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitSportspick();
  });
  form.addEventListener("input", (event) => {
    sportspickDirty = true;
    if (event.target.tagName === "TEXTAREA") autosizeTextarea(event.target);
    updateSportspickPreview();
  });
  form.addEventListener("change", () => { sportspickDirty = true; });
  window.addEventListener("beforeunload", (event) => {
    if (sportspickDirty) event.preventDefault();
  });
}

async function initNewSportspickPage() {
  // Up to next year (figures are announced ahead); "+ Add a 2005 figure" on the list passes its year.
  const yearInput = sportspickField("spReleaseYear");
  yearInput.min = SPORTSPICK_FIRST_YEAR;
  yearInput.max = new Date().getFullYear() + 1;
  const year = Number(new URLSearchParams(document.location.search).get("year"));
  if (Number.isInteger(year) && year >= SPORTSPICK_FIRST_YEAR && year <= Number(yearInput.max)) yearInput.value = year;

  initSportspickForm(await loadSportspicks());
  updateSportspickPreview();
}

async function initEditSportspickPage() {
  const figures = await loadSportspicks();
  initSportspickForm(figures);
  const params = new URLSearchParams(document.location.search);
  const figure = (figures || []).find((item) => item.releaseYear === Number(params.get("releaseYear")) && item.figureKey === params.get("figureKey"));
  if (!figure) {
    sportspickField("errorDiv").textContent = figures
      ? "Couldn't find that figure. It may have been deleted."
      : "Could not load the figures. Reload the page to try again.";
    sportspickField("spHeading").textContent = "Not found";
    sportspickField("spCrumbYear").textContent = "Not found";
    sportspickField("spCrumbName").hidden = true;
    sportspickField("sportspickForm").hidden = true;
    return;
  }
  populateSportspickForm(figure);
}

/** Fills the edit form from a saved figure; the release year (the table's partition key) can't change. */
function populateSportspickForm(figure) {
  _sportspickBeingEdited = figure;
  document.title = `cardStack cms - ${figure.playerName}`;
  sportspickField("spHeading").textContent = `${figure.playerName} · ${figure.series}`;
  sportspickField("spCrumbYear").textContent = figure.releaseYear;
  sportspickField("spCrumbName").textContent = figure.playerName;

  sportspickField("spReleaseYear").value = figure.releaseYear;
  sportspickField("spPlayerName").value = figure.playerName;
  sportspickField("spSeries").value = figure.series;
  sportspickField("spVariant").value = figure.variant || "";
  sportspickField("spImage").value = figure.image || "";
  sportspickField("spNotes").value = figure.notes || "";
  refreshCharCounts();
  autosizeTextarea(sportspickField("spNotes"));
  showSportspickImage();
  if (figure.updatedAt) {
    sportspickField("spLastUpdated").textContent =
      `Last updated ${formatWorthDate(figure.updatedAt)}. McFarlane's Garage picks up changes within 30 minutes.`;
  }
  updateSportspickPreview();
}

/** The form's values, as the save request sends them. */
function sportspickFormValues() {
  const value = (id) => sportspickField(id).value.trim();
  return {
    releaseYear: _sportspickBeingEdited ? _sportspickBeingEdited.releaseYear : parseInt(value("spReleaseYear"), 10),
    playerName: value("spPlayerName"),
    series: value("spSeries"),
    variant: value("spVariant"),
    image: value("spImage"),
    notes: value("spNotes")
  };
}

/** "In McFarlane's Garage": the Garage's own card (buildFigureCard(), mcfarlanesGarage.js) for what's in the form. */
function updateSportspickPreview() {
  const values = sportspickFormValues();
  const figure = { ...values, playerName: values.playerName || "Player name appears here…",
    releaseYear: Number.isInteger(values.releaseYear) ? values.releaseYear : "" };
  // Index 1: the photo loads now, without the Garage's high priority for its first card. The zoom button does nothing here.
  sportspickField("spPreview").replaceChildren(buildFigureCard(figure, 1));
}

/************************************* Photo *************************************/

/** Opens the shared image browser (cmsImageBrowser.js) on the figures folder, processing uploads to keep their transparency. */
function browseSportspickImage() {
  openImageBrowser("spImage", (fileName) => {
    sportspickField("spImage").value = fileName;
    sportspickDirty = true;
    showSportspickImage();
    updateSportspickPreview();
  }, SPORTSPICK_IMAGE_DIR, processSportspickImage, "Choose the figure image");
}

function removeSportspickImage() {
  sportspickField("spImage").value = "";
  sportspickDirty = true;
  showSportspickImage();
  updateSportspickPreview();
  sportspickField("spImageButton").focus();
}

/** Fills the photo slot: the image (hidden when empty or broken), its file name, and its buttons. */
function showSportspickImage() {
  const name = sportspickField("spImage").value.trim();
  const img = sportspickField("spImagePreview");
  sportspickField("spImageName").textContent = name;
  sportspickField("spImageButton").textContent = name ? "Change" : "Choose or upload";
  sportspickField("spImageRemove").hidden = !name;
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (name) {
    img.src = SPORTSPICK_IMAGE_BASE + encodeURIComponent(name);
  } else {
    img.hidden = true;
    img.removeAttribute("src");
  }
}

/************************************* Save and delete *************************************/

/** Creates a figure (new page) or updates the loaded one (edit page); both return to the list. The browser's own
 *  checks (required fields, the year's range) have passed by the time the form's submit event gets here. */
async function submitSportspick() {
  const status = sportspickField("spSaveStatus");
  const payload = sportspickFormValues();
  if (_sportspickBeingEdited) payload.figureKey = _sportspickBeingEdited.figureKey;

  const button = sportspickField("cmsSubmitButton");
  button.disabled = true;
  status.textContent = "Saving…";
  try {
    const token = await getAuthToken();
    const response = await fetch(SPORTSPICK_SAVE_URL, {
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
    sportspickDirty = false;
    if (!_sportspickBeingEdited) clearCmsRailCounts();
    await cmsAlert(_sportspickBeingEdited ? "Figure updated." : "Figure saved.", { success: true });
    window.location.href = SPORTSPICK_LIST_URL;
  } catch (error) {
    console.log("Sportspicks save error:", error);
    status.textContent = "";
    await cmsAlert("Network error saving the figure.");
  } finally {
    button.disabled = false;
  }
}

async function deleteSportspick() {
  if (!_sportspickBeingEdited) return;
  if (!await cmsConfirm("Delete this figure? This cannot be undone.")) return;

  try {
    const token = await getAuthToken();
    const response = await fetch(SPORTSPICK_DELETE_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ releaseYear: _sportspickBeingEdited.releaseYear, figureKey: _sportspickBeingEdited.figureKey })
    });
    const data = await response.json();
    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    sportspickDirty = false;
    clearCmsRailCounts();
    await cmsAlert(data.message || "Figure deleted.", { success: true });
    window.location.href = SPORTSPICK_LIST_URL;
  } catch (error) {
    console.log("Sportspicks delete error:", error);
    await cmsAlert("Network error deleting the figure.");
  }
}
