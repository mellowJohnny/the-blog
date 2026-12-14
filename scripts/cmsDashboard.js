/** cmsDashboard.js - the CMS Dashboard (cms/wlcms.html): today's date, the Recently edited list
 * and Site health's "Run all". The checks themselves live in adminTools.js. */

const DASHBOARD_SOURCES = {
  cardSets: "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod", // getPublicCardSets API
  waxPacks: "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod", // getWaxPacks API
  figures: "https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod", // getSportspicks API
  moneyWax: "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod" // getMoneyWax API
};
const RECENT_LIMIT = 10;

function initDashboardPage() {
  document.getElementById("dashDate").textContent = new Intl.DateTimeFormat("en-US",
    { timeZone: "America/Toronto", weekday: "long", month: "long", day: "numeric" }).format(new Date());
  loadRecentlyEdited();
}

// One list (an array) per source; a failed source comes back null so the others still show.
async function fetchDashboardSource(url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Dashboard load error:", url, error);
    return null;
  }
}

// Every item from the four sources as { title, type, href, updatedAt }.
function recentItems({ cardSets, waxPacks, figures, moneyWax }) {
  const setNames = new Map((cardSets || []).map((set) => [set.setID, set.setName]));
  const enc = encodeURIComponent;
  return [
    ...(cardSets || []).map((set) => ({ title: set.setName, type: "Card Set",
      href: `setEdit.html?setID=${enc(set.setID)}`, updatedAt: set.updatedAt })),
    ...(waxPacks || []).map((pack) => ({ title: pack.name, type: "Wax Pack",
      href: `waxPackEdit.html?year=${enc(pack.year)}&packKey=${enc(pack.packKey)}`, updatedAt: pack.updatedAt })),
    ...(figures || []).map((fig) => ({ title: `${fig.playerName} - ${fig.series}`, type: "Figure",
      href: `sportspickEdit.html?releaseYear=${enc(fig.releaseYear)}&figureKey=${enc(fig.figureKey)}`, updatedAt: fig.updatedAt })),
    ...(moneyWax || []).map((item) => ({
      title: `${item.cardNumber ? `#${item.cardNumber} ` : ""}${item.title} (${setNames.get(item.setID) || "set not live"})`,
      type: "Money Wax", href: `moneyWaxEdit.html?setID=${enc(item.setID)}&itemKey=${enc(item.itemKey)}`, updatedAt: item.updatedAt }))
  ].filter((item) => item.updatedAt);
}

async function loadRecentlyEdited() {
  const statusEl = document.getElementById("recentStatus");
  const names = Object.keys(DASHBOARD_SOURCES);
  const lists = await Promise.all(names.map((name) => fetchDashboardSource(DASHBOARD_SOURCES[name])));
  const sources = Object.fromEntries(names.map((name, i) => [name, lists[i]]));

  const items = recentItems(sources)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_LIMIT);
  document.getElementById("recentBody").innerHTML = items.map((item) => `<tr>
      <th scope="row"><a href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></th>
      <td>${item.type}</td>
      <td>${formatWorthDate(item.updatedAt)}</td>
    </tr>`).join("");

  const failed = names.filter((name, i) => lists[i] === null);
  statusEl.textContent = failed.length ? `Could not load: ${failed.join(", ")}.` : (items.length ? "" : "Nothing edited yet.");
}

// Runs the four checks one after another, so they don't compete for the same public endpoints.
async function runAllHealthChecks() {
  const btn = document.getElementById("runAllChecksBtn");
  btn.disabled = true;
  try {
    for (const check of [runBrokenImageCheck, runImageAltCheck, runReviewPagesCheck, runChecklistIntegrityCheck]) {
      await check();
    }
  } finally {
    btn.disabled = false;
  }
}
