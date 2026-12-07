import { api } from "./api.js";
import { escapeHtml, getCurrentUser, getSettings, showError } from "./auth.js";
import {
  formatDate, genreName, hasPerk, icon, intParam, isHttpUrl, movieDescription, movieScore, movieTitle, perkLevel, plural, reviewCard,
  setPageTitle, stars, tile, todayIso,
} from "./ui.js";
import { locale } from "./i18n.js";
import { bindReviewInteractions, reviewFooter } from "./social.js";

const movieId = intParam("id");
const pageError = document.getElementById("page-error");
const $ = (id) => document.getElementById(id);

let user = null;
let movie = null;
let credits = [];
let reviews = [];
let ownReview = null;
let watchlistStatus = null;
let chosenRating = 0;

const KIND_LABELS = { flatrate: "Stream", free: "Free", ads: "Free with ads", rent: "Rent", buy: "Buy" };
const LANG = new Intl.DisplayNames([locale()], { type: "language" });
const languageName = (code) => { try { return LANG.of(code) || code; } catch { return code; } };

/* ---------- colour of the film ---------- */
function tintFrom(url) {
  return new Promise((resolve) => {
    if (!isHttpUrl(url)) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        // weight saturated pixels more so the tint picks up the film's colour, not grey sky
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i], pg = data[i + 1], pb = data[i + 2];
          const weight = 0.2 + (Math.max(pr, pg, pb) - Math.min(pr, pg, pb)) / 255;
          r += pr * weight; g += pg * weight; b += pb * weight; w += weight;
        }
        const k = 0.42; // darken so white text stays readable
        resolve([r, g, b].map((v) => Math.round((v / w) * k)).join(", "));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function youtubeId(url) {
  const m = /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/.exec(url || "");
  return m ? m[1] : null;
}

/* ---------- hero ---------- */
function renderHero() {
  setPageTitle(movieTitle(movie));
  const bg = isHttpUrl(movie.backdrop_url) ? movie.backdrop_url : isHttpUrl(movie.poster_url) ? movie.poster_url : null;
  if (bg) $("hero-bg").style.backgroundImage = `url("${encodeURI(bg)}")`;
  tintFrom(bg).then((rgb) => rgb && $("hero").style.setProperty("--tint", rgb));

  $("hero-eyebrow").textContent = [movie.genre, movie.year, movie.section === "hidden_gem" ? "Hidden gem" : ""].filter(Boolean).join(" · ");
  $("movie-title").textContent = movieTitle(movie);
  $("movie-title").setAttribute("translate", "no");
  const desc = movieDescription(movie);
  $("hero-desc").textContent = desc || "No description yet.";
  $("hero-desc").toggleAttribute("translate", Boolean(desc));
  if (desc) $("hero-desc").setAttribute("translate", "no");
  $("hero-rating").innerHTML = movieScore(movie)
    ? `${stars(movieScore(movie), "stars stars--lg")}
    <span style="font-size:12px;color:rgba(255,255,255,.75);margin-left:8px">${movie.reviews_count
      ? `${movie.rating.toFixed(1)} / 10 · ${plural(movie.reviews_count, "review")}`
      : `TMDB ${movie.tmdb_rating.toFixed(1)}`}</span>`
    : `<span style="font-size:12px;color:rgba(255,255,255,.75)">Not rated yet</span>`;

  const names = (role, max = 3) => {
    const people = credits.filter((c) => c.role === role).slice(0, max);
    return people.length ? people.map((d) => `<a href="person.html?id=${d.person.id}" translate="no">${escapeHtml(d.person.name)}</a>`).join(", ") : null;
  };
  const facts = [
    ["Premiere", movie.release_date ? formatDate(movie.release_date, { day: "numeric", month: "long", year: "numeric" }) : String(movie.year)],
    ["Director", names("director")],
    ["Writing", names("writer")],
    ["Music", names("composer", 2)],
    ["Cinematography", names("cinematographer", 2)],
    ["Genre", escapeHtml(genreName(movie.genre))],
    ["Runtime", movie.runtime ? `${Math.floor(movie.runtime / 60) ? `${Math.floor(movie.runtime / 60)} h ` : ""}${movie.runtime % 60} min` : null],
  ];
  $("hero-facts").innerHTML = facts.filter(([, v]) => v)
    .map(([k, v]) => `<div><dt class="eyebrow">${k}</dt><dd style="margin:0"><p>${v}</p></dd></div>`).join("")
    + `<div id="fact-watchers" hidden></div>`;

  const cast = credits.filter((c) => c.role === "actor").slice(0, 3);
  if (cast.length) {
    $("hero-cast").hidden = false;
    $("hero-cast-names").innerHTML = cast.map((c) => `<a href="person.html?id=${c.person.id}">${escapeHtml(c.person.name)}</a>`).join(" · ");
  }

  const yt = youtubeId(movie.trailer_url);
  const thumb = $("trailer-thumb");
  thumb.hidden = !isHttpUrl(movie.trailer_url);
  const still = yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : bg;
  if (still) thumb.style.backgroundImage = `url("${encodeURI(still)}")`;
}

function renderHeroActions() {
  const box = $("hero-actions");
  if (!user) {
    box.innerHTML = `<a class="btn btn--sm" href="login.html?next=${encodeURIComponent(location.pathname + location.search)}">Log in to track it</a>`;
    return;
  }
  const s = watchlistStatus;
  box.innerHTML = `
    <button type="button" class="btn btn--sm${s === "planned" ? " is-on" : ""}" data-wl="planned">${icon("bookmark", "icon icon--sm")} ${s === "planned" ? "Planned" : "Plan"}</button>
    <button type="button" class="btn btn--sm${s === "watched" ? " is-on" : ""}" data-wl="watched">${icon("check", "icon icon--sm")} Watched</button>
    ${s ? `<button type="button" class="btn btn--sm btn--icon" data-wl="remove" aria-label="Remove from watchlist">${icon("x", "icon icon--sm")}</button>` : ""}`;
}

async function onHeroAction(e) {
  const btn = e.target.closest("button[data-wl]");
  if (!btn) return;
  const want = btn.dataset.wl;
  btn.disabled = true;
  showError(pageError, null);
  try {
    if (want === "remove") await api.removeFromWatchlist(movieId);
    else if (!watchlistStatus) await api.addToWatchlist(movieId, want);
    else if (watchlistStatus !== want) await api.updateWatchlist(movieId, want);
    await loadWatchlistStatus();
    renderReviewForm();
    loadWatchersFact();
    renderDiary();
  } catch (err) {
    showError(pageError, err);
    pageError.scrollIntoView({ block: "center" });
  } finally {
    btn.disabled = false;
  }
}

async function loadWatchlistStatus() {
  if (!user) return;
  const items = await api.listWatchlist();
  watchlistStatus = items.find((i) => i.movie_id === movieId)?.status ?? null;
  renderHeroActions();
}

async function loadWatchersFact() {
  const [w] = await api.watching([movieId]);
  const slot = $("fact-watchers");
  if (!slot) return;
  slot.hidden = !w?.count;
  if (w?.count) slot.innerHTML = `<dt class="eyebrow">In watchlists</dt><dd style="margin:0"><p>${plural(w.count, "person", "people")}</p></dd>`;
}

/* ---------- trailer modal ---------- */
function initTrailer() {
  const modal = $("trailer-modal");
  const close = () => { modal.hidden = true; $("trailer-frame").innerHTML = ""; };
  $("trailer-thumb").addEventListener("click", () => {
    const yt = youtubeId(movie.trailer_url);
    if (!yt) {
      window.open(movie.trailer_url, "_blank", "noopener");
      return;
    }
    $("trailer-frame").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0"
      title="Trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    modal.hidden = false;
  });
  $("trailer-close").addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) close(); });
}

/* ---------- reviews ---------- */
function renderReviews() {
  ownReview = user ? reviews.find((r) => r.user_id === user.id) ?? null : null;
  const adminCanRemove = (r) => user && user.role === "admin" && user.id !== r.user_id;
  $("reviews-list").innerHTML = reviews.length
    ? reviews.map((r) => reviewCard(r, {
      actions: adminCanRemove(r) ? `<button type="button" class="btn btn--sm btn--ghost" data-delete-review="${r.id}">Remove (admin)</button>` : "",
      footer: reviewFooter(r, user),
    })).join("")
    : `<li class="empty">No reviews yet. Be the first.</li>`;
  $("reviews-summary").textContent = movie.reviews_count ? `${movie.rating.toFixed(1)} average · ${plural(movie.reviews_count, "review")}` : "";
  renderReviewForm();
}

function setRating(n) {
  chosenRating = n;
  for (const b of $("rating-picker").children) {
    const on = Number(b.dataset.value) === n;
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-checked", String(on));
  }
}

function renderReviewForm() {
  const form = $("review-form");
  const hint = $("review-hint");
  if (!user) {
    hint.innerHTML = `<a href="login.html?next=${encodeURIComponent(location.pathname + location.search)}" style="color:var(--accent)">Log in</a> to write a review.`;
    hint.hidden = false;
    form.hidden = true;
    return;
  }
  if (!ownReview && watchlistStatus !== "watched") {
    hint.textContent = "Mark the movie as watched (above) to write a review.";
    hint.hidden = false;
    form.hidden = true;
    return;
  }
  hint.hidden = true;
  form.hidden = false;
  $("review-form-title").textContent = ownReview ? "Your review" : "Write a review";
  form.text.value = ownReview?.text ?? "";
  form.has_spoiler.checked = Boolean(ownReview?.has_spoiler);
  $("review-count").textContent = `${form.text.value.length} / 1000`;
  setRating(ownReview?.rating ?? 0);
  $("delete-own-review").hidden = !ownReview;
}

async function reloadReviews() {
  [movie, reviews] = await Promise.all([api.getMovie(movieId), api.listReviews(movieId)]);
  renderReviews();
  renderHero();
  renderHistogram();
  renderDiary();
}

/* ---------- how people rated it ---------- */
async function renderHistogram() {
  const box = $("histogram");
  const h = await api.ratingHistogram(movieId).catch(() => null);
  if (!h || h.total < 2) { box.hidden = true; return; }
  const max = Math.max(...h.counts);
  box.hidden = false;
  box.innerHTML = `
    <p class="eyebrow">How people rated it</p>
    <ol class="histogram__bars" aria-label="Rating distribution">
      ${h.counts.map((n, i) => `
        <li class="${h.mine === i + 1 ? "is-mine" : ""}" title="${plural(n, "review")} rated ${i + 1}">
          <span class="histogram__bar" style="--h:${max ? Math.max(n ? 6 : 0, Math.round((n / max) * 100)) : 0}%"><b>${n || ""}</b></span>
          <span class="histogram__label">${i + 1}</span>
        </li>`).join("")}
    </ol>
    <p class="meta">${h.average.toFixed(1)} average · ${plural(h.total, "rating")}${h.mine ? ` · yours is ${h.mine}` : ""}</p>`;
}

/* ---------- franchise & similar ---------- */
async function renderRelated() {
  const rel = await api.related(movieId).catch(() => null);
  if (!rel) return;
  const c = rel.collection;
  if (c) {
    $("collection-section").hidden = false;
    $("collection-title").textContent = (c.translations?.[document.documentElement.lang]?.title) || c.name;
    $("collection-title").setAttribute("translate", "no");
    $("collection-link").href = `collection.html?id=${c.id}`;
    $("collection-list").innerHTML = c.movies.map((m, i) => `
      <li class="${m.id === movie.id ? "is-current" : ""}">
        <a href="movie.html?id=${m.id}">
          <span class="watch-order__n">${String(i + 1).padStart(2, "0")}</span>
          <span class="watch-order__title" translate="no">${escapeHtml(movieTitle(m))}</span>
          <span class="meta">${m.year}${m.id === movie.id ? " · you are here" : ""}</span>
        </a>
      </li>`).join("");
  }
  if (rel.similar.length) {
    $("similar-section").hidden = false;
    $("similar-list").innerHTML = rel.similar.map((m) => tile(m)).join("");
  }
}

/* ---------- watch diary ---------- */
async function renderDiary() {
  if (!user) return;
  const panel = $("diary-panel");
  const data = await api.diary({ movie_id: movieId }).catch(() => null);
  if (!data) return;
  panel.hidden = false;
  $("diary-entries").innerHTML = data.items.length
    ? data.items.map((e) => `<li><span>${formatDate(e.watched_on)}</span>${e.rating ? `<span class="badge">${e.rating}/10</span>` : ""}${e.rewatch ? `<span class="badge badge--muted">rewatch</span>` : ""}</li>`).join("")
    : `<li class="meta">You have not logged a viewing yet.</li>`;
}

function initDiaryForm() {
  if (!user) return;
  const form = $("diary-form");
  form.rating.innerHTML = `<option value="">—</option>` + Array.from({ length: 10 }, (_, i) => `<option value="${10 - i}">${10 - i}</option>`).join("");
  form.watched_on.value = todayIso();
  form.watched_on.max = todayIso();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("diary-error"), null);
    try {
      await api.addDiary({ movie_id: movieId, watched_on: form.watched_on.value, rating: form.rating.value ? Number(form.rating.value) : null });
      await loadWatchlistStatus();
      renderHeroActions();
      renderReviewForm();
      await renderDiary();
    } catch (err) {
      showError($("diary-error"), err);
    }
  });
}

function initReviewForm() {
  const form = $("review-form");
  $("rating-picker").innerHTML = Array.from({ length: 10 }, (_, i) => `
    <button type="button" class="chip" role="radio" data-value="${i + 1}" aria-pressed="false" aria-checked="false">${i + 1}</button>`).join("");
  $("rating-picker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-value]");
    if (b) setRating(Number(b.dataset.value));
  });
  form.text.addEventListener("input", () => { $("review-count").textContent = `${form.text.value.length} / 1000`; });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = $("review-error");
    showError(errorEl, null);
    if (!chosenRating) {
      showError(errorEl, new Error("Pick a rating from 1 to 10"));
      return;
    }
    try {
      const data = { rating: chosenRating, text: form.text.value, has_spoiler: form.has_spoiler.checked };
      if (ownReview) await api.updateReview(ownReview.id, data);
      else await api.createReview(movieId, data);
      await reloadReviews();
    } catch (err) {
      showError(errorEl, err);
    }
  });
  $("delete-own-review").addEventListener("click", async () => {
    if (!ownReview || !confirm("Delete your review?")) return;
    try {
      await api.deleteReview(ownReview.id);
      await reloadReviews();
    } catch (err) {
      showError($("review-error"), err);
    }
  });
  $("reviews-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-delete-review]");
    if (!b || !confirm("Remove this review?")) return;
    try {
      await api.deleteReview(Number(b.dataset.deleteReview));
      await reloadReviews();
    } catch (err) {
      showError(pageError, err);
    }
  });
}

/* ---------- cast ---------- */
const CREW_LABELS = { director: "Director", writer: "Writer", composer: "Music", cinematographer: "Cinematography" };
function renderCredits() {
  $("credits-list").innerHTML = credits.map((c) => `
    <li class="person-chip">
      <a href="person.html?id=${c.person.id}">
        ${isHttpUrl(c.person.profile_url)
          ? `<img class="face" src="${escapeHtml(c.person.profile_url)}" alt="" loading="lazy">`
          : `<span class="face">${escapeHtml(c.person.name.slice(0, 1))}</span>`}
        ${escapeHtml(c.person.name)}
      </a>
      <small>${CREW_LABELS[c.role] ? `<span>${c.role === "writer" && c.character ? escapeHtml(c.character) : CREW_LABELS[c.role]}</span>` : `<span translate="no">${escapeHtml(c.character)}</span>`}</small>
    </li>`).join("");
  $("credits-empty").hidden = credits.length > 0;
}

/* the top bar shows the title only after the hero title has scrolled out of view */
function quietTopbarTitle() {
  const bar = $("topbar-title");
  if (!bar) return;
  const update = () => bar.classList.toggle("is-quiet", $("movie-title").getBoundingClientRect().bottom > bar.getBoundingClientRect().bottom);
  window.addEventListener("scroll", update, { passive: true });
  update();
}

/* ---------- scenes ---------- */
const sceneThumb = (url) => url.replace("/t/p/w1280/", "/t/p/w780/");

function renderScenes() {
  const scenes = (movie.scene_urls || []).filter(isHttpUrl);
  $("scenes-section").hidden = scenes.length === 0;
  if (!scenes.length) return;
  $("scenes-count").textContent = plural(scenes.length, "still");
  $("scenes-list").innerHTML = scenes.map((url, i) => `
    <li><button type="button" class="scene" data-index="${i}" aria-label="Open scene ${i + 1}">
      <img src="${escapeHtml(sceneThumb(url))}" alt="" loading="lazy"></button></li>`).join("");

  const modal = $("scene-modal");
  let current = 0;
  const show = (i) => {
    current = (i + scenes.length) % scenes.length;
    const index = current;
    $("scene-image").src = sceneThumb(scenes[index]);
    const full = new Image();
    full.onload = () => { if (current === index && !modal.hidden) $("scene-image").src = full.src; };
    full.src = scenes[index];
    $("scene-image").alt = `${movie.title}, scene ${current + 1}`;
    $("scene-position").textContent = `${current + 1} / ${scenes.length}`;
  };
  const close = () => { modal.hidden = true; $("scene-image").removeAttribute("src"); };
  $("scenes-list").addEventListener("click", (e) => {
    const btn = e.target.closest(".scene");
    if (!btn) return;
    show(Number(btn.dataset.index));
    modal.hidden = false;
    $("scene-close").focus();
  });
  $("scene-prev").addEventListener("click", () => show(current - 1));
  $("scene-next").addEventListener("click", () => show(current + 1));
  $("scene-close").addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.addEventListener("keydown", (e) => {
    if (modal.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(current - 1);
    else if (e.key === "ArrowRight") show(current + 1);
  });
}

/* ---------- where to watch & dubs ---------- */
async function renderWatch() {
  const prefs = user ? await getSettings().catch(() => null) : null;
  const watch = await api.whereToWatch(movieId, prefs?.region);
  $("watch-region").textContent = watch.region;
  if (isHttpUrl(watch.free_stream_url)) {
    $("free-stream").innerHTML = `<a class="btn btn--primary" href="${escapeHtml(watch.free_stream_url)}" target="_blank" rel="noopener">
      ${icon("play", "icon icon--sm")} Watch free · public domain</a>`;
    $("free-stream").hidden = false;
  }
  const groups = Object.entries(watch.providers).filter(([, list]) => list.length);
  $("providers").innerHTML = groups.length
    ? groups.map(([kind, list]) => `
        <div><p class="eyebrow">${KIND_LABELS[kind]}</p>
          <ul>${list.map((p) => `<li>${isHttpUrl(p.logo_url) ? `<img src="${escapeHtml(p.logo_url)}" alt="">` : ""}${escapeHtml(p.name)}</li>`).join("")}</ul>
        </div>`).join("")
    : `<p class="meta">No streaming info for ${escapeHtml(watch.region)} yet. You can change your region in <a href="settings.html#region" style="color:var(--accent)">settings</a>.</p>`;
  if (isHttpUrl(watch.link)) {
    $("providers-link").innerHTML = `<a class="link-more" href="${escapeHtml(watch.link)}" target="_blank" rel="noopener">All options on JustWatch ${icon("right", "icon icon--sm")}</a>`;
    $("providers-link").hidden = false;
  }
  const canDelete = (dub) => user && (user.role === "admin" || dub.added_by === user.id);
  $("dubs-list").innerHTML = watch.dubs.map((dub) => `
    <li data-id="${dub.id}">
      <span class="badge">${escapeHtml(languageName(dub.language))}</span>
      <a href="studios.html?id=${dub.studio.id}">${escapeHtml(dub.studio.name)}</a>
      ${isHttpUrl(dub.watch_url) ? `<a class="link-more" href="${escapeHtml(dub.watch_url)}" target="_blank" rel="noopener">Watch</a>` : ""}
      ${canDelete(dub) ? `<button type="button" class="btn btn--sm btn--ghost" data-action="delete-dub">Remove</button>` : ""}
    </li>`).join("");
  $("dubs-empty").hidden = watch.dubs.length > 0;
}

async function initDubForm() {
  if (!user) return;
  $("dubs-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-action='delete-dub']");
    if (!b || !confirm("Remove this dub?")) return;
    try {
      await api.deleteDub(Number(b.closest("li").dataset.id));
      await renderWatch();
    } catch (err) {
      showError($("dub-error"), err);
    }
  });
  if (!(await hasPerk(user, "add_dubs"))) {
    $("dub-hint").textContent = `Reach level ${await perkLevel("add_dubs")} to add dubbing info.`;
    $("dub-hint").hidden = false;
    return;
  }
  const form = $("dub-form");
  const studios = await api.listStudios();
  if (!studios.length) {
    $("dub-hint").innerHTML = `<span>No studios yet.</span> <a href="studios.html" style="color:var(--accent)">Add a studio</a>`;
    $("dub-hint").hidden = false;
    return;
  }
  form.studio_id.innerHTML = studios.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
  form.hidden = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("dub-error"), null);
    try {
      await api.addDub(movieId, {
        studio_id: Number(form.studio_id.value),
        language: form.language.value.trim(),
        watch_url: form.watch_url.value.trim() || null,
      });
      form.reset();
      await renderWatch();
    } catch (err) {
      showError($("dub-error"), err);
    }
  });
}

/* ---------- playlists ---------- */
async function renderPlaylists() {
  const lists = await api.moviePlaylists(movieId);
  $("movie-playlists").innerHTML = lists.map((p) => `
    <li><i class="dot swatch-${escapeHtml(p.color)}"></i><a href="playlist.html?id=${p.id}">${escapeHtml(p.title)}</a>
      <span class="meta">by <span translate="no">${escapeHtml(p.owner.username)}</span> · ${plural(p.likes_count, "like")}</span></li>`).join("");
  $("movie-playlists-empty").hidden = lists.length > 0;
}

async function initAddToPlaylist() {
  if (!user) return;
  const mine = await api.myPlaylists();
  if (!mine.length) return;
  const form = $("add-to-playlist");
  form.playlist_id.innerHTML = mine.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("");
  form.hidden = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("add-to-playlist-error"), null);
    try {
      await api.addPlaylistItem(Number(form.playlist_id.value), { movie_id: movieId, note: form.note.value });
      form.note.value = "";
      await renderPlaylists();
    } catch (err) {
      showError($("add-to-playlist-error"), err);
    }
  });
}

/* ---------- admin ---------- */
const EDIT_FIELDS = ["title", "year", "genre", "description", "poster_url", "backdrop_url", "trailer_url", "release_date", "free_stream_url", "section"];

function initAdmin() {
  const form = $("edit-movie-form");
  $("admin-panel").hidden = false;
  for (const f of EDIT_FIELDS) form.elements[f].value = movie[f] ?? "";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError($("edit-movie-error"), null);
    const fd = new FormData(form);
    try {
      movie = await api.updateMovie(movieId, {
        title: fd.get("title"),
        year: Number(fd.get("year")),
        genre: fd.get("genre"),
        description: fd.get("description"),
        poster_url: fd.get("poster_url") || "",
        backdrop_url: fd.get("backdrop_url") || "",
        trailer_url: fd.get("trailer_url") || "",
        free_stream_url: fd.get("free_stream_url") || "",
        release_date: fd.get("release_date") || null,
        section: fd.get("section"),
      });
      renderHero();
    } catch (err) {
      showError($("edit-movie-error"), err);
    }
  });
  $("delete-movie-btn").addEventListener("click", async () => {
    if (!confirm(`Delete "${movie.title}"? Its reviews and watchlist entries go too.`)) return;
    try {
      await api.deleteMovie(movieId);
      window.location.href = "catalog.html";
    } catch (err) {
      showError($("edit-movie-error"), err);
    }
  });
}

/* ---------- boot ---------- */
async function init() {
  if (!movieId) {
    showError(pageError, new Error("Movie not specified"));
    return;
  }
  try {
    user = await getCurrentUser();
    [movie, credits, reviews] = await Promise.all([api.getMovie(movieId), api.movieCredits(movieId), api.listReviews(movieId)]);
    renderHero();
    quietTopbarTitle();
    renderHeroActions();
    initTrailer();
    renderCredits();
    renderScenes();
    initReviewForm();
    bindReviewInteractions($("reviews-list"), {
      user,
      onError: (err) => showError(pageError, err),
      authorOf: (id) => reviews.find((r) => r.id === id)?.user_id,
    });
    $("hero-actions").addEventListener("click", onHeroAction);
    await loadWatchlistStatus();
    renderReviews();
    renderHistogram();
    renderRelated();
    initDiaryForm();
    renderDiary();
    if (location.hash.startsWith("#review-")) {
      const target = document.querySelector(location.hash);
      if (target) { target.scrollIntoView({ block: "center" }); target.classList.add("is-highlight"); }
    }
    await Promise.all([renderWatch(), renderPlaylists(), loadWatchersFact()]);
    await Promise.all([initDubForm(), initAddToPlaylist()]);
    if (user?.role === "admin") initAdmin();
  } catch (err) {
    showError(pageError, err);
  }
}

init();
