import { api } from "./api.js";
import { escapeHtml, requireLogin, showError } from "./auth.js";
import { formatDate, hydrateWatchers, listCard } from "./ui.js";

const listEl = document.getElementById("watchlist");
const emptyEl = document.getElementById("watchlist-empty");
const pageError = document.getElementById("page-error");
const tabs = document.getElementById("status-tabs");

let currentStatus = "";

function actions(item) {
  const other = item.status === "planned" ? "watched" : "planned";
  return `
    <button type="button" class="btn btn--sm" data-action="set" data-status="${other}">
      ${other === "watched" ? "Mark watched" : "Back to plan"}</button>
    <button type="button" class="btn btn--sm btn--ghost" data-action="remove" aria-label="Remove from watchlist">Remove</button>`;
}

async function loadWatchlist() {
  showError(pageError, null);
  try {
    const items = await api.listWatchlist(currentStatus || undefined);
    listEl.innerHTML = items.map((item) => listCard(item.movie, {
      sub: ` · ${item.status === "watched" ? "Watched" : "Planned"} ${formatDate(item.created_at)}`,
      actions: actions(item),
    })).join("");
    emptyEl.hidden = items.length > 0;
    hydrateWatchers(listEl);
  } catch (err) {
    showError(pageError, err);
  }
}

async function onListClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const movieId = Number(btn.closest(".card").dataset.movieId);
  btn.disabled = true;
  try {
    if (btn.dataset.action === "set") await api.updateWatchlist(movieId, btn.dataset.status);
    if (btn.dataset.action === "remove") await api.removeFromWatchlist(movieId);
    await loadWatchlist();
  } catch (err) {
    showError(pageError, err);
    btn.disabled = false;
  }
}

async function loadLabels() {
  const mine = await api.myPlaylists();
  if (!mine.length) return;
  document.getElementById("labels-bar").hidden = false;
  document.getElementById("labels").innerHTML = mine.map((p) => `
    <li><a class="chip" href="playlist.html?id=${p.id}"><i class="dot swatch-${escapeHtml(p.color)}"></i>${escapeHtml(p.title)}</a></li>`).join("");
}

async function init() {
  const user = await requireLogin();
  if (!user) return;
  tabs.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-status]");
    if (!btn) return;
    currentStatus = btn.dataset.status;
    for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === btn));
    loadWatchlist();
  });
  listEl.addEventListener("click", onListClick);
  await Promise.all([loadWatchlist(), loadLabels().catch(() => {})]);
}

init();
