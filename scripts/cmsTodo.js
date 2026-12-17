/** cmsTodo.js - the Dashboard's To Do list (cms/wlcms.html), saved for every browser through getCmsTodos/saveCmsTodos.
 *  The whole list saves on each change (debounced); a save from a stale copy is refused (409) rather than overwriting. */

const TODO_GET_URL = "https://2j31ewyxzg.execute-api.us-east-2.amazonaws.com/prod"; // getCmsTodos API
const TODO_SAVE_URL = "https://f09taxd95b.execute-api.us-east-2.amazonaws.com/prod"; // saveCmsTodos API
const TODO_SAVE_DELAY_MS = 600;
const TODO_MAX_TEXT = 300;

// todos is the saved order: open items in display order, done ones anywhere (they're shown newest done first).
const todoState = { todos: [], updatedAt: null, loaded: false, pending: false, saving: false, failed: false,
  conflict: false, timer: null, undo: null, drag: null, announceTimer: null, finishing: new Map(), editing: null };

// How long a ticked item stays put, checked and struck through, before it moves to Done.
const TODO_FINISH_DELAY = 1000;

function todoEl(id) {
  return document.getElementById(id);
}

/************************************* Loading *************************************/

async function initTodoList() {
  todoEl("todoAdd").addEventListener("submit", (event) => {
    event.preventDefault();
    addTodo();
  });
  todoEl("todoAction").addEventListener("click", runTodoAction);
  todoEl("todoClearDone").addEventListener("click", clearDoneTodos);
  // One listener per list for every row's controls, including rows drawn later.
  ["todoOpen", "todoDone"].forEach((id) => {
    todoEl(id).addEventListener("change", (event) => {
      if (event.target.type !== "checkbox") return;
      const { id } = event.target.closest("li").dataset;
      if (todoState.finishing.has(id) || (event.target.checked && event.currentTarget.id === "todoOpen")) finishTodoSoon(id, event.target.checked);
      else toggleTodo(id, event.target.checked);
    });
    todoEl(id).addEventListener("click", (event) => {
      const rowId = event.target.closest("li")?.dataset.id;
      if (event.target.closest(".dash-todo-delete")) deleteTodo(rowId);
      if (event.target.closest(".dash-todo-edit-btn")) startTodoEdit(rowId);
      if (event.target.closest(".dash-todo-cancel")) cancelTodoEdit();
    });
    todoEl(id).addEventListener("submit", (event) => {
      event.preventDefault();
      saveTodoEdit();
    });
    todoEl(id).addEventListener("input", (event) => {
      if (todoState.editing && event.target.closest(".dash-todo-edit")) todoState.editing.draft = event.target.value;
    });
    todoEl(id).addEventListener("keydown", (event) => {
      if (event.key === "Escape" && event.target.closest(".dash-todo-edit")) {
        event.preventDefault();
        cancelTodoEdit();
      }
    });
  });
  todoEl("todoOpen").addEventListener("pointerdown", startTodoDrag);
  todoEl("todoOpen").addEventListener("keydown", moveTodoByKey);
  window.addEventListener("beforeunload", (event) => {
    if (todoState.pending || todoState.saving || todoState.finishing.size || todoEditChanged()) event.preventDefault();
  });
  await loadTodos();
}

async function loadTodos() {
  setTodoStatus("Loading…");
  try {
    const token = await getAuthToken();
    const response = await fetch(TODO_GET_URL, { cache: "no-store", headers: { "Authorization": token } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    todoState.todos = Array.isArray(data.todos) ? data.todos : [];
    todoState.updatedAt = data.updatedAt || null;
    todoState.loaded = true;
    todoEl("todoText").disabled = false;
    todoEl("todoAddBtn").disabled = false;
    renderTodos();
    setTodoStatus("");
  } catch (error) {
    console.log("To-do load error:", error);
    setTodoStatus("Couldn't load the to-do list.", "Retry", "retry");
  }
}

/************************************* Drawing *************************************/

function renderTodos() {
  const open = todoState.todos.filter((todo) => !todo.done);
  const done = todoState.todos.filter((todo) => todo.done).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)));
  // A redraw mid-edit keeps the form (drawn from the draft) and puts the caret back where it was.
  const field = document.activeElement?.closest(".dash-todo-edit") ? document.activeElement : null;
  const caret = field?.type === "text" ? [field.selectionStart, field.selectionEnd] : null;
  todoEl("todoOpen").innerHTML = open.map((todo) => todoItemHtml(todo, true)).join("");
  todoEl("todoDone").innerHTML = done.map((todo) => todoItemHtml(todo, false)).join("");
  todoEl("todoEmpty").hidden = open.length > 0;
  todoEl("todoDoneWrap").hidden = !done.length;
  todoEl("todoDoneCount").textContent = done.length;
  const input = document.querySelector(".dash-todo-edit input");
  if (field && input) {
    input.focus();
    if (caret) input.setSelectionRange(...caret);
  }
}

// The handle's six dots; its name says which item it moves, and the hint says how.
const TODO_HANDLE_SVG = '<svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true" focusable="false"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>';

function todoItemHtml(todo, open) {
  const text = escapeHtml(todo.text);
  const handle = open
    ? `<button type="button" class="dash-todo-handle" aria-label="Move: ${text}" aria-describedby="todoMoveHint">${TODO_HANDLE_SVG}</button>`
    : "";
  const doneOn = open ? "" : ` <span class="dash-todo-when">${escapeHtml(dashShortDate(todo.doneAt))}</span>`;
  // Only the checkbox (in a 44px label) ticks the item; its text stays selectable and names it.
  const textId = `todo-text-${escapeHtml(todo.id)}`;
  const finishing = todoState.finishing.has(todo.id); // a redraw mid-wait keeps the tick showing
  const start = `<li class="dash-todo-item${finishing ? " dash-todo-finishing" : ""}" data-id="${escapeHtml(todo.id)}">${handle}`;
  if (todoState.editing?.id === todo.id) return start + todoEditFormHtml(todo) + "</li>";
  return start +
    `<div class="dash-todo-check"><label class="dash-todo-box"><input type="checkbox" aria-labelledby="${textId}"${open && !finishing ? "" : " checked"}></label>` +
    `<span id="${textId}">${text}</span>${doneOn}</div>` +
    `<div class="dash-todo-actions"><button type="button" class="cms-link-btn dash-todo-edit-btn" aria-label="Edit: ${text}">Edit</button>` +
    `<button type="button" class="cms-link-btn cms-link-danger dash-todo-delete" aria-label="Delete: ${text}">Delete</button></div></li>`;
}

/** The row's edit form: Enter submits natively (IME-safe), Escape or Cancel closes it. */
function todoEditFormHtml(todo) {
  const inputId = `todo-edit-${escapeHtml(todo.id)}`;
  return `<form class="dash-todo-edit"><label class="visually-hidden" for="${inputId}">Edit to-do</label>` +
    `<input type="text" id="${inputId}" maxlength="${TODO_MAX_TEXT}" required value="${escapeHtml(todoState.editing.draft)}">` +
    `<button type="submit" class="cms-link-btn">Save</button>` +
    `<button type="button" class="cms-link-btn dash-todo-cancel">Cancel</button></form>`;
}

/** The status line, with an optional action button (Undo, Retry or Reload) beside it. */
function setTodoStatus(text, actionLabel = "", action = "") {
  todoEl("todoStatus").textContent = text;
  const button = todoEl("todoAction");
  button.textContent = actionLabel;
  button.dataset.action = action;
  button.hidden = !action;
}

function runTodoAction() {
  const action = todoEl("todoAction").dataset.action;
  if (action === "retry") loadTodos();
  if (action === "reload") window.location.reload();
  if (action === "undo") undoTodoDelete();
}

/************************************* Changes *************************************/

function addTodo() {
  const input = todoEl("todoText");
  const text = input.value.trim().slice(0, TODO_MAX_TEXT);
  if (!text || !todoState.loaded) return;
  todoState.todos.unshift({ id: crypto.randomUUID(), text, done: false });
  input.value = "";
  renderTodos();
  saveTodosSoon();
}

/** Ticking moves an item to Done (stamped now); unticking puts it back at the end of the open list. */
// Ticking an open item shows it checked and struck through for a moment before it moves to Done;
// unticking it in that moment leaves it where it is.
function finishTodoSoon(id, done) {
  clearTimeout(todoState.finishing.get(id));
  todoState.finishing.delete(id);
  const item = todoEl("todoOpen").querySelector(`li[data-id="${CSS.escape(id)}"]`);
  item?.classList.toggle("dash-todo-finishing", done);
  if (!done) return;
  todoState.finishing.set(id, setTimeout(() => {
    todoState.finishing.delete(id);
    toggleTodo(id, true);
  }, TODO_FINISH_DELAY));
}

function toggleTodo(id, done) {
  const index = todoState.todos.findIndex((todo) => todo.id === id);
  if (index < 0) return;
  // Focus follows only if it was still on this item; after the pause it may have moved on.
  const active = document.activeElement;
  const keepFocus = active === document.body || active?.closest("li")?.dataset.id === id;
  const openBefore = todoState.todos.filter((todo) => !todo.done);
  const [todo] = todoState.todos.splice(index, 1);
  todoState.todos.push(done ? { id: todo.id, text: todo.text, done: true, doneAt: new Date().toISOString() }
    : { id: todo.id, text: todo.text, done: false });
  renderTodos();
  // Focus stays in the list it left: the item that took its place, or the add box when it was the last.
  const fromOpen = done;
  const list = todoEl(fromOpen ? "todoOpen" : "todoDone");
  const spot = fromOpen ? openBefore.findIndex((item) => item.id === id) : 0;
  const next = list.querySelectorAll("input[type=checkbox]")[Math.min(spot, list.children.length - 1)];
  if (keepFocus) (next || todoEl("todoText")).focus();
  saveTodosSoon();
}

function deleteTodo(id) {
  const index = todoState.todos.findIndex((todo) => todo.id === id);
  if (index < 0) return;
  const [todo] = todoState.todos.splice(index, 1);
  renderTodos();
  todoEl("todoText").focus();
  saveTodosSoon(true);
  todoState.undo = { todo, index };
  setTodoStatus(`Deleted “${todo.text}”.`, "Undo", "undo");
}

function undoTodoDelete() {
  const { undo } = todoState;
  if (!undo) return;
  todoState.todos.splice(Math.min(undo.index, todoState.todos.length), 0, undo.todo);
  renderTodos();
  saveTodosSoon();
  setTodoStatus(`Restored “${undo.todo.text}”.`);
}

async function clearDoneTodos() {
  const count = todoState.todos.filter((todo) => todo.done).length;
  if (!count || !await cmsConfirm(`Delete the ${count} done ${count === 1 ? "item" : "items"}? This cannot be undone.`)) return;
  todoState.todos = todoState.todos.filter((todo) => !todo.done);
  renderTodos();
  todoEl("todoText").focus();
  saveTodosSoon();
}

/************************************* Editing *************************************/

/** One row at a time: opening another row's form saves this one first (or drops it if it's blank). */
function startTodoEdit(id) {
  const todo = todoState.todos.find((item) => item.id === id);
  if (!todo) return;
  if (todoState.editing) commitTodoEdit();
  todoState.editing = { id, draft: todo.text };
  renderTodos();
  const input = document.querySelector(".dash-todo-edit input");
  input?.focus();
  input?.select();
}

function todoEditChanged() {
  const { editing } = todoState;
  return Boolean(editing) && todoState.todos.find((todo) => todo.id === editing.id)?.text !== editing.draft.trim();
}

// Writes the draft into the list (blank or unchanged: nothing); returns the id. The caller redraws.
function commitTodoEdit() {
  const { id, draft } = todoState.editing;
  todoState.editing = null;
  const todo = todoState.todos.find((item) => item.id === id);
  const text = draft.trim().slice(0, TODO_MAX_TEXT);
  if (todo && text && text !== todo.text) {
    todo.text = text;
    saveTodosSoon();
  }
  return id;
}

function saveTodoEdit() {
  if (todoState.editing) closeTodoEdit(commitTodoEdit());
}

function cancelTodoEdit() {
  if (!todoState.editing) return;
  const { id } = todoState.editing;
  todoState.editing = null;
  closeTodoEdit(id);
}

function closeTodoEdit(id) {
  renderTodos();
  document.querySelector(`li[data-id="${CSS.escape(id)}"] .dash-todo-edit-btn`)?.focus();
}

/************************************* Saving *************************************/

/** Saves the whole list after a short pause, so a burst of changes is one request. Any change but a delete ends its Undo. */
function saveTodosSoon(keepUndo = false) {
  if (todoState.conflict) return;
  todoState.pending = true;
  if (!keepUndo && todoState.undo) {
    todoState.undo = null;
    setTodoStatus("");
  }
  clearTimeout(todoState.timer);
  todoState.timer = setTimeout(saveTodos, TODO_SAVE_DELAY_MS);
}

async function saveTodos() {
  if (todoState.saving) {
    todoState.timer = setTimeout(saveTodos, TODO_SAVE_DELAY_MS); // one request at a time, the latest list next
    return;
  }
  todoState.saving = true;
  todoState.pending = false;
  const keepUndo = todoEl("todoAction").dataset.action === "undo";
  if (!keepUndo) setTodoStatus("Saving…");
  try {
    const token = await getAuthToken();
    const response = await fetch(TODO_SAVE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ todos: todoState.todos, expectedUpdatedAt: todoState.updatedAt })
    });
    const data = await response.json();
    if (response.status === 409) {
      todoState.conflict = true;
      todoState.pending = true;
      setTodoStatus("Changed in another window. Reload to see the latest.", "Reload", "reload");
      return;
    }
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    todoState.updatedAt = data.updatedAt;
    todoState.failed = false;
    if (!keepUndo) setTodoStatus(todoState.pending ? "Saving…" : "Saved");
  } catch (error) {
    console.log("To-do save error:", error);
    todoState.failed = true;
    todoState.pending = true;
    setTodoStatus("Couldn't save. It will try again with your next change.");
  } finally {
    todoState.saving = false;
  }
}

/************************************* Reordering *************************************/

// Moves one row to sit before ref (null: the end), keeping the node (and its focus) where the browser allows,
// then slides every row from where it was (skipped for reduced motion). From is the dragged row's painted rect.
function placeTodo(item, ref, draggedRect = null) {
  const list = item.parentElement;
  const rows = [...list.children];
  rows.forEach((row) => row.getAnimations().forEach((animation) => animation.finish()));
  const before = new Map(rows.map((row) => [row, row.getBoundingClientRect()]));
  if (draggedRect) before.set(item, draggedRect);
  item.style.translate = "";
  if ("moveBefore" in Element.prototype) list.moveBefore(item, ref);
  else if (ref) ref.before(item);
  else list.append(item);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  rows.forEach((row) => {
    const now = row.getBoundingClientRect();
    const dy = before.get(row).top - now.top;
    if (dy) row.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: 180, easing: "ease-out" });
  });
}

/** After a move: the saved order follows the open list's rows; the move is announced and saved. */
function finishTodoMove(item) {
  const order = [...todoEl("todoOpen").children].map((row) => row.dataset.id);
  const byId = new Map(todoState.todos.map((todo) => [todo.id, todo]));
  todoState.todos = [...order.map((id) => byId.get(id)), ...todoState.todos.filter((todo) => todo.done)];
  const position = order.indexOf(item.dataset.id) + 1;
  announceTodo(`Moved “${byId.get(item.dataset.id).text}” to position ${position} of ${order.length}.`);
  saveTodosSoon();
}

// Cleared first and set a moment later, so the move is still read out after a refocus re-announces the handle.
function announceTodo(text) {
  const region = todoEl("todoAnnounce");
  region.textContent = "";
  clearTimeout(todoState.announceTimer);
  todoState.announceTimer = setTimeout(() => { region.textContent = text; }, 500);
}

/** Alt + Up / Down on a handle moves its row one place; focus stays on the handle. */
function moveTodoByKey(event) {
  const handle = event.target.closest(".dash-todo-handle");
  if (!handle || !event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key) || todoState.drag) return;
  event.preventDefault();
  const item = handle.closest("li");
  const up = event.key === "ArrowUp";
  if (up ? !item.previousElementSibling : !item.nextElementSibling) return;
  placeTodo(item, up ? item.previousElementSibling : item.nextElementSibling.nextElementSibling);
  item.scrollIntoView({ block: "nearest", inline: "nearest" });
  handle.focus({ preventScroll: true });
  finishTodoMove(item);
}

/** Pointer drag from a handle: the real row follows the pointer, a line marks the drop spot, the move happens on release. */
function startTodoDrag(event) {
  const handle = event.target.closest(".dash-todo-handle");
  if (!handle || event.button !== 0 || todoState.drag || handle.closest("li").querySelector(".dash-todo-edit")) return;
  event.preventDefault();
  const item = handle.closest("li");
  item.getAnimations().forEach((animation) => animation.finish());
  todoState.drag = { item, handle, list: item.parentElement, pointerId: event.pointerId, startY: event.clientY,
    startScroll: window.scrollY, ref: item.nextElementSibling, moved: false };
  handle.setPointerCapture(event.pointerId);
  handle.focus({ preventScroll: true });
  document.documentElement.classList.add("dash-todo-dragging");
  item.classList.add("dash-todo-lifted");
  document.addEventListener("pointermove", dragTodo);
  document.addEventListener("pointerup", dropTodo);
  document.addEventListener("pointercancel", cancelTodoDrag);
  document.addEventListener("keydown", escapeTodoDrag);
  handle.addEventListener("lostpointercapture", cancelTodoDrag);
}

function dragTodo(event) {
  const drag = todoState.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.moved = true;
  drag.lastY = event.clientY;
  drag.item.style.translate = `0 ${event.clientY - drag.startY + window.scrollY - drag.startScroll}px`;
  // The drop spot comes from the other rows' layout midpoints, which ignore the lifted row's translate.
  const { list, item } = drag;
  const listTop = list.getBoundingClientRect().top + list.clientTop;
  const y = Math.min(Math.max(event.clientY - listTop + list.scrollTop, 0), list.scrollHeight);
  const others = [...list.children].filter((row) => row !== item);
  drag.ref = others.find((row) => row.offsetTop + row.offsetHeight / 2 > y) || null;
  showTodoDropLine();
}

/** The line in the gap where the row would land; none when that's where it already is. */
function showTodoDropLine() {
  const { list, item, ref } = todoState.drag;
  if (ref === item.nextElementSibling || (ref === null && item === list.lastElementChild)) {
    delete list.dataset.drop;
    return;
  }
  const others = [...list.children].filter((row) => row !== item);
  const next = ref;
  const prev = ref ? others[others.indexOf(ref) - 1] : others[others.length - 1];
  const listRect = list.getBoundingClientRect();
  const y = prev && next ? (prev.getBoundingClientRect().bottom + next.getBoundingClientRect().top) / 2
    : next ? next.getBoundingClientRect().top - 3 : prev.getBoundingClientRect().bottom + 3;
  list.style.setProperty("--drop-x", `${listRect.left}px`);
  list.style.setProperty("--drop-y", `${y}px`);
  list.style.setProperty("--drop-w", `${listRect.width}px`);
  list.dataset.drop = "";
}

function dropTodo(event) {
  const drag = todoState.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const { item, handle, ref } = drag;
  const lands = drag.moved && ref !== item.nextElementSibling && !(ref === null && item === item.parentElement.lastElementChild);
  const draggedRect = item.getBoundingClientRect();
  endTodoDrag();
  if (lands) {
    placeTodo(item, ref, draggedRect);
    handle.focus({ preventScroll: true }); // before() (no moveBefore()) blurs it
    finishTodoMove(item);
  } else {
    placeTodo(item, item.nextElementSibling, draggedRect); // slides back into its own slot
  }
}

function escapeTodoDrag(event) {
  if (event.key !== "Escape" || !todoState.drag) return;
  event.preventDefault();
  const { item } = todoState.drag;
  const draggedRect = item.getBoundingClientRect();
  endTodoDrag();
  placeTodo(item, item.nextElementSibling, draggedRect);
  announceTodo("Move cancelled.");
}

function cancelTodoDrag(event) {
  const drag = todoState.drag;
  if (!drag || (event.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;
  const { item } = drag;
  const draggedRect = item.getBoundingClientRect();
  endTodoDrag();
  placeTodo(item, item.nextElementSibling, draggedRect);
}

function endTodoDrag() {
  const { item, handle, list } = todoState.drag;
  todoState.drag = null;
  document.removeEventListener("pointermove", dragTodo);
  document.removeEventListener("pointerup", dropTodo);
  document.removeEventListener("pointercancel", cancelTodoDrag);
  document.removeEventListener("keydown", escapeTodoDrag);
  handle.removeEventListener("lostpointercapture", cancelTodoDrag);
  document.documentElement.classList.remove("dash-todo-dragging");
  item.classList.remove("dash-todo-lifted");
  delete list.dataset.drop;
}
