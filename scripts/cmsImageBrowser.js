/** cmsImageBrowser.js - the S3 image picker (a <dialog> built on first use, on every CMS form with an image)
 * and the Images page (images.html). Both list the bucket through the cmsImagePicker Lambda. */

const CMS_IMAGE_LIST_URL = "https://y3d5n8hq61.execute-api.us-east-2.amazonaws.com/dev"; // cmsImagePicker API
const CMS_IMAGE_UPLOAD_URL = "https://k95rdenpn5.execute-api.us-east-2.amazonaws.com/dev"; // cmsImageUploader API
const CMS_IMAGE_DELETE_URL = "https://oku49y7oo6.execute-api.us-east-2.amazonaws.com/prod"; // deleteCmsImage
const CMS_IMAGE_BASE = "https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/";

// The folders the CMS uploads to. process(file, slot) turns a chosen photo into the file to upload; none: as chosen.
// Wrapped in arrows because cmsImageProcessor.js may load after this file.
const CMS_IMAGE_FOLDERS = [
  { key: "cards", label: "Card sets", dir: "img/cards/", process: (file, slot) => processCardSetImage(file, slot),
    note: "Resized, sharpened and saved as WebP, with a 750px phone copy." },
  { key: "waxPacks", label: "Wax packs", dir: "img/wax-packs/", process: (file) => processWaxPackImage(file),
    note: "Cropped to the pack and saved as a 900 x 1200 WebP on white." },
  { key: "figures", label: "Figures", dir: "img/sportspicks/", process: (file) => processSportspickImage(file),
    note: "Cropped to the figure and saved as a 900 x 1200 WebP, background kept transparent." },
  { key: "moneyWax", label: "Money Wax", dir: "img/money-wax/", whitenChoice: true,
    process: (file, slot, whiten) => processMoneyWaxImage(file, slot, whiten),
    note: "Fitted onto white as a 900 x 1200 WebP; tick the box to auto-crop and whiten the backdrop like a wax pack." },
  { key: "blog", label: "Core Content", dir: "img/blog/", process: null, note: "Uploaded exactly as chosen." }
];

/** The folder an S3 key or directory sits in, or null (img/ itself, img/cms/). */
function cmsImageFolder(path) {
  return CMS_IMAGE_FOLDERS.find((folder) => path.startsWith(folder.dir)) || null;
}

let cmsImageFilesLoad = null;

/** Every image key in the bucket (folder keys left out), fetched once per page; [] if the request fails. */
function loadCmsImageFiles() {
  cmsImageFilesLoad ||= fetch(CMS_IMAGE_LIST_URL, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => (data.files || []).filter((key) => !key.endsWith("/")))
    .catch((error) => {
      console.log("Image list error:", error);
      cmsImageFilesLoad = null;
      return [];
    });
  return cmsImageFilesLoad;
}

/** One file to S3: an upload URL from the cmsImageUploader Lambda, then a PUT. Resolves its URL, or null. */
async function putCmsImageFile(fileName, directory, contentType, body) {
  try {
    const response = await fetch(CMS_IMAGE_UPLOAD_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName, directory, contentType })
    });
    const data = await response.json();
    if (!data.uploadUrl) return null;
    const put = await fetch(data.uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body });
    return put.ok ? data.finalUrl : null;
  } catch (error) {
    console.log("Image upload error:", error);
    return null;
  }
}

/************************************* The picker dialog *************************************/

const cmsPicker = {
  dir: "img/cards/", onSelect: null, process: null, uploadOnly: false,
  selected: null, processed: null, processToken: 0, busy: false
};

/** The picker's <dialog>, built and wired the first time it's needed. */
function cmsPickerDialog() {
  let dialog = document.getElementById("cmsPicker");
  if (dialog) return dialog;

  dialog = document.createElement("dialog");
  dialog.id = "cmsPicker";
  dialog.className = "cms-picker";
  dialog.setAttribute("aria-labelledby", "cmsPickerTitle");
  dialog.innerHTML = `
    <div class="cms-picker-head">
      <h1 id="cmsPickerTitle">Choose an image</h1>
      <button type="button" class="cms-picker-close" id="cmsPickerClose" aria-label="Close">×</button>
    </div>
    <div class="cms-picker-bar">
      <span class="cms-picker-folder" id="cmsPickerFolder"></span>
      <label class="visually-hidden" for="cmsPickerSearch">Search file names</label>
      <input type="search" id="cmsPickerSearch" placeholder="Search file names" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">
    </div>
    <div class="cms-picker-drop" id="cmsPickerDrop">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"></path></svg>
      <div class="cms-picker-drop-text">
        <p><strong>Drop an image here</strong> or <button type="button" class="cms-link-btn" id="cmsPickerBrowse">browse your computer</button></p>
        <p class="cms-picker-note" id="cmsPickerNote"></p>
        <label class="cms-picker-slot" id="cmsPickerSlotField" hidden>Use it as
          <select id="cmsPickerSlot">
            <option value="header">Header</option>
            <option value="middle">Middle image</option>
            <option value="footer">Footer</option>
            <option value="wrap">Wrap logo</option>
          </select>
        </label>
        <label class="cms-picker-slot" id="cmsPickerWhitenField" for="cmsPickerWhiten" hidden>
          <input type="checkbox" id="cmsPickerWhiten"> Crop and whiten the backdrop
        </label>
        <p class="cms-picker-status" id="cmsPickerStatus" role="status"></p>
      </div>
      <img class="cms-picker-preview" id="cmsPickerPreview" alt="The processed image, ready to upload" hidden>
      <input type="file" id="cmsPickerFile" accept="image/*" hidden>
    </div>
    <div class="cms-picker-grid" id="cmsPickerGrid"></div>
    <div class="cms-picker-foot">
      <span class="cms-picker-chosen" id="cmsPickerChosen">Nothing selected</span>
      <div class="cms-picker-actions">
        <button type="button" class="input-button btn-secondary" id="cmsPickerCancel">Cancel</button>
        <button type="button" class="input-button" id="cmsPickerUse" disabled>Use this image</button>
      </div>
    </div>`;
  document.body.append(dialog);

  const fileInput = dialog.querySelector("#cmsPickerFile");
  const drop = dialog.querySelector("#cmsPickerDrop");
  dialog.querySelector("#cmsPickerClose").addEventListener("click", () => closeCmsPicker());
  dialog.querySelector("#cmsPickerCancel").addEventListener("click", () => closeCmsPicker());
  dialog.querySelector("#cmsPickerUse").addEventListener("click", useCmsPickerChoice);
  dialog.querySelector("#cmsPickerBrowse").addEventListener("click", () => fileInput.click());
  dialog.querySelector("#cmsPickerSearch").addEventListener("input", renderCmsPickerGrid);
  dialog.querySelector("#cmsPickerSlot").addEventListener("change", () => processCmsPickerFile(cmsPicker.file));
  dialog.querySelector("#cmsPickerWhiten").addEventListener("change", () => processCmsPickerFile(cmsPicker.file));
  fileInput.addEventListener("change", () => processCmsPickerFile(fileInput.files[0]));
  drop.addEventListener("dragover", (event) => {
    event.preventDefault();
    drop.classList.add("cms-picker-drop-over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("cms-picker-drop-over"));
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("cms-picker-drop-over");
    processCmsPickerFile(event.dataTransfer.files[0]);
  });
  dialog.addEventListener("cancel", (event) => { if (cmsPicker.busy) event.preventDefault(); });
  dialog.addEventListener("close", () => { cmsPicker.onSelect = null; });
  return dialog;
}

/** Opens the picker on one folder. onSelect(fileName, imageUrl) gets the choice; without it, the
 * targetFieldId field gets the file name. processor(file) turns a new photo into the file to upload. */
function openImageBrowser(targetFieldId, onSelect = null, directory = "img/cards/", processor = null, title = "Choose an image") {
  openCmsPicker({
    title, dir: directory, process: processor, uploadOnly: false,
    onSelect: onSelect || ((fileName) => { document.getElementById(targetFieldId).value = fileName; })
  });
}

/** The Core Content form's picker: an entry stores the image's full URL, not its file name, so onSelect gets the URL. */
function openBlogImageBrowser(onSelect) {
  openImageBrowser(null, (fileName, imageUrl) => onSelect(imageUrl), "img/blog/", null, "Choose the header image");
}

/** Resets and shows the dialog for one use: choose (grid and upload) or uploadOnly (the Images page). */
function openCmsPicker(options) {
  const dialog = cmsPickerDialog();
  const folder = cmsImageFolder(options.dir);
  Object.assign(cmsPicker, options, { selected: null, processed: null, file: null, busy: false });
  cmsPicker.processToken++;

  dialog.querySelector("#cmsPickerTitle").textContent = options.title;
  dialog.querySelector("#cmsPickerFolder").textContent = `Folder: ${folder ? folder.label : options.dir}`;
  dialog.querySelector("#cmsPickerNote").textContent = folder ? folder.note : "";
  dialog.querySelector("#cmsPickerSlotField").hidden = !options.slotChoice;
  dialog.querySelector("#cmsPickerWhitenField").hidden = !folder?.whitenChoice;
  dialog.querySelector("#cmsPickerWhiten").checked = false; // off each time: Money Wax photos are lightened by hand
  dialog.querySelector("#cmsPickerSearch").value = "";
  dialog.querySelector("#cmsPickerSearch").hidden = options.uploadOnly;
  // First focus: the search box when choosing, the browse button when only uploading.
  dialog.querySelector("#cmsPickerSearch").autofocus = !options.uploadOnly;
  dialog.querySelector("#cmsPickerBrowse").autofocus = options.uploadOnly;
  dialog.querySelector("#cmsPickerGrid").hidden = options.uploadOnly;
  dialog.querySelector("#cmsPickerFile").value = "";
  dialog.querySelector("#cmsPickerPreview").hidden = true;
  dialog.querySelector("#cmsPickerUse").textContent = options.uploadOnly ? "Upload" : "Use this image";
  setCmsPickerStatus("");
  updateCmsPickerFoot();
  dialog.showModal();

  if (!options.uploadOnly) {
    dialog.querySelector("#cmsPickerGrid").textContent = "Loading images…";
    loadCmsImageFiles().then(renderCmsPickerGrid);
  }
}

/** Close and Cancel; like Esc (the cancel handler), they do nothing mid-upload. */
function closeCmsPicker() {
  if (!cmsPicker.busy) document.getElementById("cmsPicker").close();
}

function setCmsPickerStatus(text) {
  document.getElementById("cmsPickerStatus").textContent = text;
}

/** The folder's images as tiles, filtered by the search box. Phone copies (-sm) are never chosen directly. */
async function renderCmsPickerGrid() {
  const grid = document.getElementById("cmsPickerGrid");
  const query = document.getElementById("cmsPickerSearch").value.trim().toLowerCase();
  const files = (await loadCmsImageFiles())
    .filter((key) => key.startsWith(cmsPicker.dir) && !key.endsWith("-sm.webp"))
    .filter((key) => !query || key.slice(cmsPicker.dir.length).toLowerCase().includes(query));

  grid.textContent = "";
  if (!files.length) {
    grid.textContent = query ? "No file names match." : "No images in this folder yet.";
    return;
  }
  grid.append(...files.map((key) => cmsImageTile(key, key.slice(cmsPicker.dir.length), key === cmsPicker.selected, () => {
    // A second click on the selected tile uses it.
    if (cmsPicker.selected === key) return useCmsPickerChoice();
    cmsPicker.selected = key;
    grid.querySelectorAll("button[aria-pressed]").forEach((tile) => tile.setAttribute("aria-pressed", tile.dataset.key === key));
    updateCmsPickerFoot();
  })));
}

/** One image tile: a toggle button with a lazy thumbnail and the file name (plus a folder line, if given). */
function cmsImageTile(key, name, pressed, onClick, folderLabel = "") {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "cms-image-tile";
  tile.dataset.key = key;
  tile.setAttribute("aria-pressed", pressed);
  const img = document.createElement("img");
  img.src = CMS_IMAGE_BASE + key;
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  const label = document.createElement("span");
  label.className = "cms-image-tile-name";
  label.textContent = name;
  tile.append(img, label);
  if (folderLabel) {
    const folder = document.createElement("span");
    folder.className = "cms-image-tile-folder";
    folder.textContent = folderLabel;
    tile.append(folder);
  }
  tile.addEventListener("click", onClick);
  return tile;
}

/** Runs the folder's processor on a chosen or dropped file and shows the result (or its error). */
async function processCmsPickerFile(file) {
  if (!file) return;
  const preview = document.getElementById("cmsPickerPreview");
  const token = ++cmsPicker.processToken;
  cmsPicker.file = file;
  cmsPicker.processed = null;
  preview.hidden = true;
  updateCmsPickerFoot();
  setCmsPickerStatus("Processing…");

  try {
    const slot = document.getElementById("cmsPickerSlot").value;
    const whiten = document.getElementById("cmsPickerWhiten").checked;
    const result = cmsPicker.process
      ? await cmsPicker.process(file, slot, whiten)
      : { blob: file, fileName: file.name, contentType: file.type };
    if (token !== cmsPicker.processToken) return;
    cmsPicker.processed = result;
    preview.src = URL.createObjectURL(result.blob);
    preview.hidden = false;
    const size = result.width ? `${result.width} x ${result.height}, ` : "";
    const extra = [result.note, result.warning].filter(Boolean).join(" - ");
    setCmsPickerStatus(`${result.fileName}: ${size}${Math.round(result.blob.size / 1024)} KB${extra ? `, ${extra}` : ""}`);
  } catch (error) {
    if (token === cmsPicker.processToken) setCmsPickerStatus(error.message);
  }
  updateCmsPickerFoot();
}

const CMS_IMAGE_PATH_MAX = 60; // longer paths show only their last two folders

/** "Selected: img/cards/v2/x.webp", or "Selected: …/cards/v2/x.webp" when long; the full path is the tooltip. */
function showCmsImagePath(element, prefix, key) {
  const parts = key.split("/");
  const path = key.length > CMS_IMAGE_PATH_MAX && parts.length > 3 ? `…/${parts.slice(-3).join("/")}` : key;
  element.textContent = `${prefix}: ${path}`;
  element.title = key;
}

/** "Selected: path" and the Use button: a processed new file wins over a selected tile. */
function updateCmsPickerFoot() {
  const chosen = document.getElementById("cmsPickerChosen");
  const use = document.getElementById("cmsPickerUse");
  chosen.title = "";
  if (cmsPicker.processed) showCmsImagePath(chosen, "New upload", cmsPicker.dir + cmsPicker.processed.fileName);
  else if (cmsPicker.selected) showCmsImagePath(chosen, "Selected", cmsPicker.selected);
  else chosen.textContent = cmsPicker.uploadOnly ? "No file chosen" : "Nothing selected";
  use.disabled = cmsPicker.busy || !(cmsPicker.processed || cmsPicker.selected);
}

/** Uploads the new file (its phone copy first, so a main image never exists without it), or uses the tile. */
async function useCmsPickerChoice() {
  const dialog = document.getElementById("cmsPicker");
  const onSelect = cmsPicker.onSelect;
  if (!cmsPicker.processed) {
    if (!cmsPicker.selected) return;
    dialog.close();
    onSelect?.(cmsPicker.selected.slice(cmsPicker.dir.length), CMS_IMAGE_BASE + cmsPicker.selected);
    return;
  }

  const { fileName, contentType, blob, extras = [] } = cmsPicker.processed;
  cmsPicker.busy = true;
  updateCmsPickerFoot();
  for (const extra of extras) {
    setCmsPickerStatus(`Uploading ${extra.fileName}…`);
    if (!(await putCmsImageFile(extra.fileName, cmsPicker.dir, extra.contentType, extra.blob))) {
      return failCmsPickerUpload(`Upload failed for ${extra.fileName}; nothing else was uploaded.`);
    }
  }
  setCmsPickerStatus(`Uploading ${fileName}…`);
  const url = await putCmsImageFile(fileName, cmsPicker.dir, contentType, blob);
  if (!url) return failCmsPickerUpload("Upload failed.");

  const files = await loadCmsImageFiles();
  for (const name of [...extras.map((extra) => extra.fileName), fileName]) {
    if (!files.includes(cmsPicker.dir + name)) files.push(cmsPicker.dir + name);
  }
  files.sort();
  setCmsRailCount("images", files.length);
  cmsPicker.busy = false;
  dialog.close();
  onSelect?.(fileName, url);
}

function failCmsPickerUpload(message) {
  cmsPicker.busy = false;
  setCmsPickerStatus(message);
  updateCmsPickerFoot();
}

/************************************* The Images page *************************************/

const CMS_IMAGES_PAGE = 60;
// sub narrows a folder pill to one of its subfolders: "" all of it, "/" only its own files, "v2/" that subfolder.
const cmsImages = { files: [], folder: "", sub: "", q: "", shown: CMS_IMAGES_PAGE, selected: null, usage: null };

async function initImagesPage() {
  const status = document.getElementById("imagesStatus");
  document.getElementById("imagesFolders").addEventListener("click", (event) => {
    const pill = event.target.closest("button[data-folder]");
    if (!pill) return;
    document.querySelectorAll("#imagesFolders button").forEach((b) => b.setAttribute("aria-pressed", b === pill));
    setImagesFilter({ folder: pill.dataset.folder, sub: imagesDefaultSub(pill.dataset.folder) });
    renderImagesSubfolders();
  });
  document.getElementById("imagesSubfolders").addEventListener("click", (event) => {
    const pill = event.target.closest("button[data-sub]");
    if (!pill) return;
    document.querySelectorAll("#imagesSubfolders button").forEach((b) => b.setAttribute("aria-pressed", b === pill));
    setImagesFilter({ sub: pill.dataset.sub });
  });
  document.getElementById("imagesSearch").addEventListener("input", (event) => setImagesFilter({ q: event.target.value }));
  document.getElementById("imagesMore").addEventListener("click", () => {
    cmsImages.shown += CMS_IMAGES_PAGE;
    renderImagesGrid();
  });
  document.getElementById("imagesUpload").addEventListener("click", uploadFromImagesPage);
  document.getElementById("imagesCopy").addEventListener("click", copyImageLink);
  document.getElementById("imagesUsage").addEventListener("click", showImageUsage);
  document.getElementById("imagesDelete").addEventListener("click", deleteSelectedImage);
  // A click outside the grid, or Escape, unselects. The selection bar's buttons and any open
  // dialog or alert (upload picker, delete confirm) don't count as outside.
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#imagesGrid, #imagesSelection, dialog, .cms-alert-overlay")) clearImageSelection();
  });
  document.addEventListener("keydown", (event) => {
    const alertOpen = [...document.querySelectorAll(".cms-alert-overlay")].some((overlay) => overlay.style.display === "flex");
    if (event.key === "Escape" && !alertOpen && !document.querySelector("dialog[open]")) clearImageSelection();
  });

  cmsImages.files = await loadCmsImageFiles();
  if (!cmsImages.files.length) {
    status.textContent = "Could not load the images.";
    return;
  }
  setCmsRailCount("images", cmsImages.files.length);
  // Opens on the folder pill the page marks pressed (Card sets).
  const folder = document.querySelector('#imagesFolders button[aria-pressed="true"]')?.dataset.folder || "";
  Object.assign(cmsImages, { folder, sub: imagesDefaultSub(folder) });
  renderImagesSubfolders();
  renderImagesGrid();
}

function setImagesFilter(change) {
  Object.assign(cmsImages, change, { shown: CMS_IMAGES_PAGE });
  renderImagesGrid();
}

// The pills' folder's subfolders (Card sets has v2/), from the file list; [] for All, Other or a flat folder.
function imagesSubfolderNames(dir) {
  return [...new Set(cmsImages.files.filter((key) => key.startsWith(dir))
    .map((key) => key.slice(dir.length)).filter((rest) => rest.includes("/")).map((rest) => rest.split("/")[0] + "/"))].sort();
}

function imagesHasOwnFiles(dir) {
  return cmsImages.files.some((key) => key.startsWith(dir) && !key.slice(dir.length).includes("/"));
}

// A folder with no files of its own opens on its first subfolder (Card sets: everything is in v2/).
function imagesDefaultSub(folderKey) {
  const folder = CMS_IMAGE_FOLDERS.find((f) => f.key === folderKey);
  return folder && !imagesHasOwnFiles(folder.dir) ? imagesSubfolderNames(folder.dir)[0] || "" : "";
}

/** A second row of pills when the chosen folder has a choice to make: All and the folder's own files (each
 * only when it adds something), then each subfolder. One subfolder and nothing else (Card sets) needs no row. */
function renderImagesSubfolders() {
  const folder = CMS_IMAGE_FOLDERS.find((f) => f.key === cmsImages.folder);
  const names = folder ? imagesSubfolderNames(folder.dir) : [];
  const own = folder ? imagesHasOwnFiles(folder.dir) : false;
  const row = document.getElementById("imagesSubfolders");
  row.hidden = !names.length || (names.length === 1 && !own);
  if (row.hidden) return;
  const short = folder.dir.slice("img/".length);
  const pills = [...(own || names.length > 1 ? [["", "All"]] : []), ...(own ? [["/", short]] : []), ...names.map((name) => [name, short + name])];
  row.setAttribute("aria-label", `${folder.label} subfolder`);
  row.innerHTML = pills
    .map(([sub, label]) => `<button type="button" data-sub="${escapeHtml(sub)}" aria-pressed="${sub === cmsImages.sub}">${escapeHtml(label)}</button>`).join("");
}

/** The filtered images, in S3's alphabetical order, a page at a time. */
function renderImagesGrid() {
  const query = cmsImages.q.trim().toLowerCase();
  const matches = cmsImages.files.filter((key) => {
    const folder = cmsImageFolder(key);
    if (cmsImages.folder === "other" ? folder : cmsImages.folder && folder?.key !== cmsImages.folder) return false;
    const rest = folder ? key.slice(folder.dir.length) : "";
    if (cmsImages.sub === "/" ? rest.includes("/") : cmsImages.sub && !rest.startsWith(cmsImages.sub)) return false;
    return !query || key.slice(key.lastIndexOf("/") + 1).toLowerCase().includes(query);
  });
  const grid = document.getElementById("imagesGrid");
  grid.replaceChildren(...matches.slice(0, cmsImages.shown).map((key) =>
    cmsImageTile(key, key.slice((cmsImageFolder(key)?.dir || "img/").length), key === cmsImages.selected,
      () => selectImage(key), cmsImageFolder(key)?.label || "Other")));

  const shown = Math.min(cmsImages.shown, matches.length);
  document.getElementById("imagesStatus").textContent = matches.length
    ? `Showing ${shown.toLocaleString("en-US")} of ${matches.length.toLocaleString("en-US")}`
    : "No images match.";
  document.getElementById("imagesMore").hidden = shown >= matches.length;
}

function selectImage(key) {
  cmsImages.selected = key;
  document.querySelectorAll("#imagesGrid button[aria-pressed]").forEach((tile) => tile.setAttribute("aria-pressed", tile.dataset.key === key));
  document.getElementById("imagesSelection").hidden = false;
  showCmsImagePath(document.getElementById("imagesSelectedName"), "Selected", key);
  document.getElementById("imagesSelectionStatus").textContent = "";
  document.getElementById("imagesUsageList").replaceChildren();
  document.getElementById("imagesDelete").hidden = !CMS_IMAGE_DELETE_URL || !cmsImageFolder(key);
}

function clearImageSelection() {
  if (!cmsImages.selected) return;
  cmsImages.selected = null;
  document.querySelectorAll('#imagesGrid button[aria-pressed="true"]').forEach((tile) => tile.setAttribute("aria-pressed", "false"));
  document.getElementById("imagesSelection").hidden = true;
}

async function copyImageLink() {
  const status = document.getElementById("imagesSelectionStatus");
  try {
    await navigator.clipboard.writeText(CMS_IMAGE_BASE + cmsImages.selected);
    status.textContent = "Link copied.";
  } catch {
    status.textContent = `Couldn't copy. The link is ${CMS_IMAGE_BASE + cmsImages.selected}`;
  }
}

/** Upload into the selected folder tab; under All (or Other) it asks for a folder first. */
async function uploadFromImagesPage() {
  const folder = CMS_IMAGE_FOLDERS.find((f) => f.key === cmsImages.folder);
  if (!folder) {
    await cmsAlert("Choose a folder first (Card sets, Wax packs, Figures, Money Wax or Core Content), then upload.");
    return;
  }
  openCmsPicker({
    title: `Upload to ${folder.label}`, dir: folder.dir, process: folder.process, uploadOnly: true,
    slotChoice: folder.key === "cards",
    // The upload already added the new keys to the shared file list (cmsImages.files is that same array).
    onSelect: (fileName) => {
      renderImagesSubfolders(); // a first upload can add a subfolder (card set images go in v2/)
      renderImagesGrid();
      selectImage(folder.dir + fileName);
      document.getElementById("imagesSelectionStatus").textContent = `Uploaded ${fileName}.`;
    }
  });
}

/************************************* Where it's used *************************************/

// Read endpoints for every content type with images; the draft and blog lists need the token.
const CMS_IMAGE_USAGE_SOURCES = {
  liveSets: "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod", // getPublicCardSets API
  draftSets: "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev", // getStagedCardSets API
  setByID: "https://733bwunxq6.execute-api.us-east-2.amazonaws.com/dev", // getCardSetByID API
  waxPacks: "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod", // getWaxPacks API
  figures: "https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod", // getSportspicks API
  moneyWax: "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod", // getMoneyWax API
  liveBlogs: "https://pqf303gfq6.execute-api.us-east-2.amazonaws.com/dev", // getBlogsForUpdate API
  draftBlogs: "https://sh8girwnxg.execute-api.us-east-2.amazonaws.com/dev" // getStagedBlogsForUpdate API
};
const CMS_IMAGE_USAGE_CONCURRENCY = 3; // the Cards table has a throughput cap, so card sets load 3 at a time

/** Every record that can hold an image, as { kind, label, href, text }: loaded once per visit, on first use. */
function loadImageUsageIndex() {
  cmsImages.usage ||= (async () => {
    const token = await getAuthToken();
    const s = CMS_IMAGE_USAGE_SOURCES;
    const [live, draft, packs, figures, moneyWax, liveBlogs, draftBlogs] = await Promise.all([
      fetchCmsList(s.liveSets), fetchCmsList(s.draftSets, token), fetchCmsList(s.waxPacks), fetchCmsList(s.figures),
      fetchCmsList(s.moneyWax), fetchCmsList(s.liveBlogs, token), fetchCmsList(s.draftBlogs, token)]);
    if ([live, draft, packs, figures, moneyWax, liveBlogs, draftBlogs].includes(null)) {
      cmsImages.usage = null;
      throw new Error("A content list didn't load.");
    }
    const sets = await loadUsageCardSets([...live, ...draft], token);
    const entry = (kind, label, href, item) => ({ kind, label, href, text: JSON.stringify(item) });
    return [
      ...sets.map((set) => entry("Card set", set.setName, `/cms/setEdit.html?setID=${encodeURIComponent(set.setID)}`, set)),
      ...packs.map((pack) => entry("Wax pack", `${pack.year} ${pack.name}`,
        `/cms/waxPackEdit.html?year=${pack.year}&packKey=${encodeURIComponent(pack.packKey)}`, pack)),
      ...figures.map((figure) => entry("Figure", `${figure.playerName}${figure.variant ? ` (${figure.variant})` : ""}`,
        `/cms/sportspickEdit.html?releaseYear=${figure.releaseYear}&figureKey=${encodeURIComponent(figure.figureKey)}`, figure)),
      ...moneyWax.map((item) => entry("Money Wax", item.title,
        `/cms/moneyWaxEdit.html?setID=${encodeURIComponent(item.setID)}&itemKey=${encodeURIComponent(item.itemKey)}`, item)),
      ...[...liveBlogs, ...draftBlogs].map((blog) => entry("Core Content", blog.title,
        `/cms/blogEdit.html?blogID=${encodeURIComponent(blog.blogID)}&blogType=${encodeURIComponent(blog.blogType)}`, blog))
    ];
  })();
  return cmsImages.usage;
}

/** Each card set's full record (images live in its body as well as its header/footer fields), 3 at a time. */
async function loadUsageCardSets(sets, token) {
  const ids = [...new Set(sets.map((set) => set.setID))];
  const records = [];
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      const list = await fetchCmsList(`${CMS_IMAGE_USAGE_SOURCES.setByID}?setID=${encodeURIComponent(id)}`, token);
      if (!list) throw new Error(`Card set ${id} didn't load.`);
      records.push(...list);
    }
  };
  await Promise.all(Array.from({ length: CMS_IMAGE_USAGE_CONCURRENCY }, worker));
  return records;
}

/** The records whose fields mention a key's file name (as a whole name, not inside a longer one).
 *  A phone copy (-sm) is never named in content, so it is used wherever its full-size image is. */
async function findImageUses(key) {
  const full = key.replace(/-sm\.webp$/, ".webp");
  const name = full.slice(full.lastIndexOf("/") + 1);
  const pattern = new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  return (await loadImageUsageIndex()).filter((record) => pattern.test(record.text));
}

function listImageUses(uses) {
  document.getElementById("imagesUsageList").replaceChildren(...uses.map((use) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = use.href;
    link.textContent = use.label;
    li.append(`${use.kind}: `, link);
    return li;
  }));
}

const imageUsageCheckingText = () => cmsImages.usage ? "Checking…" : "Checking every card set, pack, figure, Money Wax item and post…";
const imageUsesText = (n) => `${n} place${n === 1 ? "" : "s"}`;

async function showImageUsage() {
  const key = cmsImages.selected;
  const status = document.getElementById("imagesSelectionStatus");
  listImageUses([]);
  status.textContent = imageUsageCheckingText();

  try {
    const uses = await findImageUses(key);
    if (cmsImages.selected !== key) return;
    status.textContent = uses.length ? `Used in ${imageUsesText(uses.length)}:` : "Not used anywhere.";
    listImageUses(uses);
  } catch (error) {
    console.log("Image usage error:", error);
    if (cmsImages.selected === key) status.textContent = "Couldn't check where it's used. Try again.";
  }
}

/************************************* Delete *************************************/

/** Deletes the selected image and its phone copy, but only once the usage check finds it unused. */
async function deleteSelectedImage() {
  const selected = cmsImages.selected;
  const key = selected.replace(/-sm\.webp$/, ".webp"); // a phone copy goes through its full-size image
  const name = key.slice(key.lastIndexOf("/") + 1);
  const status = document.getElementById("imagesSelectionStatus");
  const button = document.getElementById("imagesDelete");
  button.disabled = true;
  listImageUses([]);
  status.textContent = imageUsageCheckingText();

  try {
    let uses;
    try {
      uses = await findImageUses(key);
    } catch (error) {
      console.log("Image usage error:", error);
      status.textContent = "Couldn't check where it's used, so it wasn't deleted. Try again.";
      return;
    }
    if (cmsImages.selected !== selected) return;
    if (uses.length) {
      status.textContent = `Can't delete: it's used in ${imageUsesText(uses.length)}. Remove it from ${uses.length === 1 ? "there" : "those"} first.`;
      listImageUses(uses);
      return;
    }
    status.textContent = "";
    const pair = key.endsWith(".webp") && cmsImages.files.includes(key.replace(/\.webp$/, "-sm.webp"));
    if (!await cmsConfirm(`Delete ${name}${pair ? " and its phone copy" : ""}? This cannot be undone.`)) return;
    await sendImageDelete(selected);
  } finally {
    button.disabled = false;
  }
}

async function sendImageDelete(key) {
  try {
    const response = await fetch(CMS_IMAGE_DELETE_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": await getAuthToken() },
      body: JSON.stringify({ key })
    });
    const data = await response.json();
    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    removeDeletedImages(data.deleted || [key]);
    await cmsAlert(data.message || "Image deleted.", { success: true });
  } catch (error) {
    console.log("Image delete error:", error);
    await cmsAlert("Network error deleting the image.");
  }
}

// Drops the keys from the shared file list in place (the picker reads the same array), then redraws.
function removeDeletedImages(keys) {
  for (const key of keys) {
    const at = cmsImages.files.indexOf(key);
    if (at !== -1) cmsImages.files.splice(at, 1);
  }
  clearImageSelection();
  setCmsRailCount("images", cmsImages.files.length);
  renderImagesSubfolders();
  renderImagesGrid();
}
