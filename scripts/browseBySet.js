/**
 * Browse By Set (browseBySet.html): every live set in two columns, grouped by
 * season, each with a Review link and (when it has one) a Checklist link.
 */

// getPublicCardSets (Lambdas/getPublicCardSets/): setID, setName, blogCat, year, hasChecklist.
const BROWSE_SETS_URL = "https://jlpd8ec14j.execute-api.us-east-2.amazonaws.com/prod";

// The stored year is the season's first year: 1990 -> "1990-91".
function browseSeasonLabel(year) {
  return `${year}-${String((year + 1) % 100).padStart(2, "0")}`;
}

// [{ year, sets }, ...] oldest season first, sets A to Z within a season.
function groupBrowseSetsBySeason(sets) {
  const byYear = new Map();
  sets.forEach((set) => {
    if (!byYear.has(set.year)) byYear.set(set.year, []);
    byYear.get(set.year).push(set);
  });
  return [...byYear.keys()].sort((a, b) => a - b).map((year) => ({
    year,
    sets: byYear.get(year).sort((a, b) => a.setName.localeCompare(b.setName))
  }));
}

// Site-relative review URL for a set: its own /reviews/<slug>/ page, else the
// query form; null when no year range covers it.
function browseReviewUrl(set) {
  if (set.seoURLSlug) return `/reviews/${set.seoURLSlug}/`;
  const pageName = getPageNameForYear(set.blogCat, set.year);
  if (!pageName) return null;
  const setParam = set.setID ? `&setID=${encodeURIComponent(set.setID)}` : "";
  return `/waxReviews.html?year=${set.year}&pageName=${pageName}&blogCat=${encodeURIComponent(set.blogCat)}${setParam}`;
}

// A set's own checklist page (tools/generateReviewPages builds one per set with a slug and a checklist).
function browseChecklistUrl(set) {
  return set.hasChecklist && set.seoURLSlug ? `/reviews/${set.seoURLSlug}/checklist/` : null;
}

// ItemList schema for the whole list, in the order the page shows it (season, then name).
function setBrowseItemListJsonLd(sets, urlFor = browseReviewUrl) {
  setJsonLd("jsonld-itemlist", browseItemListJsonLd(sets, urlFor)); // setJsonLd: helper.js
}

// DOM-free, so tools/generateReviewPages pre-renders the same ItemList into the page's head.
function browseItemListJsonLd(sets, urlFor = browseReviewUrl) {
  const listed = groupBrowseSetsBySeason(sets).flatMap((group) => group.sets)
    .filter((set) => urlFor(set));
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "itemListElement": listed.map((set, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": set.setName,
      "url": `${SITE_ORIGIN}${urlFor(set)}` // SITE_ORIGIN: helper.js
    }))
  };
}

function buildBrowseSetEntry(set) {
  const url = browseReviewUrl(set);
  const checklist = browseChecklistUrl(set);
  // The season heading above already shows the year, so the title drops it.
  const links = [];
  if (url) links.push(`<a href="${url}">Review</a>`);
  if (checklist) links.push(`<a href="${checklist}">Checklist</a>`);
  return `
    <div class="browse-set">
      <div class="browse-set-name">${escapeHtml(stripYearFromSetName(set.setName))}</div>
      <div class="browse-set-links">${links.join("")}</div>
    </div>`;
}

// The Checklists hub (checklists.html): the set's name, without the year, links to its checklist page.
function buildChecklistHubEntry(set) {
  return `
    <div class="browse-set">
      <a class="browse-set-name" href="${browseChecklistUrl(set)}">${escapeHtml(stripYearFromSetName(set.setName))}</a>
    </div>`;
}

// Also run by tools/generateReviewPages to pre-render the columns into the built page.
function browseColumnHtml(sets, entryHtml = buildBrowseSetEntry) {
  return groupBrowseSetsBySeason(sets).map((group) => `
    <div class="browse-season">
      <h3 class="browse-season-heading">${browseSeasonLabel(group.year)}</h3>
      ${group.sets.map((set) => entryHtml(set)).join("")}
    </div>`).join("");
}

// The hub's column: only the sets with a checklist page. Pre-rendered by tools/generateReviewPages too.
function checklistColumnHtml(sets) {
  return browseColumnHtml(sets.filter((set) => browseChecklistUrl(set)), buildChecklistHubEntry);
}

// All Sets (browseBySet.html) or the Checklists hub (checklists.html), by initBrowseBySet()'s mode.
const BROWSE_MODES = {
  sets: { columnHtml: browseColumnHtml, urlFor: browseReviewUrl, keep: () => true,
    empty: "No sets are live yet - please check back soon." },
  checklists: { columnHtml: checklistColumnHtml, urlFor: browseChecklistUrl, keep: browseChecklistUrl,
    empty: "No checklists are up yet - please check back soon." }
};

async function initBrowseBySet(modeName = "sets") {
  const mode = BROWSE_MODES[modeName];
  const status = document.getElementById("browseStatus");
  if (!status) return;

  // Every deploy pre-renders the list and its ItemList JSON-LD, and every card set or checklist change
  // starts a build, so a pre-rendered page is current: no fetch. Only an unbuilt page loads and draws it.
  if (document.querySelector("#browseColumns .browse-set-name")) {
    status.hidden = true;
    return;
  }
  const hideSpinner = showSpinner(); // helper.js
  try {
    if (!BROWSE_SETS_URL) throw new Error("No sets endpoint configured");
    const res = await fetch(BROWSE_SETS_URL);
    if (!res.ok) throw new Error(`Sets request failed: ${res.status}`);
    const sets = await res.json();
    if (!Array.isArray(sets)) throw new Error("Unexpected sets response");

    const live = sets.filter((s) => s.setName && Number.isFinite(s.year) && mode.keep(s));
    if (!live.length) {
      status.textContent = mode.empty;
      return;
    }
    document.getElementById("browseMajor").innerHTML = mode.columnHtml(live.filter((s) => s.blogCat === "reg"));
    document.getElementById("browseFastFood").innerHTML = mode.columnHtml(live.filter((s) => s.blogCat === "mcd" || s.blogCat === "tims"));
    setBrowseItemListJsonLd(live, mode.urlFor);
    status.hidden = true;
  } catch (err) {
    console.log("Browse By Set:", err);
    status.textContent = "The list of sets couldn't be loaded right now. Please try again later.";
  } finally {
    hideSpinner();
  }
}
