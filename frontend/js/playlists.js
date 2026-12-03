import { api } from "./api.js";
import { getCurrentUser, showError } from "./auth.js";
import { emptyLi, hasPerk, perkLevel, playlistCard, swatchPicker } from "./ui.js";

const PAGE_SIZE = 20;
const pageError = document.getElementById("page-error");
const filters = document.getElementById("playlist-filters");
const tabs = document.getElementById("sort-tabs");
const listEl = document.getElementById("playlist-list");
const moreBtn = document.getElementById("playlist-more");
let sort = "popular";
let offset = 0;

async function load(append = false) {
  showError(pageError, null);
  if (!append) offset = 0;
  try {
    let items;
    if (sort === "mine") {
      items = await api.myPlaylists();
      const q = filters.q.value.trim().toLowerCase();
      if (q) items = items.filter((p) => p.title.toLowerCase().includes(q));
      moreBtn.hidden = true;
    } else {
      items = await api.listPlaylists({ q: filters.q.value.trim(), sort, limit: PAGE_SIZE, offset });
      moreBtn.hidden = items.length < PAGE_SIZE;
    }
    const html = items.map(playlistCard).join("");
    if (append) listEl.insertAdjacentHTML("beforeend", html);
    else listEl.innerHTML = html;
    offset += items.length;
    document.getElementById("playlist-empty").hidden = offset > 0;
  } catch (err) {
    showError(pageError, err);
  }
}

async function initCreate() {
  const user = await getCurrentUser();
  const hint = document.getElementById("create-hint");
  if (!user) {
    hint.innerHTML = `<a href="login.html?next=/playlists.html" style="color:var(--accent)">Log in</a> to make your own playlists.`;
    hint.hidden = false;
    return;
  }
  tabs.querySelector('[data-sort="mine"]').hidden = false;
  if (!(await hasPerk(user, "playlists"))) {
    hint.textContent = `Your own playlists unlock at level ${await perkLevel("playlists")} (you are level ${user.level.level}).`;
    hint.hidden = false;
    return;
  }
  const dialog = document.getElementById("playlist-dialog");
  const form = document.getElementById("playlist-form");
  let color = "periwinkle";
  swatchPicker(document.getElementById("pl-colors"), color, (c) => { color = c; });
  const btn = document.getElementById("new-playlist-btn");
  btn.hidden = false;
  btn.addEventListener("click", () => dialog.showModal());
  document.getElementById("pl-cancel").addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("playlist-error");
    showError(errorEl, null);
    try {
      const p = await api.createPlaylist({
        title: form.title.value,
        description: form.description.value,
        is_public: form.is_public.checked,
        color,
      });
      window.location.href = `playlist.html?id=${p.id}`;
    } catch (err) {
      showError(errorEl, err);
    }
  });
}

let typing = 0;
filters.q.addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => load(), 300);
});
filters.addEventListener("submit", (e) => {
  e.preventDefault();
  load();
});
tabs.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-sort]");
  if (!b) return;
  sort = b.dataset.sort;
  for (const x of tabs.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
  load();
});
moreBtn.addEventListener("click", () => load(true));
listEl.innerHTML = emptyLi("Loading…");
Promise.all([load(), initCreate()]).catch((err) => showError(pageError, err));
