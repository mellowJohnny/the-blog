/** siteSearch.js - Search the Reviews (cms/siteSearch.html while dark-deployed): searches the review
 * bodies through the Pagefind index the Amplify build writes to /pagefind/ (see amplify.yml). */

const SITE_SEARCH_INDEX_URL = "/pagefind/pagefind.js";
const SITE_SEARCH_LIMIT = 20;
const SITE_SEARCH_DEBOUNCE_MS = 300;
let siteSearchIndex = null; // the import() promise, so the index loads once per page
let siteSearchRun = 0; // bumped per search, so a slow earlier search can't overwrite a newer one
let siteSearchTimer;

function initSiteSearch() {
  const form = document.getElementById("siteSearchForm");
  const input = document.getElementById("siteSearchInput");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(siteSearchTimer);
    runSiteSearch(input.value);
  });
  input.addEventListener("input", () => {
    clearTimeout(siteSearchTimer);
    siteSearchTimer = setTimeout(() => runSiteSearch(input.value), SITE_SEARCH_DEBOUNCE_MS);
  });
  input.addEventListener("focus", loadSiteSearchIndex, { once: true });

  const query = new URLSearchParams(location.search).get("q") || "";
  if (query.trim()) {
    input.value = query;
    runSiteSearch(query);
  }
}

// Pagefind's module, loaded on first use; null when it can't load (no index in a local checkout, or a failed build step).
function loadSiteSearchIndex() {
  if (!siteSearchIndex) {
    siteSearchIndex = import(SITE_SEARCH_INDEX_URL).then(async (pagefind) => {
      await pagefind.options({ excerptLength: 30 });
      await pagefind.init();
      return pagefind;
    }).catch((error) => {
      console.log("Search index load error:", error);
      return null;
    });
  }
  return siteSearchIndex;
}

// Keeps ?q= in step with the box, so a search can be shared or reloaded.
function setSiteSearchQueryParam(query) {
  const url = new URL(location.href);
  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");
  history.replaceState(null, "", url);
}

async function runSiteSearch(rawQuery) {
  const query = rawQuery.trim();
  const run = ++siteSearchRun;
  const status = document.getElementById("siteSearchStatus");
  const results = document.getElementById("siteSearchResults");
  setSiteSearchQueryParam(query);
  if (!query) {
    status.textContent = "";
    results.innerHTML = "";
    return;
  }

  const done = showSpinner();
  try {
    const pagefind = await loadSiteSearchIndex();
    if (!pagefind) {
      if (run === siteSearchRun) status.textContent = "Search isn't available right now.";
      return;
    }
    const search = await pagefind.search(query);
    const pages = await Promise.all(search.results.slice(0, SITE_SEARCH_LIMIT).map((result) => result.data()));
    if (run !== siteSearchRun) return;
    results.innerHTML = renderSiteSearchResults(pages);
    status.textContent = siteSearchSummary(search.results.length, pages.length, query);
  } catch (error) {
    console.log("Search error:", error);
    if (run === siteSearchRun) status.textContent = "Something went wrong with that search. Please try again.";
  } finally {
    done();
  }
}

function siteSearchSummary(total, shown, query) {
  if (!total) return `No reviews mention "${query}".`;
  const count = `${total} review${total === 1 ? "" : "s"} mention${total === 1 ? "s" : ""} "${query}"`;
  return total > shown ? `${count}. Showing the top ${shown}.` : `${count}.`;
}

// Pagefind escapes the excerpt text itself and adds only <mark> around the matches, so it's inserted as HTML.
function renderSiteSearchResults(pages) {
  if (!pages.length) return "";
  const items = pages.map((page) => `
    <li class="site-search-result">
      <h2 class="site-search-title"><a href="${escapeHtml(page.url)}">${escapeHtml(page.meta.title || page.url)}</a></h2>
      <p class="site-search-excerpt">${page.excerpt}</p>
    </li>`).join("");
  return `<ol class="site-search-results">${items}</ol>`;
}
