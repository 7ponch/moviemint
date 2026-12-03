import { api } from "./api.js";
import { escapeHtml, requireLogin, showError } from "./auth.js";
import { bindFollowButtons, followButton, icon, timeAgo } from "./ui.js";

const pageError = document.getElementById("page-error");
const listEl = document.getElementById("notifications");
const unreadOnly = document.getElementById("unread-only");

const KIND_ICONS = {
  level_up: "level", person_movie: "film", studio_dub: "mic", episode: "tv", playlist_like: "heart",
  new_follower: "users", review_like: "heart", review_comment: "comment", premiere: "calendar",
};
const SAFE_LINK = /^[a-z]+\.html(\?[\w=&%-]*)?$/;

async function loadNotifications() {
  const items = await api.notifications(unreadOnly.value === "1");
  listEl.innerHTML = items.map((n) => `
    <li data-id="${n.id}" class="note ${n.read_at ? "read" : "unread"}">
      <span class="note__icon">${icon(KIND_ICONS[n.kind] ?? "bell", "icon icon--sm")}</span>
      <span>
        <a class="note__title" href="${SAFE_LINK.test(n.link) ? escapeHtml(n.link) : "#"}" data-action="open">${escapeHtml(n.title)}</a>
        <span class="meta">${timeAgo(n.created_at)}</span>
      </span>
      ${n.read_at ? "" : `<button type="button" class="btn btn--sm btn--ghost" data-action="read" aria-label="Mark as read">${icon("check", "icon icon--sm")}</button>`}
    </li>`).join("");
  document.getElementById("notifications-empty").hidden = items.length > 0;
  const bell = document.getElementById("nav-bell");
  if (bell) {
    const { unread } = await api.unreadCount();
    if (unread) bell.dataset.count = unread;
    else delete bell.dataset.count;
  }
}

async function onListClick(e) {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const id = Number(target.closest("li").dataset.id);
  if (target.dataset.action === "open") {
    e.preventDefault();
    await api.readNotification(id).catch(() => {});
    window.location.href = target.getAttribute("href");
    return;
  }
  try {
    await api.readNotification(id);
    await loadNotifications();
  } catch (err) {
    showError(pageError, err);
  }
}

function followList(title, kind, items, page) {
  if (!items.length) return "";
  return `<p class="eyebrow" style="margin:6px 0 10px">${title}</p><ul class="list-plain" style="margin-bottom:16px">${items.map((x) => `
    <li><a href="${page}?id=${x.id}">${escapeHtml(x.name ?? x.title)}</a> <span style="margin-left:auto">${followButton(kind, x.id, true)}</span></li>`).join("")}</ul>`;
}

async function loadFollows() {
  const [follows, suggested] = await Promise.all([api.myFollows(), api.suggestedPeople()]);
  const html = followList("People", "people", follows.people, "person.html")
    + followList("Series", "series", follows.series, "series.html")
    + followList("Dubbing studios", "studios", follows.studios, "studios.html");
  document.getElementById("follows").innerHTML = html
    || `<p class="meta">You are not following anyone yet. Follow actors, series and dubbing studios from their pages.</p>`;
  document.getElementById("suggested-people").innerHTML = suggested.map((s) => `
    <li><a href="person.html?id=${s.person.id}">${escapeHtml(s.person.name)}</a>
      <span class="meta">in ${s.watched_together} films you watched</span>
      <span style="margin-left:auto">${followButton("people", s.person.id, false)}</span></li>`).join("");
  document.getElementById("suggested-empty").hidden = suggested.length > 0;
}

async function init() {
  const user = await requireLogin();
  if (!user) return;
  listEl.addEventListener("click", onListClick);
  unreadOnly.addEventListener("change", () => loadNotifications().catch((err) => showError(pageError, err)));
  document.getElementById("read-all").addEventListener("click", async () => {
    await api.readAllNotifications().catch((err) => showError(pageError, err));
    await loadNotifications();
  });
  bindFollowButtons(document.querySelector("main"), (err) => showError(pageError, err));
  try {
    await Promise.all([loadNotifications(), loadFollows()]);
  } catch (err) {
    showError(pageError, err);
  }
}

init();
