import { api } from "./api.js";
import { requireLogin, escapeHtml, showError } from "./auth.js";
import { formatDate } from "./ui.js";
import { initSecurity } from "./admin-security.js";

const pageError = document.getElementById("page-error");
const status = document.getElementById("tmdb-status");
const searchForm = document.getElementById("tmdb-search-form");
const resultsEl = document.getElementById("tmdb-results");

function resultRow(r, kind) {
  const existingId = kind === "movie" ? r.movie_id : r.series_id;
  const page = kind === "movie" ? "movie.html" : "series.html";
  return `
    <li data-tmdb-id="${r.tmdb_id}" data-kind="${kind}">
      ${r.poster_url ? `<img src="${escapeHtml(r.poster_url)}" alt="" width="46">` : ""}
      ${escapeHtml(r.title)} ${r.release_date ? `(${formatDate(r.release_date)})` : ""}
      ${existingId ? `<a href="${page}?id=${existingId}">in catalog</a> <button type="button" data-action="import">Refresh</button>`
        : `<button type="button" data-action="import">Import</button>`}
    </li>`;
}

async function onSearch(e) {
  e.preventDefault();
  showError(pageError, null);
  const kind = searchForm.kind.value;
  try {
    const q = searchForm.q.value.trim();
    const results = kind === "movie" ? await api.admin.tmdbSearch(q) : await api.admin.tmdbSearchSeries(q);
    resultsEl.innerHTML = results.map((r) => resultRow(r, kind)).join("") || "<li>No results.</li>";
  } catch (err) {
    showError(pageError, err);
  }
}

async function onImport(e) {
  const btn = e.target.closest("button[data-action='import']");
  if (!btn) return;
  const li = btn.closest("li");
  const tmdbId = Number(li.dataset.tmdbId);
  btn.disabled = true;
  try {
    if (li.dataset.kind === "movie") {
      const m = await api.admin.tmdbImportMovie(tmdbId);
      status.innerHTML = `Imported <a href="movie.html?id=${m.id}">${escapeHtml(m.title)}</a>`;
    } else {
      const s = await api.admin.tmdbImportSeries(tmdbId);
      status.innerHTML = `Imported <a href="series.html?id=${s.id}">${escapeHtml(s.title)}</a>`;
    }
  } catch (err) {
    showError(pageError, err);
  } finally {
    btn.disabled = false;
  }
}

async function onListImport(e) {
  e.preventDefault();
  const form = e.target;
  status.textContent = "Importing…";
  try {
    const r = await api.admin.tmdbImportList(form.name.value, Number(form.pages.value));
    status.textContent = `Imported ${r.imported.length}, failed ${r.failed.length}.`
      + r.failed.map((f) => ` [${f.tmdb_id ?? `page ${f.page}`}: ${f.detail}]`).join("");
  } catch (err) {
    status.textContent = "";
    showError(pageError, err);
  }
}

async function loadSuggestions() {
  const items = await api.admin.suggestions("pending");
  document.getElementById("suggestions").innerHTML = items.map((s) => `
    <li data-id="${s.id}">
      ${escapeHtml(s.title)}${s.year ? ` (${s.year})` : ""}${s.tmdb_id ? ` · TMDB ${s.tmdb_id}` : ""}
      ${s.note ? `<p>${escapeHtml(s.note)}</p>` : ""}
      ${s.tmdb_id ? "" : `<label>Genre <input name="genre" value="Unknown" maxlength="50"></label>`}
      <button type="button" data-action="approve">Approve</button>
      <button type="button" data-action="reject">Reject</button>
    </li>`).join("");
  document.getElementById("suggestions-empty").hidden = items.length > 0;
}

async function onSuggestionClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const li = btn.closest("li");
  const id = Number(li.dataset.id);
  try {
    if (btn.dataset.action === "approve") {
      await api.admin.approveSuggestion(id, li.querySelector("input[name='genre']")?.value.trim());
    } else {
      await api.admin.rejectSuggestion(id);
    }
    await loadSuggestions();
  } catch (err) {
    showError(pageError, err);
  }
}

async function init() {
  const user = await requireLogin();
  if (!user) return;
  if (user.role !== "admin") {
    showError(pageError, new Error("Admins only"));
    document.querySelectorAll(".admin-pane").forEach((s) => (s.hidden = true));
    return;
  }
  initSecurity(user);
  searchForm.addEventListener("submit", onSearch);
  resultsEl.addEventListener("click", onImport);
  document.getElementById("tmdb-list-form").addEventListener("submit", onListImport);
  document.getElementById("suggestions").addEventListener("click", onSuggestionClick);
  document.getElementById("run-daily").addEventListener("click", async () => {
    const out = document.getElementById("daily-status");
    try {
      const r = await api.admin.runDaily();
      out.textContent = `Refreshed ${r.series_refreshed} series, sent notifications for ${r.episodes_notified} episodes.`;
    } catch (err) {
      showError(pageError, err);
    }
  });
  await loadSuggestions().catch((err) => showError(pageError, err));
}

init();
