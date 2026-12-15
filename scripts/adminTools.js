/** adminTools.js - client-side site-health checks for the Dashboard's Site health panel
 * (cms/wlcms.html), run against existing public read APIs (no new backend). Add a new
 * check as its own function + row on that page, and to HEALTH_CHECKS (cmsDashboard.js). */

// Tells the Dashboard's row how a check ended: a problem count, or null on error.
function reportCheck(key, problems) {
  if (typeof reportCheckResult === "function") reportCheckResult(key, problems);
}

// Moves the row's progress bar: done of total, e.g. "40 of 212 images".
function progressCheck(key, done, total, noun) {
  if (typeof setCheckProgress === "function") setCheckProgress(key, done, total, noun);
}

const GET_BLOGS_URL = "https://qeb63ean2e.execute-api.us-east-2.amazonaws.com/dev";
const GET_CARD_SETS_BY_YEAR_URL = "https://a92dwyl3ic.execute-api.us-east-2.amazonaws.com/dev";
const SEARCH_PLAYER_NAME_URL = "https://evlsyozjb0.execute-api.us-east-2.amazonaws.com/dev";
const SAVE_CHECKLIST_URL = "https://w46hwbexed.execute-api.us-east-2.amazonaws.com/dev";
const GET_PUBLIC_CARD_SETS_URL = "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod";

/* Broken Image Check - loads every image the public site references
   (blog/card-set images, inline postBody images) as a real <img> and
   watches onload/onerror. Live content only, not staged/draft. */

// Only About (about.html) still shows Blogs-table posts. Tech, Mach-E, SYNC and Raspberry Pi (1, 3-5)
// live on the archived tech.html, and the Home page (99) is static HTML, so neither is checked.
const ADMIN_BLOG_TYPES = [98];

// 2004/mcd is waxReviews.html's special-cased redirect to lockout.html
// (no 2004-05 McDonald's set was ever made) - no Cards data to fetch.
const ADMIN_REDIRECTED_COMBOS = new Set(["2004|mcd"]);

function extractImgUrlsFromHtml(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Array.from(doc.querySelectorAll("img[src]"))
    .map((img) => img.getAttribute("src"))
    .filter(Boolean);
}

// "No image" is normally the literal string "none" (see displayBlog()
// in blogs.js), but some posts just have the bare S3 prefix with no
// filename - treat both as "no image", not a broken reference.
function hasRealImageFilename(url) {
  if (!url || url === "none") return false;
  const lastSegment = url.trim().split("/").pop();
  return lastSegment.length > 0;
}

// fetchErrors collects any failed/unexpected-shape API response
// instead of crashing the whole check on one bad request - a real
// possibility given how many calls this makes (see ARCHITECTURE.md).
async function collectBlogImageCandidates(onProgress, fetchErrors) {
  const candidates = [];
  for (const [i, blogType] of ADMIN_BLOG_TYPES.entries()) {
    onProgress?.(`Fetching blogs (${BLOG_TYPE_LABELS[blogType] || blogType})...`, i);
    const res = await fetch(`${GET_BLOGS_URL}?blogType=${blogType}`);
    const body = await res.json();
    if (!res.ok || !Array.isArray(body)) {
      fetchErrors.push(`Blogs (${BLOG_TYPE_LABELS[blogType] || blogType}): ${body?.error || `HTTP ${res.status}`}`);
      continue;
    }
    for (const blog of body) {
      const label = `Blog: "${blog.title}" (${BLOG_TYPE_LABELS[blogType] || blogType})`;
      if (hasRealImageFilename(blog.img)) {
        candidates.push({ label, field: "img", url: blog.img });
      }
      for (const url of extractImgUrlsFromHtml(blog.postBody)) {
        candidates.push({ label, field: "inline content image", url });
      }
    }
  }
  return candidates;
}

// Every { year, blogCat } page the card sets live on, listed up front so the checks know the total.
function cardSetCombos() {
  const combos = [];
  for (const blogCat in categoryRanges) {
    for (const pageName in categoryRanges[blogCat]) {
      const range = categoryRanges[blogCat][pageName];
      for (let year = range.start; year <= range.end; year++) {
        if (!ADMIN_REDIRECTED_COMBOS.has(`${year}|${blogCat}`)) combos.push({ year, blogCat });
      }
    }
  }
  return combos;
}

// Every live card set, year by year; shared by the image checks below. onProgress gets (message, pages done).
async function fetchAllCardSets(onProgress, fetchErrors) {
  const sets = [];
  for (const [i, { year, blogCat }] of cardSetCombos().entries()) {
    onProgress?.(`Fetching card sets for ${year} (${blogCat})...`, i);
    const res = await fetch(`${GET_CARD_SETS_BY_YEAR_URL}?year=${year}&blogCat=${blogCat}`);
    const body = await res.json();
    if (!res.ok || !Array.isArray(body)) {
      fetchErrors.push(`Card sets for ${year} (${blogCat}): ${body?.error || `HTTP ${res.status}`}`);
      continue;
    }
    body.forEach((set) => sets.push({ set, year }));
  }
  return sets;
}

async function collectCardSetImageCandidates(onProgress, fetchErrors) {
  const candidates = [];
  for (const { set, year } of await fetchAllCardSets(onProgress, fetchErrors)) {
    const label = `Set: "${set.setName}" (${year})`;
    if (set.headerImgName) {
      candidates.push({ label, field: "header image", url: `${set.headerImg || ""}${set.headerImgName}` });
    }
    if (set.footerImgName) {
      candidates.push({ label, field: "footer image", url: `${set.footerImg || ""}${set.footerImgName}` });
    }
    for (const url of extractImgUrlsFromHtml(set.postBody)) {
      candidates.push({ label, field: "inline content image", url });
    }
  }
  return candidates;
}

// Loads a URL as a real <img> the same way the browser does when
// rendering it on the actual page - this is what catches cases like
// ORB-blocked S3 error responses, not just a plain HTTP status check.
function testImageLoads(url) {
  return new Promise((resolve) => {
    const img = new Image();
    // Don't let one stalled request hang the whole check.
    const timer = setTimeout(() => resolve(false), 15000);
    img.onload = () => { clearTimeout(timer); resolve(true); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

async function runBrokenImageCheck() {
  const statusEl = document.getElementById("imageCheckStatus");
  const resultsEl = document.getElementById("imageCheckResults");
  const btn = document.getElementById("imageCheckBtn");

  btn.disabled = true;
  resultsEl.innerHTML = "";
  statusEl.textContent = "Starting...";

  try {
    // Phase 1 counts pages fetched (blog types, then card set years); phase 2 counts images loaded.
    const pageTotal = ADMIN_BLOG_TYPES.length + cardSetCombos().length;
    const pageProgress = (offset) => (msg, done) => {
      statusEl.textContent = msg;
      progressCheck("image", offset + done, pageTotal, "pages");
    };
    const fetchErrors = [];
    const candidates = [
      ...(await collectBlogImageCandidates(pageProgress(0), fetchErrors)),
      ...(await collectCardSetImageCandidates(pageProgress(ADMIN_BLOG_TYPES.length), fetchErrors))
    ];

    // Many sets/posts can reference the exact same URL (e.g. a shared
    // header image) - check each distinct URL once, not once per use.
    const usedBy = new Map();
    for (const c of candidates) {
      if (!c.url) continue;
      if (!usedBy.has(c.url)) usedBy.set(c.url, []);
      usedBy.get(c.url).push(`${c.label} — ${c.field}`);
    }

    const urls = [...usedBy.keys()];
    const broken = [];
    const CONCURRENCY = 8;
    progressCheck("image", 0, urls.length, "images");

    for (let i = 0; i < urls.length; i += CONCURRENCY) {
      const batch = urls.slice(i, i + CONCURRENCY);
      const results = await Promise.all(batch.map(testImageLoads));
      results.forEach((ok, idx) => {
        if (!ok) broken.push({ url: batch[idx], usedBy: usedBy.get(batch[idx]) });
      });
      const checked = Math.min(i + CONCURRENCY, urls.length);
      statusEl.textContent = `Checked ${checked} of ${urls.length} unique image(s)...`;
      progressCheck("image", checked, urls.length, "images");
    }

    const fetchErrorsHtml = fetchErrors.length > 0
      ? `<p class="admin-status-msg">${fetchErrors.length} page fetch(es) failed and were skipped (not counted above):</p>
         <ul class="admin-results-list">${fetchErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`
      : "";

    if (broken.length === 0) {
      statusEl.textContent = `Done — checked ${urls.length} unique image(s), none broken.`;
      resultsEl.innerHTML = fetchErrorsHtml;
      reportCheck("image", 0);
      return;
    }

    statusEl.textContent = `Done — ${broken.length} of ${urls.length} unique image(s) are broken:`;
    resultsEl.innerHTML = `
      <table class="admin-results-table">
        <thead><tr><th>Broken image URL</th><th>Used by</th></tr></thead>
        <tbody>
          ${broken.map((b) => `
            <tr>
              <td class="admin-results-url">${escapeHtml(b.url)}</td>
              <td>${b.usedBy.map(escapeHtml).join("<br>")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      ${fetchErrorsHtml}
    `;
    reportCheck("image", broken.length);
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
    reportCheck("image", null);
  } finally {
    btn.disabled = false;
  }
}

/* Image Alt & Size Check - the images inside each review's body (the ones
   the CMS editor inserts) must have real alt text and a width and height
   (no layout shift), and should be WebP. Header/footer images are built by
   buildCardSetMarkup() in helper.js, so they aren't looked at here. */

function auditInlineImage(img) {
  const issues = [];
  const src = img.getAttribute("src") || "";
  if (!src) return ["empty <img> tag (no src)"];

  const alt = (img.getAttribute("alt") || "").trim();
  if (!alt) issues.push("no alt text");
  else if (/\.(webp|jpe?g|png|gif)$/i.test(alt) || /^(img|dsc|image)[-_ ]?\d+/i.test(alt)) issues.push("alt looks like a filename");

  const style = img.getAttribute("style") || "";
  const hasSize = (name) => img.hasAttribute(name) || new RegExp(`(^|;)\\s*${name}\\s*:`).test(style);
  if (!hasSize("width") || !hasSize("height")) issues.push("missing width/height");

  if (!/\.webp(\?|$)/i.test(src)) issues.push("not WebP");
  return issues;
}

async function runImageAltCheck() {
  const statusEl = document.getElementById("altCheckStatus");
  const resultsEl = document.getElementById("altCheckResults");
  const btn = document.getElementById("altCheckBtn");

  btn.disabled = true;
  resultsEl.innerHTML = "";
  statusEl.textContent = "Starting...";

  try {
    const fetchErrors = [];
    const pageTotal = cardSetCombos().length;
    const sets = await fetchAllCardSets((msg, done) => {
      statusEl.textContent = msg;
      progressCheck("alt", done, pageTotal, "pages");
    }, fetchErrors);
    const flagged = [];
    let imageCount = 0;

    for (const { set, year } of sets) {
      const doc = new DOMParser().parseFromString(set.postBody || "", "text/html");
      doc.querySelectorAll("img").forEach((img) => {
        imageCount += 1;
        const issues = auditInlineImage(img);
        if (issues.length) {
          flagged.push({
            set: `${set.setName} (${year})`,
            image: (img.getAttribute("src") || "").split("/").pop() || "(no src)",
            issues
          });
        }
      });
    }

    const fetchErrorsHtml = fetchErrors.length > 0
      ? `<p class="admin-status-msg">${fetchErrors.length} page fetch(es) failed and were skipped:</p>
         <ul class="admin-results-list">${fetchErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`
      : "";

    if (flagged.length === 0) {
      statusEl.textContent = `Done — checked ${imageCount} image(s) across ${sets.length} set(s), no problems.`;
      resultsEl.innerHTML = fetchErrorsHtml;
      reportCheck("alt", 0);
      return;
    }

    statusEl.textContent = `Done — ${flagged.length} of ${imageCount} image(s) across ${sets.length} set(s) have a problem:`;
    resultsEl.innerHTML = `
      <table class="admin-results-table">
        <thead><tr><th>Set</th><th>Image</th><th>Problem</th></tr></thead>
        <tbody>
          ${flagged.map((f) => `
            <tr>
              <td>${escapeHtml(f.set)}</td>
              <td class="admin-results-url">${escapeHtml(f.image)}</td>
              <td>${f.issues.map(escapeHtml).join("<br>")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      ${fetchErrorsHtml}
    `;
    reportCheck("alt", flagged.length);
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
    reportCheck("alt", null);
  } finally {
    btn.disabled = false;
  }
}

/* Review Pages Check - the /reviews/<slug>/ pages are generated by an Amplify
   build that a change to a live set starts automatically. This compares the
   live sets with the pages actually deployed, to catch a build that failed. */

async function runReviewPagesCheck() {
  const statusEl = document.getElementById("reviewPagesStatus");
  const resultsEl = document.getElementById("reviewPagesResults");
  const btn = document.getElementById("reviewPagesBtn");

  btn.disabled = true;
  resultsEl.innerHTML = "";
  statusEl.textContent = "Fetching the live sets...";

  try {
    const res = await fetch(GET_PUBLIC_CARD_SETS_URL);
    const sets = await res.json();
    if (!res.ok || !Array.isArray(sets)) throw new Error(`The sets endpoint answered ${res.status}`);

    const problems = [];
    for (const [i, set] of sets.sort((a, b) => a.year - b.year || a.setName.localeCompare(b.setName)).entries()) {
      progressCheck("pages", i, sets.length, "pages");
      const name = `${set.setName} (${set.year})`;
      if (!set.seoURLSlug) {
        problems.push({ set: name, page: "(no slug)", problem: "No page address - add one in the CMS." });
        continue;
      }
      statusEl.textContent = `Checking ${name}...`;
      const page = `/reviews/${set.seoURLSlug}/`;
      const pageRes = await fetch(page, { method: "HEAD" });
      if (!pageRes.ok) problems.push({ set: name, page, problem: `Page not deployed (HTTP ${pageRes.status}) - a build starts when a set is saved; if this persists, check the Amplify build email.` });
    }

    if (problems.length === 0) {
      statusEl.textContent = `Done — all ${sets.length} live set(s) have a review page.`;
      reportCheck("pages", 0);
      return;
    }

    statusEl.textContent = `Done — ${problems.length} of ${sets.length} live set(s) have a problem:`;
    resultsEl.innerHTML = `
      <table class="admin-results-table">
        <thead><tr><th>Set</th><th>Page</th><th>Problem</th></tr></thead>
        <tbody>
          ${problems.map((p) => `
            <tr>
              <td>${escapeHtml(p.set)}</td>
              <td class="admin-results-url">${escapeHtml(p.page)}</td>
              <td>${escapeHtml(p.problem)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
    reportCheck("pages", problems.length);
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
    reportCheck("pages", null);
  } finally {
    btn.disabled = false;
  }
}

/* Checklist Integrity Check - wires a button to searchPlayerName's
   ?audit=1 mode, which finds every Checklists setName with no matching
   Cards item (see DATA_MODEL.md). Its "orphans" list has one entry per
   orphaned checklist (a set's main set, insert set or extended set),
   each of which can be ticked and deleted on its own. */

let checklistOrphans = [];

// Checklist title as the Upload Checklist page words it: "<set> - <insert set>".
function orphanLabel({ setName, insertSetName, type, count }) {
  const group = insertSetName || "Main set";
  const kind = type === "extendedSet" ? " (extended set)" : "";
  return `${setName} - ${group}${kind} (${count} card${count === 1 ? "" : "s"})`;
}

function buildOrphanRow(orphan) {
  const label = document.createElement("label");
  label.className = "admin-orphan-row";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.dataset.setName = orphan.setName;
  box.dataset.insertSetName = orphan.insertSetName;
  box.addEventListener("change", updateChecklistDeleteBtn);
  label.append(box, " ", orphanLabel(orphan));
  return label;
}

function updateChecklistDeleteBtn() {
  const deleteBtn = document.getElementById("checklistDeleteSelectedBtn");
  if (!deleteBtn) return;
  const anyTicked = document.querySelector("#checklistCheckResults input[type=checkbox]:checked");
  deleteBtn.disabled = !anyTicked;
}

function renderChecklistOrphans() {
  const statusEl = document.getElementById("checklistCheckStatus");
  const resultsEl = document.getElementById("checklistCheckResults");
  resultsEl.innerHTML = "";

  const count = checklistOrphans.length;
  reportCheck("checklist", count);
  if (count === 0) {
    statusEl.textContent = "Done — no orphaned checklists.";
    return;
  }

  statusEl.textContent = `Done — ${count} orphaned checklist${count === 1 ? "" : "s"} (no matching Cards review):`;
  checklistOrphans.forEach((orphan) => resultsEl.appendChild(buildOrphanRow(orphan)));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.id = "checklistDeleteSelectedBtn";
  deleteBtn.className = "input-button delete-btn";
  deleteBtn.textContent = "Delete";
  deleteBtn.disabled = true;
  deleteBtn.addEventListener("click", deleteSelectedChecklists);
  resultsEl.appendChild(deleteBtn);
}

async function runChecklistIntegrityCheck() {
  const statusEl = document.getElementById("checklistCheckStatus");
  const resultsEl = document.getElementById("checklistCheckResults");
  const btn = document.getElementById("checklistCheckBtn");

  btn.disabled = true;
  resultsEl.innerHTML = "";
  statusEl.textContent = "Running audit...";

  try {
    // "reload" skips the endpoint's 30-min browser cache, so a re-run after a delete is fresh.
    const res = await fetch(`${SEARCH_PLAYER_NAME_URL}?audit=1`, { cache: "reload" });
    const data = await res.json();

    if (!res.ok) {
      statusEl.textContent = data.error || "Something went wrong running the audit.";
      reportCheck("checklist", null);
      return;
    }

    const { totalDistinctSetNames, unlinkedSetNames, orphans } = data;

    if (unlinkedSetNames.length === 0) {
      statusEl.textContent = `Done — all ${totalDistinctSetNames} uploaded checklist(s) are correctly linked to a Cards review.`;
      reportCheck("checklist", 0);
      return;
    }

    // Older searchPlayerName without "orphans": show the names, nothing to delete.
    if (!Array.isArray(orphans)) {
      statusEl.textContent = `Done — ${unlinkedSetNames.length} of ${totalDistinctSetNames} checklist(s) have no matching Cards review:`;
      resultsEl.innerHTML = `
        <ul class="admin-results-list">
          ${unlinkedSetNames.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
        </ul>
      `;
      reportCheck("checklist", unlinkedSetNames.length);
      return;
    }

    checklistOrphans = orphans;
    renderChecklistOrphans();
  } catch (err) {
    statusEl.textContent = `Error: ${err.message}`;
    reportCheck("checklist", null);
  } finally {
    btn.disabled = false;
  }
}

// Same delete call as deleteChecklistGroup() in cmsChecklists.js: one
// group per request, Cognito-authorized. Returns an error string or "".
async function deleteChecklistGroupRequest(setName, insertSetName) {
  try {
    const token = await getAuthToken();
    const response = await fetch(SAVE_CHECKLIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": token },
      body: JSON.stringify({ setName, insertSetName, cards: [], confirmDelete: true })
    });
    if (response.ok) return "";
    const data = await response.json().catch(() => ({}));
    return data.error || `status ${response.status}`;
  } catch (err) {
    return err.message;
  }
}

async function deleteSelectedChecklists() {
  const statusEl = document.getElementById("checklistCheckStatus");
  const checkBtn = document.getElementById("checklistCheckBtn");
  const deleteBtn = document.getElementById("checklistDeleteSelectedBtn");

  // Only the ticked checklists: each row is matched on its own set + group names.
  const ticked = [...document.querySelectorAll("#checklistCheckResults input[type=checkbox]:checked")]
    .map((box) => ({ setName: box.dataset.setName, insertSetName: box.dataset.insertSetName }));
  const picked = checklistOrphans.filter((orphan) =>
    ticked.some((t) => t.setName === orphan.setName && t.insertSetName === orphan.insertSetName));
  if (picked.length === 0) return;

  const cardTotal = picked.reduce((sum, o) => sum + o.count, 0);
  const ok = await cmsConfirm(
    `Delete ${picked.length} checklist${picked.length === 1 ? "" : "s"} (${cardTotal} cards): ${picked.map((o) => `"${orphanLabel(o)}"`).join("; ")}? This cannot be undone!`
  );
  if (!ok) return;

  checkBtn.disabled = true;
  deleteBtn.disabled = true;
  const deleted = [];
  const failed = [];

  for (const [i, orphan] of picked.entries()) {
    statusEl.textContent = `Deleting ${i + 1} of ${picked.length}...`;
    const error = await deleteChecklistGroupRequest(orphan.setName, orphan.insertSetName);
    if (error) failed.push(`${orphanLabel(orphan)} (${error})`);
    else deleted.push(orphan);
  }

  checklistOrphans = checklistOrphans.filter((orphan) => !deleted.includes(orphan));
  renderChecklistOrphans();
  checkBtn.disabled = false;

  const summary = `Deleted ${deleted.length} checklist${deleted.length === 1 ? "" : "s"}.`;
  await cmsAlert(failed.length
    ? `${summary} ${failed.length} failed and ${failed.length === 1 ? "is" : "are"} still listed, safe to retry: ${failed.join("; ")}`
    : summary, { success: !failed.length });
}
