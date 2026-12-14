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
    { label: "Wax Packs", href: "/cms/pickWaxPack.html", pages: ["pickWaxPack", "waxPackEdit", "newWaxPack"] },
    { label: "Figures", href: "/cms/pickSportspick.html", pages: ["pickSportspick", "sportspickEdit", "newSportspick"] },
    { label: "Money Wax", href: "/cms/pickMoneyWax.html", pages: ["pickMoneyWax", "moneyWaxEdit", "newMoneyWax"], count: "moneyWax" },
    { label: "Core Content", href: "/cms/pickBlog.html", pages: ["pickBlog", "blogEdit", "createBlogPost"] }
  ] },
  { heading: "Tools", items: [
    { label: "AMP SMS", href: "/cms/smsAdmin.html", pages: ["smsAdmin"] }
  ] },
  { heading: "Previews", items: [
    { label: "What's It Worth?", href: "/cms/whatsItWorth.html", pages: ["whatsItWorth"] },
    { label: "Rink Runner", href: "/cms/rinkRunner.html", pages: ["rinkRunner"] }
  ] }
];

// The rail counts' sources. Checklists counts live sets flagged hasChecklist (owner's choice: no table scan).
const CMS_RAIL_SOURCES = {
  liveSets: "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod", // getPublicCardSets API
  draftSets: "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev", // getStagedCardSets API (needs the token)
  moneyWax: "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod" // getMoneyWax API
};
const CMS_RAIL_COUNTS_KEY = "cmsRailCounts";
const CMS_RAIL_COUNTS_TTL_MS = 60 * 60 * 1000; // owner's choice: stored counts are trusted for an hour
let cmsRailCountsRefresh = null;

function cmsRailHtml(pageId) {
  return CMS_RAIL.map((group) => {
    const heading = group.heading ? `<p class="cms-rail-heading">${group.heading}</p>` : "";
    const links = group.items.map((item) => {
      const current = item.pages.includes(pageId) ? ' aria-current="page"' : "";
      // The space keeps the link's name "Card Sets 64", not "Card Sets64"; flex layout drops it visually.
      const count = item.count ? ` <span class="cms-rail-count" data-count="${item.count}"></span>` : "";
      return `<li><a href="${item.href}"${current}><span>${escapeHtml(item.label)}</span>${count}</a></li>`;
    }).join("");
    return `${heading}<ul class="cms-rail-list">${links}</ul>`;
  }).join("");
}

function renderCmsShell(pageId) {
  document.getElementById("cmsRail").innerHTML = cmsRailHtml(pageId);
  const stored = readCmsRailCounts();
  if (stored) paintCmsRailCounts(stored.counts);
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

// One list as an array, or null if it fails; getStagedCardSets has wrapped its list in several shapes over time.
async function fetchCmsRailList(url, token) {
  try {
    const response = await fetch(url, { cache: "no-store", headers: token ? { "Authorization": token } : {} });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (Array.isArray(data)) return data;
    if (typeof data.body === "string") return JSON.parse(data.body);
    return Array.isArray(data.body) ? data.body : Array.isArray(data.Items) ? data.Items : null;
  } catch (error) {
    console.log("Rail count error:", url, error);
    return null;
  }
}

/** Fetches the three counts once (concurrent calls share it); a failed source is left blank and not stored. */
function refreshCmsRailCounts() {
  cmsRailCountsRefresh ||= (async () => {
    const token = await getAuthToken().catch(() => null);
    const [live, draft, moneyWax] = await Promise.all([fetchCmsRailList(CMS_RAIL_SOURCES.liveSets),
      token ? fetchCmsRailList(CMS_RAIL_SOURCES.draftSets, token) : null, fetchCmsRailList(CMS_RAIL_SOURCES.moneyWax)]);
    const counts = {};
    if (live && draft) counts.cardSets = live.length + draft.length;
    if (live) counts.checklists = live.filter((set) => set.hasChecklist).length;
    if (moneyWax) counts.moneyWax = moneyWax.length;
    paintCmsRailCounts(counts);
    if (Object.keys(counts).length === 3) {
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
