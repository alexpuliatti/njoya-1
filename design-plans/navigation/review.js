import { menu, studies, sections } from "./menus.js";
const $ = (s) => document.querySelector(s);
const overview = $("#overview"),
  preview = $("#preview"),
  frame = $("#site"),
  device = $("#device");
const live = $("#live"),
  switches = $("#switcher"),
  bar = $("#review");
const modeButtons = document.querySelectorAll("[data-device]");
let selected = -1,
  liveMenu = null,
  page = "/work/",
  lastLaunch,
  listener,
  observer,
  lastScroll = 0;
const indexOf = (path) =>
  sections.findIndex(([, route]) => path.startsWith(route));
const hash = (index, path) => "#" + studies[index][0] + path;
const go = (index, section) => open(index, sections[section][1]);
const pad = (i) => String(i + 1).padStart(2, "0");

function setWidth(phone) {
  document.body.classList.toggle("phone", phone);
  for (const button of modeButtons)
    button.setAttribute(
      "aria-pressed",
      String((button.dataset.device === "phone") === phone),
    );
}
for (const button of modeButtons)
  button.onclick = () => setWidth(button.dataset.device === "phone");
setWidth(false);

studies.forEach(([id, title], i) => {
  const panel = document.createElement("article");
  panel.className = "specimen";
  panel.innerHTML =
    '<h2><a class="open" href="#' +
    id +
    '/work/"><b>' +
    pad(i) +
    "</b>" +
    title +
    '<svg aria-hidden="true"><use href="#arrow"/></svg></a></h2><div class="mount"></div>';
  $("#studies").append(panel);
  const titleLink = panel.querySelector(".open");
  panel.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    lastLaunch = titleLink;
    open(i, "/work/");
  });
  menu(i, panel.querySelector(".mount"), (variant, section) => {
    lastLaunch = titleLink;
    go(variant, section);
  });
  const button = document.createElement("button");
  button.title = pad(i) + "  " + title;
  button.textContent = pad(i);
  button.setAttribute("aria-label", title);
  button.onclick = () => open(i, page);
  switches.append(button);
});

function setPage(path) {
  page = path;
  liveMenu?.select(indexOf(path));
  history.replaceState(null, "", hash(selected, path));
}
function visit(path) {
  if (frame.contentWindow.location.pathname === path) {
    frame.contentWindow.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  // Delegate to the real portfolio router when its section links are present.
  const link = [
    ...frame.contentDocument.querySelectorAll(
      ".studio-navigation a,.header-navigation a,.wordmark,.viewer-logo",
    ),
  ].find((a) => a.pathname === path);
  if (link) link.click();
  else frame.contentWindow.location.replace(path);
}
function open(index, path) {
  const opening = preview.hidden;
  if (opening) {
    lastScroll = scrollY;
    overview.hidden = true;
    preview.hidden = false;
    history.pushState(null, "", hash(index, path));
  }
  if (index !== selected) {
    selected = index;
    liveMenu?.destroy();
    liveMenu = menu(index, live, go, indexOf(path));
    $(".current").textContent = studies[index][1];
    document.title = studies[index][1] + " · Njoya Studios";
    [...switches.children].forEach((el, i) =>
      el.setAttribute("aria-pressed", String(i === index)),
    );
  }
  const changed = path !== page;
  setPage(path);
  if (opening || changed) visit(path);
  if (opening && lastLaunch?.matches(":focus-visible"))
    live.querySelector("a[aria-current]")?.focus({ preventScroll: true });
}
function cleanView(clean) {
  bar.hidden = clean;
  $("#restore").hidden = !clean;
}
function close() {
  if (preview.hidden) return;
  selected = -1;
  observer?.disconnect();
  listener?.abort();
  liveMenu?.destroy();
  liveMenu = null;
  device.removeAttribute("data-modal");
  live.inert = false;
  cleanView(false);
  preview.hidden = true;
  overview.hidden = false;
  frame.contentWindow.location.replace("about:blank");
  history.replaceState(null, "", location.pathname);
  document.title = "Navigation studies · Njoya Studios";
  scrollTo(0, lastScroll);
  lastLaunch?.focus({ preventScroll: true });
}
function shortcut(e) {
  if (
    e.defaultPrevented ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target.closest?.("input,textarea,select,[contenteditable]")
  )
    return;
  if (
    !preview.hidden &&
    frame.contentDocument?.querySelector(
      "dialog[open],details.section-menu[open]",
    )
  )
    return;
  if (e.key === "Escape") {
    if (bar.hidden) cleanView(false);
    else close();
  }
  if (/^[1-6]$/.test(e.key)) {
    e.preventDefault();
    open(Number(e.key) - 1, preview.hidden ? "/work/" : page);
  }
}
function connect() {
  if (preview.hidden || frame.contentWindow.location.href === "about:blank")
    return;
  observer?.disconnect();
  listener?.abort();
  listener = new AbortController();
  const doc = frame.contentDocument;
  let previousPath;
  const sync = () => {
    if (preview.hidden) return;
    const modal = !!doc.querySelector("dialog[open]");
    if (modal !== live.inert) {
      live.inert = modal;
      device.toggleAttribute("data-modal", modal);
    }
    const here = frame.contentWindow.location.pathname;
    if (here !== previousPath) {
      previousPath = here;
      setPage(here);
    }
  };
  sync();
  observer = new MutationObserver(sync);
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["open", "aria-current"],
  });
  doc.addEventListener("keydown", shortcut, { signal: listener.signal });
  doc.addEventListener("submit", (e) => e.preventDefault(), {
    capture: true,
    signal: listener.signal,
  });
}
frame.addEventListener("load", connect);
$("#all").onclick = close;
$("#home").onclick = () => open(selected, "/");
$("#full").onclick = () => cleanView(true);
$("#restore").onclick = () => cleanView(false);
document.addEventListener("keydown", shortcut);
function restore() {
  const [, id, path] =
    location.hash.match(/^#([a-z]+)(\/[a-z0-9\/-]*)?$/) || [];
  const choice = studies.findIndex(([key]) => key === id);
  if (choice === -1) {
    close();
    return;
  }
  const target =
    path && /^\/(?:work|lab|products|about|$)/.test(path) ? path : "/work/";
  open(choice, target.endsWith("/") ? target : target + "/");
}
addEventListener("hashchange", restore);
restore();
