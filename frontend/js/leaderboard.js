import { api } from "./api.js";
import { avatarHtml, escapeHtml, getCurrentUser, showError } from "./auth.js";
import { levelsInfo } from "./ui.js";

const XP_LABELS = {
  watched: "Mark a movie as watched",
  review: "Write a review",
  long_review: "Long review bonus",
  first_review: "First review of a movie",
  daily: "Visit once a day",
  playlist_like: "Someone likes your playlist",
  suggestion: "Your movie suggestion is approved",
};

const PERK_LABELS = {
  playlists: "Create playlists",
  avatar: "Set an avatar",
  suggest_movies: "Suggest movies for the catalog",
  add_dubs: "Add dubbing studios and dubs",
  featured_reviews: "Long reviews featured on the home page",
};

async function init() {
  try {
    const [board, info, me] = await Promise.all([api.leaderboard(), levelsInfo(), getCurrentUser()]);
    document.getElementById("leaderboard").innerHTML = board.map((u) => `
      <li${me && me.id === u.id ? ' style="color:var(--accent)"' : ""}>
        ${avatarHtml(u, "avatar avatar--round")}
        <a href="user.html?id=${u.id}"><b style="font-weight:500">${escapeHtml(u.username)}</b><br>
          <span class="meta">Level ${u.level.level} · ${escapeHtml(u.level.rank)}</span></a>
        <span class="meta">${u.level.xp} XP</span>
      </li>`).join("");

    const perks = Object.entries(info.perks).sort((a, b) => a[1] - b[1]);
    document.getElementById("levels-info").innerHTML = `
      <div class="panel__head"><h2>How levels work</h2></div>
      <p class="eyebrow" style="margin-bottom:10px">Earning XP</p>
      <ul class="list-plain">${Object.entries(info.xp_rules).map(([k, v]) => `
        <li><span class="badge">+${v}</span>${escapeHtml(XP_LABELS[k] ?? k)}</li>`).join("")}</ul>
      <p class="meta" style="margin:12px 0 22px">Hidden gems pay ×${info.hidden_gem_multiplier} for watching and reviewing.
        A review counts as long at ${info.long_review_chars} characters. Undoing an action takes its XP back.</p>
      <p class="eyebrow" style="margin-bottom:10px">Ranks</p>
      <ul class="list-plain">${info.ranks.map((r) => `<li><span class="badge badge--muted">Lv ${r.min_level}+</span>${escapeHtml(r.name)}</li>`).join("")}</ul>
      <p class="eyebrow" style="margin:22px 0 10px">Unlocks</p>
      <ul class="list-plain">${perks.map(([k, lvl]) => `<li><span class="badge badge--muted">Lv ${lvl}</span>${escapeHtml(PERK_LABELS[k] ?? k)}</li>`).join("")}</ul>`;
  } catch (err) {
    showError(document.getElementById("page-error"), err);
  }
}

init();
