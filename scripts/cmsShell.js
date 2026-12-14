/** cmsShell.js - the CardStack CMS left rail, built from CMS_RAIL on every shell page.
 * Each page calls renderCmsShell("<its page id>") from its load handler (no DOM work at load). */

// Groups of rail entries. `pages` lists the page ids an entry owns, so its edit and new pages mark it current.
const CMS_RAIL = [
  { items: [
    { label: "Dashboard", href: "/cms/wlcms.html", pages: ["wlcms"] }
  ] },
  { heading: "Content", items: [
    { label: "Card Sets", href: "/cms/pickCardSet.html", pages: ["pickCardSet", "setEdit", "createCardSet"] },
    { label: "Checklists", href: "/cms/checklists.html", pages: ["checklists", "uploadChecklist"] },
    { label: "Wax Packs", href: "/cms/pickWaxPack.html", pages: ["pickWaxPack", "waxPackEdit", "newWaxPack"] },
    { label: "Figures", href: "/cms/pickSportspick.html", pages: ["pickSportspick", "sportspickEdit", "newSportspick"] },
    { label: "Money Wax", href: "/cms/pickMoneyWax.html", pages: ["pickMoneyWax", "moneyWaxEdit", "newMoneyWax"] },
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

function cmsRailHtml(pageId) {
  return CMS_RAIL.map((group) => {
    const heading = group.heading ? `<p class="cms-rail-heading">${group.heading}</p>` : "";
    const links = group.items.map((item) => {
      const current = item.pages.includes(pageId) ? ' aria-current="page"' : "";
      return `<li><a href="${item.href}"${current}>${escapeHtml(item.label)}</a></li>`;
    }).join("");
    return `${heading}<ul class="cms-rail-list">${links}</ul>`;
  }).join("");
}

function renderCmsShell(pageId) {
  document.getElementById("cmsRail").innerHTML = cmsRailHtml(pageId);
}
