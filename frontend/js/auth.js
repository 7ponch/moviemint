import "./select.js";
import { LANGUAGES, lang, setLang, startTranslator, translateMessage } from "./i18n.js";
import { themeVars } from "./themes.js";
import { api, getToken, setToken, clearToken } from "./api.js";

let currentUserPromise = null;

export function getCurrentUser() {
  if (!getToken()) return Promise.resolve(null);
  if (!currentUserPromise) {
    currentUserPromise = api.me().catch(() => {
      clearToken();
      return null;
    });
  }
  return currentUserPromise;
}

export function resetCurrentUser() {
  currentUserPromise = null;
}

export function logout() {
  clearToken();
  resetCurrentUser();
  window.location.href = "index.html";
}

export async function requireLogin() {
  const user = await getCurrentUser();
  if (!user) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `login.html?next=${next}`;
  }
  return user;
}

const PREFS_KEY = "moviemint_prefs";
const THEME_KEY = "moviemint_theme"; // resolved CSS variables, read by theme-boot.js before first paint

/* Paint a theme: CSS variables go inline on <html>, so they beat the stylesheet defaults. */
export function paintTheme(themeId, accentId = "auto") {
  const { id, dark, vars } = themeVars(themeId, accentId);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.dataset.bg = id;
  root.dataset.theme = dark ? "dark" : "light";
  root.dataset.accent = accentId;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--chrome"]);
  return { dark, vars };
}

export function applyPrefs(prefs) {
  const root = document.documentElement;
  const painted = paintTheme(prefs.background || "mint", prefs.accent || "auto");
  if (prefs.reduce_motion) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  // "auto" follows the device, so let theme-boot re-resolve it instead of caching one result
  if (prefs.background === "auto") localStorage.removeItem(THEME_KEY);
  else localStorage.setItem(THEME_KEY, JSON.stringify(painted));
}

let settingsPromise = null;
export function getSettings() {
  if (!settingsPromise) settingsPromise = getCurrentUser().then((u) => (u ? api.getSettings() : null));
  return settingsPromise;
}

export function avatarHtml(user, cls = "avatar") {
  const letter = escapeHtml((user?.username || "?").slice(0, 1).toUpperCase());
  if (user?.avatar_url) return `<img class="${cls}" src="${escapeHtml(user.avatar_url)}" alt="" data-letter="${letter}">`;
  return `<span class="${cls}" aria-hidden="true">${letter}</span>`;
}

/* An avatar link that is not a picture (or no longer exists) falls back to the first letter of the name. */
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || img.dataset.letter === undefined) return;
  const span = document.createElement("span");
  span.className = img.className;
  span.setAttribute("aria-hidden", "true");
  span.textContent = img.dataset.letter;
  img.replaceWith(span);
}, true);

/* Resolves true when the URL really loads as an image. */
export function imageLoads(url, timeout = 8000) {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (ok) => { clearTimeout(timer); img.onload = img.onerror = null; resolve(ok); };
    const timer = setTimeout(() => done(false), timeout);
    img.onload = () => done(img.naturalWidth > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}

/* The rail shows a few groups; pages inside a group are reached through tabs at the top of the page. */
const NAV = [
  { icon: "home", label: "Home", pages: [{ href: "index.html", label: "Home" }] },
  { icon: "film", label: "Watch", pages: [
    { href: "catalog.html", label: "Movies" },
    { href: "series.html", label: "Series" },
    { href: "tonight.html", label: "Tonight", auth: true },
    { href: "calendar.html", label: "Calendar" },
    { href: "people.html", label: "People" },
  ] },
  { icon: "bookmark", label: "My shelf", pages: [
    { href: "watchlist.html", label: "Watchlist", auth: true },
    { href: "playlists.html", label: "Playlists" },
    { href: "diary.html", label: "Diary", auth: true },
  ] },
  { icon: "users", label: "Friends", pages: [
    { href: "feed.html", label: "Feed", auth: true },
    { href: "leaderboard.html", label: "Leaderboard" },
  ] },
];

function navGroups(user) {
  return NAV.map((g) => ({ ...g, pages: g.pages.filter((p) => !p.auth || user) })).filter((g) => g.pages.length);
}

function renderSubnav(group, here, icon) {
  const main = document.querySelector("main");
  // detail views (series.html?id=…) keep their full-bleed hero, so no tabs there
  if (!group || group.pages.length < 2 || !main || new URLSearchParams(location.search).has("id")) return;
  const nav = document.createElement("nav");
  nav.className = "subnav";
  nav.setAttribute("aria-label", group.label);
  nav.innerHTML = `<span class="subnav__group">${icon(group.icon, "icon icon--sm")}${group.label}</span>
    <div class="segmented subnav__tabs">${group.pages.map((p) => `
      <a href="${p.href}"${p.href === here ? ' aria-current="page"' : ""}>${p.label}</a>`).join("")}</div>`;
  main.prepend(nav);
}

function currentPage() {
  const file = window.location.pathname.split("/").pop() || "index.html";
  return file;
}

export async function renderHeader() {
  const header = document.getElementById("site-header");
  if (!header) return;
  const { icon, logoFull, logoMark } = await import("./icons.js");
  const user = await getCurrentUser();
  const here = currentPage();
  const isHere = (href) => (href === here ? ' aria-current="page"' : "");
  document.body.classList.add("page");

  const rail = document.createElement("aside");
  rail.className = "rail";
  rail.setAttribute("aria-label", "Main");
  const groups = navGroups(user);
  const group = groups.find((g) => g.pages.some((p) => p.href === here));
  const groupHere = (g) => (g === group ? ' aria-current="page"' : "");
  rail.innerHTML = `
    <a class="rail__logo" href="index.html" aria-label="MovieMint home">${logoMark()}</a>
    ${groups.map((g) => `
      <a class="rail__item" href="${g.pages[0].href}"${groupHere(g)}>${icon(g.icon)}<span class="tip">${g.label}</span></a>`).join("")}
    <div class="rail__spacer"></div>
    ${user?.role === "admin" ? `<a class="rail__item" href="admin.html"${isHere("admin.html")}>${icon("shield")}<span class="tip">Admin</span></a>` : ""}
    ${user ? `<a class="rail__item" href="settings.html"${isHere("settings.html")}>${icon("settings")}<span class="tip">Settings</span></a>
      <button type="button" class="rail__item" data-logout>${icon("logout")}<span class="tip">Log out</span></button>` : ""}`;
  document.body.prepend(rail);

  const title = document.body.dataset.title || document.title.split(" — ")[0];
  header.className = "topbar";
  header.innerHTML = `
    <button type="button" class="topbar__burger" aria-label="Menu" aria-controls="drawer" aria-expanded="false">${icon("menu")}</button>
    <a class="topbar__brand" href="index.html" aria-label="MovieMint home">${logoFull()}</a>
    <form class="topbar__search" action="search.html" role="search">
      ${icon("search", "icon icon--sm")}
      <label class="sr-only" for="top-search">Search</label>
      <input id="top-search" name="q" type="search" placeholder="Search movies, people, playlists" autocomplete="off">
    </form>
    <div class="topbar__title" id="topbar-title">${here === "index.html" ? logoFull() : escapeHtml(title)}</div>
    <div class="topbar__right">
      <div class="lang-switch">
        <button type="button" class="lang-switch__btn" id="lang-btn" aria-haspopup="true" aria-expanded="false" aria-label="Language">${icon("globe", "icon icon--sm")}<span>${lang() === "kk" ? "KZ" : lang().toUpperCase()}</span></button>
        <ul class="lang-switch__menu" id="lang-menu" hidden>${Object.entries(LANGUAGES).map(([code, name]) => `
          <li><button type="button" data-lang="${code}" aria-current="${code === lang()}">${name}</button></li>`).join("")}</ul>
      </div>
      ${user
        ? `<a class="xp-pill" href="leaderboard.html" title="${user.level.xp} XP"><b>Lv ${user.level.level}</b> ${escapeHtml(user.level.rank)}</a>
           <a class="bell" id="nav-bell" href="notifications.html" aria-label="Notifications">${icon("bell")}</a>
           <a href="profile.html" aria-label="Your profile">${avatarHtml(user)}</a>`
        : `<nav class="auth-links"><a href="login.html">Log in</a><a href="register.html" class="btn btn--sm btn--primary">Sign up</a></nav>`}
    </div>`;
  const q = new URLSearchParams(window.location.search).get("q");
  if (here === "search.html" && q) header.querySelector("#top-search").value = q;

  const tabbar = document.createElement("nav");
  tabbar.className = "tabbar";
  tabbar.setAttribute("aria-label", "Main");
  const byIcon = Object.fromEntries(groups.map((g) => [g.icon, g]));
  const tabs = [
    { href: "index.html", icon: "home", label: "Home", group: byIcon.home },
    { href: "catalog.html", icon: "film", label: "Watch", group: byIcon.film },
    { href: "search.html", icon: "search", label: "Search" },
    { href: byIcon.bookmark.pages[0].href, icon: "bookmark", label: "My shelf", group: byIcon.bookmark },
    user
      ? { href: "profile.html", icon: "user", label: "Me" }
      : { href: "login.html", icon: "user", label: "Log in" },
  ];
  tabbar.innerHTML = tabs.map((t) => `
    <a href="${t.href}"${t.group ? groupHere(t.group) : isHere(t.href)}>${icon(t.icon)}<span>${t.label}</span></a>`).join("");
  document.body.append(tabbar);
  renderSubnav(group, here, icon);
  setupDrawer({ groups, user, isHere, icon, logoFull, burger: header.querySelector(".topbar__burger") });

  document.querySelectorAll("[data-logout]").forEach((b) => b.addEventListener("click", logout));
  const langBtn = document.getElementById("lang-btn");
  const langMenu = document.getElementById("lang-menu");
  langBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    langMenu.hidden = !langMenu.hidden;
    langBtn.setAttribute("aria-expanded", String(!langMenu.hidden));
  });
  document.addEventListener("click", () => { langMenu.hidden = true; langBtn.setAttribute("aria-expanded", "false"); });
  langMenu.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b) return;
    if (user) await api.updateSettings({ language: b.dataset.lang }).catch(() => {});
    setLang(b.dataset.lang);
  });
  document.querySelectorAll("[data-logo]").forEach((el) => { el.innerHTML = logoFull(); });
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 4);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (user) {
    api.unreadCount().then(({ unread }) => {
      const bell = document.getElementById("nav-bell");
      if (bell && unread) bell.dataset.count = unread > 99 ? "99+" : unread;
    }).catch(() => {});
    getSettings().then((prefs) => {
      if (!prefs) return;
      applyPrefs(prefs);
      // A language picked on this device wins and is saved to the account;
      // a device that never picked one follows the account.
      if (prefs.language && prefs.language !== lang()) {
        if (localStorage.getItem("moviemint_lang")) api.updateSettings({ language: lang() }).catch(() => {});
        else setLang(prefs.language);
      }
    }).catch(() => {});
  }
}

// Below the rail breakpoint the sidebar lives in a drawer: opened by the burger,
// by pushing the mouse against the left edge, or by swiping in from the left edge.
const DRAWER_MQ = window.matchMedia("(max-width: 760px)");
const EDGE_PX = 8;
const SWIPE_EDGE_PX = 28;
const SWIPE_MIN_PX = 60;

function setupDrawer({ groups, user, isHere, icon, logoFull, burger }) {
  const link = (href, label, ico) => `<a class="drawer__link" href="${href}"${isHere(href)}>${ico ? icon(ico) : ""}<span>${label}</span></a>`;
  const drawer = document.createElement("aside");
  drawer.className = "drawer";
  drawer.id = "drawer";
  drawer.setAttribute("aria-label", "Main");
  drawer.inert = true;
  drawer.innerHTML = `
    <div class="drawer__head">
      <a class="drawer__brand" href="index.html" aria-label="MovieMint home">${logoFull()}</a>
      <button type="button" class="drawer__close" aria-label="Close menu">${icon("x")}</button>
    </div>
    <nav class="drawer__nav">${groups.map((g) => g.pages.length === 1
      ? link(g.pages[0].href, g.label, g.icon)
      : `<p class="drawer__group">${icon(g.icon, "icon icon--sm")}${g.label}</p>
         ${g.pages.map((p) => link(p.href, p.label)).join("")}`).join("")}
    </nav>
    ${user ? `<div class="drawer__foot">
      ${user.role === "admin" ? link("admin.html", "Admin", "shield") : ""}
      ${link("settings.html", "Settings", "settings")}
      <button type="button" class="drawer__link" data-logout>${icon("logout")}<span>Log out</span></button>
    </div>` : ""}`;
  const backdrop = document.createElement("div");
  backdrop.className = "drawer-backdrop";
  document.body.append(backdrop, drawer);

  let openedByHover = false;
  const isOpen = () => drawer.classList.contains("is-open");
  function setOpen(open, byHover = false) {
    if (open === isOpen()) return;
    openedByHover = open && byHover;
    drawer.classList.toggle("is-open", open);
    backdrop.classList.toggle("is-open", open);
    document.documentElement.classList.toggle("drawer-open", open);
    drawer.inert = !open;
    burger?.setAttribute("aria-expanded", String(open));
    if (open && !byHover) drawer.querySelector(".drawer__close").focus({ preventScroll: true });
    if (!open && !byHover && drawer.contains(document.activeElement)) burger?.focus({ preventScroll: true });
  }

  burger?.addEventListener("click", () => setOpen(!isOpen()));
  drawer.querySelector(".drawer__close").addEventListener("click", () => setOpen(false));
  backdrop.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) setOpen(false); });
  DRAWER_MQ.addEventListener("change", () => setOpen(false));

  document.addEventListener("mousemove", (e) => {
    if (DRAWER_MQ.matches && !isOpen() && e.clientX <= EDGE_PX) setOpen(true, true);
  }, { passive: true });
  drawer.addEventListener("mouseleave", () => { if (openedByHover) setOpen(false); });

  let touch = null;
  document.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    touch = e.touches.length === 1 && DRAWER_MQ.matches && (isOpen() || t.clientX <= SWIPE_EDGE_PX)
      ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    setOpen(dx > 0);
  }, { passive: true });
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function showError(el, err) {
  el.textContent = err ? translateMessage(err.message || String(err)) : "";
  el.hidden = !err;
}

function nextUrl() {
  const next = new URLSearchParams(window.location.search).get("next");
  // Only same-site paths: "/x" is fine, but "//host" and "/\host" would send the user to another site.
  return next && /^\/(?![/\\])/.test(next) ? next : "index.html";
}

function initLoginForm() {
  const form = document.getElementById("login-form");
  if (!form) return;
  const errorEl = document.getElementById("form-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(errorEl, null);
    const fd = new FormData(form);
    try {
      const { access_token } = await api.login({
        username: fd.get("username"),
        password: fd.get("password"),
      });
      setToken(access_token);
      window.location.href = nextUrl();
    } catch (err) {
      showError(errorEl, err);
    }
  });
}

function initRegisterForm() {
  const form = document.getElementById("register-form");
  if (!form) return;
  const errorEl = document.getElementById("form-error");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(errorEl, null);
    const fd = new FormData(form);
    const username = fd.get("username");
    const password = fd.get("password");

    if (password !== fd.get("password_confirm")) {
      showError(errorEl, new Error("Passwords do not match"));
      return;
    }

    try {
      await api.register({ username, email: fd.get("email"), password });
      const { access_token } = await api.login({ username, password });
      setToken(access_token);
      window.location.href = "index.html";
    } catch (err) {
      showError(errorEl, err);
    }
  });
}

startTranslator();
renderHeader();
initLoginForm();
initRegisterForm();
