import { api } from "./api.js";
import { avatarHtml, escapeHtml, requireLogin, showError } from "./auth.js";
import { initTaste } from "./taste.js";
import { emptyLi, formatDate, hasPerk, levelProgress, perkLevel, playlistCard, timeAgo } from "./ui.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");

const XP_KIND_LABELS = {
  watched: "Watched a movie",
  review: "Wrote a review",
  long_review: "Long review bonus",
  first_review: "First review bonus",
  daily: "Daily visit",
  playlist_like: "Playlist liked",
  suggestion: "Suggestion approved",
};

let user = null;

async function renderHead() {
  const profile = await api.getUser(user.id);
  $("me-head").innerHTML = `
    <div class="profile-head">
      ${avatarHtml(user, "avatar avatar--lg")}
      <div class="profile-head__info">
        <p class="eyebrow">${escapeHtml(user.level.rank)} · member since ${formatDate(user.created_at, { month: "long", year: "numeric" })}</p>
        <h1>${escapeHtml(user.username)}</h1>
        ${levelProgress(user.level)}
      </div>
      <div class="stats">
        <div><b>${profile.stats.watched_count}</b><span>Watched</span></div>
        <div><b>${profile.stats.planned_count}</b><span>Planned</span></div>
        <div><b>${profile.stats.reviews_count}</b><span>Reviews</span></div>
        <a class="stat-btn" href="user.html?id=${user.id}#followers"><b>${profile.followers_count}</b><span>Followers</span></a>
        <a class="stat-btn" href="feed.html#people"><b>${profile.following_count}</b><span>Following</span></a>
      </div>
    </div>
    <div class="form-actions" style="margin-top:18px">
      <a class="btn btn--sm" href="user.html?id=${user.id}">Public profile</a>
      <a class="btn btn--sm" href="watchlist.html">Watchlist</a>
      <a class="btn btn--sm" href="diary.html">Diary</a>
      <a class="btn btn--sm" href="feed.html">Friends feed</a>
      <a class="btn btn--sm" href="tonight.html">Tonight</a>
      <a class="btn btn--sm" href="calendar.html">Calendar</a>
      <a class="btn btn--sm" href="notifications.html">Activity</a>
      <a class="btn btn--sm" href="settings.html">Settings</a>
    </div>`;
}

async function renderXp() {
  const history = await api.myXp();
  $("xp-history").innerHTML = history.map((e) => `
    <li><span class="badge">+${e.amount}</span>${XP_KIND_LABELS[e.kind] ?? escapeHtml(e.kind)}
      <span class="meta" style="margin-left:auto">${timeAgo(e.created_at)}</span></li>`).join("")
    || emptyLi("No XP yet. Watch and review something!");
}

async function renderPlaylists() {
  const mine = await api.myPlaylists();
  $("my-playlist-list").innerHTML = mine.length ? mine.map(playlistCard).join("") : emptyLi("No playlists yet.");
}

async function renderSuggestions() {
  const items = await api.mySuggestions();
  $("my-suggestions").innerHTML = items.map((s) => `
    <li><span class="badge${s.status === "pending" ? " badge--muted" : ""}">${s.status}</span>
      ${escapeHtml(s.title)}${s.year ? ` (${s.year})` : ""}
      ${s.movie_id ? `<a class="link-more" href="movie.html?id=${s.movie_id}">Open</a>` : ""}</li>`).join("");
}

async function initSuggestions() {
  const form = $("suggest-form");
  if (!(await hasPerk(user, "suggest_movies"))) {
    $("suggest-hint").textContent = `Suggesting movies for the catalog unlocks at level ${await perkLevel("suggest_movies")}.`;
    $("suggest-hint").hidden = false;
  } else {
    form.hidden = false;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      showError($("suggest-error"), null);
      try {
        await api.createSuggestion({
          title: form.title.value,
          year: form.year.value ? Number(form.year.value) : null,
          tmdb_id: form.tmdb_id.value ? Number(form.tmdb_id.value) : null,
          note: form.note.value,
        });
        form.reset();
        await renderSuggestions();
      } catch (err) {
        showError($("suggest-error"), err);
      }
    });
  }
  await renderSuggestions();
}

async function init() {
  user = await requireLogin();
  if (!user) return;
  try {
    await Promise.all([renderHead(), initTaste($("taste")), renderXp(), renderPlaylists(), initSuggestions()]);
  } catch (err) {
    showError(pageError, err);
  }
}

init();
