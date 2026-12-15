/* cmsChecklists.js - the CMS Checklists list (cms/checklists.html), plus the set data it shares
   with the upload page: every set's checklist groups, from searchPlayerName's ?groups=1 mode. */

const CHECKLIST_GROUPS_URL = "https://evlsyozjb0.execute-api.us-east-2.amazonaws.com/dev?groups=1";
const SAVE_CHECKLIST_URL = "https://w46hwbexed.execute-api.us-east-2.amazonaws.com/dev";

const CHECKLIST_KIND_WORD = { insertSet: "insert", extendedSet: "extended" };

// [{ setName, setID|null, groups: [{ insertSetName, type, count }] }], read once per page load.
let checklistSets = [];
let checklistSetsPromise = null;
let openChecklistSet = "";

// "reload" skips the endpoint's 30-minute browser cache, so a fresh save shows up.
function fetchChecklistGroups() {
  checklistSetsPromise ||= fetch(CHECKLIST_GROUPS_URL, { cache: "reload" })
    .then((response) => {
      if (!response.ok) throw new Error(`status ${response.status}`);
      return response.json();
    })
    .then((data) => (checklistSets = data.sets || []))
    .catch((error) => {
      checklistSetsPromise = null;
      throw error;
    });
  return checklistSetsPromise;
}

const seasonOfSetName = (setName) => setName.match(/^\d{4}-\d{2}/)?.[0] || "";
const checklistCardTotal = (set) => set.groups.reduce((sum, group) => sum + group.count, 0);
const checklistGroupName = (group) => group.insertSetName || "Main set";

// A link to the upload page, filled in for one set (and one of its groups, to replace or edit it).
function checklistUploadHref(setName, group, mode) {
  const params = new URLSearchParams({ set: setName });
  if (group) {
    params.set("group", group.insertSetName);
    params.set("type", group.type);
  }
  if (mode) params.set("mode", mode);
  return `/cms/uploadChecklist.html?${params}`;
}

function checklistEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

async function initChecklistList() {
  document.getElementById("checklistSearch").addEventListener("input", renderChecklistList);
  document.getElementById("checklistSeason").addEventListener("change", renderChecklistList);
  try {
    await fetchChecklistGroups();
  } catch (error) {
    console.log("Checklist list error:", error);
    document.getElementById("checklistListStatus").textContent = "Couldn't load the checklists. Try reloading the page.";
    return;
  }
  const seasons = [...new Set(checklistSets.map((set) => seasonOfSetName(set.setName)).filter(Boolean))].sort();
  const select = document.getElementById("checklistSeason");
  seasons.forEach((season) => select.add(new Option(season, season)));
  renderChecklistList();
}

function renderChecklistList() {
  const query = document.getElementById("checklistSearch").value.trim().toLowerCase();
  const season = document.getElementById("checklistSeason").value;
  const shown = checklistSets.filter((set) =>
    (!query || set.setName.toLowerCase().includes(query)) &&
    (!season || seasonOfSetName(set.setName) === season));

  const rows = shown.flatMap((set) => set.setName === openChecklistSet
    ? [checklistRow(set), checklistDetailRow(set)]
    : [checklistRow(set)]);
  document.getElementById("checklistRows").replaceChildren(...rows);

  const total = checklistSets.length;
  document.getElementById("checklistListStatus").textContent = total === 0
    ? "No checklists yet."
    : shown.length === 0 ? "No sets match." : `Showing ${shown.length} of ${total} sets`;
}

function checklistRow(set) {
  const tr = document.createElement("tr");
  tr.dataset.setName = set.setName;

  const nameCell = checklistEl("th", "", set.setName);
  nameCell.scope = "row";
  const sub = checklistEl("span", "cms-list-sub");
  if (set.setID) {
    const link = checklistEl("a", "", "Review linked");
    link.href = `/cms/setEdit.html?setID=${encodeURIComponent(set.setID)}`;
    sub.append(link);
  } else {
    sub.textContent = "Player Search only, no review yet";
  }
  nameCell.append(sub);

  const groupsCell = checklistEl("td");
  const chips = checklistEl("span", "cms-chips");
  set.groups.forEach((group) => {
    chips.append(checklistEl("span", `cms-chip cms-chip-${group.type}`, checklistGroupName(group)));
  });
  groupsCell.append(chips);

  const countCell = checklistEl("td", "cms-num", checklistCardTotal(set).toLocaleString("en-CA"));

  const actionsCell = checklistEl("td");
  const actions = checklistEl("span", "cms-row-actions");
  const isOpen = set.setName === openChecklistSet;
  const openBtn = checklistEl("button", "cms-link-btn cms-open-btn", "Edit");
  openBtn.type = "button";
  openBtn.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) openBtn.setAttribute("aria-controls", "checklistDetail");
  openBtn.addEventListener("click", () => toggleChecklistDetail(set.setName));
  const addLink = checklistEl("a", "", "Add Cards");
  addLink.href = checklistUploadHref(set.setName);
  actions.append(openBtn, addLink);
  actionsCell.append(actions);

  tr.append(nameCell, groupsCell, countCell, actionsCell);
  return tr;
}

function checklistDetailRow(set) {
  const tr = checklistEl("tr", "cms-list-detail");
  tr.id = "checklistDetail";
  const td = checklistEl("td");
  td.colSpan = 4;

  const list = checklistEl("ul", "cms-group-list");
  list.setAttribute("aria-label", `Groups in ${set.setName}`);
  set.groups.forEach((group) => {
    const li = checklistEl("li");
    const label = checklistEl("span");
    const kind = CHECKLIST_KIND_WORD[group.type];
    label.append(checklistEl("strong", "", checklistGroupName(group)),
      `${kind ? ` · ${kind}` : ""} · ${group.count} card${group.count === 1 ? "" : "s"}`);

    const actions = checklistEl("span", "cms-row-actions");
    const edit = checklistEl("a", "", "Edit cards");
    edit.href = checklistUploadHref(set.setName, group, "edit");
    const replace = checklistEl("a", "", "Replace from PDF");
    replace.href = checklistUploadHref(set.setName, group);
    const del = checklistEl("button", "cms-btn-danger", "Delete");
    del.type = "button";
    del.addEventListener("click", () => deleteChecklistGroup(del, set.setName, group.insertSetName));
    actions.append(edit, replace, del);

    li.append(label, actions);
    list.append(li);
  });

  const note = checklistEl("p", "cms-form-note",
    "Each Delete asks to confirm first. Deleting a set's last group also removes the Checklist link from its review.");
  td.append(list, note);
  tr.append(td);
  return tr;
}

// Re-renders the table, then puts focus back on that set's Edit button (aria-expanded holds the state).
function toggleChecklistDetail(setName) {
  openChecklistSet = openChecklistSet === setName ? "" : setName;
  renderChecklistList();
  focusChecklistOpenButton(setName);
}

function focusChecklistOpenButton(setName) {
  const row = [...document.getElementById("checklistRows").rows].find((r) => r.dataset.setName === setName);
  (row?.querySelector("button") || document.getElementById("checklistSearch")).focus();
}

// The same saveChecklist confirmDelete request the Dashboard's orphan list sends (adminTools.js).
async function deleteChecklistGroup(button, setName, insertSetName) {
  const groupLabel = insertSetName ? `"${insertSetName}"` : "main";
  const ok = await cmsConfirm(`Delete the ${groupLabel} checklist from the ${setName} set? This cannot be undone!`);
  if (!ok) return;

  button.disabled = true;
  button.textContent = "Deleting…";
  try {
    const token = await getAuthToken();
    const response = await fetch(SAVE_CHECKLIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ setName, insertSetName, cards: [], confirmDelete: true })
    });

    let data;
    try {
      data = await response.json();
    } catch {
      await cmsAlert("Unexpected server response.");
      return;
    }
    if (!response.ok) {
      await cmsAlert(data.error || "Failed to delete the checklist.");
      return;
    }

    removeChecklistGroup(setName, insertSetName);
    renderChecklistList();
    clearCmsRailCounts();
    await cmsAlert(data.message || "Checklist deleted.", { success: true });
    focusChecklistOpenButton(setName);
  } catch (error) {
    console.log("Delete checklist error:", error);
    await cmsAlert("Network error deleting the checklist.");
  } finally {
    button.disabled = false;
    button.textContent = "Delete";
  }
}

// Edits the in-memory list (a re-read can come back stale); a set with no groups left drops out.
function removeChecklistGroup(setName, insertSetName) {
  const set = checklistSets.find((s) => s.setName === setName);
  if (!set) return;
  set.groups = set.groups.filter((group) => group.insertSetName !== insertSetName);
  if (set.groups.length === 0) {
    checklistSets = checklistSets.filter((s) => s !== set);
    openChecklistSet = "";
  }
}
