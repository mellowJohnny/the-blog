/** cmsDashboard.js - the CMS Dashboard (cms/wlcms.html): today's date, the Recently edited list
 * and Site health's rows (Run, Run all, remembered results). The checks themselves live in adminTools.js. */

const DASHBOARD_SOURCES = {
  cardSets: "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod", // getPublicCardSets API
  draftSets: "https://ecy21wzgkl.execute-api.us-east-2.amazonaws.com/dev", // getStagedCardSets API (needs the token)
  waxPacks: "https://efh9lu4988.execute-api.us-east-2.amazonaws.com/prod", // getWaxPacks API
  figures: "https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod", // getSportspicks API
  moneyWax: "https://cy61s6bfnd.execute-api.us-east-2.amazonaws.com/prod" // getMoneyWax API
};
const RECENT_LIMIT = 5;

// Each check's runner and element-id prefix; the ids are wlcms.html's ...Summary, ...Detail and ...Btn.
const HEALTH_CHECKS = {
  image: { run: () => runBrokenImageCheck(), btn: "imageCheckBtn" },
  alt: { run: () => runImageAltCheck(), btn: "altCheckBtn" },
  pages: { run: () => runReviewPagesCheck(), btn: "reviewPagesBtn" },
  checklist: { run: () => runChecklistIntegrityCheck(), btn: "checklistCheckBtn" }
};
const HEALTH_STORE_KEY = "cmsHealthChecks";
const HEALTH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // owner's choice: a result older than a week shows "Not run yet"

function initDashboardPage() {
  document.getElementById("dashDate").textContent = new Intl.DateTimeFormat("en-US",
    { timeZone: "America/Toronto", weekday: "long", month: "long", day: "numeric" }).format(new Date());
  const stored = readHealthResults();
  Object.keys(HEALTH_CHECKS).forEach((key) => paintCheckSummary(key, stored[key]));
  loadRecentlyEdited();
}

// "Dec 13", Toronto time.
function dashShortDate(iso) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric" })
    .format(new Date(iso));
}

// One list (an array) per source; a failed source comes back null so the others still show.
async function fetchDashboardSource(url, auth = false) {
  try {
    const headers = auth ? { "Authorization": await getAuthToken() } : {};
    const response = await fetch(url, { cache: "no-store", headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.log("Dashboard load error:", url, error);
    return null;
  }
}

// Every item from the sources as { title, type, href, updatedAt }; a set never re-saved has only now (created).
function recentItems({ cardSets, draftSets, waxPacks, figures, moneyWax }) {
  const enc = encodeURIComponent;
  const setItem = (set, type) => ({ title: set.setName, type,
    href: `setEdit.html?setID=${enc(set.setID)}`, updatedAt: set.updatedAt || set.now });
  return [
    ...(cardSets || []).map((set) => setItem(set, "Card Set")),
    ...(draftSets || []).map((set) => setItem(set, "Card Set (draft)")),
    ...(waxPacks || []).map((pack) => ({ title: pack.name, type: "Wax Pack",
      href: `waxPackEdit.html?year=${enc(pack.year)}&packKey=${enc(pack.packKey)}`, updatedAt: pack.updatedAt })),
    ...(figures || []).map((fig) => ({ title: `${fig.playerName} - ${fig.series}`, type: "Figure",
      href: `sportspickEdit.html?releaseYear=${enc(fig.releaseYear)}&figureKey=${enc(fig.figureKey)}`, updatedAt: fig.updatedAt })),
    ...(moneyWax || []).map((item) => ({ title: `${item.cardNumber ? `#${item.cardNumber} ` : ""}${item.title}`,
      type: "Money Wax", href: `moneyWaxEdit.html?setID=${enc(item.setID)}&itemKey=${enc(item.itemKey)}`, updatedAt: item.updatedAt }))
  ].filter((item) => item.updatedAt);
}

async function loadRecentlyEdited() {
  const statusEl = document.getElementById("recentStatus");
  const names = Object.keys(DASHBOARD_SOURCES);
  const lists = await Promise.all(names.map((name) => fetchDashboardSource(DASHBOARD_SOURCES[name], name === "draftSets")));
  const sources = Object.fromEntries(names.map((name, i) => [name, lists[i]]));

  const items = recentItems(sources)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_LIMIT);
  document.getElementById("recentBody").innerHTML = items.map((item) => `<tr>
      <th scope="row"><a href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></th>
      <td>${item.type}</td>
      <td>${dashShortDate(item.updatedAt)}</td>
    </tr>`).join("");

  const failed = names.filter((name, i) => lists[i] === null);
  statusEl.textContent = failed.length ? `Could not load: ${failed.join(", ")}.` : (items.length ? "" : "Nothing edited yet.");
}

// Stored results younger than the TTL; older ones are dropped from storage as well.
function readHealthResults() {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(HEALTH_STORE_KEY)) || {}; } catch { stored = {}; }
  const fresh = Object.fromEntries(Object.entries(stored)
    .filter(([key, entry]) => HEALTH_CHECKS[key] && Date.now() - Date.parse(entry?.at) < HEALTH_TTL_MS));
  localStorage.setItem(HEALTH_STORE_KEY, JSON.stringify(fresh));
  return fresh;
}

// entry: { at, problems }, "failed" for an error this visit, or undefined when never run.
function paintCheckSummary(key, entry) {
  const el = document.getElementById(`${key}CheckSummary`);
  if (!entry) { el.textContent = "Not run yet"; return; }
  if (entry === "failed") { el.innerHTML = `<span class="dash-bad">Last run failed</span>`; return; }
  const result = entry.problems === 0
    ? `<span class="dash-ok">All clear</span>`
    : `<span class="dash-bad">${entry.problems} problem${entry.problems === 1 ? "" : "s"}</span>`;
  el.innerHTML = `Last run ${dashShortDate(entry.at)} · ${result}`;
}

// Called by adminTools.js when a check finishes: problems is a count, or null on error.
function reportCheckResult(key, problems) {
  document.getElementById(`${key}CheckDetail`).hidden = false;
  if (problems === null) { paintCheckSummary(key, "failed"); return; }
  const entry = { at: new Date().toISOString(), problems };
  localStorage.setItem(HEALTH_STORE_KEY, JSON.stringify({ ...readHealthResults(), [key]: entry }));
  paintCheckSummary(key, entry);
}

// While a check runs its bar replaces the summary on screen; the summary stays the live region,
// so screen readers hear "Running" and then the result, not every count.
function startCheckProgress(key) {
  const summary = document.getElementById(`${key}CheckSummary`);
  summary.classList.add("visually-hidden");
  summary.textContent = "Running";
  document.getElementById(`${key}CheckProgress`).removeAttribute("value"); // no value: the moving bar
  document.getElementById(`${key}CheckCount`).textContent = "";
  document.getElementById(`${key}CheckRun`).hidden = false;
}

// Called by adminTools.js as a check advances, e.g. (key, 40, 212, "images").
function setCheckProgress(key, done, total, noun) {
  const bar = document.getElementById(`${key}CheckProgress`);
  bar.max = Math.max(total, 1);
  bar.value = Math.min(done, total);
  document.getElementById(`${key}CheckCount`).textContent = `${done} of ${total} ${noun}`;
}

function endCheckProgress(key) {
  document.getElementById(`${key}CheckRun`).hidden = true;
  document.getElementById(`${key}CheckSummary`).classList.remove("visually-hidden");
}

async function runDashboardCheck(key) {
  const btn = document.getElementById(HEALTH_CHECKS[key].btn);
  btn.textContent = "Running…";
  startCheckProgress(key);
  try {
    await HEALTH_CHECKS[key].run(); // the check disables and re-enables its own button
  } finally {
    endCheckProgress(key);
    btn.textContent = "Run";
  }
}

// Runs the four checks one after another, so they don't compete for the same public endpoints.
async function runAllHealthChecks() {
  const btn = document.getElementById("runAllChecksBtn");
  const keys = Object.keys(HEALTH_CHECKS);
  btn.disabled = true;
  try {
    for (const [i, key] of keys.entries()) {
      btn.textContent = `Running ${i + 1} of ${keys.length}…`;
      await runDashboardCheck(key);
    }
  } finally {
    btn.textContent = "Run all checks";
    btn.disabled = false;
  }
}
