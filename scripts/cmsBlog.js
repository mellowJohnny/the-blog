/** Core Content CMS: pickBlog.html (the list), createBlogPost.html (add) and blogEdit.html (update/delete),
 *  for the Blogs table's entries. BLOG_TYPE_LABELS is also used by the Dashboard's checks (adminTools.js). */

const BLOG_TYPE_LABELS = {
  1: "Tech Blogs",
  3: "Mach‑E",
  4: "SYNC Updates",
  5: "Raspberry Pi",
  98: "About",
  99: "Home Page"
};

const BLOG_LIVE_URL = "https://pqf303gfq6.execute-api.us-east-2.amazonaws.com/dev"; // getBlogsForUpdate API
const BLOG_STAGED_URL = "https://sh8girwnxg.execute-api.us-east-2.amazonaws.com/dev"; // getStagedBlogsForUpdate API
const BLOG_GET_URL = "https://gcd40hir88.execute-api.us-east-2.amazonaws.com/dev"; // getBlogByID API
const BLOG_CREATE_URL = "https://s4ge5t9w06.execute-api.us-east-2.amazonaws.com/dev"; // createBlogPost API
const BLOG_UPDATE_URL = "https://836pk40tsl.execute-api.us-east-2.amazonaws.com/dev"; // updateBlogPost API
const BLOG_DELETE_URL = "https://j9dhm7nwhk.execute-api.us-east-2.amazonaws.com/dev"; // deleteBlogHandler API
const BLOG_LIST_URL = "/cms/pickBlog.html";
const BLOG_AUTHOR = "Christian Couillard"; // the only author the form has ever offered
const BLOG_NO_IMAGE = "none"; // the image value blogs.js reads as "no image"

// One entry's type as the list and form name it; the About and Home Page types share the "Site pages" group.
const BLOG_TYPE_NAMES = { 1: "Tech", 3: "Mach-E", 4: "SYNC Update", 5: "Raspberry Pi", 98: "About", 99: "Home Page" };
const BLOG_SITE_TYPES = [98, 99];
const BLOG_GROUPS = [
  { name: "Site pages", types: BLOG_SITE_TYPES },
  ...[1, 3, 4, 5].map((type) => ({ name: BLOG_TYPE_LABELS[type], types: [type], archived: true }))
];

let _blogBeingEdited = null;
let blogDirty = false;

// The list page's entries by status, the chosen tab and search; opened holds the groups left open, kept across re-renders.
const blogList = { entries: { live: [], staged: [] }, status: "live", q: "", opened: new Set(["Site pages"]), rendered: false, wasFiltering: false };

function blogField(id) {
  return document.getElementById(id);
}

// An entry's time (UTC, "2022-01-11T02:39:00Z") -> "Jan 10, 2022", or with the time "Jan 10, 2022, 9:39 PM" (Toronto).
function formatBlogPosted(time, withTime = false) {
  const date = new Date(time || "");
  if (Number.isNaN(date.getTime())) return "";
  const options = { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" };
  if (withTime) Object.assign(options, { hour: "numeric", minute: "2-digit" });
  return new Intl.DateTimeFormat("en-US", options).format(date);
}

function blogGroupName(type) {
  return (BLOG_GROUPS.find((group) => group.types.includes(type)) || { name: "Other" }).name;
}

/************************************* The list (pickBlog.html) *************************************/

async function initBlogList() {
  const status = blogField("blogListStatus");
  const token = await getAuthToken();
  const [live, staged] = await Promise.all([fetchCmsList(BLOG_LIVE_URL, token), fetchCmsList(BLOG_STAGED_URL, token)]);
  if (!live || !staged) {
    status.textContent = "Could not load the entries. Reload the page to try again.";
    return;
  }
  const newestFirst = (a, b) => String(b.time || "").localeCompare(String(a.time || ""));
  blogList.entries = { live: live.sort(newestFirst), staged: staged.sort(newestFirst) };
  blogField("blogLiveCount").textContent = live.length;
  blogField("blogStagedCount").textContent = staged.length;

  // Tabs: click to switch, arrow keys (and Home/End) move between them.
  const tabs = [...document.querySelectorAll("#blogTabs [role='tab']")];
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectBlogTab(tab));
    tab.addEventListener("keydown", (event) => {
      const target = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length],
        Home: tabs[0], End: tabs[tabs.length - 1] }[event.key];
      if (!target) return;
      event.preventDefault();
      selectBlogTab(target);
      target.focus();
    });
  });
  blogField("blogSearch").addEventListener("input", (event) => {
    blogList.q = event.target.value;
    renderBlogList();
  });
  blogField("blogExpand").addEventListener("click", () => setBlogExpanded(true));
  blogField("blogCollapse").addEventListener("click", () => setBlogExpanded(false));
  initCmsFold("blogGroups", "blogExpand", "blogCollapse");

  renderBlogList();
}

function selectBlogTab(tab) {
  document.querySelectorAll("#blogTabs [role='tab']").forEach((other) => {
    other.setAttribute("aria-selected", String(other === tab));
    other.tabIndex = other === tab ? 0 : -1;
  });
  blogField("blogGroups").setAttribute("aria-labelledby", tab.id);
  blogList.status = tab.dataset.status;
  renderBlogList();
}

function renderBlogList() {
  // An unsearched list shows its groups as you left them, so remember each one shown; a tab can lack a
  // group, and that group keeps its state for the other tab.
  if (blogList.rendered && !blogList.wasFiltering) {
    document.querySelectorAll("#blogGroups .cms-group").forEach((d) => blogList.opened[d.open ? "add" : "delete"](d.dataset.group));
  }
  const query = blogList.q.trim().toLowerCase();
  blogList.wasFiltering = Boolean(query);
  blogList.rendered = true;
  const all = blogList.entries[blogList.status];
  const shown = all.filter((entry) => !query || String(entry.title || "").toLowerCase().includes(query));

  const groups = new Map([...BLOG_GROUPS.map((group) => group.name), "Other"].map((name) => [name, []]));
  shown.forEach((entry) => groups.get(blogGroupName(entry.blogType)).push(entry));
  const filled = [...groups].filter(([, entries]) => entries.length);
  blogField("blogGroups").innerHTML = filled.map(([name, entries]) => blogGroupHtml(name, entries, Boolean(query))).join("");

  const label = blogList.status === "live" ? "live" : "staged";
  const totalGroups = new Set(all.map((entry) => blogGroupName(entry.blogType))).size;
  blogField("blogListStatus").textContent = !all.length ? `No ${label} entries.`
    : !shown.length ? "No entries match."
    : query ? `Showing ${shown.length} of ${all.length} ${label} entries`
    : `${all.length} ${label} ${all.length === 1 ? "entry" : "entries"} in ${totalGroups} ${totalGroups === 1 ? "group" : "groups"}`;
}

/** One group: a <details>, open if left open (Site pages starts open), and always open while searching. */
function blogGroupHtml(name, entries, filtering) {
  const group = BLOG_GROUPS.find((item) => item.name === name);
  const open = filtering || blogList.opened.has(name);
  const count = `${entries.length} ${entries.length === 1 ? "entry" : "entries"}${group && group.archived ? " · archived" : ""}`;
  return `<details class="cms-group" data-group="${escapeHtml(name)}"${open ? " open" : ""}>` +
    `<summary><span class="cms-group-name">${escapeHtml(name)}</span> <span class="cms-list-sub">${count}</span></summary>` +
    `<div class="cms-group-body"><table class="cms-list-table cms-list-table-blog"><caption class="visually-hidden">${escapeHtml(name)}</caption>` +
    `<thead><tr><th scope="col">Title</th><th scope="col">Type</th><th scope="col">Posted</th><th scope="col">On the site</th></tr></thead>` +
    `<tbody>${entries.map(blogRowHtml).join("")}</tbody></table></div></details>`;
}

// Where a live entry shows: only About entries are on a published page.
function blogOnSite(entry) {
  if (!entry.published) return ["Hidden", false];
  if (entry.blogType === 98) return ["About page", true];
  if (entry.blogType === 99) return ["Not shown", false];
  return ["Archived", false];
}

function blogRowHtml(entry) {
  const href = `blogEdit.html?blogID=${encodeURIComponent(entry.blogID)}&blogType=${entry.blogType}`;
  const [where, shown] = blogOnSite(entry);
  return `<tr><th scope="row"><a href="${href}">${escapeHtml(entry.title || "(untitled)")}</a></th>` +
    `<td>${escapeHtml(BLOG_TYPE_NAMES[entry.blogType] || String(entry.blogType))}</td>` +
    `<td>${formatBlogPosted(entry.time)}</td>` +
    `<td><span class="cms-badge ${shown ? "cms-badge-shown" : "cms-badge-draft"}">${where}</span></td></tr>`;
}

/** Expand all / Collapse all: sets every shown group, and remembers it for the next re-render. */
function setBlogExpanded(open) {
  document.querySelectorAll("#blogGroups .cms-group").forEach((details) => { details.open = open; });
  blogList.opened = open ? new Set([...BLOG_GROUPS.map((group) => group.name), "Other"]) : new Set();
}

/************************************* The form (createBlogPost.html, blogEdit.html) *************************************/

/** Shared wiring: the editor, submit, dirty tracking (form fields and the editor) and the leave-page prompt. */
function initBlogForm() {
  initTinyEditor("#postBody", { width: "100%" });
  const form = blogField("blogForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitBlog();
  });
  form.addEventListener("input", () => { blogDirty = true; });
  form.addEventListener("change", (event) => {
    blogDirty = true;
    if (event.target.name === "blogType") showBlogWhere(Number(event.target.value));
  });
  window.addEventListener("beforeunload", (event) => {
    if (blogDirty) event.preventDefault();
  });
}

/** Marks the form dirty on the editor's own edits; called once the saved body is in, so loading it doesn't count. */
function watchBlogEditor(editor) {
  editor.on("input change undo redo", () => { blogDirty = true; });
}

function initNewBlogPage() {
  blogField("blAuthor").value = BLOG_AUTHOR;
  initBlogForm();
  tinyEditorReady.then(watchBlogEditor);
  showBlogImage();
}

async function initEditBlogPage() {
  initBlogForm();
  const blogID = new URLSearchParams(document.location.search).get("blogID");
  let entry = null;
  let failed = false;
  try {
    const token = await getAuthToken();
    const response = await fetch(`${BLOG_GET_URL}?blogID=${encodeURIComponent(blogID || "")}`, { headers: { "Authorization": token } });
    if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
    entry = (await response.json()).item || null;
  } catch (error) {
    console.log("Blog load error:", error);
    failed = true;
  }
  if (!entry) {
    blogField("errorDiv").textContent = failed
      ? "Could not load the entry. Reload the page to try again."
      : "Couldn't find that entry. It may have been deleted.";
    blogField("blHeading").textContent = "Not found";
    blogField("blCrumbGroup").textContent = "Not found";
    blogField("blCrumbTitle").hidden = true;
    blogField("blogForm").hidden = true;
    return;
  }
  populateBlogForm(entry);
}

/** Fills the edit form from a saved entry; the type and time (the table's key) can't change. */
function populateBlogForm(entry) {
  _blogBeingEdited = entry;
  document.title = `cardStack cms - ${entry.title}`;
  blogField("blHeading").textContent = entry.title;
  blogField("blCrumbGroup").textContent = blogGroupName(entry.blogType);
  blogField("blCrumbTitle").textContent = entry.title;

  blogField("blTitle").value = entry.title || "";
  blogField("blType").value = BLOG_TYPE_NAMES[entry.blogType] || entry.blogType;
  blogField("blAuthor").value = entry.author || "";
  blogField("blPosted").value = formatBlogPosted(entry.time, true);
  blogField("blImage").value = entry.img || BLOG_NO_IMAGE;
  blogField("blCaption").value = entry.imgCap === BLOG_NO_IMAGE ? "" : entry.imgCap || "";
  document.querySelector(`input[name="blPublished"][value="${entry.published ? "true" : "false"}"]`).checked = true;
  showBlogImage();
  showBlogWhere(entry.blogType);
  blogField("blViewAbout").hidden = entry.blogType !== 98;
  tinyEditorReady.then((editor) => {
    editor.setContent(entry.postBody || "");
    editor.undoManager.clear();
    watchBlogEditor(editor);
  });
}

/** The "On the site" card: where this type of entry shows. */
function showBlogWhere(type) {
  const where = blogField("blWhere");
  if (type === 98) {
    where.innerHTML = `Shown on <a href="/about.html" target="_blank" rel="noopener">About<span class="visually-hidden"> (opens in a new tab)</span></a> while Live. Staged hides it without deleting it.`;
  } else if (type === 99) {
    where.textContent = "Home Page entries aren't shown anywhere yet: the Home page is static.";
  } else if (type) {
    where.textContent = "Archived: this type's page (tech.html) isn't published, so it shows nowhere.";
  }
}

/************************************* Header image *************************************/

/** Opens the shared image browser (cmsImageBrowser.js) on the blog folder; the entry stores the image's full URL. */
function browseBlogImage() {
  openBlogImageBrowser((imageUrl) => {
    blogField("blImage").value = imageUrl;
    blogDirty = true;
    showBlogImage();
  });
}

function removeBlogImage() {
  blogField("blImage").value = BLOG_NO_IMAGE;
  blogDirty = true;
  showBlogImage();
  blogField("blImageButton").focus();
}

/** Fills the image slot: the image (hidden when none or broken), its file name, and its buttons. */
function showBlogImage() {
  const url = blogField("blImage").value.trim();
  const has = Boolean(url) && url !== BLOG_NO_IMAGE;
  const img = blogField("blImagePreview");
  blogField("blImageName").textContent = has ? decodeURIComponent(url.split("/").pop()) : "";
  blogField("blImageName").title = has ? url : "";
  blogField("blImageButton").textContent = has ? "Change" : "Choose or upload";
  blogField("blImageRemove").hidden = !has;
  img.onerror = () => { img.hidden = true; };
  img.onload = () => { img.hidden = false; };
  if (has) {
    img.src = url;
  } else {
    img.hidden = true;
    img.removeAttribute("src");
  }
}

/************************************* Save and delete *************************************/

/** Creates an entry (new page) or updates the loaded one (edit page); both return to the list. The browser has
 *  checked the required fields; the body lives in TinyMCE, so it's checked here. */
async function submitBlog() {
  const editor = await tinyEditorReady;
  if (!editor.getContent({ format: "text" }).trim()) {
    await cmsAlert("The body is required.");
    editor.focus();
    return;
  }
  const value = (id) => blogField(id).value.trim();
  const published = document.querySelector('input[name="blPublished"]:checked').value === "true";
  const image = value("blImage") || BLOG_NO_IMAGE;
  const editing = _blogBeingEdited;
  const payload = editing
    ? { blogID: editing.blogID, title: value("blTitle"), img: image, imgCap: value("blCaption"), postBody: editor.getContent(),
      published, blogType: editing.blogType, time: editing.time }
    : { published, title: value("blTitle"), imgName: image, imgCap: value("blCaption"), author: value("blAuthor"),
      postBody: editor.getContent(), blogType: Number(document.querySelector('input[name="blogType"]:checked').value) };

  const status = blogField("blSaveStatus");
  const button = blogField("cmsSubmitButton");
  button.disabled = true;
  status.textContent = "Saving…";
  try {
    const token = await getAuthToken();
    const response = await fetch(editing ? BLOG_UPDATE_URL : BLOG_CREATE_URL, {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    status.textContent = "";
    if (!response.ok) {
      await cmsAlert(data.error || data.message || "An unknown error occurred.");
      return;
    }
    blogDirty = false;
    await cmsAlert(editing ? "Entry updated." : "Entry saved.", { success: true });
    window.location.href = BLOG_LIST_URL;
  } catch (error) {
    console.log("Blog save error:", error);
    status.textContent = "";
    await cmsAlert("Network error saving the entry.");
  } finally {
    button.disabled = false;
  }
}

async function deleteBlog() {
  if (!_blogBeingEdited) return;
  if (!await cmsConfirm("Delete this entry? This cannot be undone.")) return;

  try {
    const token = await getAuthToken();
    const response = await fetch(BLOG_DELETE_URL, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ blogID: _blogBeingEdited.blogID, blogType: _blogBeingEdited.blogType, time: _blogBeingEdited.time })
    });
    const data = await response.json();
    if (!response.ok) {
      await cmsAlert(data.error || data.message || "An unknown error occurred.");
      return;
    }
    blogDirty = false;
    await cmsAlert(data.message || "Entry deleted.", { success: true });
    window.location.href = BLOG_LIST_URL;
  } catch (error) {
    console.log("Blog delete error:", error);
    await cmsAlert("Network error deleting the entry.");
  }
}
