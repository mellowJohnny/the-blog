/** HELPER FUNCTIONS *** HELPER FUNCTIONS *** HELPER FUNCTIONS *** HELPER FUNCTIONS */

// Generic HTML escaper - shared by wax.js (checklist modal) and
// playerSearch.js (search results), both of which render API-sourced
// text (player names, notes) into innerHTML.
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Strips HTML tags down to plain text - shared by estimateReadingTime()
// below and by the meta-description/JSON-LD builders in blogs.js/wax.js,
// which need plain text pulled from the same raw HTML postBody.
function stripHtmlTags(htmlString) {
  return htmlString.replace(/<[^>]*>/g, " ");
}

// Cuts plain text to at most `max` characters at a word boundary, adding
// "..." only when something was cut. Shared by wax.js's SEO fallbacks and
// the CMS SEO generators in cmsFormUI.js.
function truncateAtWord(text, max) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 3);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[\s,;:-]+$/, "") + "...";
}

// Strips a leading "YYYY" or "YYYY-YY" release year off a set name - e.g. "1991-92 Pinnacle" -> "Pinnacle".
// For review Back/Next labels and set shelves, All Sets and Checklists, What's It Worth; run by the build too.
function stripYearFromSetName(setName) {
  return setName.replace(/^\d{4}(-\d{2,4})?\s+/, "");
}

// A review page's automatic title (the CMS SEO Title field overrides it). It names only what the page has:
// the checklist, and key rookies when its main set has RC cards. Run by tools/generateReviewPages too.
function reviewPageTitle(setName, { hasChecklist = false, hasRookies = false } = {}) {
  if (!hasChecklist) return `${setName} Hockey Card Review`;
  return hasRookies ? `${setName} Hockey Card Review: Key Rookies & Checklist` : `${setName} Hockey Card Review & Checklist`;
}

// .img-wrap-sm/.img-wrap-md images get their own size (inline style over a possibly-stale attribute) as
// --wrap-w/--wrap-h, which styles.css shrinks on mobile. In the markup (buildCardSetMarkup()), so a
// pre-rendered review is sized right from the first paint.
function withWrapSizes(html) {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    // Only added to the style TinyMCE already writes on these images (it sets their size there).
    const style = (tag.match(/\bstyle="([^"]*)"/i) || [])[1];
    if (!style || !/\bclass="[^"]*\bimg-wrap-(sm|md)\b/i.test(tag) || style.includes("--wrap-w")) return tag;
    const size = (prop) => parseFloat((style.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([\\d.]+)`, "i")) || [])[1])
      || parseFloat((tag.match(new RegExp(`\\s${prop}="([\\d.]+)`, "i")) || [])[1]);
    const w = size("width");
    const h = size("height");
    const vars = [w && `--wrap-w: ${w}px;`, h && `--wrap-h: ${h}px;`].filter(Boolean).join(" ");
    if (!vars) return tag;
    const base = style.trim();
    return tag.replace(/\bstyle="[^"]*"/i, `style="${base}${base.endsWith(";") ? "" : ";"} ${vars}"`);
  });
}

/**
 * Helper function to estimate reading time for blogs OR cardsets
 */

function estimateReadingTime(htmlString) {
  // Strip HTML tags so we only count real words
  const text = stripHtmlTags(htmlString);

  // Split on whitespace and filter out empty entries
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);

  const wordCount = words.length;

  // Average reading speed: 225 words per minute
  const minutes = Math.ceil(wordCount / 225);

  return {
    wordCount,
    minutes
  };
}

/**
 * Builds a card set review's markup - the single source of truth for
 * both the live site (displayCardSet(), wax.js) and the CMS preview
 * modal (renderPreview(), cmsCardSet.js). These were separate
 * templates that silently drifted apart; keep it that way and they
 * will again.
 *
 * Covers the set-details grid, the author/body table and the footer
 * block only. The live site's pagination controls and vote widget are
 * deliberately not here - they're interactive site features, not part
 * of what an author is previewing.
 *
 * interactive:false (the preview) renders the Checklist link without
 * its onclick, since openChecklistModal() lives in wax.js and
 * setEdit.html doesn't load it. The markup is otherwise identical.
 */
// The phone copy of a CMS-processed card image (img/cards/v2/x.webp -> x-sm.webp), or null for older
// images that have none. tools/generateReviewPages uses this same function for the header preload.
function phoneImageUrl(url) {
  const match = /^(.*\/img\/cards\/v2\/.+?)(?<!-sm)\.webp$/.exec(String(url || ""));
  return match ? `${match[1]}-sm.webp` : null;
}

// An <img> wrapped in a <picture> that gives phones (600px and below) the image's phone copy. If that copy
// is missing (a v2 image uploaded before phone copies existed), usePhoneFallback() drops back to the full image.
function withPhoneSource(url, imgHtml) {
  const phone = phoneImageUrl(url);
  if (!phone) return imgHtml;
  return `<picture><source media="(max-width: 600px)" srcset="${phone}">${imgHtml.replace(/^<img\b/, '<img onerror="usePhoneFallback(this)"')}</picture>`;
}

// Removes a failed phone <source> so its <img> loads its own (full-size) src instead; runs once per image.
function usePhoneFallback(img) {
  img.onerror = null;
  const source = img.parentNode && img.parentNode.tagName === "PICTURE" ? img.parentNode.querySelector("source") : null;
  if (source) source.remove();
}

// The same fallback for <picture> images in a review's text: TinyMCE strips their onerror attribute when saving.
function attachPhoneFallbacks(root) {
  root.querySelectorAll("picture > img:not([onerror])").forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) usePhoneFallback(img);
    else img.addEventListener("error", () => usePhoneFallback(img), { once: true });
  });
}

function buildCardSetMarkup({
  setName, year, mfg, size, subsets, stars, formats,
  headerImgUrl, footerImgUrl,
  author, date, postBody,
  hasChecklist = false,
  checklistSetName = "",
  interactive = true,
  printRun = "",
  keyRookies = "",
  retailPrice = "",
  checklistHref = "#",
  waxPack = "",
  waxPack2 = ""
}) {
  let cleanStars = "";
  for (let i = 0; i < parseInt(stars); i++) {
    cleanStars += "&#127775; ";
  }

  const readingStats = estimateReadingTime(postBody);

  // setName goes via data-set-name, not inline onclick, since it can contain apostrophes.
  // The href is the set's checklist page, for crawlers and new tabs; a plain click opens the modal instead.
  // data-checklist-name: the other set's checklist this one uses (checklistSetName), when it links one.
  const checklistName = checklistSetName ? ` data-checklist-name="${escapeHtml(checklistSetName)}"` : "";
  const checklistRow = hasChecklist
    ? `<div class="set-detail-row"><a href="${escapeHtml(checklistHref)}" class="checklist-view-link" data-set-name="${escapeHtml(setName)}"${checklistName}${interactive ? ' onclick="openChecklistModal(this); return false;"' : ''}>Checklist</a></div>`
    : "";

  // Optional links to the set's one or two packs ("<year>-<packKey>"): open them in a modal
  // (openWaxPackModal(), wax.js), styled and placed like the Checklist link. The href is the museum
  // itself, for crawlers and new tabs. A lone second pack counts as the first.
  const waxPackKeys = [waxPack, waxPack2].map((key) => String(key ?? "").trim()).filter(Boolean);
  const waxPackData = waxPackKeys.map((key, i) => ` data-wax-pack${i ? i + 1 : ""}="${escapeHtml(key)}"`).join("");
  const waxPackRow = waxPackKeys.length
    ? `<div class="set-detail-row"><a href="/waxMuseum.html" class="checklist-view-link"${waxPackData}${interactive ? ' onclick="openWaxPackModal(this); return false;"' : ''}>${waxPackKeys.length > 1 ? "Wax Packs" : "Wax Pack"}</a></div>`
    : "";

  // Optional - only some sets (the Tim Hortons ones) have a print run,
  // so the row is left out entirely when the value is missing or blank.
  const printRunText = String(printRun ?? "").trim();
  const printRunRow = printRunText
    ? `<div class="set-detail-row"><strong>Print Run:</strong> ${escapeHtml(printRunText)}</div>`
    : "";

  // Full names from the CMS ("Eric Lindros, Jaromir Jagr"), shown as surnames ("Lindros, Jagr") so a long
  // list stays short. Only the first word goes ("Mark Van Vliet" -> "Van Vliet"). The JSON-LD keeps the full names.
  const keyRookiesText = String(keyRookies ?? "").split(",")
    .map((name) => name.trim().split(/\s+/)).filter((words) => words[0])
    .map((words) => words.slice(words.length > 1 ? 1 : 0).join(" ")).join(", ");
  const keyRookiesRow = keyRookiesText
    ? `<div class="set-detail-row"><strong>Key Rookies:</strong> ${escapeHtml(keyRookiesText)}</div>`
    : "";

  // Free text from the CMS ("35¢ a pack"), filled in set by set, so the row is left out until a set has one.
  const retailPriceText = String(retailPrice ?? "").trim();
  const retailPriceRow = retailPriceText
    ? `<div class="set-detail-row"><strong>Retail Pack Price:</strong> ${escapeHtml(retailPriceText)}</div>`
    : "";

  // Images in the review text all sit below the header image (the page's LCP), so lazy-load any without a loading attribute.
  const bodyHtml = withWrapSizes(String(postBody ?? "").replace(/<img(?![^>]*\bloading=)/gi, '<img loading="lazy"'));

  // CSS Gridz: Grid areas let mobile restack name -> image -> list
  // instead of desktop's side-by-side. The set name is the page's one visible H1.
  return `
        <div class="set-details-grid">
            <h1 class="set-details-name">
                <strong>${setName}</strong>
            </h1>
            <div class="set-details-image">
                ${withPhoneSource(headerImgUrl, `<img src="${headerImgUrl}"
                class="table-header-img"
                fetchpriority="high"
                alt="Vintage hockey cards from the ${year} ${mfg} set"
                width="620"
                height="294">`)}
            </div>
            <div class="set-details-list">
                <div class="set-detail-row"><strong>Release Year:</strong> ${year}</div>
                <div class="set-detail-row"><strong>Set Size:</strong> ${size}</div>
                ${printRunRow}
                ${keyRookiesRow}
                <div class="set-detail-row"><strong>Inserts:</strong> ${subsets}</div>
                ${retailPriceRow}
                <div class="set-detail-row"><strong>Formats:</strong> ${formats}</div>
                <div class="set-detail-row"><strong>Rating:</strong> ${cleanStars}</div>
                ${checklistRow}
                ${waxPackRow}
            </div>
        </div>
        <br>
        <table class="set-details-author">
          <tr>
            <td>
                <div class="byline">${author} - ${fixDate(date)}<br>
                ${readingStats.minutes} minute read</div>
            </td>
          </tr>
          <tr>
            <td>${bodyHtml}</td>
          </tr>
        </table>

        <div class="set-footer-table-style">
            
            <div class="set-footer-image">
                ${withPhoneSource(footerImgUrl, `<img src="${footerImgUrl}"
                class="table-footer-img"
                loading="lazy"
                alt="Vintage hockey cards from the ${year} ${mfg} set"
                width="890"
                height="325">`)}
            </div>
        </div>
  `;
}

// SEO / social meta helpers - setPageMeta() sets <title>, description,
// canonical, OG, and twitter:* tags in one call. Static pages call it
// once; dynamic pages re-call it whenever new content arrives.
function setPageMeta({ title, description, image, url, type, keywords }) {
  if (title) document.title = title;

  function setMeta(selector, attr, content) {
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement("meta");
      const [, attrName, attrValue] = selector.match(/\[(\w+)=(.+)\]/);
      el.setAttribute(attrName, attrValue.replace(/"/g, ""));
      document.head.appendChild(el);
    }
    el.setAttribute(attr, content);
  }

  if (description) {
    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[property="og:description"]', "content", description);
    setMeta('meta[name="twitter:description"]', "content", description);
  }
  if (title) {
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[name="twitter:title"]', "content", title);
  }
  if (image) {
    setMeta('meta[property="og:image"]', "content", image);
    setMeta('meta[name="twitter:image"]', "content", image);
  }
  if (url) {
    setMeta('meta[property="og:url"]', "content", url);

    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      document.head.appendChild(link);
    }
    link.setAttribute("href", url);
  }
  setMeta('meta[property="og:type"]', "content", type || "website");
  setMeta('meta[name="twitter:card"]', "content", "summary_large_image");
  if (keywords) {
    setMeta('meta[name="keywords"]', "content", keywords);
  }
}

// setJsonLd() creates or replaces a <script type="application/ld+json">
// block in <head>, keyed by id so a page can update its own structured
// data as new content loads without piling up duplicate blocks.
function setJsonLd(id, data) {
  let script = document.getElementById(id);
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = id;
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

// Breadcrumbs for the set-review pages: Home > category > this page, as the
// visible #breadcrumbs nav and matching BreadcrumbList JSON-LD. The middle
// step is the real nav category (NAV_ITEMS) the page's pageName belongs to.
const SITE_ORIGIN = "https://www.junkwaxhockey.com";

// The steps, DOM-free so the build can pre-render them. linkFor (as in navHtml()) gives the
// category's /reviews/ page at build time; in the browser applyReviewLinks() swaps it in later.
function breadcrumbTrail(pageName, currentLabel, currentUrl, linkFor = () => null) {
  const categoryIds = { classicWax: "classic", junkWax: "junk", mcd: "mcd", timmies: "timmies" };
  const category = NAV_ITEMS[categoryIds[pageName]];
  const trail = [{ name: NAV_ITEMS.home.label, url: "/" }];
  if (category) trail.push({ name: category.label, url: linkFor(category) || category.href, attrs: reviewLinkAttrs(category) });
  trail.push({ name: currentLabel, url: currentUrl });
  return trail;
}

// The current page stays a link (marked aria-current) so every step has the same structure.
function breadcrumbHtml(trail) {
  const items = trail.map((step, i) => i === trail.length - 1
    ? `<li><a href="${escapeHtml(step.url)}" aria-current="page">${escapeHtml(step.name)}</a></li>`
    : `<li><a href="${escapeHtml(step.url)}"${step.attrs || ""}>${escapeHtml(step.name)}</a></li>`);
  return `<ol>${items.join("")}</ol>`;
}

// hrefs: the visible links' final hrefs, when they differ from the trail's own URLs.
function breadcrumbJsonLd(trail, hrefs = []) {
  const absolute = (url) => (url.startsWith("http") ? url : SITE_ORIGIN + url);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": trail.map((step, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": step.name,
      "item": absolute(hrefs[i] || step.url)
    }))
  };
}

function renderBreadcrumbs(pageName, currentLabel, currentUrl) {
  const nav = document.getElementById("breadcrumbs");
  // A built page already ships its breadcrumbs and their JSON-LD with final links.
  if (!nav || nav.querySelector("ol")) return;

  const trail = breadcrumbTrail(pageName, currentLabel, currentUrl || window.location.href);
  nav.innerHTML = breadcrumbHtml(trail);

  // Written once applyReviewLinks() has swapped the category link to its /reviews/ page, so the
  // JSON-LD names the same URLs as the visible links (a failed manifest fetch keeps the query form).
  applyReviewLinks().then(() => {
    const hrefs = [...nav.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    setJsonLd("jsonld-breadcrumbs", breadcrumbJsonLd(trail, hrefs));
  });
}


// ----------------------------- Date Helper Functions ----------------------------

// Formats a raw date from the API as "Month D, YYYY".
function fixDate(date){
    const d = new Date(date);

    // Get the month as an Integer, convert it to the name
    const monthNum = d.getMonth();
    const month = getMonthName(monthNum);
    // Get the year
    const year = d.getFullYear();

    // Gets the day of the month
    const dateNum = d.getDate();

    return month + " " + dateNum + ", " + year;
}

   /**
 * Helper function to get the month name, given an Integer value
 * @param {*} month 
 * Refactored to us Object Map
 */
function getMonthName(monthNum) {
  const months = {
    0: "January",
    1: "February",
    2: "March",
    3: "April",
    4: "May",
    5: "June",
    6: "July",
    7: "August",
    8: "September",
    9: "October",
    10: "November",
    11: "December"
  };

  return months[monthNum] || null; // or "Invalid month"
}

// The card galleries (Wax Museum, McFarlane's Garage): buildItem(item, index) cards in the three-up grid,
// built 6 at a time; an empty sentinel below the grid loads the next batch as it nears the viewport.
// The first row is on screen at load (its first image is the LCP), so builders load it eagerly: three
// cards, or one where the grid is a single column (700px and below, as in styles.css), so cards below the fold don't take the LCP's bandwidth.
function lazyGridEagerCount() {
  return window.matchMedia("(max-width: 700px)").matches ? 1 : 3;
}
const LAZY_GRID_BATCH = 6;
function renderLazyGrid(container, items, buildItem) {
  container.replaceChildren();
  const grid = document.createElement("div");
  grid.className = "wax-museum-grid";
  container.appendChild(grid);

  let shown = 0;
  const showNextBatch = () => {
    items.slice(shown, shown + LAZY_GRID_BATCH).forEach((item, i) => grid.appendChild(buildItem(item, shown + i)));
    shown += LAZY_GRID_BATCH;
  };
  showNextBatch();
  if (shown >= items.length) return;
  if (!("IntersectionObserver" in window)) {
    while (shown < items.length) showNextBatch();
    return;
  }

  const sentinel = document.createElement("div");
  sentinel.className = "wax-museum-sentinel";
  container.appendChild(sentinel);
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    showNextBatch();
    if (shown >= items.length) {
      observer.disconnect();
      sentinel.remove();
    } else {
      // Re-observing makes the browser report again, in case the sentinel is still in view (tall screens).
      observer.unobserve(sentinel);
      observer.observe(sentinel);
    }
  }, { rootMargin: "600px 0px" });
  observer.observe(sentinel);
}

// Click-outside-to-close for a modal <dialog closedby="any">, for browsers without closedby (Safari).
// It tests the pointer against the box, not event.target, which is the dialog for its own padding
// too; press and release must both be outside, so a text-selection drag doesn't close it.
function enableDialogLightDismiss(dialog) {
  if (!dialog || "closedBy" in HTMLDialogElement.prototype || dialog.dataset.lightDismiss) return;
  dialog.dataset.lightDismiss = "on";
  const outside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener("pointerdown", (event) => { pressedOutside = outside(event); });
  dialog.addEventListener("pointerup", (event) => { if (pressedOutside && outside(event)) dialog.close(); });
}

// Back-to-top button. A click scrolls up without following its #top link, which would add a history entry
// (Back would then return to the bottom of the page). Then the fallback for browsers without CSS scroll-state
// queries: hide the button, and show it whenever the zero-size sentinel at the top of the page is out of view.
function initBackToTop() {
  const sentinel = document.querySelector(".back-to-top-sentinel");
  const button = document.querySelector(".back-to-top");
  if (!sentinel || !button) return;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0 }); // smooth via styles.css, unless the visitor reduces motion
    sentinel.tabIndex = -1;
    sentinel.focus({ preventScroll: true }); // keyboard users carry on from the top, as the link did
  });
  if (CSS.supports("container-type", "scroll-state") || !("IntersectionObserver" in window)) return;
  const root = document.documentElement;
  root.classList.add("back-to-top-pending");
  new IntersectionObserver(([entry]) => root.classList.toggle("back-to-top-scrolled", !entry.isIntersecting)).observe(sentinel);
}
document.addEventListener("DOMContentLoaded", initBackToTop);

// One loading spinner for every public page: a small centred card, or inside `container`
// (modals). It appears only after 500ms so fast loads never flash it; returns hide().
let spinnerOverlayUsers = 0;
let spinnerOverlayTextTimer;
function showSpinner(container) {
  let inline = null;
  let inlineTextTimer;
  let done = false;
  if (container) container.innerHTML = "";
  else spinnerOverlayUsers++;
  const timer = setTimeout(() => {
    if (container) {
      inline = container.appendChild(buildSpinner("site-spinner-inline"));
      inlineTextTimer = startSpinnerText(inline);
      return;
    }
    const overlay = document.getElementById("site-spinner-overlay") || document.body.appendChild(buildSpinner("site-spinner-overlay"));
    overlay.id = "site-spinner-overlay";
    if (overlay.hidden || !spinnerOverlayTextTimer) {
      clearInterval(spinnerOverlayTextTimer);
      spinnerOverlayTextTimer = startSpinnerText(overlay);
    }
    overlay.hidden = false;
  }, 500);
  return () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (container) {
      clearInterval(inlineTextTimer);
      return inline?.remove();
    }
    const overlay = document.getElementById("site-spinner-overlay");
    if (--spinnerOverlayUsers === 0 && overlay) {
      overlay.hidden = true;
      clearInterval(spinnerOverlayTextTimer);
      spinnerOverlayTextTimer = null;
    }
  };
}

function buildSpinner(className) {
  const box = document.createElement("div");
  box.className = className;
  box.setAttribute("role", "status");
  box.setAttribute("aria-label", "Loading");
  // aria-hidden: a screen reader shouldn't announce a new phrase every second.
  box.innerHTML = '<div class="site-spinner"></div><p class="site-spinner-text" aria-hidden="true"></p>';
  return box;
}

const SPINNER_PHRASES = ["opening wax packs...", "sorting cards...",
  "sharpening skates...", "spitting chicklets...", "going bar down...", "taping sticks...",
  "filling water bottles...", "flooding the rink...", "signing autographs...", "checking the standings...",
  "chirping the ref...", "forechecking...", "backchecking...", "pulling the goalie..."];

// A different random phrase every 2s, typed out a letter every 50ms behind a block cursor.
// The untyped rest is laid out but invisible, so the centred text doesn't shift as it grows.
function startSpinnerText(box) {
  const el = box.querySelector(".site-spinner-text");
  // Built once and only the text changes, so re-rendering never restarts the cursor's blink.
  el.innerHTML = '<span></span><span class="site-spinner-cursor"></span><span class="site-spinner-text-rest"></span>';
  const [typedEl, , restEl] = el.children;
  let phrase = "";
  let tick = 0;
  const step = () => {
    if (tick % 40 === 0) {
      const choices = SPINNER_PHRASES.filter((p) => p !== phrase);
      phrase = choices[Math.floor(Math.random() * choices.length)];
    }
    const typed = Math.min(tick % 40 + 1, phrase.length);
    typedEl.textContent = phrase.slice(0, typed);
    restEl.textContent = phrase.slice(typed);
    tick++;
  };
  step();
  return setInterval(step, 50);
}

// Touch devices: a tapped link that leaves the page shows the spinner, so a slow connection
// still confirms the tap. Links a page handles itself (preventDefault) and new tabs are skipped.
let hideNavigationSpinner;
function showNavigationSpinner(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;
  const link = event.target.closest("a[href]");
  if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
  const url = new URL(link.href, window.location.href);
  const here = window.location;
  if (!/^https?:$/.test(url.protocol)) return;
  if (url.origin === here.origin && url.pathname === here.pathname && url.search === here.search) return; // a #hash on this page
  hideNavigationSpinner?.();
  const hide = showSpinner();
  const safety = setTimeout(hide, 20000); // a navigation that never completes mustn't lock the page
  hideNavigationSpinner = () => { clearTimeout(safety); hide(); };
}

if (!window.location.pathname.startsWith("/cms/")) {
  document.addEventListener("click", showNavigationSpinner);
  // Back/forward restores a cached page as it was left, overlay and all.
  window.addEventListener("pageshow", (event) => { if (event.persisted) hideNavigationSpinner?.(); });
}


    //************ Helper Function To Generate Copyright Date for any <div id="copy"> tag ********************
    function fetchCopyrightYear() {
        const copyYear = new Date().getFullYear();
        let copyFooter = document.getElementById("copy");
        copyFooter.innerHTML = `<p>&copy; ${copyYear} Christian Couillard </p>`;
        
    }

// footer-block:start (tools/generateReviewPages runs this block to pre-render the footer)
// Public-page footer, one column per section. An entry with an id links to
// that NAV_ITEMS page (label optional); one without is not built yet, so it
// shows dimmed and unlinked. A section with no heading stands on its own.
const FOOTER_SECTIONS = [
  { heading: "Set Reviews", links: [{ id: "classic" }, { id: "junk" }, { id: "mcd" }, { id: "timmies" }, { id: "browse" }, { id: "checklists" }] },
  { heading: "Explore", links: [{ id: "museum" }, { id: "garage" }, { id: "timeline" }, { id: "search" }] },
  { links: [{ id: "home" }, { id: "about" }] }
];

// hrefFor(item), when given, returns an item's final link (the generator
// pre-renders them that way); else the item's own href, which applyReviewLinks() upgrades.
function buildFooterLink(link, hrefFor) {
  if (!link.id) {
    return `<span class="footer-link-inactive" aria-disabled="true">${escapeHtml(link.label)}</span>`;
  }
  const item = NAV_ITEMS[link.id];
  const href = (hrefFor && hrefFor(item)) || item.href;
  return `<a href="${href}"${reviewLinkAttrs(item)}>${escapeHtml(link.label || item.label)}</a>`;
}

function footerHtml(hrefFor) {
  return FOOTER_SECTIONS.map(section => {
    const heading = section.heading ? `<p class="footer-heading">${section.heading}</p>` : "";
    return `<div class="footer-col">${heading}${section.links.map(link => buildFooterLink(link, hrefFor)).join("")}</div>`;
  }).join("");
}
// footer-block:end

// worth-block:start (tools/generateReviewPages runs this block to pre-render whatsItWorth.html)
// One MoneyWax price, in dollars: under $1 in cents ("50¢"), else "$5" or "$2.50".
function formatWorthPrice(value) {
  if (value < 1) return `${Math.round(value * 100)}¢`;
  return Number.isInteger(value) ? `$${value.toLocaleString("en-US")}` : `$${value.toFixed(2)}`;
}

// "$5–$10", or "$5" when both ends match; an em dash when the item has no such range.
function formatWorthRange(low, high) {
  if (typeof low !== "number" || typeof high !== "number") return "—";
  return low === high ? formatWorthPrice(low) : `${formatWorthPrice(low)}–${formatWorthPrice(high)}`;
}

// An item's updatedAt (UTC, "2026-12-14T01:32:06Z") -> "Dec 13, 2026": the day in Toronto, where it was saved,
// fixed so the build (pre-rendering in UTC) and every visitor show the same day.
function formatWorthDate(updatedAt) {
  const date = new Date(updatedAt || "");
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", month: "short", day: "numeric", year: "numeric" }).format(date);
}

// A set's MoneyWax items: cards by card number ("2" before "10"), then whole-set ones (no card number) last.
function sortMoneyWax(items) {
  const compare = (a, b) => (a || "").localeCompare(b || "", undefined, { numeric: true, sensitivity: "base" });
  return [...items].sort((a, b) => Boolean(b.cardNumber) - Boolean(a.cardNumber) ||
    compare(a.cardNumber, b.cardNumber) || compare(a.title, b.title));
}

// MoneyWax images: S3 folder (the CMS uploads there) and one file's URL.
const WORTH_IMAGE_DIR = "img/money-wax/";

function worthImageUrl(fileName) {
  return `https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/${WORTH_IMAGE_DIR}${encodeURIComponent(fileName)}`;
}

// One entry: its image (900x1200 WebP; lazy past the first two on the page) left, its h3 and details right.
function worthItemHtml(card, index) {
  const name = `${card.cardNumber ? `#${card.cardNumber} ` : ""}${card.title}`;
  const image = card.image
    ? `<img class="worth-img" src="${worthImageUrl(card.image)}" alt="${escapeHtml(name)}" width="900" height="1200" decoding="async"${index >= 2 ? ` loading="lazy"` : ""}>`
    : `<div class="worth-noimg">No image yet</div>`;
  // Rows with no value are left out (a factory set has no PSA grade).
  const details = [
    ["Ungraded", formatWorthRange(card.ungradedLow, card.ungradedHigh)],
    ["PSA Graded 9+", formatWorthRange(card.gradedLow, card.gradedHigh)],
    ["Notes", card.notes ? escapeHtml(card.notes) : ""],
    ["Updated On", formatWorthDate(card.updatedAt)]
  ].filter(([, value]) => value && value !== "—")
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  return `<li class="worth-item">${image}<div class="worth-item-body">` +
    `<h3 class="worth-item-name">${escapeHtml(name)}</h3><dl class="worth-details">${details}</dl></div></li>`;
}

// A set's intro is a MoneyWax item under this reserved key, holding plain text (getMoneyWax?intros=1 includes it).
const WORTH_SET_KEY = "_set";

function worthIsSetIntro(item) {
  return item.itemKey === WORTH_SET_KEY;
}

// An intro's plain text as paragraphs: a blank line starts a new one, a single line break stays a <br>.
function worthIntroHtml(text) {
  const paragraphs = String(text || "").replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/).filter(Boolean);
  if (!paragraphs.length) return "";
  return `<div class="worth-set-intro">${paragraphs.map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
}

// One set: its h2 (name, linked to its review), its intro, then its entries. nextIndex() counts images across the page.
function worthSetHtml(set, cards, setLabel, nextIndex, intro = "") {
  return `<h2 class="worth-set-name"><a href="/reviews/${encodeURIComponent(set.seoURLSlug)}/">${escapeHtml(setLabel(set))}</a></h2>` +
    worthIntroHtml(intro) +
    `<ul class="worth-items">${sortMoneyWax(cards).map((card) => worthItemHtml(card, nextIndex())).join("")}</ul>`;
}

// The sets with listed items (live, with a slug), oldest season first then A to Z, each with its items and intro.
// A set needs at least one entry to be listed; an intro alone doesn't list it.
function worthListedSets(cards, sets) {
  const setsById = new Map(sets.filter((set) => set.seoURLSlug).map((set) => [set.setID, set]));
  const intros = new Map(cards.filter(worthIsSetIntro).map((card) => [card.setID, card.intro]));
  const bySet = new Map();
  cards.filter((card) => !worthIsSetIntro(card) && setsById.has(card.setID)).forEach((card) => {
    if (!bySet.has(card.setID)) bySet.set(card.setID, []);
    bySet.get(card.setID).push(card);
  });
  return [...bySet].map(([id, items]) => ({ set: setsById.get(id), items, intro: intros.get(id) || "" }))
    .sort((a, b) => a.set.year - b.set.year || a.set.setName.localeCompare(b.set.setName));
}

// The seasons with listed items, oldest first.
function worthSeasons(cards, sets) {
  return [...new Set(worthListedSets(cards, sets).map(({ set }) => set.year))];
}

// A season's page. Dark-deployed under /cms; at launch the base becomes "/whats-it-worth/".
const WORTH_SEASON_BASE = "/cms/whats-it-worth/";

function worthSeasonPath(year, seasonLabel) {
  return `${WORTH_SEASON_BASE}${seasonLabel(year)}/`;
}

// One season's list: per set an h2, its intro, then its entries (the page's h1 names the season).
function worthPageHtml(cards, sets, year, setLabel = (set) => set.setName) {
  const listed = worthListedSets(cards, sets).filter(({ set }) => set.year === year);
  if (!listed.length) return `<p class="worth-empty">Nothing listed yet. Check back soon.</p>`;
  let shown = 0;
  const nextIndex = () => shown++;
  return listed.map(({ set, items, intro }) => worthSetHtml(set, items, setLabel, nextIndex, intro)).join("");
}

// The Set-O-Matic year picker (yearPickerHtml()'s markup), one pill per season with items. Its own cells,
// not yearCellHtml(): their data-review-* attributes would let applyReviewLinks() repoint them at reviews.
function worthPickerHtml(years, currentYear, seasonLabel) {
  const cells = years.map((y) => y === currentYear
    ? `<div class="junk-set-nav-td" aria-current="page">${seasonLabel(y)}</div>`
    : `<div class="junk-set-nav-td"><a href="${worthSeasonPath(y, seasonLabel)}">${seasonLabel(y)}</a></div>`).join("");
  return `<nav aria-label="Seasons"><div class="set-o-matic-picker" id="year-picker">the set-o-matic year picker</div>
        <div class="flex-container">
          <div id="set-picker"><div class="card-set-nav">${cells}</div></div>
        </div></nav>`;
}
// worth-block:end

function fetchFooterLinks() {
  const footerNav = document.getElementById("footer-links");
  // A built page already ships its footer with final links.
  if (!footerNav || footerNav.querySelector(".footer-col")) return;

  footerNav.innerHTML = footerHtml();
  applyReviewLinks();
}

// Sorting helper for blog posts ("time") and card set reviews
// ("stars") - order "first" = highest/newest first, "last" = oldest
// first (also the default).

function getSortOrder(property,order) {
    return function(a, b) {
        if (a[property] > b[property]) {
            if (order === "first") {
                return -1;
            }
            else if (order === "last") {
                return 1;
            }
            else {
                return -1;
            }

        } else if (a[property] < b[property]) {
            if (order === "first") {
                return 1;
            }
            else if (order === "last") {
                return -1;
            }
            else {
                return 1;
            }
        }
        else {
            if (a[property] > b[property]) {
                if (order === "first") {
                    return -1;
                }
                else if (order === "last") {
                    return 1;
                }
                else {
                    return -1;
                }
            }
        return 0;
            }
    }
} // end sort function




// Primary/tertiary hex + real fan cheer per team (verified current for
// 2026-27, 32 teams) - feeds the masthead gradient/label. A few teams
// share primary/tertiary (genuinely two-color+white), not a data error.
const NHL_TEAM_COLORS = [
  { name: "Anaheim Ducks", cheer: "Let's Go Ducks!", primary: "#CF4520", tertiary: "#89734C" },
  { name: "Boston Bruins", cheer: "Let's Go Bruins!", primary: "#010101", tertiary: "#FFB81C" },
  { name: "Buffalo Sabres", cheer: "Let's go Buffalo!", primary: "#003087", tertiary: "#FFB81C" },
  { name: "Calgary Flames", cheer: "Go Flames Go!", primary: "#C8102E", tertiary: "#F1BE48" },
  { name: "Carolina Hurricanes", cheer: "Let's Go 'Canes!", primary: "#000000", tertiary: "#CC0000" },
  { name: "Chicago Blackhawks", cheer: "Let's Go Hawks!", primary: "#CE1126", tertiary: "#010101" },
  { name: "Colorado Avalanche", cheer: "Let's Go Avs!", primary: "#8A2432", tertiary: "#236093" },
  { name: "Columbus Blue Jackets", cheer: "Let's Go Jackets!", primary: "#041E42", tertiary: "#C8102E" },
  { name: "Dallas Stars", cheer: "Let's Go Stars!", primary: "#00823E", tertiary: "#000000" },
  { name: "Detroit Red Wings", cheer: "Let's Go Red Wings!", primary: "#C8102E", tertiary: "#C8102E" },
  { name: "Edmonton Oilers", cheer: "Let's Go Oilers!", primary: "#00205B", tertiary: "#D14520" },
  { name: "Florida Panthers", cheer: "Go Cats Go!", primary: "#C8102E", tertiary: "#041E42" },
  { name: "Los Angeles Kings", cheer: "Go Kings Go!", primary: "#010101", tertiary: "#A2AAAD" },
  { name: "Minnesota Wild", cheer: "Let's Go Wild!", primary: "#0E4431", tertiary: "#AC1A2E" },
  { name: "Montreal Canadiens", cheer: "Go Habs Go!", primary: "#A6192E", tertiary: "#001E62" },
  { name: "Nashville Predators", cheer: "Goalie, you suck!", primary: "#FFB81C", tertiary: "#041E42" },
  { name: "New Jersey Devils", cheer: "Let's Go Devils!", primary: "#CC0000", tertiary: "#000000" },
  { name: "New York Islanders", cheer: "Yes!", primary: "#003087", tertiary: "#FC4C02" },
  { name: "New York Rangers", cheer: "Let's Go Rangers!", primary: "#154B94", tertiary: "#C32032" },
  { name: "Ottawa Senators", cheer: "Let's Go Sens!", primary: "#010101", tertiary: "#C8102E" },
  { name: "Philadelphia Flyers", cheer: "Let's Go Flyers!", primary: "#D24303", tertiary: "#000000" },
  { name: "Pittsburgh Penguins", cheer: "Let's Go Pens!", primary: "#000000", tertiary: "#FFB81C" },
  { name: "San Jose Sharks", cheer: "Let's Go Shar-arks!", primary: "#00778B", tertiary: "#010101" },
  { name: "Seattle Kraken", cheer: "Let's Go Kraken!", primary: "#001425", tertiary: "#96D8D8" },
  { name: "St. Louis Blues", cheer: "Let's Go Blues!", primary: "#006AC6", tertiary: "#FFB81C" },
  { name: "Tampa Bay Lightning", cheer: "Let's Go Bolts!", primary: "#00205B", tertiary: "#00205B" },
  { name: "Toronto Maple Leafs", cheer: "Go Leafs Go!", primary: "#00205B", tertiary: "#00205B" },
  { name: "Utah Mammoth", cheer: "Let's Go Mammoth!", primary: "#010101", tertiary: "#7AB2E0" },
  { name: "Vancouver Canucks", cheer: "Go Canucks Go!", primary: "#00205B", tertiary: "#046A38" },
  { name: "Vegas Golden Knights", cheer: "Let's Go Knights!", primary: "#B9975B", tertiary: "#333F48" },
  { name: "Washington Capitals", cheer: "Let's Go Caps!", primary: "#C8102E", tertiary: "#041E42" },
  { name: "Winnipeg Jets", cheer: "Let's Go Jets!", primary: "#041E42", tertiary: "#004A98" }
];

// Renders text as one <span class="loud-char"> per character so
// styles.css's staggered pop-in animation (animation-delay set per
// span here) can play each letter in sequence.
function renderLoudText(el, text) {
  el.textContent = "";
  text.split("").forEach((ch, i) => {
    const span = document.createElement("span");
    span.className = "loud-char";
    span.style.animationDelay = `${i * 40}ms`;
    span.innerHTML = ch === " " ? "&nbsp;" : ch;
    el.appendChild(span);
  });
}

// Called on load by every page with the wax-reviews-mast-table masthead
// - picks one team at random, sets its colors as CSS custom properties
// (masthead's gradient, styles.css) and renders its cheer label.
function applyRandomMastheadStyling() {
  const mast = document.querySelector(".wax-reviews-mast-table");
  if (!mast) return;

  const team = NHL_TEAM_COLORS[Math.floor(Math.random() * NHL_TEAM_COLORS.length)];
  mast.style.setProperty("--team-primary", team.primary);
  mast.style.setProperty("--team-tertiary", team.tertiary);

  // Two-color (+white) teams (primary === tertiary) get a simpler
  // solid-background design with one centered white stripe instead of
  // the 5-band gradient - see .masthead-two-color in styles.css.
  mast.classList.toggle("masthead-two-color", team.primary === team.tertiary);

  // Small cheer label (bottom-right) lets the owner visually confirm
  // which team is showing. Created once and reused, rather than
  // added statically to each of the 4 pages' markup.
  let label = mast.querySelector(".masthead-team-label");
  if (!label) {
    label = document.createElement("span");
    label.className = "masthead-team-label";
    mast.appendChild(label);
  }
  renderLoudText(label, team.cheer);
}

// Set-O-Matic Year Picker - renders the Classic/Junk Wax/Timmies/
// McDonald's year pickers from just a start/end range per category,
// generating labels and link/plain-text highlighting dynamically.

// Category + pageName ranges - shared by renderSetPicker() and
// getPageNameForYear() (used by playerSearch.js for a matched set's
// link back). pageName is a UI/nav concept, not a stored field.
const categoryRanges = {
  reg: {
    classicWax: { start: 1981, end: 1986, className: "junk-set-nav-td", pageName: "classicWax" },
    junkWax:    { start: 1987, end: 1993, className: "junk-set-nav-td", pageName: "junkWax" }
  },
  mcd: {
    mcd: { start: 1991, end: 2007, className: "junk-set-nav-td", pageName: "mcd", decades: true }
  },
  tims: {
    timmies: { start: 2019, end: 2026, className: "junk-set-nav-td", pageName: "timmies" }
  }
};

// Given a blogCat + year, finds which pageName range it falls in (see
// categoryRanges above). Returns null if there's no matching range (a
// year/category combination outside every configured range).
function getPageNameForYear(blogCat, year) {
  const catConfig = categoryRanges[blogCat];
  if (!catConfig) return null;

  const y = parseInt(year, 10);
  for (const key in catConfig) {
    const range = catConfig[key];
    if (y >= range.start && y <= range.end) return range.pageName;
  }
  return null;
}

// Old indexed links carry pageName but no blogCat. Returns the given blogCat,
// else the category whose ranges include pageName (null if neither).
function resolveBlogCat(blogCat, pageName) {
  if (blogCat) return blogCat;
  for (const cat in categoryRanges) {
    if (categoryRanges[cat][pageName]) return cat;
  }
  return null;
}

// A year's link: hrefFor(y) when it has one (the build's review pages), else the query form.
function yearHref(y, range, blogCat, hrefFor) {
  return (hrefFor && hrefFor(y)) || `/waxReviews.html?year=${y}&pageName=${range.pageName}&blogCat=${blogCat}`;
}

// One year in the picker (or a decade's shelf): the current year as a plain pill, others as links.
function yearCellHtml(y, current, range, blogCat, hrefFor) {
  const label = `${y}-${(y + 1).toString().slice(-2)}`;
  return current
    ? `<div class="${range.className}" data-year="${y}" aria-current="page">${label}</div>`
    : `<div class="${range.className}" data-year="${y}">
         <a href="${yearHref(y, range, blogCat, hrefFor)}" data-review-cat="${blogCat}" data-review-year="${y}">
           ${label}
         </a>
       </div>`;
}

// A decade's seasons for the set shelf on a decades range, the current season as the pill.
function yearShelfHtml(decade, year, blogCat, pageName, hrefFor) {
  const range = categoryRanges[blogCat] && categoryRanges[blogCat][pageName];
  if (!range) return "";
  let cells = "";
  for (let y = Math.max(decade, range.start); y <= Math.min(decade + 9, range.end); y++) {
    cells += yearCellHtml(y, y === parseInt(year), range, blogCat, hrefFor);
  }
  return `<div class="set-shelf-list">${cells}</div>`;
}

// The year picker's markup. hrefFor(y), when given, returns a year's final link
// (tools/generateReviewPages pre-renders it that way); else the query form that
// applyReviewLinks() upgrades.
function setPickerHtml(year, blogCat, pageName, hrefFor) {
  const catConfig = categoryRanges[blogCat];
  if (!catConfig) return `<p>No template found for category "${blogCat}"</p>`;

  const range = catConfig[pageName];
  if (!range) return `<p>No range found for category "${blogCat}" and page "${pageName}"</p>`;

  let cells = "";
  if (range.decades) {
    // A decades range (McDonald's): one cell per decade; its seasons drop down in the set shelf.
    // The other decade links to its first season, so a click or tap still goes somewhere.
    for (let d = Math.floor(range.start / 10) * 10; d <= range.end; d += 10) {
      const first = Math.max(d, range.start);
      cells += Math.floor(parseInt(year) / 10) * 10 === d
        ? `<div class="${range.className}" data-decade="${d}" aria-current="true">${d}s</div>`
        : `<div class="${range.className}" data-decade="${d}">
             <a href="${yearHref(first, range, blogCat, hrefFor)}" data-review-cat="${blogCat}" data-review-year="${first}">${d}s</a>
           </div>`;
    }
  } else {
    for (let y = range.start; y <= range.end; y++) cells += yearCellHtml(y, y === parseInt(year), range, blogCat, hrefFor);
  }

  // .card-set-nav is a flex-wrap container (styles.css), so it wraps onto
  // as many lines as needed at any viewport width and any total year
  // count, with no split point to maintain as ranges grow.
  return `
    <div class="card-set-nav">${cells}</div>
  `;
}

// The whole Set-O-Matic block, the one source for every page with a year picker (#set-o-matic). Pagination
// jumps to #year-picker; the wrapper positions the shelf (wax.js). shelfHtml defaults to a decades range's
// seasons, else empty (wax.js fills a year's sets). DOM-free: tools/generateReviewPages pre-renders it.
function yearPickerHtml(year, blogCat, pageName, hrefFor, shelfHtml) {
  const range = categoryRanges[blogCat] && categoryRanges[blogCat][pageName];
  const shelf = shelfHtml !== undefined ? shelfHtml
    : range && range.decades ? yearShelfHtml(Math.floor(parseInt(year) / 10) * 10, year, blogCat, pageName, hrefFor) : "";
  return `<div class="set-o-matic-picker" id="year-picker">the set-o-matic year picker</div>
        <div class="set-picker-wrap">
          <div class="flex-container">
            <div id="set-picker">${setPickerHtml(year, blogCat, pageName, hrefFor)}</div>
          </div>
          <div id="set-shelf">${shelf}</div>
        </div>`;
}

function renderSetPicker(year, blogCat, pageName) {
  const block = document.getElementById("set-o-matic");
  // A generated page already ships its picker with final links.
  if (block.querySelector(".card-set-nav")) return;

  block.innerHTML = yearPickerHtml(year, blogCat, pageName);
  applyReviewLinks();
}





/** Links to the reviews. Every review has its own /reviews/<slug>/ page, but
 * the nav, year picker and Player Search know a year or setID, not a slug. They
 * render with the query-string href plus data-review-* attributes, and
 * applyReviewLinks() swaps in the slug path once the manifest loads. The
 * manifest is written by each Amplify build alongside the pages themselves
 * (tools/generateReviewPages), so it only lists pages that exist. The query link
 * keeps working if it hasn't loaded, or the set isn't in it.
 */

const REVIEW_LINKS_URL = "/reviews/index.json";

let reviewLinksPromise;
function loadReviewLinks() {
  reviewLinksPromise ||= fetch(REVIEW_LINKS_URL)
    .then(res => (res.ok ? res.json() : []))
    .then(list => (Array.isArray(list) ? list : []))
    .catch(() => []);
  return reviewLinksPromise;
}

// Start the fetch as soon as the script runs, so it is usually back before the
// links render. The CMS never links to reviews.
if (!window.location.pathname.startsWith("/cms/")) loadReviewLinks();

// The set a bare-year URL opens: top-rated first, ties by name. waxReviews
// sorts a year's sets with this too, so a year link and its page agree.
function compareSetsForDefault(a, b) {
  return (Number(b.stars) || 0) - (Number(a.stars) || 0) || a.setName.localeCompare(b.setName);
}

async function applyReviewLinks() {
  const sets = await loadReviewLinks();
  document.querySelectorAll("a[data-review-setid], a[data-review-year]").forEach(link => {
    const { reviewSetid, reviewCat, reviewYear } = link.dataset;
    const set = (reviewSetid && sets.find(s => s.setID === reviewSetid))
      || sets.filter(s => s.blogCat === reviewCat && String(s.year) === reviewYear).sort(compareSetsForDefault)[0];
    if (set && set.seoURLSlug) link.href = `/reviews/${set.seoURLSlug}/`;
  });
}

// The data-review-* attributes for a NAV_ITEMS entry that links to a review year.
function reviewLinkAttrs(item) {
  return item.review ? ` data-review-cat="${item.review.cat}" data-review-year="${item.review.year}"` : "";
}

/** Top-level navigation, built from Object Maps rather than hardcoded
 * tables - add a page via NAV_MAP, a menu item via NAV_ITEMS.
 */

// nav-block:start (tools/generateReviewPages runs this block to pre-render the nav)
// Step 1: Define the navigation items as data
const NAV_ITEMS = {
  home: { label: "Home", href: "/" },
  junk: { label: "90s Junk Wax Sets", href: "/waxReviews.html?year=1987&pageName=junkWax&blogCat=reg", review: { cat: "reg", year: 1987 } },
  classic: { label: "Classic 80s Sets", href: "/waxReviews.html?year=1981&pageName=classicWax&blogCat=reg", review: { cat: "reg", year: 1981 } },
  timmies: { label: "Tim Hortons Sets", href: "/waxReviews.html?year=2019&pageName=timmies&blogCat=tims", review: { cat: "tims", year: 2019 } },
  mcd: { label: "McDonald's Sets", href: "/waxReviews.html?year=1991&pageName=mcd&blogCat=mcd", review: { cat: "mcd", year: 1991 } },
  timeline: { label: "Junk Wax Timeline", href: "/timeline.html" },
  search: { label: "Player Search", href: "/playerSearch.html" },
  // The footer shares this label. "about" is linked from the footer only.
  browse: { label: "All Sets", href: "/browseBySet.html" },
  checklists: { label: "Checklists", href: "/checklists.html" },
  museum: { label: "The Wax Museum", href: "/waxMuseum.html" },
  garage: { label: "McFarlane's Garage", href: "/mcfarlanesGarage.html" },
  about:{ label: "About", href: "/about.html" },
  // search: opens the slide-out (siteSearch.js); the href is the no-JavaScript fallback. At launch: /siteSearch.html.
  find: { label: "Search", href: "/cms/siteSearch.html", search: true }
};

// The magnifier before the nav's Search label; decorative, the label names the link.
const NAV_SEARCH_ICON = `<svg class="nav-search-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>`;

// Step 2: Group some items into dropdowns. A group id sits in NAV_MAP like
// an item id; its links are the NAV_ITEMS ids listed here, in order.
const NAV_GROUPS = {
  sets: { label: "Set Reviews", items: ["classic", "junk", "mcd", "timmies"] }
};

// The grouped item a page leaves out of its own dropdown.
const NAV_SELF = { classicWax: "classic", junkWax: "junk", mcd: "mcd", timmies: "timmies" };

// Step 3: Define which pages show which top-level items
// The key is the page name, the values are the links to display, in the order they appear
const NAV_MAP = {
  // The nav ends "timeline", "search" (Player Search), "browse" (All Sets), "checklists". Standalone
  // links are left out of their own page here; the set links under "sets" self-exclude through NAV_SELF.
  // index.html is Home, so it leaves out its own "Home" link as redundant.
  index: ["sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  junkWax: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  classicWax: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  timmies: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  mcd: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  playerSearch: ["home", "sets", "museum", "garage", "timeline", "browse", "checklists"],
  // theJunkWaxYears.html is a static essay, not one of the junkWax/
  // classicWax/mcd/timmies review pages itself, so nothing self-excludes.
  junkWaxYears: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  timeline: ["home", "sets", "museum", "garage", "search", "browse", "checklists"],
  browseBySet: ["home", "sets", "museum", "garage", "timeline", "search", "checklists"],
  checklists: ["home", "sets", "museum", "garage", "timeline", "search", "browse"],
  waxMuseum: ["home", "sets", "garage", "timeline", "search", "browse", "checklists"],
  mcfarlanesGarage: ["home", "sets", "museum", "timeline", "search", "browse", "checklists"],
  // about.html is footer-only, so nothing self-excludes. whatsItWorth is dark-deployed in /cms for now (no link to it).
  about: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  whatsItWorth: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists"],
  // Search the Reviews, dark-deployed in /cms for now (no link to it).
  siteSearch: ["home", "sets", "museum", "garage", "timeline", "search", "browse", "checklists", "find"]
};

// Step 4: Build a dynamic table generator. hrefFor(item), when given, returns
// an item's final link (the generator pre-renders them that way); else the
// item's own href, which applyReviewLinks() upgrades.
function buildNavCell(item, hrefFor) {
  const href = (hrefFor && hrefFor(item)) || item.href;
  if (item.search) return `<td class="nav-td nav-search"><a href="${href}" class="nav-search-link">${NAV_SEARCH_ICON}${item.label}</a></td>`;
  return `<td class="nav-td"><a href="${href}"${reviewLinkAttrs(item)}>${item.label}</a></td>`;
}

// items: where the group's ids are looked up (the CMS nav passes its own).
function buildNavGroupCell(group, selfId, hrefFor, items = NAV_ITEMS) {
  const links = group.items.filter(id => id !== selfId)
    .map(id => {
      const item = items[id];
      const href = (hrefFor && hrefFor(item)) || item.href;
      return `<li><a href="${href}"${reviewLinkAttrs(item)}>${item.label}</a></li>`;
    })
    .join("");
  if (!links) return "";
  return `<td class="nav-td nav-group"><button type="button" class="nav-group-btn" aria-haspopup="true" aria-expanded="false">${group.label}</button><ul class="nav-dropdown">${links}</ul></td>`;
}

// The nav table for a page, or "" for a page with no NAV_MAP entry.
function navHtml(pageName, blogType, hrefFor) {
  // Determine key (e.g. "tech_1", "tech_3")
  const key = blogType ? `${pageName}_${blogType}` : pageName;

  const items = NAV_MAP[key];
  if (!items) return "";

  let cells = "";

  items.forEach(id => {
      cells += NAV_GROUPS[id] ? buildNavGroupCell(NAV_GROUPS[id], NAV_SELF[pageName], hrefFor) : buildNavCell(NAV_ITEMS[id], hrefFor);
  });

  return `
    <table class="top-nav nav-table">
      <tr>${cells}</tr>
    </table>
  `;
}
// nav-block:end

function fetchNav(pageName, blogType) {
  const nav = document.getElementById("global-nav");
  // A built page already ships its nav with final links.
  if (!nav.querySelector(".top-nav")) {
    const html = navHtml(pageName, blogType);
    if (!html) return;
    nav.innerHTML = html;
    applyReviewLinks();
  }
}

// Dropdown groups: open one on click/tap (hover and focus work in CSS),
// closing any other. The mobile menu shows every group expanded.
function toggleNavGroup(button) {
  const cell = button.closest(".nav-group");
  const willOpen = !cell.classList.contains("open");
  closeNavGroups();
  cell.classList.toggle("open", willOpen);
  button.setAttribute("aria-expanded", String(willOpen));
}

function closeNavGroups() {
  document.querySelectorAll("#global-nav .nav-group.open").forEach(cell => {
    cell.classList.remove("open");
    cell.querySelector(".nav-group-btn").setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("click", (event) => {
  const button = event.target.closest && event.target.closest("#global-nav .nav-group-btn");
  if (button) toggleNavGroup(button);
  else closeNavGroups();
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeNavGroups();
  closeMenu(true);
});

// Phone/tablet menu: the ☰ button opens #global-nav; aria-expanded tells screen readers whether it's open.
function toggleMenu() {
  const open = document.getElementById("global-nav").classList.toggle("open");
  document.querySelector(".hamburger").setAttribute("aria-expanded", String(open));
}

// returnFocus: Escape from inside the menu puts focus back on the button, since the link it was on is now hidden.
function closeMenu(returnFocus) {
  const nav = document.getElementById("global-nav");
  const button = document.querySelector(".hamburger");
  if (!nav || !button || !nav.classList.contains("open")) return;
  const hadFocus = nav.contains(document.activeElement);
  nav.classList.remove("open");
  button.setAttribute("aria-expanded", "false");
  if (returnFocus && hadFocus) button.focus();
}

// Close the menu on a click anywhere outside it (the button is inside the placeholder, so its own click still toggles)
document.addEventListener("click", (event) => {
  const navPlaceholder = document.getElementById("global-nav-placeholder");
  if (navPlaceholder && !navPlaceholder.contains(event.target)) closeMenu(false);
});

// The nav's Search link opens the slide-out instead of the search page, loading siteSearch.js on first use.
document.addEventListener("click", (event) => {
  const link = event.target.closest && event.target.closest(".nav-search-link");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  closeMenu(false);
  loadSiteSearchScript().then(() => openSiteSearchDrawer(link)).catch(() => { location.href = link.href; });
});

let siteSearchScriptPromise;
function loadSiteSearchScript() {
  if (typeof openSiteSearchDrawer === "function") return Promise.resolve();
  siteSearchScriptPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/scripts/siteSearch.js";
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return siteSearchScriptPromise;
}

// cmsAlert(message, { success }) - styled alert() replacement used across the CMS; success: true
// (a completed save, update or delete) turns the header green. Returns a Promise resolved on
// dismiss (callers `await` it) since it can't block like real alert(). See cmsConfirm() below.
function cmsAlert(message, { success = false } = {}) {
  return new Promise((resolve) => {
    let overlay = document.getElementById("cmsAlertOverlay");

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "cmsAlertOverlay";
      overlay.className = "cms-alert-overlay";
      overlay.innerHTML = `
        <div class="cms-alert-content">
          <div class="cms-alert-header">cardStack CMS</div>
          <p class="cms-alert-message" id="cmsAlertMessage"></p>
          <button type="button" class="cms-alert-ok-btn" id="cmsAlertOkBtn">OK</button>
        </div>
      `;
      document.body.appendChild(overlay);
    }

    const messageEl = document.getElementById("cmsAlertMessage");
    const okBtn = document.getElementById("cmsAlertOkBtn");
    messageEl.textContent = message;
    overlay.querySelector(".cms-alert-content").classList.toggle("cms-alert-success", success);
    overlay.style.display = "flex";
    okBtn.focus();

    function close() {
      overlay.style.display = "none";
      okBtn.removeEventListener("click", onDismiss);
      overlay.removeEventListener("click", onBackdropClick);
      document.removeEventListener("keydown", onKeydown);
      resolve();
    }
    function onDismiss() {
      close();
    }
    function onBackdropClick(event) {
      if (event.target === overlay) close();
    }
    function onKeydown(event) {
      if (event.key === "Escape" || event.key === "Enter") close();
    }

    okBtn.addEventListener("click", onDismiss);
    overlay.addEventListener("click", onBackdropClick);
    document.addEventListener("keydown", onKeydown);
  });
}

// cmsConfirm(message) - like cmsAlert() but for destructive actions,
// resolving true only on an explicit Confirm click. Escape/backdrop
// resolve false; Enter is deliberately NOT bound, unlike cmsAlert().
function cmsConfirm(message) {
  return new Promise((resolve) => {
    let overlay = document.getElementById("cmsConfirmOverlay");

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "cmsConfirmOverlay";
      overlay.className = "cms-alert-overlay";
      overlay.innerHTML = `
        <div class="cms-alert-content">
          <div class="cms-confirm-header">cardStack CMS</div>
          <p class="cms-alert-message" id="cmsConfirmMessage"></p>
          <div class="cms-confirm-btn-row">
            <button type="button" class="cms-confirm-cancel-btn" id="cmsConfirmCancelBtn">Cancel</button>
            <button type="button" class="cms-confirm-confirm-btn" id="cmsConfirmConfirmBtn">Confirm</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
    }

    const messageEl = document.getElementById("cmsConfirmMessage");
    const cancelBtn = document.getElementById("cmsConfirmCancelBtn");
    const confirmBtn = document.getElementById("cmsConfirmConfirmBtn");
    messageEl.textContent = message;
    overlay.style.display = "flex";
    cancelBtn.focus();

    function close(result) {
      overlay.style.display = "none";
      cancelBtn.removeEventListener("click", onCancel);
      confirmBtn.removeEventListener("click", onConfirm);
      overlay.removeEventListener("click", onBackdropClick);
      document.removeEventListener("keydown", onKeydown);
      resolve(result);
    }
    function onCancel() {
      close(false);
    }
    function onConfirm() {
      close(true);
    }
    function onBackdropClick(event) {
      if (event.target === overlay) close(false);
    }
    function onKeydown(event) {
      if (event.key === "Escape") close(false);
    }

    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    overlay.addEventListener("click", onBackdropClick);
    document.addEventListener("keydown", onKeydown);
  });
}

// cardStack CMS nav: the public nav's markup and behaviour with CMS links. Ids are page names,
// so a page leaves its own link out of its dropdown.
const CMS_NAV_ITEMS = {
  wlcms: { label: "CMS Home", href: "/cms/wlcms.html" },
  rinkRunner: { label: "Rink Runner", href: "/cms/rinkRunner.html" },
  createCardSet: { label: "New Card Set", href: "/cms/createCardSet.html" },
  pickCardSet: { label: "Edit a Card Set", href: "/cms/pickCardSet.html" },
  checklists: { label: "Manage Checklists", href: "/cms/checklists.html" },
  newWaxPack: { label: "New Wax Pack", href: "/cms/newWaxPack.html" },
  pickWaxPack: { label: "Edit a Wax Pack", href: "/cms/pickWaxPack.html" },
  newSportspick: { label: "New Figure", href: "/cms/newSportspick.html" },
  pickSportspick: { label: "Edit a Figure", href: "/cms/pickSportspick.html" },
  newMoneyWax: { label: "New Money Wax", href: "/cms/newMoneyWax.html" },
  pickMoneyWax: { label: "Edit Money Wax", href: "/cms/pickMoneyWax.html" },
  // Dark deploy: the new public page, behind the CMS login until it launches.
  whatsItWorth: { label: "Preview What's It Worth?", href: "/cms/whatsItWorth.html" },
  siteSearch: { label: "Preview Search", href: "/cms/siteSearch.html" },
  createBlogPost: { label: "New Blog Post", href: "/cms/createBlogPost.html" },
  pickBlog: { label: "Edit a Blog Post", href: "/cms/pickBlog.html" },
  smsAdmin: { label: "AMP SMS", href: "/cms/smsAdmin.html" },
  exit: { label: "Exit", href: "/" }
};

const CMS_NAV_GROUPS = {
  cards: { label: "Cards", items: ["createCardSet", "pickCardSet", "checklists"] },
  waxPacks: { label: "Wax Packs", items: ["newWaxPack", "pickWaxPack"] },
  sportspicks: { label: "Sports Picks", items: ["newSportspick", "pickSportspick"] },
  moneyWax: { label: "Money Wax", items: ["newMoneyWax", "pickMoneyWax", "whatsItWorth"] },
  blogs: { label: "Blogs", items: ["createBlogPost", "pickBlog"] },
  adminTools: { label: "Admin", items: ["smsAdmin"] }
};

const CMS_NAV_ORDER = ["wlcms", "cards", "waxPacks", "sportspicks", "moneyWax", "blogs", "adminTools", "rinkRunner", "siteSearch", "exit"];

function fetchCmsNav(pageName) {
  const cells = CMS_NAV_ORDER.filter(id => id !== pageName)
    .map(id => CMS_NAV_GROUPS[id]
      ? buildNavGroupCell(CMS_NAV_GROUPS[id], pageName, null, CMS_NAV_ITEMS)
      : buildNavCell(CMS_NAV_ITEMS[id]))
    .join("");
  document.getElementById("global-nav").innerHTML = `<table class="top-nav nav-table"><tr>${cells}</tr></table>`;
}
