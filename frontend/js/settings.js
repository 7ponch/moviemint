import { api, setToken, clearToken } from "./api.js";
import { LANGUAGES, lang, locale, setLang } from "./i18n.js";
import {
  applyPrefs, avatarHtml, escapeHtml, imageLoads, paintTheme, renderHeader, requireLogin, resetCurrentUser, showError,
} from "./auth.js";
import { ACCENTS as ACCENT_COLORS, THEMES, getTheme } from "./themes.js";
import { hasPerk, perkLevel } from "./ui.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const saveState = $("save-state");
const MAX_GENRES = 10;

const REGIONS = [
  "US", "GB", "CA", "AU", "IE", "NZ", "DE", "FR", "ES", "IT", "NL", "BE", "SE", "NO", "DK", "FI", "PL", "CZ", "PT",
  "AT", "CH", "TR", "KZ", "UZ", "KG", "UA", "GE", "AM", "AZ", "IN", "JP", "KR", "BR", "MX", "AR", "ZA",
];
const REGION_NAMES = new Intl.DisplayNames([locale()], { type: "region" });

let user = null;
let prefs = null;
let saveTimer = 0;

function flash(text) {
  saveState.textContent = text;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveState.textContent = ""; }, 2200);
}

async function save(patch) {
  try {
    prefs = await api.updateSettings(patch);
    applyPrefs(prefs);
    flash("Saved");
  } catch (err) {
    showError(pageError, err);
  }
}

/* ---------- appearance ---------- */
const AUTO_TILE = {
  id: "auto", name: "Match device", note: "Mint Night after dark, Frost by day", dark: null,
  bg: "#173830", bg2: "#eef1f8", text: "#c7e0d6", muted: "#8ab3a3", accent: "#7ff0c4",
};

function themeTile(t) {
  const background = t.id === "auto"
    ? `linear-gradient(115deg, ${t.bg} 50%, ${t.bg2} 50%)`
    : `linear-gradient(160deg, ${t.bg}, ${t.bg2})`;
  return `
    <button type="button" class="theme-tile" role="radio" data-theme-id="${t.id}"
      data-search="${escapeHtml(`${t.name} ${t.note} ${t.dark === false ? "light" : t.dark ? "dark" : "auto"}`.toLowerCase())}"
      data-kind="${t.dark === null ? "auto" : t.dark ? "dark" : "light"}"
      style="background:${background};color:${t.text}" title="${escapeHtml(t.note)}">
      <span class="theme-tile__name">${escapeHtml(t.name)}</span>
      <span class="theme-tile__dots" aria-hidden="true">
        <i style="background:${t.accent}"></i><i style="background:${t.muted}"></i><i style="background:${t.text}"></i>
      </span>
    </button>`;
}

function initAppearance() {
  const box = $("theme-picker");
  const search = $("theme-search");
  const filterBox = $("theme-filter");
  let filter = "all";

  box.innerHTML = [AUTO_TILE, ...THEMES].map(themeTile).join("");
  const tiles = [...box.children];

  const describe = () => {
    const t = prefs.background === "auto" ? AUTO_TILE : getTheme(prefs.background);
    $("theme-current").innerHTML = `<span translate="no">${escapeHtml(t.name)}</span> — <span>${escapeHtml(t.note)}</span>`;
  };
  const mark = () => {
    for (const b of tiles) {
      const on = b.dataset.themeId === prefs.background;
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-checked", String(on));
    }
    describe();
  };
  const applyFilter = () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const b of tiles) {
      const ok = (filter === "all" || b.dataset.kind === filter || b.dataset.kind === "auto" && filter === "all")
        && (!q || b.dataset.search.includes(q));
      b.hidden = !ok;
      if (ok) shown += 1;
    }
    $("theme-empty").hidden = shown > 0;
  };
  const choose = async (id) => {
    prefs.background = id;
    mark();
    applyPrefs(prefs);
    await save({ background: id });
  };

  mark();
  search.addEventListener("input", applyFilter);
  filterBox.addEventListener("click", (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    for (const x of filterBox.children) x.setAttribute("aria-pressed", String(x === b));
    applyFilter();
  });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme-id]");
    if (b) choose(b.dataset.themeId);
  });
  $("theme-random").addEventListener("click", () => {
    const pool = THEMES.filter((t) => t.id !== prefs.background && (filter === "all" || (filter === "dark") === t.dark));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    choose(pick.id);
    box.querySelector(`[data-theme-id="${pick.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  // hover to preview the whole site in a theme (mouse only); leaving the grid restores the choice
  if (window.matchMedia("(hover: hover)").matches) {
    let previewing = null;
    const restore = () => {
      if (previewing === null) return;
      previewing = null;
      paintTheme(prefs.background, prefs.accent);
    };
    // document-level mouseover also fires when the pointer jumps straight out of the grid,
    // which mouseleave alone can miss
    document.addEventListener("mouseover", (e) => {
      const tile = e.target.closest?.("[data-theme-id]");
      if (tile && box.contains(tile)) {
        if (previewing !== tile.dataset.themeId) {
          previewing = tile.dataset.themeId;
          paintTheme(previewing, prefs.accent);
        }
      } else {
        restore();
      }
    });
    document.addEventListener("mouseleave", restore);
    window.addEventListener("blur", restore);
  }

  // accent: "Theme" (use the theme's own) or a fixed colour
  const accentBox = $("accent-picker");
  const accentLabel = () => {
    $("accent-name").textContent = prefs.accent === "auto"
      ? "Using the theme's own accent. Pick a colour to override it everywhere."
      : `${ACCENT_COLORS[prefs.accent]?.name ?? prefs.accent} overrides the theme's accent.`;
  };
  accentBox.innerHTML = `<button type="button" class="swatch swatch--auto" data-color="auto" title="Theme accent" aria-label="Theme accent">A</button>`
    + Object.entries(ACCENT_COLORS).map(([id, a]) => `
      <button type="button" class="swatch swatch-${id}" data-color="${id}" title="${a.name}" aria-label="${a.name}"></button>`).join("");
  const markAccent = () => {
    for (const s of accentBox.children) s.setAttribute("aria-pressed", String(s.dataset.color === prefs.accent));
    accentLabel();
  };
  markAccent();
  accentBox.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-color]");
    if (!b) return;
    prefs.accent = b.dataset.color;
    markAccent();
    applyPrefs(prefs);
    await save({ accent: prefs.accent });
  });
}

/* ---------- toggles ---------- */
function initToggles() {
  for (const input of document.querySelectorAll("[data-pref]")) {
    input.checked = Boolean(prefs[input.dataset.pref]);
    input.addEventListener("change", () => save({ [input.dataset.pref]: input.checked }));
  }
  for (const input of document.querySelectorAll("[data-notify]")) {
    input.checked = Boolean(prefs.notify[input.dataset.notify]);
    input.addEventListener("change", () => save({ notify: { [input.dataset.notify]: input.checked } }));
  }
}

/* ---------- genres ---------- */
async function initGenres() {
  const box = $("genre-picker");
  const genres = await api.genres();
  const known = new Map(genres.map((g) => [g.name.toLowerCase(), g.name]));
  for (const fav of prefs.favorite_genres) if (!known.has(fav.toLowerCase())) known.set(fav.toLowerCase(), fav);
  const chosen = new Set(prefs.favorite_genres.map((g) => g.toLowerCase()));
  const render = () => {
    box.innerHTML = [...known.values()].map((name) => `
      <button type="button" class="chip" data-genre="${escapeHtml(name)}" aria-pressed="${chosen.has(name.toLowerCase())}">${escapeHtml(name)}</button>`).join("")
      || `<p class="meta">No genres in the catalog yet.</p>`;
    $("genre-count").textContent = `${chosen.size} of ${MAX_GENRES} selected`;
  };
  render();
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-genre]");
    if (!b) return;
    const key = b.dataset.genre.toLowerCase();
    if (chosen.has(key)) chosen.delete(key);
    else if (chosen.size >= MAX_GENRES) {
      flash(`Up to ${MAX_GENRES} genres`);
      return;
    } else chosen.add(key);
    render();
    await save({ favorite_genres: [...known.values()].filter((n) => chosen.has(n.toLowerCase())) });
  });
}

/* ---------- language ---------- */
function initLanguage() {
  const box = $("language-picker");
  box.innerHTML = Object.entries(LANGUAGES).map(([code, name]) => `
    <button type="button" role="radio" data-lang="${code}" aria-pressed="${code === lang()}" aria-checked="${code === lang()}" translate="no">${name}</button>`).join("");
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b || b.dataset.lang === lang()) return;
    await save({ language: b.dataset.lang });
    setLang(b.dataset.lang);
  });
}

/* ---------- region ---------- */
function initRegion() {
  const select = $("region-select");
  const codes = REGIONS.includes(prefs.region) ? REGIONS : [prefs.region, ...REGIONS];
  select.innerHTML = codes
    .map((c) => [c, REGION_NAMES.of(c) || c])
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([c, name]) => `<option value="${c}">${escapeHtml(name)}</option>`).join("");
  select.value = prefs.region;
  select.addEventListener("change", () => save({ region: select.value }));
}

/* ---------- account ---------- */
async function initAccount() {
  const form = $("profile-form");
  const fill = () => {
    form.username.value = user.username;
    form.email.value = user.email;
    form.avatar_url.value = user.avatar_url ?? "";
    checkAvatar(user.avatar_url ?? "");
  };
  // live preview, with a warning when the link is a web page rather than a picture
  let checking = 0;
  const checkAvatar = async (url) => {
    const mine = ++checking;
    $("avatar-preview").innerHTML = avatarHtml({ ...user, avatar_url: url || null }, "avatar avatar--round");
    if (!url || !/^https?:\/\//i.test(url)) { $("avatar-warn").hidden = true; return true; }
    const ok = await imageLoads(url);
    if (mine === checking) $("avatar-warn").hidden = ok;
    return ok;
  };
  let timer = null;
  form.avatar_url.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => checkAvatar(form.avatar_url.value.trim()), 450);
  });
  fill();
  if (!(await hasPerk(user, "avatar"))) {
    $("avatar-hint").textContent = `Avatars unlock at level ${await perkLevel("avatar")}.`;
    $("avatar-hint").hidden = false;
    form.avatar_url.disabled = !user.avatar_url;
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("profile-error"), null);
    $("profile-saved").hidden = true;
    const changes = {};
    const username = form.username.value.trim();
    const email = form.email.value.trim();
    const avatar = form.avatar_url.value.trim();
    if (username !== user.username) changes.username = username;
    if (email !== user.email) changes.email = email;
    if (avatar !== (user.avatar_url ?? "")) changes.avatar_url = avatar;
    if (!Object.keys(changes).length) return;
    if (changes.avatar_url && !(await checkAvatar(avatar))) {
      showError($("profile-error"), new Error("The avatar link is not a picture"));
      return;
    }
    try {
      user = await api.updateMe(changes);
      fill();
      resetCurrentUser();
      document.querySelector(".rail")?.remove();
      document.querySelector(".tabbar")?.remove();
      await renderHeader();
      $("profile-saved").hidden = false;
    } catch (err) {
      showError($("profile-error"), err);
    }
  });
}

function initPassword() {
  const form = $("password-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("password-error"), null);
    $("password-saved").hidden = true;
    if (form.new_password.value !== form.confirm.value) {
      showError($("password-error"), new Error("New passwords do not match"));
      return;
    }
    try {
      const { access_token } = await api.changePassword({
        current_password: form.current_password.value,
        new_password: form.new_password.value,
      });
      setToken(access_token);
      form.reset();
      $("password-saved").hidden = false;
    } catch (err) {
      showError($("password-error"), err);
    }
  });
}

function initDelete() {
  const form = $("delete-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("delete-error"), null);
    if (form.confirm.value.trim() !== user.username) {
      showError($("delete-error"), new Error("Username does not match"));
      return;
    }
    if (!confirm("Delete your account forever?")) return;
    try {
      await api.deleteMe();
      clearToken();
      localStorage.removeItem("moviemint_prefs");
      window.location.href = "index.html";
    } catch (err) {
      showError($("delete-error"), err);
    }
  });
}

/* highlight the section in view */
function initNav() {
  const links = [...document.querySelectorAll(".settings-nav a")];
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const a of links) a.classList.toggle("is-active", a.getAttribute("href") === `#${entry.target.id}`);
    }
  }, { rootMargin: "-30% 0px -60% 0px" });
  document.querySelectorAll(".settings-section").forEach((s) => observer.observe(s));
}

async function init() {
  user = await requireLogin();
  if (!user) return;
  try {
    prefs = await api.getSettings();
    applyPrefs(prefs);
    initAppearance();
    initToggles();
    initLanguage();
    initRegion();
    initPassword();
    initDelete();
    initNav();
    await Promise.all([initGenres(), initAccount()]);
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  } catch (err) {
    showError(pageError, err);
  }
}

init();
