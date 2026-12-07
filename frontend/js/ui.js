import { api } from "./api.js";
import { avatarHtml, escapeHtml } from "./auth.js";
import { icon, stars } from "./icons.js";
import { genre as genreName, lang, locale, localized, pluralWord, relative, dateString, t } from "./i18n.js";

export { icon, stars };

export const SECTION_LABELS = { mainstream: "Mainstream", hidden_gem: "Hidden gem" };

/* ---------- small helpers ---------- */
export function param(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export function intParam(name) {
  const value = Number(param(name));
  return Number.isInteger(value) && value > 0 ? value : null;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDate(value) {
  // "2026-11-11" is a calendar date, not UTC midnight: build it in local time so it never shifts a day.
  const m = DATE_ONLY.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

export function formatDate(value, opts = { day: "numeric", month: "short", year: "numeric" }) {
  return value ? dateString(parseDate(value), opts) : "";
}

export function timeAgo(value) {
  const seconds = (Date.now() - new Date(value).getTime()) / 1000;
  const steps = [[60, "second"], [60, "minute"], [24, "hour"], [7, "day"], [4.35, "week"], [12, "month"], [Infinity, "year"]];
  let n = seconds;
  for (const [size, unit] of steps) {
    if (Math.abs(n) < size) {
      const v = Math.max(1, Math.floor(n));
      if (lang() !== "en") {
        return unit === "second" ? t("just now") : relative(-v, unit);
      }
      return unit === "second" ? "just now" : `${v} ${unit}${v === 1 ? "" : "s"} ago`;
    }
    n /= size;
  }
  return "";
}

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function plural(count, one, many = `${one}s`) {
  return `${count} ${pluralWord(count, one, many)}`;
}

/* film title / description in the interface language when TMDB has a translation */
export const movieTitle = (movie) => localized(movie, "title");
export const movieDescription = (movie) => localized(movie, "overview") || movie.description;
export { genreName };

export function movieScore(movie) {
  return movie.reviews_count ? movie.rating : movie.tmdb_rating || 0;
}

export function movieRating(movie) {
  if (movie.reviews_count) return `${movie.rating.toFixed(1)} · ${plural(movie.reviews_count, "review")}`;
  if (movie.tmdb_rating) return `TMDB ${movie.tmdb_rating.toFixed(1)}`;
  return "No reviews yet";
}

/* stars plus the number they stand for, so a 9.1 and a 8.6 never look the same */
export function ratingHtml(movie, cls = "stars") {
  const score = movieScore(movie);
  if (!score) return stars(0, cls);
  const label = movie.reviews_count ? score.toFixed(1) : `${score.toFixed(1)} <small>TMDB</small>`;
  return `<span class="rating">${stars(score, cls)}<span class="rating__num">${label}</span></span>`;
}

/* A strip of film stills behind a page heading (feed, diary, calendar), faded into the page.
   Pass backdrop URLs in order of relevance; up to three are used. */
export function setHeadArt(head, urls) {
  if (!head) return;
  const list = [...new Set(urls.filter(isHttpUrl))].slice(0, 3);
  head.querySelector(".page-head__art")?.remove();
  head.classList.toggle("page-head--art", list.length > 0);
  if (!list.length) return;
  head.insertAdjacentHTML("afterbegin", `<div class="page-head__art" aria-hidden="true">${
    list.map((u) => `<span style="background-image:url('${encodeURI(u)}')"></span>`).join("")}</div>`);
}

export function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

/* ---------- posters ---------- */
export function posterHtml(item, { lazy = true } = {}) {
  const title = escapeHtml(item.translations ? movieTitle(item) : item.title ?? item.name ?? "");
  if (isHttpUrl(item.poster_url)) {
    return `<div class="poster" translate="no" data-title="${title}"><img src="${escapeHtml(item.poster_url)}" alt="" ${lazy ? 'loading="lazy"' : ""}></div>`;
  }
  return `<div class="poster poster--empty" translate="no">${title}</div>`;
}

/* Broken poster images fall back to the titled placeholder (one listener for the whole page). */
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  const box = img.closest(".poster");
  if (box) {
    box.classList.add("poster--empty");
    box.textContent = box.dataset.title || "";
  } else if (img.closest(".pl-card__covers")) {
    img.replaceWith(document.createElement("span"));
  }
}, true);

/* Posters fade in once loaded; until then .poster shows a shimmer. */
document.addEventListener("load", (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement) img.closest(".poster")?.classList.add("is-loaded");
}, true);

/* ---------- horizontal rows: edge fade + arrow buttons ---------- */
const ROW_SELECTOR = ".row-scroll, .people, .scenes";

function enhanceRow(row) {
  if (row.dataset.rowReady) return;
  row.dataset.rowReady = "1";
  const wrap = document.createElement("div");
  wrap.className = "row-wrap";
  row.before(wrap);
  wrap.append(row);
  const arrow = (dir) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `row-arrow row-arrow--${dir < 0 ? "prev" : "next"}`;
    btn.setAttribute("aria-label", dir < 0 ? "Scroll left" : "Scroll right");
    btn.tabIndex = -1;
    btn.innerHTML = icon(dir < 0 ? "left" : "right");
    btn.addEventListener("click", () => row.scrollBy({ left: dir * row.clientWidth * 0.8, behavior: "smooth" }));
    return btn;
  };
  wrap.append(arrow(-1), arrow(1));
  const update = () => {
    const max = row.scrollWidth - row.clientWidth;
    wrap.classList.toggle("has-more-left", row.scrollLeft > 4);
    wrap.classList.toggle("has-more-right", row.scrollLeft < max - 4);
  };
  row.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(row);
  new MutationObserver(update).observe(row, { childList: true });
  update();
}

const enhanceRows = () => document.querySelectorAll(ROW_SELECTOR).forEach(enhanceRow);
new MutationObserver(enhanceRows).observe(document.documentElement, { childList: true, subtree: true });
enhanceRows();

/* small tile: poster, title, one meta line (ref 1 "Popular") */
export function tile(movie, sub = "") {
  return `
    <li class="tile">
      <a href="movie.html?id=${movie.id}">
        ${posterHtml(movie)}
        <h3 translate="no">${escapeHtml(movieTitle(movie))}</h3>
      </a>
      <span class="meta">${sub || `${escapeHtml(movie.genre)} · ${movie.year}`}</span>
    </li>`;
}

/* ---------- list card (ref 2) ---------- */
export function listCard(movie, { note = "", actions = "", sub = "" } = {}) {
  return `
    <li class="card" data-movie-id="${movie.id}">
      <a class="card__poster" href="movie.html?id=${movie.id}" tabindex="-1" aria-hidden="true">${posterHtml(movie)}</a>
      <div class="card__body">
        <h3 translate="no"><a href="movie.html?id=${movie.id}">${escapeHtml(movieTitle(movie))}</a></h3>
        <div class="card__genres">${escapeHtml(movie.genre)} · ${movie.year}${movie.section === "hidden_gem" ? " · Hidden gem" : ""}${sub}</div>
        ${ratingHtml(movie)}
        ${movieDescription(movie) ? `<p class="card__desc" translate="no">${escapeHtml(movieDescription(movie))}</p>` : ""}
        ${note ? `<p class="card__note">“${escapeHtml(note)}”</p>` : ""}
      </div>
      <div class="card__foot">
        <div class="watchers" data-watchers="${movie.id}"><span class="watchers__text">&nbsp;</span></div>
        ${actions ? `<div class="card__actions">${actions}</div>` : ""}
      </div>
    </li>`;
}

export async function hydrateWatchers(root = document) {
  const slots = [...root.querySelectorAll("[data-watchers]")];
  if (!slots.length) return;
  const ids = [...new Set(slots.map((s) => Number(s.dataset.watchers)))];
  let data = [];
  try {
    data = await api.watching(ids);
  } catch {
    return;
  }
  const byId = new Map(data.map((d) => [d.movie_id, d]));
  for (const slot of slots) {
    const d = byId.get(Number(slot.dataset.watchers));
    if (d) slot.innerHTML = watchersHtml(d);
  }
}

function watchersHtml({ count, users }) {
  if (!count) return `<span class="watchers__text">Nobody is tracking this yet</span>`;
  const faces = users.map((u) => avatarHtml(u, "avatar avatar--xs")).join("");
  let text;
  if (!users.length) {
    text = lang() === "en" ? `${plural(count, "person", "people")} watching this`
      : lang() === "ru" ? `${plural(count, "person", "people")} смотрят` : `${count} адам көріп жатыр`;
  } else {
    const others = count - 1;
    const first = `<b>${escapeHtml(users[0].username)}</b>`;
    text = lang() === "en"
      ? (others > 0 ? `${first} and ${plural(others, "other")} are watching this` : `${first} is watching this`)
      : lang() === "ru"
        ? (others > 0 ? `${first} и ещё ${others} смотрят` : `${first} смотрит`)
        : (others > 0 ? `${first} және тағы ${others} адам көріп жатыр` : `${first} көріп жатыр`);
  }
  return `<span class="watchers__faces">${faces}</span><span class="watchers__text">${text}</span>
    <span class="thumbs" title="People with this in their watchlist">${icon("thumb", "icon icon--sm")}${count}</span>`;
}

/* ---------- people & levels ---------- */
export function levelBadge(level) {
  if (!level) return "";
  return `<span class="level-badge" title="${level.xp} XP">${lang() === "en" ? `Lv ${level.level}` : lang() === "ru" ? `Ур. ${level.level}` : `${level.level}-дең.`} · ${escapeHtml(t(level.rank))}</span>`;
}

export function userLink(user) {
  return `<a class="name" translate="no" href="user.html?id=${user.id}">${escapeHtml(user.username)}</a> ${levelBadge(user.level)}`;
}

export function levelProgress(level) {
  const span = level.next_level_xp - level.level_xp;
  const done = level.xp - level.level_xp;
  return `
    <div class="xp-block">
      <div class="meta" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:space-between;margin-bottom:8px">
        <span>${levelBadge(level)} <span style="margin-left:6px">${level.xp} XP</span></span>
        <span>${level.next_level_xp - level.xp} XP to level ${level.level + 1}</span>
      </div>
      <progress class="xp" max="${span}" value="${done}"></progress>
    </div>`;
}

/* ---------- playlists ---------- */
export function playlistCard(p) {
  const covers = p.posters.slice(0, 4);
  while (covers.length < 4) covers.push(null);
  return `
    <li>
      <a class="pl-card" href="playlist.html?id=${p.id}">
        <div class="pl-card__covers">${covers.map((src) => (isHttpUrl(src) ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : "<span></span>")).join("")}</div>
        <div class="pl-card__body">
          <h3><i class="dot swatch-${escapeHtml(p.color || "periwinkle")}"></i>${escapeHtml(p.title)}</h3>
          <p class="meta">${plural(p.items_count, "movie")} · ${plural(p.likes_count, "like")}${p.is_public ? "" : " · private"}</p>
          <p class="meta">by <span translate="no">${escapeHtml(p.owner.username)}</span> · Lv ${p.owner.level.level}</p>
        </div>
      </a>
    </li>`;
}

/* ---------- reviews ---------- */
export function reviewCard(review, { showMovie = false, actions = "", footer = "" } = {}) {
  return `
    <li class="review" data-id="${review.id}" id="review-${review.id}">
      ${avatarHtml(review.author, "avatar avatar--round")}
      <div class="review__head">
        ${userLink(review.author)}
        ${stars(review.rating)}
        <span class="meta" title="${formatDate(review.created_at)}">${timeAgo(review.created_at)}</span>
      </div>
      ${showMovie ? `<a class="review__movie" translate="no" href="movie.html?id=${review.movie.id}">${escapeHtml(movieTitle(review.movie))}</a>` : ""}
      ${review.text ? (review.has_spoiler
        ? `<div class="spoiler"><p class="review__text" translate="no">${escapeHtml(review.text)}</p><button type="button" class="spoiler__cover" data-reveal>${icon("eye", "icon icon--sm")}<span>Spoiler — tap to reveal</span></button></div>`
        : `<p class="review__text" translate="no">${escapeHtml(review.text)}</p>`) : ""}
      ${actions ? `<div class="review__actions">${actions}</div>` : ""}
      ${footer}
    </li>`;
}

/* ---------- perks ---------- */
let levelsPromise = null;
export function levelsInfo() {
  if (!levelsPromise) levelsPromise = api.levels();
  return levelsPromise;
}

export async function hasPerk(user, perk) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const info = await levelsInfo();
  return user.level.level >= info.perks[perk];
}

export async function perkLevel(perk) {
  return (await levelsInfo()).perks[perk];
}

/* ---------- follow buttons ---------- */
export function followButton(kind, id, following) {
  return `<button type="button" class="btn btn--sm follow-btn${following ? " is-on" : ""}" data-kind="${kind}" data-id="${id}" data-following="${following}">${following ? "Following" : "Follow"}</button>`;
}

export function bindFollowButtons(root, onError, onChange = () => {}) {
  root.addEventListener("click", async (e) => {
    const btn = e.target.closest(".follow-btn");
    if (!btn) return;
    const following = btn.dataset.following === "true";
    btn.disabled = true;
    try {
      if (following) await api.unfollow(btn.dataset.kind, btn.dataset.id);
      else await api.follow(btn.dataset.kind, btn.dataset.id);
      btn.dataset.following = String(!following);
      btn.textContent = following ? "Follow" : "Following";
      btn.classList.toggle("is-on", !following);
      onChange(btn, !following);
    } catch (err) {
      onError(err);
    } finally {
      btn.disabled = false;
    }
  });
}

let followsPromise = null;
export async function isFollowing(user, kind, id) {
  if (!user) return false;
  if (!followsPromise) followsPromise = api.myFollows();
  const follows = await followsPromise;
  return follows[kind].some((x) => x.id === id);
}

/* ---------- empty state ---------- */
export function emptyLi(text) {
  return `<li class="empty">${escapeHtml(text)}</li>`;
}

/* ---------- colour picker (playlist labels, accent) ---------- */
export const ACCENTS = ["gold", "mint", "periwinkle", "cyan", "coral", "rose", "amber", "ivory"];

export function swatchPicker(container, value, onChange) {
  container.setAttribute("role", "radiogroup");
  container.innerHTML = ACCENTS.map((c) => `
    <button type="button" class="swatch swatch-${c}" data-color="${c}" role="radio"
      aria-checked="${c === value}" aria-pressed="${c === value}" aria-label="${c}" title="${c}"></button>`).join("");
  container.addEventListener("click", (e) => {
    const b = e.target.closest("[data-color]");
    if (!b) return;
    for (const s of container.children) {
      const on = s === b;
      s.setAttribute("aria-pressed", String(on));
      s.setAttribute("aria-checked", String(on));
    }
    onChange(b.dataset.color);
  });
}

/* Page title in the tab and the top bar; safe to call before the top bar has rendered. */
export function setPageTitle(text) {
  document.title = `${text} — MovieMint`;
  document.body.dataset.title = text;
  const el = document.getElementById("topbar-title");
  if (el) el.textContent = text;
}
