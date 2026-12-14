/*
 * cms/uploadChecklist.html ("New checklist"): choose a PDF -> parseChecklistPdf turns it into rows
 * -> check and fix them -> saveChecklist writes the group (full replace). cmsChecklists.js supplies
 * SAVE_CHECKLIST_URL and the existing sets and groups (fetchChecklistGroups()).
 */

const PARSE_CHECKLIST_URL = "https://uurjs2v7i0.execute-api.us-east-2.amazonaws.com/dev";
const CARD_SETS_URL = "https://tx7romovbd.execute-api.us-east-2.amazonaws.com/dev";
const STAGED_CARD_SETS_URL = "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev";

const CHECKLIST_KIND_TEXT = {
  main: { label: "Insert or extended set name", placeholder: "Not needed for the main set", hint: "Choose Insert set or Extended set to name a group." },
  insertSet: { label: "Insert set name", placeholder: "e.g. Team Canada", hint: "Shown as its own group in the checklist." },
  extendedSet: { label: "Extended set name", placeholder: "e.g. Rookie and Traded", hint: "Shown as its own group in the checklist." }
};

// Set by ?set=&group=&type= (Add a group / Replace from PDF); wins over the parser's guesses.
let checklistPrefill = null;
let checklistSkippedCount = 0;
let checklistShowOnlyCheck = false;

const checklistById = (id) => document.getElementById(id);
const checklistKind = () => document.querySelector('input[name="checklistKind"]:checked').value;

function initChecklistUpload() {
  const fileInput = checklistById("checklistFileInput");
  const dropZone = checklistById("checklistDropZone");
  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) handleChecklistFile(fileInput.files[0]);
  });
  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("is-dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-dragover"));
  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("is-dragover");
    if (e.dataTransfer.files[0]) handleChecklistFile(e.dataTransfer.files[0]);
  });

  checklistById("checklistChooseAnother").addEventListener("click", showChecklistPicker);
  document.querySelectorAll('input[name="checklistKind"]').forEach((radio) => radio.addEventListener("change", updateChecklistKind));
  checklistById("checklistSetName").addEventListener("input", updateChecklistSaveSummary);
  checklistById("checklistInsertSetName").addEventListener("input", updateChecklistSaveSummary);

  const tbody = checklistById("checklistTableBody");
  tbody.addEventListener("input", flagRowsToCheck);
  tbody.addEventListener("click", (e) => {
    const remove = e.target.closest("button");
    if (!remove) return;
    const row = remove.closest("tr");
    (row.nextElementSibling || row.previousElementSibling)?.querySelector("input")?.focus();
    row.remove();
    flagRowsToCheck();
  });
  checklistById("checklistAddRow").addEventListener("click", addChecklistRow);
  checklistById("checklistShowAll").addEventListener("click", () => setChecklistFilter(false));
  checklistById("checklistShowCheck").addEventListener("click", () => setChecklistFilter(true));
  checklistById("cmsSubmitButton").addEventListener("click", saveChecklist);

  initChecklistSetTypeahead();
  applyChecklistPrefill();
  updateChecklistKind();
  fetchChecklistGroups().then(updateChecklistSaveSummary).catch((error) => console.log("Checklist groups error:", error));
}

function applyChecklistPrefill() {
  const params = new URLSearchParams(location.search);
  const set = params.get("set");
  if (!set) return;
  const group = params.has("group") ? params.get("group") : null;
  checklistPrefill = { set, group, type: params.get("type") || (group ? "insertSet" : "main") };

  const note = checklistById("checklistReplaceNote");
  note.textContent = group === null
    ? `Adding a group to ${set}.`
    : `Replacing ${group ? `the ${group} group` : "the main set"} of ${set}. Saving swaps its cards for the ones in your PDF.`;
  note.hidden = false;
}

// The step list: earlier steps are done, `step` is current (1 pick, 2 check, 3 save; 4 = all done).
function setUploadStep(step) {
  ["stepPick", "stepCheck", "stepSave"].forEach((id, i) => {
    const li = checklistById(id);
    li.classList.toggle("is-done", i + 1 < step);
    li.querySelector("span").hidden = i + 1 >= step;
    if (i + 1 === step) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
}

function showChecklistPicker() {
  checklistById("checklistCheckSection").hidden = true;
  checklistById("checklistPickSection").hidden = false;
  checklistById("checklistPickStatus").textContent = "";
  setUploadStep(1);
  checklistById("checklistFileInput").focus();
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // reader.result is a data: URL ("data:application/pdf;base64,...."): keep what's after the comma
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleChecklistFile(file) {
  const status = checklistById("checklistPickStatus");
  const fileInput = checklistById("checklistFileInput");
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    status.textContent = "Please choose a PDF file.";
    return;
  }

  status.textContent = "Reading the PDF…";
  fileInput.disabled = true;
  try {
    const fileContent = await readFileAsBase64(file);
    const token = await getAuthToken();
    const response = await fetch(PARSE_CHECKLIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ fileName: file.name, fileContent })
    });

    let data;
    try {
      data = await response.json();
    } catch {
      status.textContent = "Unexpected server response.";
      return;
    }
    if (!response.ok) {
      status.textContent = data.error || "Failed to read the PDF.";
      return;
    }
    if (!data.cards?.length) {
      status.textContent = "No card lines were recognised in this PDF. Its card-number format may not be supported yet.";
      return;
    }
    showChecklistCards(file.name, data);
  } catch (error) {
    console.log("Parse error:", error);
    status.textContent = "Network error reading the PDF.";
  } finally {
    fileInput.disabled = false;
    fileInput.value = "";
  }
}

function showChecklistCards(fileName, data) {
  const insertSetName = checklistPrefill?.group ?? data.insertSetName ?? "";
  const kind = checklistPrefill?.group != null ? checklistPrefill.type : insertSetName ? "insertSet" : "main";
  checklistById("checklistSetName").value = checklistPrefill?.set ?? data.setName ?? "";
  checklistById("checklistInsertSetName").value = insertSetName;
  document.querySelector(`input[name="checklistKind"][value="${kind}"]`).checked = true;
  checklistSkippedCount = data.skippedDuplicates?.length || 0;

  const tbody = checklistById("checklistTableBody");
  tbody.replaceChildren(...data.cards.map(buildChecklistRow));
  checklistShowOnlyCheck = false;

  const heading = checklistById("checklistFileName");
  heading.textContent = fileName;
  heading.tabIndex = -1;
  checklistById("checklistPickStatus").textContent = "";
  checklistById("checklistPickSection").hidden = true;
  checklistById("checklistCheckSection").hidden = false;
  setUploadStep(2);
  updateChecklistKind();
  flagRowsToCheck();
  setChecklistFilter(false);
  heading.focus();
}

function checklistCellInput(className, label, value) {
  const td = document.createElement("td");
  const input = document.createElement("input");
  input.type = "text";
  input.className = className;
  input.setAttribute("aria-label", label);
  input.value = value || "";
  td.append(input);
  return td;
}

function buildChecklistRow(card) {
  const tr = document.createElement("tr");
  const removeTd = document.createElement("td");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "cms-row-remove";
  remove.setAttribute("aria-label", "Remove row");
  remove.textContent = "×";
  removeTd.append(remove);
  tr.append(
    checklistCellInput("checklist-cardnumber-input", "Card number", card.cardNumber),
    checklistCellInput("checklist-playername-input", "Player name", card.playerName),
    checklistCellInput("checklist-notes-input", "Notes", card.notes),
    removeTd
  );
  return tr;
}

function addChecklistRow() {
  const row = buildChecklistRow({});
  checklistById("checklistTableBody").append(row);
  setChecklistFilter(false);
  row.querySelector("input").focus();
}

const checklistRowValue = (row, className) => row.querySelector(`.${className}`).value.trim();

// Tints rows that need a look: a missing number or name, a repeated number (NNO may repeat),
// or a digit in a name (not on CL cards). Blank rows are ignored, as they are on save.
function flagRowsToCheck() {
  const rows = [...checklistById("checklistTableBody").rows];
  const numbers = rows.map((row) => checklistRowValue(row, "checklist-cardnumber-input"));
  const uses = new Map();
  numbers.forEach((n) => n && uses.set(n, (uses.get(n) || 0) + 1));

  let toCheck = 0;
  rows.forEach((row, i) => {
    const name = checklistRowValue(row, "checklist-playername-input");
    const notes = checklistRowValue(row, "checklist-notes-input");
    const number = numbers[i];
    const flag = Boolean(number || name) && (!number || !name ||
      (uses.get(number) > 1 && number.toUpperCase() !== "NNO") ||
      (/\d/.test(name) && !/\bCL\b/.test(notes)));
    row.classList.toggle("is-check", flag);
    if (flag) toCheck += 1;
  });

  const cards = collectChecklistRows();
  const rookies = cards.filter((card) => /\bRC\b/.test(card.notes)).length;
  checklistById("checklistShowAll").textContent = `All ${cards.length}`;
  checklistById("checklistShowCheck").textContent = `To check · ${toCheck}`;
  const skipped = checklistSkippedCount ? ` · ${checklistSkippedCount} repeated line${checklistSkippedCount === 1 ? "" : "s"} skipped` : "";
  checklistById("checklistFileSummary").textContent =
    `${cards.length} cards found · ${rookies} marked RC · ${toCheck} to check${skipped}`;
  updateChecklistSaveSummary();
}

// Only re-filters when a pill is pressed, so a row being fixed doesn't vanish mid-edit.
function setChecklistFilter(onlyCheck) {
  checklistShowOnlyCheck = onlyCheck;
  checklistById("checklistShowAll").setAttribute("aria-pressed", String(!onlyCheck));
  checklistById("checklistShowCheck").setAttribute("aria-pressed", String(onlyCheck));
  let shown = 0;
  [...checklistById("checklistTableBody").rows].forEach((row) => {
    row.hidden = onlyCheck && !row.classList.contains("is-check");
    if (!row.hidden) shown += 1;
  });
  checklistById("checklistNoneToCheck").hidden = !(onlyCheck && shown === 0);
}

function updateChecklistKind() {
  const kind = checklistKind();
  const text = CHECKLIST_KIND_TEXT[kind];
  const input = checklistById("checklistInsertSetName");
  input.disabled = kind === "main";
  input.placeholder = text.placeholder;
  checklistById("checklistGroupLabel").textContent = text.label;
  checklistById("checklistGroupHint").textContent = text.hint;
  updateChecklistSaveSummary();
}

// What Save will do, including how many cards it replaces when the group already exists.
function updateChecklistSaveSummary() {
  const summary = checklistById("checklistSaveSummary");
  const setName = checklistById("checklistSetName").value.trim();
  const kind = checklistKind();
  const group = kind === "main" ? "" : checklistById("checklistInsertSetName").value.trim();
  const count = collectChecklistRows().length;
  const cards = `${count} card${count === 1 ? "" : "s"}`;
  const kindWord = kind === "extendedSet" ? "extended" : "insert";
  if (!setName || (kind !== "main" && !group)) {
    summary.textContent = setName ? `Add the ${kindWord} set's name to save.` : "Add a set name to save.";
    return;
  }
  const target = kind === "main" ? `the main set of ${setName}` : `the ${kindWord} set "${group}" of ${setName}`;
  const existing = checklistSets.find((s) => s.setName === setName)?.groups.find((g) => g.insertSetName === group);
  summary.textContent = existing
    ? `Replaces the ${existing.count} cards in ${target} with ${cards}.`
    : `Saves ${cards} to ${target}.`;
}

function collectChecklistRows() {
  const cards = [];
  checklistById("checklistTableBody").querySelectorAll("tr").forEach((row) => {
    const cardNumber = checklistRowValue(row, "checklist-cardnumber-input");
    const playerName = checklistRowValue(row, "checklist-playername-input");
    const notes = checklistRowValue(row, "checklist-notes-input");
    if (cardNumber || playerName) cards.push({ cardNumber, playerName, notes });
  });
  return cards;
}

async function saveChecklist() {
  const setNameInput = checklistById("checklistSetName");
  const setName = setNameInput.value.trim();
  if (!setName) {
    await cmsAlert("Set name is required.");
    setNameInput.focus();
    return;
  }

  const kind = checklistKind();
  const groupInput = checklistById("checklistInsertSetName");
  const insertSetName = kind === "main" ? "" : groupInput.value.trim();
  if (kind !== "main" && !insertSetName) {
    await cmsAlert(`An ${kind === "extendedSet" ? "extended" : "insert"} set needs a name.`);
    groupInput.focus();
    return;
  }

  const cards = collectChecklistRows();
  if (cards.length === 0) {
    await cmsAlert("At least one card row is required.");
    return;
  }
  if (cards.some((c) => !c.cardNumber || !c.playerName)) {
    await cmsAlert("Every row needs both a card number and a player name.");
    return;
  }

  const extended = kind === "extendedSet";
  const saveButton = checklistById("cmsSubmitButton");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  setUploadStep(3);

  try {
    const token = await getAuthToken();
    const response = await fetch(SAVE_CHECKLIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ setName, insertSetName, extended, cards })
    });

    let data;
    try {
      data = await response.json();
    } catch {
      await cmsAlert("Unexpected server response.");
      return;
    }
    if (!response.ok) {
      await cmsAlert(data.error || "Failed to save the checklist.");
      return;
    }

    setUploadStep(4);
    await cmsAlert(data.message || "Saved.");
    window.location.href = "/cms/checklists.html";
  } catch (error) {
    console.log("Save error:", error);
    await cmsAlert("Network error saving the checklist.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save checklist";
    if (!checklistById("stepSave").classList.contains("is-done")) setUploadStep(2);
  }
}

// --- Set name type-ahead: sets with a checklist or a review (live or draft) ---

let checklistSetNameIndexPromise = null;
let setNameSuggestions = [];
let activeSetNameIndex = -1;

// These endpoints' response shape has drifted over time, so unwrap all four forms (see cmsCardSet.js).
function unwrapCardSets(data) {
  if (Array.isArray(data)) return data;
  if (typeof data.body === "string") {
    try {
      const parsed = JSON.parse(data.body);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  if (Array.isArray(data.body)) return data.body;
  if (Array.isArray(data.Items)) return data.Items;
  return [];
}

async function fetchReviewSetNames(url) {
  const token = await getAuthToken();
  const response = await fetch(url, { headers: { "Authorization": token } });
  if (!response.ok) throw new Error(`status ${response.status}`);
  return unwrapCardSets(await response.json()).map((set) => set.setName).filter(Boolean);
}

// Built once per page load, in memory only. A load with no names clears the promise so the next keystroke retries.
function loadChecklistSetNameIndex() {
  checklistSetNameIndexPromise ||= Promise.allSettled([
    fetchChecklistGroups().then((sets) => sets.map((set) => set.setName)),
    fetchReviewSetNames(CARD_SETS_URL),
    fetchReviewSetNames(STAGED_CARD_SETS_URL)
  ]).then((results) => {
    results.filter((r) => r.status === "rejected").forEach((r) => console.log("Set name index fetch failed:", r.reason));
    const names = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    if (names.length === 0) checklistSetNameIndexPromise = null;
    return [...new Set(names)].sort();
  });
  return checklistSetNameIndexPromise;
}

// Built with textContent: set names routinely contain apostrophes.
function renderSetNameSuggestions(matches) {
  const list = checklistById("checklistSetSuggestions");
  setNameSuggestions = matches;
  activeSetNameIndex = -1;
  list.replaceChildren(...matches.map((name, i) => {
    const li = document.createElement("li");
    li.className = "checklist-typeahead-suggestion";
    li.setAttribute("role", "option");
    li.id = `checklist-set-suggestion-${i}`;
    li.textContent = name;
    return li;
  }));
  list.style.display = matches.length ? "block" : "none";
}

function hideSetNameSuggestions() {
  renderSetNameSuggestions([]);
}

function selectSetNameSuggestion(name) {
  checklistById("checklistSetName").value = name;
  hideSetNameSuggestions();
  updateChecklistSaveSummary();
}

function moveSetNameActive(delta) {
  if (setNameSuggestions.length === 0) return;
  activeSetNameIndex = (activeSetNameIndex + delta + setNameSuggestions.length) % setNameSuggestions.length;
  document.querySelectorAll(".checklist-typeahead-suggestion").forEach((el, i) => {
    el.classList.toggle("active", i === activeSetNameIndex);
  });
  checklistById(`checklist-set-suggestion-${activeSetNameIndex}`)?.scrollIntoView({ block: "nearest" });
}

async function onChecklistSetNameInput() {
  const input = checklistById("checklistSetName");
  const query = input.value.trim().toLowerCase();
  if (query.length < 2) {
    hideSetNameSuggestions();
    return;
  }

  const names = await loadChecklistSetNameIndex();
  // The field may have changed while the index was loading
  if (input.value.trim().toLowerCase() !== query) return;

  const matches = names
    .filter((name) => name.toLowerCase().includes(query) && name.toLowerCase() !== query)
    .sort((a, b) => {
      const aStarts = a.toLowerCase().startsWith(query);
      const bStarts = b.toLowerCase().startsWith(query);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.localeCompare(b);
    })
    .slice(0, 8);
  renderSetNameSuggestions(matches);
}

function initChecklistSetTypeahead() {
  const input = checklistById("checklistSetName");
  const list = checklistById("checklistSetSuggestions");

  input.addEventListener("input", onChecklistSetNameInput);
  input.addEventListener("keydown", (e) => {
    if (list.style.display !== "block") return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSetNameActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSetNameActive(-1);
    } else if (e.key === "Enter" && activeSetNameIndex >= 0) {
      e.preventDefault();
      selectSetNameSuggestion(setNameSuggestions[activeSetNameIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault(); // a search field's Escape would also clear the text
      hideSetNameSuggestions();
    }
  });

  list.addEventListener("click", (e) => {
    const li = e.target.closest(".checklist-typeahead-suggestion");
    if (li) selectSetNameSuggestion(li.textContent);
  });
  document.addEventListener("click", (e) => {
    if (!input.contains(e.target) && !list.contains(e.target)) hideSetNameSuggestions();
  });
}
