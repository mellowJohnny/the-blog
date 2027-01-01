

/** Generic CMS form UI helpers shared by every create/update page:
 * TinyMCE setup and submit-button state feedback. Split from the old
 * cms.js monolith - see cmsBlog.js/cmsCardSet.js for the CRUD logic. */

/**
 * -------------------------------------------- TinyMCE GLOBAL config!
 *
 * This function is called from every CMS page, allowing for a single place to contol the WYSIWYG editor.
 * cardImageBlocks (card set create/edit pages only) adds the wrap and middle image buttons and the
 * Best of The Set Awards button (registerCardImageBlockButtons()); reviewStarter (createCardSet.html)
 * opens an empty editor with the review skeleton (reviewStarterHtml()).
 */

// Resolves with the editor once tinymce.init() finishes. Edit pages fetch
// their record in parallel, so populate code awaits this rather than
// assuming the editor already exists.
let resolveTinyEditorReady;
const tinyEditorReady = new Promise((resolve) => { resolveTinyEditorReady = resolve; });

// TinyMCE rewrites links relative to the editing page (/cms/...), so /reviews/x/ was saved as
// ../reviews/x/, which breaks on the /reviews/<slug>/ pages. These keep links root-relative.
const SITE_LINK_URLS = { relative_urls: false, remove_script_host: true };

// The "Best of The Set Awards" block every review ends with: its caption and a table of the most common
// awards, values blank. Plain editable content (rename, add or drop rows); the toolbar button inserts it.
const AWARDS_ROWS = ["Best Card:", "Worst Card:", "Best Goalie Card:", "Best Looking Rookie Card:"];
function awardsBlockHtml() {
  const rows = AWARDS_ROWS.map((label) => `<tr><td><strong>${label}</strong></td><td>&nbsp;</td></tr>`).join("");
  return `<p class="caption">Best of The Set Awards:</p><table class="card-table-style"><tbody>${rows}</tbody></table>`;
}

// A new review's starting body (createCardSet.html): room for the intro, the set review lead-in, the awards.
function reviewStarterHtml() {
  return `<p>&nbsp;</p><p class="caption">on to the set review...</p><p>&nbsp;</p>${awardsBlockHtml()}`;
}

// The starter's own text, so createCardSet() can refuse a body nobody has written in yet.
let reviewStarterText = null;

function initTinyEditor(selector = '#postBody', { cardImageBlocks = false, reviewStarter = false, width = 1000 } = {}) {
  // Card set pages swap the native image button/plugin for the two
  // custom ones above - no reason to offer both ways to insert an image.
  // (No 'noneditable' plugin needed - it 404s on this TinyMCE 8 build/
  // API key and isn't required anyway: a plain contenteditable="false"
  // attribute is honoured natively by the browser, and TinyMCE's core
  // getContent() already strips it - verified working without it.)
  const plugins = ['lists', 'link', 'code', 'autoresize'];
  if (!cardImageBlocks) plugins.push('image');

  const imageToolbarGroup = cardImageBlocks ? 'insertwrapimage insertmiddleimage insertawards' : 'image';
  const toolbar = `undo redo | styles | bold italic | alignleft aligncenter alignright alignjustify | outdent indent | bullist numlist | link ${imageToolbarGroup} lists code | wordcount`;

  tinymce.init({
    selector: selector,
    plugins: plugins,
    toolbar: toolbar,
    width,
    browser_spellcheck: true,
    // Right-click opens the browser's own menu (spelling suggestions)
    // instead of TinyMCE's link/image menu - those stay on the toolbar.
    contextmenu: false,
    min_height: 400, // The starting/minimum height
    // Grows with its content to about the window's height (read once), then scrolls inside
    max_height: Math.max(500, window.innerHeight - 140),
    ...SITE_LINK_URLS,
    // The editor frame has none of the site's CSS: show a "Fit in box" wrap image as the page draws it.
    content_style: "img.img-wrap-box { object-fit: contain; }",
    setup: cardImageBlocks ? registerCardImageBlockButtons : undefined
  }).then((editors) => {
    const editor = editors[0];
    if (reviewStarter && editor && !editor.getContent({ format: "text" }).trim()) {
      editor.setContent(reviewStarterHtml());
      reviewStarterText = editor.getContent({ format: "text" }).trim();
      editor.undoManager.clear(); // Undo shouldn't empty the starter back out
    }
    resolveTinyEditorReady(editor);
  });
}


// Inline editor for the Preview modal's review text (cmsCardSet.js).
// Text-only on purpose: the image picker and HTML-source dialog stay in the
// main editor. The toolbar docks in the modal and menus open inside it, or
// they would land behind the modal (z-index 9999).
function initPreviewEditor(target, { uiContainer, toolbarContainer }) {
  return tinymce.init({
    target,
    inline: true,
    fixed_toolbar_container: toolbarContainer,
    toolbar_persist: true,
    plugins: ['lists', 'link'],
    toolbar: 'undo redo | styles | bold italic | alignleft aligncenter alignright alignjustify | bullist numlist | link',
    menubar: false,
    ui_container: uiContainer,
    object_resizing: false,
    browser_spellcheck: true,
    contextmenu: false,
    ...SITE_LINK_URLS
  }).then((editors) => editors[0]);
}


/**
 * Registers the two card-review image-insert buttons on a TinyMCE
 * instance. Each opens the existing S3 image browser (cmsImageBrowser.js,
 * callback mode) then a small dialog for the remaining choices, and
 * inserts the picked image as one atomic, non-editable block
 * (contenteditable="false" + mceNonEditable) - stripEditorOnlyMarkup()
 * removes both before saving.
 */
function registerCardImageBlockButtons(editor) {
  editor.ui.registry.addButton('insertwrapimage', {
    icon: 'image',
    tooltip: 'Insert wrap image',
    onAction: () => {
      // A new upload is resized for its slot first (processCardSetImage(), cmsImageProcessor.js)
      openImageBrowser(null, (fileName, imageUrl) => openWrapImageDialog(editor, imageUrl), "img/cards/",
        (file) => processCardSetImage(file, "wrap"), "Choose the wrap image");
    }
  });

  editor.ui.registry.addButton('insertmiddleimage', {
    icon: 'image',
    tooltip: 'Insert middle image',
    onAction: () => {
      openImageBrowser(null, (fileName, imageUrl) => openMiddleImageDialog(editor, imageUrl), "img/cards/",
        (file) => processCardSetImage(file, "middle"), "Choose the middle image");
    }
  });

  editor.ui.registry.addButton('insertawards', {
    icon: 'table',
    tooltip: 'Insert Best of The Set Awards',
    onAction: () => editor.insertContent(awardsBlockHtml())
  });
}

function openWrapImageDialog(editor, imageUrl) {
  editor.windowManager.open({
    title: 'Insert Wrap Image',
    body: {
      type: 'panel',
      items: [
        { type: 'htmlpanel', html: `<img src="${imageUrl}" style="max-width:200px;max-height:120px;display:block;margin:0 auto 12px;">` },
        { type: 'selectbox', name: 'float', label: 'Float', items: [
          { value: 'left', text: 'Left' },
          { value: 'right', text: 'Right' }
        ] },
        // Named for the kind of logo rather than the shrink ratio these
        // map to on mobile (sm = 50%, md = 65%, desktop unaffected) -
        // the wide All-Star logos need the harder shrink, square
        // corporate marks don't. See .img-wrap-sm/md in styles.css.
        { type: 'selectbox', name: 'scale', label: 'Logo Type', items: [
          { value: 'sm', text: 'All-Star Logo' },
          { value: 'md', text: 'Corporate Logo' }
        ] },
        // On: .img-wrap-box keeps the 150x150 box and centres the image in it at its own shape (an oval logo).
        { type: 'checkbox', name: 'fitBox', label: 'Fit in box' },
        { type: 'input', name: 'alt', label: 'Alt Text' }
      ]
    },
    initialData: { float: 'left', scale: 'md', fitBox: false, alt: '' },
    buttons: [
      { type: 'cancel', text: 'Cancel' },
      { type: 'submit', text: 'Insert', primary: true }
    ],
    onSubmit: (api) => {
      const data = api.getData();
      // 150px is the wrap-image standard (Corporate Logo + img-wrap-md gives 97.5px on mobile). Inline rather
      // than a CSS class: each published image carries its own size, which a class would override.
      const box = data.fitBox ? " img-wrap-box" : "";
      const html = `<img class="img-wrap-${data.float} img-wrap-${data.scale}${box} mceNonEditable" contenteditable="false" style="width: 150px; height: 150px;" src="${imageUrl}" alt="${escapeHtml(data.alt)}">`;
      editor.insertContent(html);
      api.close();
    }
  });
}

function openMiddleImageDialog(editor, imageUrl) {
  editor.windowManager.open({
    title: 'Insert Middle Image',
    body: {
      type: 'panel',
      items: [
        { type: 'htmlpanel', html: `<img src="${imageUrl}" style="max-width:200px;max-height:120px;display:block;margin:0 auto 12px;">` },
        { type: 'input', name: 'alt', label: 'Alt Text' }
      ]
    },
    initialData: { alt: middleImageAltDefault() },
    buttons: [
      { type: 'cancel', text: 'Cancel' },
      { type: 'submit', text: 'Insert', primary: true }
    ],
    onSubmit: async (api) => {
      const data = api.getData();
      // width/height let the browser reserve the image's space before it loads (no layout shift).
      const size = await imageNaturalSize(imageUrl);
      const sizeAttrs = size ? ` width="${size.width}" height="${size.height}"` : "";
      const img = `<img class="card-middle-img mceNonEditable" contenteditable="false" src="${imageUrl}"${sizeAttrs} alt="${escapeHtml(data.alt)}">`;
      editor.insertContent(withPhoneSource(imageUrl, img)); // helper.js: phones get the image's phone copy
      api.close();
    }
  });
}

// The image's real pixel size, or null if it can't be loaded within 10 seconds.
function imageNaturalSize(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), 10000);
    img.onload = () => { clearTimeout(timer); resolve({ width: img.naturalWidth, height: img.naturalHeight }); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url;
  });
}

// Middle images saved before the dialog recorded a size have none. Fill them in
// as a set opens (a kept width gets a proportional height); Update then saves them.
async function fillMiddleImageSizes(editor) {
  const missing = [...editor.getBody().querySelectorAll("img.card-middle-img")]
    .filter((img) => !img.getAttribute("width") || !img.getAttribute("height"));
  for (const img of missing) {
    const size = await imageNaturalSize(img.getAttribute("src"));
    if (!size) continue;
    const width = parseInt(img.getAttribute("width"), 10) || size.width;
    const height = Math.round(width * size.height / size.width);
    // ignore(): not an undo step, so Ctrl+Z can't strip it again.
    editor.undoManager.ignore(() => {
      editor.dom.setAttrib(img, "width", width);
      editor.dom.setAttrib(img, "height", height);
    });
  }
}

// Strips the noneditable-block markers registerCardImageBlockButtons()
// adds (contenteditable="false", the mceNonEditable class) - these make
// a freshly-inserted image behave as one atomic unit while editing, but
// must never reach the stored postBody or the public site.
function stripEditorOnlyMarkup(html) {
  return html
    .replace(/\s+contenteditable="false"/g, "")
    .replace(/\s*\bmceNonEditable\b/g, "");
}

// Generic "Cancel" handler for setEdit.html/blogEdit.html - warns that
// unsaved changes will be lost (same red cmsConfirm() modal used for
// Delete), then navigates to the given picker page only if confirmed.
async function cmsCancelEdit(redirectTo) {
  const ok = await cmsConfirm("Any unsaved changes will be lost. Leave this page?");
  if (ok) {
    window.location.href = redirectTo;
  }
}

// A search field with a suggestion list (.checklist-typeahead-*): arrow keys, Enter, Escape, list clicks and
// click-outside. search(query) resolves the matches, label(match) gives their text, onPick(match) takes a choice;
// onType(query) runs on every keystroke. Used by the card set form's wax pack and checklist fields.
function initCmsTypeahead({ input, list, search, label, onPick, onType = () => {}, minLength = 2 }) {
  let matches = [];
  let active = -1;
  const render = (found) => {
    matches = found;
    active = -1;
    list.replaceChildren(...found.map((match, i) => {
      const li = document.createElement("li");
      li.className = "checklist-typeahead-suggestion";
      li.setAttribute("role", "option");
      li.id = `${list.id}-${i}`;
      li.dataset.index = i;
      li.textContent = label(match);
      return li;
    }));
    list.style.display = found.length ? "block" : "none";
  };
  const hide = () => render([]);
  const move = (delta) => {
    if (matches.length === 0) return;
    active = (active + delta + matches.length) % matches.length;
    list.querySelectorAll(".checklist-typeahead-suggestion").forEach((el, i) => el.classList.toggle("active", i === active));
    document.getElementById(`${list.id}-${active}`)?.scrollIntoView({ block: "nearest" });
  };
  const pick = (match) => { hide(); onPick(match); };

  input.addEventListener("input", async () => {
    const query = input.value.trim().toLowerCase();
    onType(query);
    if (query.length < minLength) return hide();
    const found = await search(query);
    if (input.value.trim().toLowerCase() === query) render(found);   // unless the field moved on while it loaded
  });
  input.addEventListener("keydown", (e) => {
    if (list.style.display !== "block") return;
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(matches[active]); }
    else if (e.key === "Escape") hide();
  });
  list.addEventListener("click", (e) => {
    const li = e.target.closest(".checklist-typeahead-suggestion");
    if (li) pick(matches[Number(li.dataset.index)]);
  });
  document.addEventListener("click", (e) => {
    if (list.style.display === "block" && !input.contains(e.target) && !list.contains(e.target)) hide();
  });
}

//************* Helper functions to change CMS Submit state *************

    // Change the submit button colour & text on Submit, remembering its own label for the reset
    function cmsButtonSubmit() {
        const button = document.getElementById('cmsSubmitButton');
        button.dataset.label ||= button.innerHTML.trim();
        button.style.backgroundColor = "#36a5e6";
        button.innerHTML = "Crossing Fingers...";
    }

    // Post-Submit - change the CREATE submit button colour & text back to initial state
    function cmsCreateButtonReset() {
        setTimeout(changeMeBack, 1500);
    }

    function changeMeBack(){
        const button = document.getElementById('cmsSubmitButton');
        button.style.backgroundColor = "";
        button.innerHTML = button.dataset.label;
    }

    // Post-Submit - change the UPDATE submit button colour & text back to initial state,
    function cmsUpdateButtonReset() {
        setTimeout(changeMeBack, 1500);
    }

// --- SEO "Generate" buttons (createCardSet.html / setEdit.html) ---
// Each fills its field from the set's own form values, except the description,
// which Claude writes from the review (see generateSeoDescription).
// A field that already has text asks first.

const SEO_DESCRIPTION_API_URL = "https://1el471sn04.execute-api.us-east-2.amazonaws.com/prod"; // generateSeoDescription API

function seoFormValue(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : "";
}

// "1991-92 Stadium Club" + maker Topps -> "1991-92 Topps Stadium Club Hockey".
function seoSetLabel() {
  const setName = seoFormValue("setName");
  const mfg = seoFormValue("mfg");
  const match = setName.match(/^(\d{4}-\d{2})\s+(.+)$/);
  const brandedSet = /mcdonald|tim hortons/i.test(setName);
  let label = setName;
  if (match && mfg && !brandedSet && !match[2].toLowerCase().includes(mfg.toLowerCase())) {
    label = `${match[1]} ${mfg} ${match[2]}`;
  }
  return /hockey/i.test(label) ? label : `${label} Hockey`;
}

function seoInsertNames() {
  return seoFormValue("subsets").split(",").map((name) => name.trim())
    .filter((name) => name && !/^(none|n\/a)$/i.test(name));
}

// Base sentence, then each extra only if it still fits in 160 characters.
function buildSeoDescription() {
  const size = seoFormValue("size");
  const stars = seoFormValue("stars");
  const inserts = seoInsertNames();
  const editor = typeof tinymce !== "undefined" ? tinymce.get("postBody") : null;
  const firstParagraph = editor
    ? editor.getContent({ format: "text" }).split(/\n+/).map((line) => line.trim()).find(Boolean) || ""
    : "";
  const firstSentence = (firstParagraph.match(/^.+?[.!?](?=\s|$)/) || [""])[0];

  const facts = [];
  if (size && inserts.length) facts.push(`${size} cards. Inserts: ${inserts.join(", ")}.`);
  if (size) facts.push(`${size} cards.`);
  if (!size && inserts.length) facts.push(`Inserts: ${inserts.join(", ")}.`);

  let text = `${seoSetLabel()} card set review.`;
  [facts, stars ? [`Rating: ${stars}/5.`] : [], firstSentence ? [firstSentence] : []].forEach((options) => {
    const fit = options.find((option) => (text + " " + option).length <= 160);
    if (fit) text += " " + fit;
  });
  return truncateAtWord(text, 160);
}

function buildSeoKeywords() {
  const setName = seoFormValue("setName");
  const year = (setName.match(/^\d{4}(-\d{2})?/) || [""])[0];
  const terms = [seoSetLabel(), year && `${year} hockey cards`, seoFormValue("mfg"),
    setName && `${setName} checklist`, "junk wax hockey", ...seoInsertNames()];
  const seen = new Set();
  return terms.filter((term) => term && !seen.has(term.toLowerCase()) && seen.add(term.toLowerCase()))
    .slice(0, 12).join(", ");
}

function buildSeoSlug() {
  return seoFormValue("setName").toLowerCase().replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// The slug becomes the review's address (/reviews/<slug>/), so it must be
// present and URL-safe: lowercase words joined by single hyphens.
function seoSlugProblem(slug) {
  if (!slug || !slug.trim()) return "Page address is required.";
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug.trim())) {
    return "Page address can only use lowercase letters, numbers and single hyphens - click Generate.";
  }
  return "";
}

async function fillSeoField(fieldId, build) {
  if (!seoFormValue("setName")) {
    await cmsAlert("Enter the set name first - the generators build from the set's own details.");
    return;
  }
  const field = document.getElementById(fieldId);
  const value = build();
  if (field.value.trim() && field.value.trim() !== value) {
    if (!(await cmsConfirm(`Replace the current text in this field with this generated version?\n\n${value}`))) return;
  }
  field.value = value;
  field.dispatchEvent(new Event("input")); // so the field's own listeners (counter, address hint) see it
  updateSeoCharCounts();
}

// No title generator: a blank SEO Title gets the build's automatic one (reviewPageTitle(), helper.js).
function seoReviewText() {
  const editor = typeof tinymce !== "undefined" ? tinymce.get("postBody") : null;
  return editor ? editor.getContent({ format: "text" }).trim() : "";
}

// Asks Claude (via the Lambda) to read the review and write the description.
async function requestSeoDescription(reviewText) {
  const response = await fetch(SEO_DESCRIPTION_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": await getAuthToken() },
    body: JSON.stringify({
      setName: seoFormValue("setName"), mfg: seoFormValue("mfg"), size: seoFormValue("size"),
      stars: seoFormValue("stars"), subsets: seoInsertNames().join(", "), reviewText
    })
  });
  const data = await response.json();
  if (!response.ok || !data.description) throw new Error(data.error || `HTTP ${response.status}`);
  return data.description;
}

// Falls back to the basic generated text, and says so, when Claude can't be used.
async function generateSeoDescription() {
  if (!seoFormValue("setName")) return fillSeoField("seoMetaDesc", buildSeoDescription);

  const button = document.querySelector('[onclick="generateSeoDescription()"]');
  const label = button.querySelector(".seo-generate-label");
  const reviewText = seoReviewText();
  let description = "";
  let fallbackReason = "";

  if (!SEO_DESCRIPTION_API_URL) {
    description = buildSeoDescription();
  } else if (!reviewText) {
    fallbackReason = "Write the review first so Claude has something to read. The basic description was used instead.";
  } else {
    button.disabled = true;
    label.textContent = "Generating...";
    button.setAttribute("aria-label", "Generating with Claude");
    try {
      description = await requestSeoDescription(reviewText);
    } catch (error) {
      console.log("SEO description error:", error);
      fallbackReason = "Claude couldn't write the description, so the basic one was used instead.";
    } finally {
      button.disabled = false;
      label.textContent = "Claude";
      button.setAttribute("aria-label", "Generate with Claude");
    }
  }

  if (fallbackReason) {
    description = buildSeoDescription();
    await cmsAlert(fallbackReason);
  }
  return fillSeoField("seoMetaDesc", () => description);
}
function generateSeoKeywords() { return fillSeoField("seoTags", buildSeoKeywords); }
function generateSeoSlug() { return fillSeoField("seoURLSlug", buildSeoSlug); }

// Grows or shrinks a textarea to exactly fit its text (borders included). A
// hidden box measures 0, so it keeps its CSS height until it can be measured.
function autosizeTextarea(box) {
  box.style.height = "auto";
  if (box.scrollHeight) box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
}

// "142 / 160": the description's length against the most a search result shows. Also refits
// the multi-line boxes, since every programmatic fill comes through here.
function updateSeoCharCounts() {
  ["seoMetaDesc", "seoTags"].forEach((id) => {
    const box = document.getElementById(id);
    if (box) autosizeTextarea(box);
  });
  [["seoMetaDesc", 160]].forEach(([id, max]) => {
    const input = document.getElementById(id);
    if (input) updateCharCount(input, max);
  });
}

// "87 / 110" in the field's #<id>Count span, red once past the limit. A soft limit: nothing stops the save.
function updateCharCount(input, max) {
  const counter = document.getElementById(`${input.id}Count`);
  if (!counter) return;
  counter.textContent = `${input.value.length} / ${max}`;
  counter.classList.toggle("char-count-over", input.value.length > max);
}

/** Gives a form field a live counter against a soft limit (the limit is kept on the field for refreshCharCounts()). */
function initCharCount(id, max) {
  const input = document.getElementById(id);
  if (!input) return;
  input.dataset.softMax = max;
  input.addEventListener("input", () => updateCharCount(input, max));
  updateCharCount(input, max);
}

/** Re-counts every counted field, after code fills a form (setting .value fires no input event). */
function refreshCharCounts() {
  document.querySelectorAll("[data-soft-max]").forEach((input) => updateCharCount(input, Number(input.dataset.softMax)));
}

document.addEventListener("DOMContentLoaded", () => {
  const metaDesc = document.getElementById("seoMetaDesc");
  if (metaDesc) metaDesc.addEventListener("input", updateSeoCharCounts);
  // The multi-line boxes are for room, not line breaks: Enter is blocked and a
  // pasted break becomes a space, so a meta tag never contains one.
  const lineBreaks = /\s*[\r\n]+\s*/g;
  ["seoMetaDesc", "seoTags"].forEach((id) => {
    const box = document.getElementById(id);
    if (!box) return;
    box.addEventListener("keydown", (event) => { if (event.key === "Enter") event.preventDefault(); });
    box.addEventListener("input", () => {
      if (/[\r\n]/.test(box.value)) {
        const caret = box.value.slice(0, box.selectionStart).replace(lineBreaks, " ").length;
        box.value = box.value.replace(lineBreaks, " ");
        box.setSelectionRange(caret, caret);
      }
      updateSeoCharCounts();
    });
  });
});

// Middle images are shots of the set's cards, so alt can start from the set.
function middleImageAltDefault() {
  const year = seoFormValue("year");
  const mfg = seoFormValue("mfg");
  return year && mfg ? `Vintage hockey cards from the ${year} ${mfg} set` : "";
}
