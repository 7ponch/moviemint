import { api } from "./api.js";
import { avatarHtml, escapeHtml, getCurrentUser, showError } from "./auth.js";
import { emptyLi, formatDate, intParam, levelBadge, levelProgress, playlistCard, setPageTitle } from "./ui.js";
import { bindUserFollow, openReportDialog, userFollowButton } from "./social.js";

const userId = intParam("id");
const pageError = document.getElementById("page-error");
const $ = (id) => document.getElementById(id);

export function personRow(u, viewer) {
  const tag = u.follows_you && u.you_follow ? "Friends" : u.follows_you ? "Follows you" : "";
  return `
    <li class="person-row">
      <a href="user.html?id=${u.id}">${avatarHtml(u, "avatar avatar--round")}</a>
      <div class="person-row__info">
        <a class="name" href="user.html?id=${u.id}" translate="no">${escapeHtml(u.username)}</a>
        <span class="meta">${levelBadge(u.level)}${tag ? ` · ${tag}` : ""}</span>
      </div>
      ${viewer && viewer.id !== u.id
        ? userFollowButton({ id: u.id, is_following: Boolean(u.you_follow), follows_you: Boolean(u.follows_you) }) : ""}
    </li>`;
}

async function showPeople(kind) {
  const list = $("people-list");
  const viewer = await getCurrentUser();
  $("people-title").textContent = kind === "followers" ? "Followers" : "Following";
  for (const b of document.querySelectorAll("[data-people]")) b.setAttribute("aria-pressed", String(b.dataset.people === kind));
  $("people-section").hidden = false;
  list.innerHTML = `<li class="meta">Loading…</li>`;
  try {
    const people = kind === "followers" ? await api.followers(userId) : await api.following(userId);
    list.innerHTML = people.length ? people.map((u) => personRow(u, viewer)).join("")
      : emptyLi(kind === "followers" ? "No followers yet." : "Not following anyone yet.");
  } catch (err) {
    showError(pageError, err);
  }
}

async function init() {
  if (!userId) return showError(pageError, new Error("User not specified"));
  try {
    const viewer = await getCurrentUser();
    const self = viewer && viewer.id === userId;
    const [profile, playlists] = await Promise.all([api.getUser(userId), api.userPlaylists(userId)]);
    setPageTitle(profile.username);
    $("user").innerHTML = `
      <div class="profile-head">
        ${avatarHtml(profile, "avatar avatar--lg")}
        <div class="profile-head__info">
          <p class="eyebrow">${escapeHtml(profile.level.rank)} · member since ${formatDate(profile.created_at, { month: "long", year: "numeric" })}${profile.follows_you ? " · follows you" : ""}</p>
          <h1 translate="no">${escapeHtml(profile.username)}</h1>
          ${levelProgress(profile.level)}
          <div class="profile-actions">
            ${self ? `<a class="btn btn--sm" href="profile.html">Edit your profile</a>`
              : viewer ? userFollowButton(profile) : `<a class="btn btn--sm btn--primary" href="login.html?next=${encodeURIComponent(location.pathname + location.search)}">Log in to follow</a>`}
            ${viewer && !self ? `<button type="button" class="btn btn--sm btn--ghost" id="report-user">Report</button>` : ""}
          </div>
        </div>
        <div class="stats">
          <div><b>${profile.stats.watched_count}</b><span>Watched</span></div>
          <div><b>${profile.stats.reviews_count}</b><span>Reviews</span></div>
          <button type="button" class="stat-btn" data-people="followers"><b id="followers-count">${profile.followers_count}</b><span>Followers</span></button>
          <button type="button" class="stat-btn" data-people="following"><b>${profile.following_count}</b><span>Following</span></button>
        </div>
      </div>`;
    bindUserFollow($("user"), {
      onError: (err) => showError(pageError, err),
      onChange: (state) => { $("followers-count").textContent = state.followers_count; },
    });
    bindUserFollow($("people-list"), { onError: (err) => showError(pageError, err) });
    $("report-user")?.addEventListener("click", () => openReportDialog("user", userId));
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-people]");
      if (b) showPeople(b.dataset.people);
    });
    if (location.hash === "#followers" || location.hash === "#following") showPeople(location.hash.slice(1));
    $("user-playlists").innerHTML = playlists.length
      ? playlists.map(playlistCard).join("") : emptyLi("No public playlists.");
  } catch (err) {
    showError(pageError, err);
  }
}

if (document.body.dataset.page === "user") init();
