import { api } from "./api.js";
import { avatarHtml, escapeHtml, getCurrentUser, showError } from "./auth.js";
import { hydrateWatchers, icon, intParam, listCard, plural, swatchPicker, userLink, setPageTitle } from "./ui.js";

const playlistId = intParam("id");
const pageError = document.getElementById("page-error");
const itemsEl = document.getElementById("playlist-items");
const headEl = document.getElementById("playlist-head");
const editForm = document.getElementById("playlist-edit-form");

let user = null;
let playlist = null;
let editColor = "periwinkle";

function isOwner() {
  return user && playlist && user.id === playlist.owner.id;
}

function ownerActions(index, last) {
  return `
    <button type="button" class="btn btn--sm btn--icon" data-action="up" aria-label="Move up" ${index === 0 ? "disabled" : ""}>${icon("up", "icon icon--sm")}</button>
    <button type="button" class="btn btn--sm btn--icon" data-action="down" aria-label="Move down" ${index === last ? "disabled" : ""}>${icon("down", "icon icon--sm")}</button>
    <button type="button" class="btn btn--sm" data-action="note">Note</button>
    <button type="button" class="btn btn--sm btn--ghost" data-action="remove">Remove</button>`;
}

function render() {
  setPageTitle(playlist.title);
  const likeBtn = user && !isOwner()
    ? `<button type="button" class="btn btn--sm${playlist.liked_by_me ? " is-on" : ""}" id="like-btn">${icon("heart", "icon icon--sm")} ${playlist.liked_by_me ? "Liked" : "Like"}</button>`
    : "";
  headEl.innerHTML = `
    <div class="profile-head__info">
      <p class="eyebrow"><i class="dot swatch-${escapeHtml(playlist.color)}" style="vertical-align:-1px;margin-right:6px"></i>Playlist${playlist.is_public ? "" : " · private"}</p>
      <h1>${escapeHtml(playlist.title)}</h1>
      ${playlist.description ? `<p class="muted">${escapeHtml(playlist.description)}</p>` : ""}
      <p class="meta" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        ${avatarHtml(playlist.owner, "avatar avatar--xs")} ${userLink(playlist.owner)}
        · ${plural(playlist.items_count, "movie")} · ${plural(playlist.likes_count, "like")}
      </p>
    </div>
    <div>${likeBtn}</div>`;

  const last = playlist.items.length - 1;
  itemsEl.innerHTML = playlist.items.map((item, i) => listCard(item.movie, {
    note: item.note,
    sub: ` · #${i + 1}`,
    actions: isOwner() ? ownerActions(i, last) : "",
  })).join("");
  document.getElementById("playlist-items-empty").hidden = playlist.items.length > 0;
  hydrateWatchers(itemsEl);
}

async function reload() {
  playlist = await api.getPlaylist(playlistId);
  render();
}

async function onItemClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const movieId = Number(btn.closest(".card").dataset.movieId);
  const index = playlist.items.findIndex((i) => i.movie.id === movieId);
  try {
    const action = btn.dataset.action;
    if (action === "up") playlist = await api.updatePlaylistItem(playlistId, movieId, { position: index - 1 });
    if (action === "down") playlist = await api.updatePlaylistItem(playlistId, movieId, { position: index + 1 });
    if (action === "remove") playlist = await api.removePlaylistItem(playlistId, movieId);
    if (action === "note") {
      const note = prompt("A short note for this movie", playlist.items[index].note);
      if (note === null) return;
      playlist = await api.updatePlaylistItem(playlistId, movieId, { note: note.slice(0, 300) });
    }
    render();
  } catch (err) {
    showError(pageError, err);
  }
}

async function onHeadClick(e) {
  if (!e.target.closest("#like-btn")) return;
  try {
    if (playlist.liked_by_me) await api.unlikePlaylist(playlistId);
    else await api.likePlaylist(playlistId);
    await reload();
  } catch (err) {
    showError(pageError, err);
  }
}

function initOwnerPanel() {
  document.getElementById("owner-panel").hidden = false;
  editForm.title.value = playlist.title;
  editForm.description.value = playlist.description;
  editForm.is_public.checked = playlist.is_public;
  editColor = playlist.color;
  swatchPicker(document.getElementById("edit-colors"), editColor, (c) => { editColor = c; });
  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("playlist-edit-error");
    showError(errorEl, null);
    try {
      playlist = await api.updatePlaylist(playlistId, {
        title: editForm.title.value,
        description: editForm.description.value,
        is_public: editForm.is_public.checked,
        color: editColor,
      });
      render();
    } catch (err) {
      showError(errorEl, err);
    }
  });
  document.getElementById("playlist-delete").addEventListener("click", async () => {
    if (!confirm(`Delete "${playlist.title}"? This cannot be undone.`)) return;
    try {
      await api.deletePlaylist(playlistId);
      window.location.href = "playlists.html";
    } catch (err) {
      showError(pageError, err);
    }
  });
}

async function init() {
  if (!playlistId) return showError(pageError, new Error("Playlist not specified"));
  try {
    user = await getCurrentUser();
    await reload();
    itemsEl.addEventListener("click", onItemClick);
    headEl.addEventListener("click", onHeadClick);
    if (isOwner()) initOwnerPanel();
  } catch (err) {
    showError(pageError, err);
  }
}

init();
