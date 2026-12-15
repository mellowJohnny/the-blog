/**
 * McFarlane's Garage (mcfarlanesGarage.html): one card per Sportspicks figure, in the Wax Museum's
 * three-up grid, oldest release first. Same card style as the museum's packs, with one face (figures don't flip).
 */

// The CMS's Figures pages load this file too and use these (cmsSportspicks.js).
const SPORTSPICK_GET_URL = "https://j35hpf8jb8.execute-api.us-east-2.amazonaws.com/prod"; // getSportspicks API
const SPORTSPICK_IMAGE_BASE = "https://s3.us-east-2.amazonaws.com/mellowjohnny.cc.files/img/sportspicks/";

// The "Chase!" sticker's 24-point star (fill and stroke come from styles.css).
const STARBURST_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><polygon points="50,0 59.3,15.2 75,6.7 75.5,24.5 93.3,25 84.8,40.7 100,50 84.8,59.3 93.3,75 75.5,75.5 75,93.3 59.3,84.8 50,100 40.7,84.8 25,93.3 24.5,75.5 6.7,75 15.2,59.3 0,50 15.2,40.7 6.7,25 24.5,24.5 25,6.7 40.7,15.2"/></svg>';

function garageEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** A player's last name (the name's last word), for sorting: "Wayne Gretzky" is "Gretzky". */
function figureLastName(figure) {
  return (figure.playerName || "").trim().split(/\s+/).pop();
}

/** Oldest release first, then series ("Series 2" before "Series 10"), then A to Z by last name, full name and variant. */
function sortFigures(figures) {
  const compare = (a, b) => (a || "").localeCompare(b || "", undefined, { sensitivity: "base", numeric: true });
  return [...figures].sort((a, b) =>
    a.releaseYear - b.releaseYear ||
    compare(a.series, b.series) ||
    compare(figureLastName(a), figureLastName(b)) ||
    compare(a.playerName, b.playerName) ||
    compare(a.variant, b.variant));
}

/** [label, value] rows for the caption, leaving out anything empty (notes are optional). A variant gets a starburst instead. */
function figureDetails(figure) {
  return [
    ["Series", figure.series],
    ["Released", figure.releaseYear],
    ["Notes", figure.notes]
  ].filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "");
}

function buildFigureCard(figure, index) {
  const item = garageEl("article", "wax-museum-item");
  const card = garageEl("div", "wax-museum-card");
  const front = garageEl("div", "wax-museum-face wax-museum-front");

  // The series as a navy band across the top, like the label on the figure's box (plain text: the name is the heading)
  if (figure.series && String(figure.series).trim()) front.appendChild(garageEl("p", "wax-museum-band", figure.series));

  // Comic-style "Chase!" starburst on the top corner; focusable so a tap shows the variant's name too
  if (figure.variant && String(figure.variant).trim()) {
    const burst = garageEl("span", "mcfarlanes-variant");
    burst.tabIndex = 0;
    const star = garageEl("span", "mcfarlanes-variant-star");
    star.innerHTML = STARBURST_SVG;
    star.append("Chase!");
    burst.append(star, garageEl("span", "mcfarlanes-variant-tip", figure.variant));
    front.appendChild(burst);
  }

  if (figure.image) {
    const img = garageEl("img", "wax-museum-img");
    // The first row is on screen at load: eager, the very first at high priority (the LCP). helper.js
    // Set before src, which starts the request.
    if (index >= lazyGridEagerCount()) img.loading = "lazy";
    if (index === 0) img.fetchPriority = "high";
    img.decoding = "async";
    img.alt = `${figure.playerName} McFarlane Sportspicks figure, ${figure.series}${figure.variant ? `, ${figure.variant}` : ""}`;
    img.width = 900;
    img.height = 1200;
    img.src = SPORTSPICK_IMAGE_BASE + encodeURIComponent(figure.image);
    // The photo is a button (the Wax Museum's flip-button style) that opens it full size; the "+" pill is the cue
    const zoom = garageEl("button", "wax-museum-flip mcfarlanes-zoom");
    zoom.type = "button";
    zoom.setAttribute("aria-label", `View a larger photo of ${figure.playerName}`);
    const plus = garageEl("span", "wax-museum-hint", "+");
    plus.setAttribute("aria-hidden", "true");
    zoom.append(img, plus);
    front.appendChild(zoom);
  } else {
    front.appendChild(garageEl("div", "wax-museum-noimg", "No image yet"));
  }

  const caption = garageEl("div", "wax-museum-caption");
  caption.appendChild(garageEl("h2", "wax-museum-name", figure.playerName));
  const list = garageEl("dl", "wax-museum-details");
  figureDetails(figure).forEach(([label, value]) => {
    const row = garageEl("div", label === "Notes" ? "wax-museum-detail wax-museum-detail-wide" : "wax-museum-detail");
    row.append(garageEl("dt", "", label), garageEl("dd", "", String(value)));
    list.appendChild(row);
  });
  caption.appendChild(list);
  front.appendChild(caption);

  card.appendChild(front);
  item.appendChild(card);
  return item;
}

// The full-size photo modal: the checklist modal's box and × button, built on first open like ticker.js's game modal.
const FIGURE_MODAL_HTML = `
  <dialog id="figureModal" class="checklist-modal-content figure-modal" closedby="any">
    <div class="checklist-modal-controls">
      <button type="button" class="checklist-modal-close" aria-label="Close" onclick="closeFigureModal()">&times;</button>
    </div>
    <img class="figure-modal-img" width="900" height="1200" alt="">
  </dialog>
`;

/** Shows a card's photo at its full 900 x 1200 (smaller if the screen is). Same file, so it's already loaded. */
function openFigureModal(zoomButton) {
  if (!document.getElementById("figureModal")) document.body.insertAdjacentHTML("beforeend", FIGURE_MODAL_HTML);
  const dialog = document.getElementById("figureModal");
  const cardImg = zoomButton.querySelector("img");
  const img = dialog.querySelector(".figure-modal-img");
  img.src = cardImg.currentSrc || cardImg.src;
  img.alt = cardImg.alt;
  dialog.setAttribute("aria-label", cardImg.alt);
  enableDialogLightDismiss(dialog); // helper.js: click-outside where closedby is missing (Safari)
  dialog.showModal();
}

function closeFigureModal() {
  document.getElementById("figureModal").close();
}

async function initMcfarlanesGarage() {
  const status = document.getElementById("mcfarlanesGarageStatus");
  const hideSpinner = showSpinner(); // helper.js
  try {
    // A plain request, so it matches the page's preload and uses the 30-minute cache (a new figure can take that long to show)
    const response = await fetch(SPORTSPICK_GET_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const figures = await response.json();
    if (!Array.isArray(figures) || !figures.length) {
      status.textContent = "No figures yet.";
      return;
    }
    const garage = document.getElementById("mcfarlanesGarage");
    renderLazyGrid(garage, sortFigures(figures), buildFigureCard); // helper.js
    // One listener for every card, including those the lazy grid adds later
    garage.addEventListener("click", (event) => {
      const zoom = event.target.closest(".mcfarlanes-zoom");
      if (zoom) openFigureModal(zoom);
    });
    status.textContent = "";
  } catch (error) {
    console.log("McFarlane's Garage load error:", error);
    status.textContent = "Couldn't load the figures. Please try again.";
  } finally {
    hideSpinner();
    document.getElementById("mcfarlanesGarage").setAttribute("aria-busy", "false"); // drops the space reserved while loading
  }
}
