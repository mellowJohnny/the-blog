/** cmsShell.js - the CardStack CMS left rail, built from CMS_RAIL on every shell page.
 * Each page calls renderCmsShell("<its page id>") from its load handler (no DOM work at load). */

// Groups of rail entries. `pages` lists the page ids an entry owns, so its edit and new pages mark it current.
// `count` names the entry's number in the rail counts (cmsRailCounts below).
const CMS_RAIL = [
  { items: [
    { label: "Dashboard", href: "/cms/wlcms.html", pages: ["wlcms"] }
  ] },
  { heading: "Content", items: [
    { label: "Card Sets", href: "/cms/pickCardSet.html", pages: ["pickCardSet", "setEdit", "createCardSet"], count: "cardSets" },
    { label: "Checklists", href: "/cms/checklists.html", pages: ["checklists", "uploadChecklist"], count: "checklists" },
    { label: "Wax Packs", href: "/cms/pickWaxPack.html", pages: ["pickWaxPack", "waxPackEdit", "newWaxPack"], count: "waxPacks" },
    { label: "Figures", href: "/cms/pickSportspick.html", pages: ["pickSportspick", "sportspickEdit", "newSportspick"], count: "figures" },
    { label: "Money Wax", href: "/cms/pickMoneyWax.html", pages: ["pickMoneyWax", "moneyWaxEdit", "newMoneyWax"], count: "moneyWax" },
    { label: "Core Content", href: "/cms/pickBlog.html", pages: ["pickBlog", "blogEdit", "createBlogPost"] }
  ] },
  { heading: "Media", items: [
    { label: "Images", href: "/cms/images.html", pages: ["images"], count: "images" }
  ] },
  { heading: "Tools", items: [
    { label: "AMP SMS", href: "/cms/smsAdmin.html", pages: ["smsAdmin"] }
  ] },
  { heading: "Previews", items: [
    { label: "What's It Worth?", href: "/cms/whatsItWorth.html", pages: ["whatsItWorth"] },
    { label: "Search", href: "/cms/siteSearch.html", pages: ["siteSearch"] },
    { label: "Rink Runner", href: "/cms/rinkRunner.html", pages: ["rinkRunner"] }
  ] }
];

// The rail counts' sources. Checklists counts live sets flagged hasChecklist (owner's choice: no table scan).
const CMS_RAIL_SOURCES = {
  liveSets: "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod", // getPublicCardSets API
  draftSets: "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev", // getStagedCardSets API (needs the token)
  moneyWax: "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod", // getMoneyWax API
  waxPacks: "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod", // getWaxPacks API
  figures: "https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod", // getSportspicks API
  images: "https://y3d5n8hq61.execute-api.us-east-2.amazonaws.com/dev" // cmsImagePicker API
};
const CMS_RAIL_COUNTS_KEY = "cmsRailCounts";
const CMS_RAIL_COUNTS_TTL_MS = 60 * 60 * 1000; // owner's choice: stored counts are trusted for an hour
let cmsRailCountsRefresh = null;

// Sections the owner has collapsed (keys like "tools"), kept in this browser with no expiry (owner's choice).
const CMS_RAIL_COLLAPSED_KEY = "cmsRailCollapsed";
const cmsRailGroupKey = (group) => group.heading.toLowerCase();

function readCmsRailCollapsed() {
  try {
    const keys = JSON.parse(localStorage.getItem(CMS_RAIL_COLLAPSED_KEY));
    return Array.isArray(keys) ? keys : [];
  } catch {
    return [];
  }
}

// A headed group is a <details>: collapsed if saved so, but the one holding the current page always opens.
function cmsRailHtml(pageId) {
  const collapsed = readCmsRailCollapsed();
  return CMS_RAIL.map((group) => {
    const links = group.items.map((item) => {
      const current = item.pages.includes(pageId) ? ' aria-current="page"' : "";
      // The space keeps the link's name "Card Sets 64", not "Card Sets64"; flex layout drops it visually.
      const count = item.count ? ` <span class="cms-rail-count" data-count="${item.count}"></span>` : "";
      return `<li><a href="${item.href}"${current}><span>${escapeHtml(item.label)}</span>${count}</a></li>`;
    }).join("");
    const list = `<ul class="cms-rail-list">${links}</ul>`;
    if (!group.heading) return list;
    const key = cmsRailGroupKey(group);
    const open = !collapsed.includes(key) || group.items.some((item) => item.pages.includes(pageId));
    return `<details class="cms-rail-group" data-group="${key}"${open ? " open" : ""}>`
      + `<summary class="cms-rail-heading">${escapeHtml(group.heading)}</summary>${list}</details>`;
  }).join("");
}

function renderCmsShell(pageId) {
  const rail = document.getElementById("cmsRail");
  rail.innerHTML = cmsRailHtml(pageId);
  // toggle doesn't bubble, so one listener per section. A section rendered open also fires one toggle on
  // insert: skipped (no change), so a section opened only for the current page keeps its saved "collapsed".
  rail.querySelectorAll(".cms-rail-group").forEach((section) => {
    let wasOpen = section.open;
    section.addEventListener("toggle", () => {
      if (section.open === wasOpen) return;
      wasOpen = section.open;
      const keys = readCmsRailCollapsed().filter((key) => key !== section.dataset.group);
      localStorage.setItem(CMS_RAIL_COLLAPSED_KEY, JSON.stringify(section.open ? keys : [...keys, section.dataset.group]));
    });
  });
  initCmsHints();
  const stored = readCmsRailCounts();
  // Stored counts missing a key (saved before that count existed) are refetched.
  const keys = CMS_RAIL.flatMap((group) => group.items).filter((item) => item.count).map((item) => item.count);
  if (stored && keys.every((key) => key in stored.counts)) paintCmsRailCounts(stored.counts);
  else refreshCmsRailCounts();
}

/** { at, counts } if stored within the hour, else null. */
function readCmsRailCounts() {
  try {
    const stored = JSON.parse(localStorage.getItem(CMS_RAIL_COUNTS_KEY));
    return stored && Date.now() - Date.parse(stored.at) < CMS_RAIL_COUNTS_TTL_MS ? stored : null;
  } catch {
    return null;
  }
}

function paintCmsRailCounts(counts) {
  document.querySelectorAll(".cms-rail-count").forEach((span) => {
    const n = counts[span.dataset.count];
    span.textContent = typeof n === "number" ? n.toLocaleString("en-US") : "";
  });
}

// One list as an array, or null if it fails. The read Lambdas wrap their lists in several shapes
// (a bare array, body, Items, items, files), some of which have shifted over time.
async function fetchCmsList(url, token) {
  try {
    const response = await fetch(url, { cache: "no-store", headers: token ? { "Authorization": token } : {} });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (Array.isArray(data)) return data;
    if (typeof data.body === "string") return JSON.parse(data.body);
    return [data.body, data.Items, data.items, data.files].find(Array.isArray) || null;
  } catch (error) {
    console.log("CMS list error:", url, error);
    return null;
  }
}

/** Fetches every count once (concurrent calls share it); a failed source is left blank and nothing is stored. */
function refreshCmsRailCounts() {
  cmsRailCountsRefresh ||= (async () => {
    const token = await getAuthToken().catch(() => null);
    const s = CMS_RAIL_SOURCES;
    const [live, draft, moneyWax, waxPacks, figures, images] = await Promise.all([fetchCmsList(s.liveSets),
      token ? fetchCmsList(s.draftSets, token) : null, fetchCmsList(s.moneyWax), fetchCmsList(s.waxPacks),
      fetchCmsList(s.figures), fetchCmsList(s.images)]);
    const counts = {};
    if (live && draft) counts.cardSets = live.length + draft.length;
    if (live) counts.checklists = live.filter((set) => set.hasChecklist).length;
    if (moneyWax) counts.moneyWax = moneyWax.length;
    if (waxPacks) counts.waxPacks = waxPacks.length;
    if (figures) counts.figures = figures.length;
    if (images) counts.images = images.filter((key) => !key.endsWith("/")).length; // folder keys aren't images
    paintCmsRailCounts(counts);
    if (Object.keys(counts).length === 6) {
      localStorage.setItem(CMS_RAIL_COUNTS_KEY, JSON.stringify({ at: new Date().toISOString(), counts }));
    }
    cmsRailCountsRefresh = null;
  })();
  return cmsRailCountsRefresh;
}

/** A list page's own total, just loaded: shown and stored, so the list and the rail agree. */
function setCmsRailCount(key, n) {
  const stored = readCmsRailCounts();
  const counts = { ...stored?.counts, [key]: n };
  paintCmsRailCounts(counts);
  if (stored) localStorage.setItem(CMS_RAIL_COUNTS_KEY, JSON.stringify({ ...stored, counts }));
}

/** After a save or delete that can change a count: the next page load counts again. */
function clearCmsRailCounts() {
  localStorage.removeItem(CMS_RAIL_COUNTS_KEY);
}

// The last Expand all / Collapse all on each list page, keyed by its groups' id: { setGroups: false, ... }.
const CMS_LIST_FOLD_KEY = "cmsListFold";

function readCmsListFold() {
  try {
    const saved = JSON.parse(localStorage.getItem(CMS_LIST_FOLD_KEY));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

// Wires Expand all / Collapse all to setExpanded(open), saves each click and applies the saved one; call it
// after the first render. The buttons show as pressed while every group is open / closed, read from the
// groups themselves so hand toggles and re-renders count too (toggle never fires for a group drawn closed).
function initCmsFold(groupsId, expandId, collapseId, setExpanded) {
  const groups = document.getElementById(groupsId);
  const expand = document.getElementById(expandId);
  const collapse = document.getElementById(collapseId);
  const choose = (open) => {
    setExpanded(open);
    localStorage.setItem(CMS_LIST_FOLD_KEY, JSON.stringify({ ...readCmsListFold(), [groupsId]: open }));
  };
  expand.addEventListener("click", () => choose(true));
  collapse.addEventListener("click", () => choose(false));
  const saved = readCmsListFold()[groupsId];
  if (typeof saved === "boolean") setExpanded(saved);
  const sync = () => {
    const all = [...groups.querySelectorAll(".cms-group")];
    const open = all.filter((details) => details.open).length;
    expand.setAttribute("aria-pressed", String(all.length > 0 && open === all.length));
    collapse.setAttribute("aria-pressed", String(all.length > 0 && open === 0));
  };
  new MutationObserver(sync).observe(groups, { childList: true, subtree: true, attributeFilter: ["open"] });
  sync();
}

// Field hints: an "i" button (.cms-hint-btn) opens its popover="hint" on hover/focus (interestfor)
// and on click (popovertarget). Markup and ARIA are in each page; this adds what browsers lack.
function initCmsHints() {
  if (!document.querySelector(".cms-hint-btn")) return;
  if (!("interestForElement" in HTMLButtonElement.prototype)) import("/scripts/vendor/interestfor.min.js");
  // toggle doesn't bubble, so capture. The popover is the truth: Escape and click-away close it too.
  document.addEventListener("toggle", ({ target, newState }) => {
    if (!target.classList?.contains("cms-hint")) return;
    document.querySelectorAll(`.cms-hint-btn[popovertarget="${CSS.escape(target.id)}"]`)
      .forEach((btn) => btn.setAttribute("aria-expanded", String(newState === "open")));
  }, true);
  // Without popover="hint" (Safari) a hint acts as "manual" and a clicked one never closes: open it as "auto".
  const probe = document.createElement("div");
  probe.setAttribute("popover", "hint");
  if (probe.popover !== "hint") {
    document.addEventListener("beforetoggle", ({ target, newState }) => {
      if (newState === "open" && target.classList?.contains("cms-hint")) target.setAttribute("popover", "auto");
    }, true);
  }
}
