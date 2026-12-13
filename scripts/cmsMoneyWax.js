/** Money Wax CMS (cards and sets worth money, shown on whatsItWorth.html): newMoneyWax.html (add),
 *  pickMoneyWax.html (list as links) and moneyWaxEdit.html (update/delete). */

const MONEY_WAX_SAVE_URL = "https://8ul66e5wm0.execute-api.us-east-2.amazonaws.com/prod"; // saveMoneyWax API
const MONEY_WAX_DELETE_URL = "https://gznof2yl2b.execute-api.us-east-2.amazonaws.com/prod"; // deleteMoneyWax API
const MONEY_WAX_GET_URL = "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod"; // getMoneyWax API
const MONEY_WAX_SETS_URL = "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod"; // getPublicCardSets API

const MONEY_WAX_PICKER_URL = "/cms/pickMoneyWax.html";
const MONEY_WAX_HOME_URL = "/cms/wlcms.html";

let _moneyWaxBeingEdited = null;

function moneyWaxField(id) {
  return document.getElementById(id);
}

/************************************* Page entry points *************************************/

async function initNewMoneyWaxPage() {
  renderMoneyWaxForm("create");
  fillMoneyWaxSetSelect(await loadMoneyWaxSets());
}

async function initPickMoneyWaxPage() {
  const [items, sets] = await Promise.all([loadMoneyWax(), loadMoneyWaxSets()]);
  if (!items) return;
  if (!items.length) {
    moneyWaxField("noMoneyWaxDiv").textContent = "...nothing listed yet";
    return;
  }

  // One heading per set, oldest season first; a set that isn't live any more is listed by its setID.
  const setsById = new Map(sets.map((set) => [set.setID, set]));
  const setIDs = [...new Set(items.map((item) => item.setID))].sort((a, b) =>
    (setsById.get(a)?.year ?? 9999) - (setsById.get(b)?.year ?? 9999) || moneyWaxSetName(setsById, a).localeCompare(moneyWaxSetName(setsById, b)));
  const container = moneyWaxField("moneyWaxLinksDiv");
  setIDs.forEach((setID) => {
    const header = document.createElement("h2");
    header.className = "blog-type-divider";
    header.textContent = moneyWaxSetName(setsById, setID);
    container.appendChild(header);
    sortMoneyWax(items.filter((item) => item.setID === setID)).forEach((item) => container.appendChild(moneyWaxLink(item)));
  });
}

async function initEditMoneyWaxPage() {
  renderMoneyWaxForm("edit");
  const [items, sets] = await Promise.all([loadMoneyWax(), loadMoneyWaxSets()]);
  fillMoneyWaxSetSelect(sets);

  const params = new URLSearchParams(document.location.search);
  const item = (items || []).find((entry) => entry.setID === params.get("setID") && entry.itemKey === params.get("itemKey"));
  if (!item) {
    moneyWaxField("errorDiv").textContent = "these aren't the Droids you're looking for...";
    return;
  }
  populateMoneyWaxForm(item);
}

/************************************* Loading and listing *************************************/

/** Every item, or null (after an alert) if the request fails. no-store: the public endpoint is browser-cached for 30 minutes. */
async function loadMoneyWax() {
  try {
    const response = await fetch(MONEY_WAX_GET_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Money Wax load error:", error);
    await cmsAlert("Could not load the Money Wax list.");
    return null;
  }
}

/** Live sets with a review page, oldest season first, for the Set dropdown; [] (after an alert) if the request fails. */
async function loadMoneyWaxSets() {
  try {
    const response = await fetch(MONEY_WAX_SETS_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const sets = await response.json();
    return sets.filter((set) => set.seoURLSlug).sort((a, b) => a.year - b.year || a.setName.localeCompare(b.setName));
  } catch (error) {
    console.log("Money Wax set list error:", error);
    await cmsAlert("Could not load the card sets.");
    return [];
  }
}

function moneyWaxSetName(setsById, setID) {
  return setsById.get(setID)?.setName || `Set ${setID} (not live)`;
}

/** One picker entry, built like sportspickLink(): a table holding a link to the edit page. */
function moneyWaxLink(item) {
  const table = document.createElement("table");
  table.className = "set-details-table-style";
  const cell = table.insertRow().insertCell();
  cell.style.cssText = "width:400px;font-size:20px";

  const link = document.createElement("a");
  link.href = `moneyWaxEdit.html?setID=${encodeURIComponent(item.setID)}&itemKey=${encodeURIComponent(item.itemKey)}`;
  const label = document.createElement("strong");
  label.textContent = `${item.cardNumber ? `#${item.cardNumber} ` : ""}${item.title}`;
  link.appendChild(label);
  link.append(` - ${formatWorthRange(item.ungradedLow, item.ungradedHigh)} / ${formatWorthRange(item.gradedLow, item.gradedHigh)}` +
    (item.updatedAt ? ` (updated ${formatWorthDate(item.updatedAt)})` : ""));
  cell.appendChild(link);
  return table;
}

/************************************* The form (built once, used by new and edit) *************************************/

function renderMoneyWaxForm(mode) {
  const buttons = mode === "edit"
    ? `<div style="display:grid; grid-template-columns: 1fr auto; align-items:center;">
         <div style="justify-self:start;">
           <button class="input-button" type="button" onclick="submitMoneyWax()">Update</button>&nbsp;&nbsp;&nbsp;&nbsp;
           <button class="input-button btn-secondary" type="button" onclick="cmsCancelEdit('${MONEY_WAX_PICKER_URL}')">Cancel</button>
         </div>
         <button class="input-button delete-btn" type="button" style="justify-self:end;" onclick="deleteMoneyWax()">Delete</button>
       </div>`
    : `<button class="input-button" type="button" onclick="submitMoneyWax()">Save</button>`;

  moneyWaxField("moneyWaxFormHost").innerHTML = `
    <form id="moneyWaxForm">
      <table class="cms-form-table">
        <tr>
          <td colspan="2">
            <label for="mwSet">Set <sup>*</sup></label> <small>live sets with a review page</small><br>
            <select id="mwSet" class="cms-worth-set" required></select>
          </td>
        </tr>
        <tr>
          <td>
            <label for="mwCardNumber">Card #</label> <small>blank for a whole set, box or pack</small><br>
            <input type="text" id="mwCardNumber" class="cms-worth-short" maxlength="20">
          </td>
          <td>
            <label for="mwTitle">Title <sup>*</sup></label> <small>e.g. Jaromir Jagr RC, Factory set</small><br>
            <input type="text" id="mwTitle" maxlength="100" required>
          </td>
        </tr>
        <tr>
          <td>
            <fieldset class="cms-worth-range">
              <legend>Ungraded</legend>
              <label for="mwUngradedLow">Low $</label>
              <input type="text" id="mwUngradedLow" class="cms-worth-price" inputmode="decimal">
              <label for="mwUngradedHigh">High $</label>
              <input type="text" id="mwUngradedHigh" class="cms-worth-price" inputmode="decimal">
            </fieldset>
          </td>
          <td>
            <fieldset class="cms-worth-range">
              <legend>PSA Graded 9+</legend>
              <label for="mwGradedLow">Low $</label>
              <input type="text" id="mwGradedLow" class="cms-worth-price" inputmode="decimal">
              <label for="mwGradedHigh">High $</label>
              <input type="text" id="mwGradedHigh" class="cms-worth-price" inputmode="decimal">
            </fieldset>
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <p class="cms-field-note">Dollars, e.g. 0.50 or 12. Fill one range or both; same low and high shows one price.</p>
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <label for="mwNotes">Notes</label> <small>optional, one short line</small><br>
            <input type="text" id="mwNotes" maxlength="200">
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <label for="mwImage">Image</label> <small>photo on a white backdrop; it's cropped and saved as WebP</small><br>
            <input type="text" id="mwImage" readonly><br>
            <button class="input-button" type="button" onclick="browseMoneyWaxImage()">Browse</button><br>
            <img id="mwImagePreview" class="cms-worth-preview" alt="The chosen image" hidden>
          </td>
        </tr>
        <tr>
          <td colspan="2">
            <p class="cms-field-note" id="mwUpdatedNote">Updated On is set to the date of each save, and shown on the page.</p>
          </td>
        </tr>
        <tr>
          <td colspan="2" align="left">${buttons}</td>
        </tr>
      </table>
    </form>`;
}

function fillMoneyWaxSetSelect(sets) {
  const select = moneyWaxField("mwSet");
  select.innerHTML = "";
  select.add(new Option("Choose a set", ""));
  sets.forEach((set) => select.add(new Option(set.setName, set.setID)));
}

/** Fills the edit form from a saved item; the set (the table's partition key) is locked. */
function populateMoneyWaxForm(item) {
  _moneyWaxBeingEdited = item;

  const select = moneyWaxField("mwSet");
  // A set that is no longer live stays selectable by its ID, so the item can still be edited or deleted.
  if (![...select.options].some((option) => option.value === item.setID)) select.add(new Option(`Set ${item.setID} (not live)`, item.setID));
  select.value = item.setID;
  select.disabled = true;

  moneyWaxField("mwCardNumber").value = item.cardNumber || "";
  moneyWaxField("mwTitle").value = item.title;
  [["mwUngradedLow", item.ungradedLow], ["mwUngradedHigh", item.ungradedHigh], ["mwGradedLow", item.gradedLow], ["mwGradedHigh", item.gradedHigh]]
    .forEach(([id, value]) => { moneyWaxField(id).value = value ?? ""; });
  moneyWaxField("mwNotes").value = item.notes || "";
  moneyWaxField("mwImage").value = item.image || "";
  showMoneyWaxImage();
  if (item.updatedAt) moneyWaxField("mwUpdatedNote").textContent = `Last updated ${formatWorthDate(item.updatedAt)}. Saving sets it to today.`;
}

/************************************* Image *************************************/

/** Opens the shared image browser (cmsImageBrowser.js) on the Money Wax folder; uploads are cropped like wax packs. */
function browseMoneyWaxImage() {
  openImageBrowser("mwImage", (fileName) => {
    moneyWaxField("mwImage").value = fileName;
    showMoneyWaxImage();
  }, WORTH_IMAGE_DIR, processWaxPackImage);
}

function showMoneyWaxImage() {
  const name = moneyWaxField("mwImage").value;
  const img = moneyWaxField("mwImagePreview");
  img.hidden = !name;
  if (name) img.src = worthImageUrl(name);
  else img.removeAttribute("src");
}

/************************************* Save and delete *************************************/

/** A price box's value for the payload: "$1,200" -> "1200"; the Lambda checks it's a number. */
function moneyWaxPriceValue(id) {
  return moneyWaxField(id).value.replace(/[$,\s]/g, "");
}

/** Creates an item (new page) or updates the loaded one (edit page); both return to the picker. */
async function submitMoneyWax() {
  const payload = {
    setID: moneyWaxField("mwSet").value,
    cardNumber: moneyWaxField("mwCardNumber").value.trim(),
    title: moneyWaxField("mwTitle").value.trim(),
    ungradedLow: moneyWaxPriceValue("mwUngradedLow"),
    ungradedHigh: moneyWaxPriceValue("mwUngradedHigh"),
    gradedLow: moneyWaxPriceValue("mwGradedLow"),
    gradedHigh: moneyWaxPriceValue("mwGradedHigh"),
    notes: moneyWaxField("mwNotes").value.trim(),
    image: moneyWaxField("mwImage").value.trim()
  };
  if (!payload.setID) {
    await cmsAlert("Choose a set.");
    return;
  }
  if (_moneyWaxBeingEdited) payload.itemKey = _moneyWaxBeingEdited.itemKey;

  try {
    const token = await getAuthToken();
    const response = await fetch(MONEY_WAX_SAVE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify(payload)
    });
    const data = await response.json();

    if (!response.ok) {
      await cmsAlert(data.error || "An unknown error occurred.");
      return;
    }
    await cmsAlert(_moneyWaxBeingEdited ? "Updated. The site rebuilds in a few minutes." : "Saved. The site rebuilds in a few minutes.");
    window.location.href = _moneyWaxBeingEdited ? MONEY_WAX_PICKER_URL : MONEY_WAX_HOME_URL;
  } catch (error) {
    console.log("Money Wax save error:", error);
    await cmsAlert("Network error saving the item.");
  }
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
    await cmsAlert(data.message || "Item deleted.");
    window.location.href = MONEY_WAX_PICKER_URL;
  } catch (error) {
    console.log("Money Wax delete error:", error);
    await cmsAlert("Network error deleting the item.");
  }
}
