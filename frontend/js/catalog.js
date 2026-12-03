import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { hydrateWatchers, listCard, param } from "./ui.js";

const PAGE_SIZE = 24;
const listEl = document.getElementById("movie-list");
const emptyEl = document.getElementById("movie-empty");
const pageError = document.getElementById("page-error");
const filters = document.getElementById("filters");
const tabs = document.getElementById("section-tabs");
const moreBtn = document.getElementById("load-more");
let offset = 0;

function readFilters() {
  return {
    q: filters.q.value.trim(),
    genre: filters.genre.value,
    sort: filters.sort.value,
    section: filters.section.value,
  };
}

function syncUrl() {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(readFilters())) if (v && !(k === "sort" && v === "new")) params.set(k, v);
  const qs = params.toString();
  history.replaceState(null, "", `${location.pathname}${qs ? `?${qs}` : ""}`);
}

async function loadMovies({ append = false } = {}) {
  showError(pageError, null);
  if (!append) offset = 0;
  try {
    const movies = await api.listMovies({ ...readFilters(), limit: PAGE_SIZE, offset });
    const html = movies.map((m) => listCard(m)).join("");
    if (append) listEl.insertAdjacentHTML("beforeend", html);
    else listEl.innerHTML = html;
    offset += movies.length;
    emptyEl.hidden = offset > 0;
    moreBtn.hidden = movies.length < PAGE_SIZE;
    hydrateWatchers(listEl);
    if (!append) syncUrl();
  } catch (err) {
    showError(pageError, err);
  }
}

function setSection(value) {
  filters.section.value = value;
  for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.section === value));
}

function initAdmin() {
  const panel = document.getElementById("admin-panel");
  const form = document.getElementById("create-movie-form");
  const errorEl = document.getElementById("create-movie-error");
  panel.hidden = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(errorEl, null);
    const fd = new FormData(form);
    const opt = (k) => fd.get(k) || null;
    try {
      const m = await api.createMovie({
        title: fd.get("title"),
        year: Number(fd.get("year")),
        genre: fd.get("genre"),
        description: fd.get("description"),
        poster_url: opt("poster_url"),
        backdrop_url: opt("backdrop_url"),
        trailer_url: opt("trailer_url"),
        free_stream_url: opt("free_stream_url"),
        release_date: opt("release_date"),
        section: fd.get("section"),
      });
      window.location.href = `movie.html?id=${m.id}`;
    } catch (err) {
      showError(errorEl, err);
    }
  });
}

async function init() {
  for (const key of ["q", "sort"]) {
    if (param(key)) filters[key].value = param(key);
  }
  setSection(param("section") || "");

  try {
    const genres = await api.genres();
    filters.genre.insertAdjacentHTML("beforeend", genres
      .map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)} (${g.count})</option>`).join(""));
    if (param("genre")) filters.genre.value = param("genre");
  } catch {
    /* genres are optional */
  }

  let typing = 0;
  filters.q.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => loadMovies(), 300);
  });
  filters.addEventListener("submit", (e) => {
    e.preventDefault();
    loadMovies();
  });
  filters.genre.addEventListener("change", () => loadMovies());
  filters.sort.addEventListener("change", () => loadMovies());
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-section]");
    if (!b) return;
    setSection(b.dataset.section);
    loadMovies();
  });
  moreBtn.addEventListener("click", () => loadMovies({ append: true }));

  const user = await getCurrentUser();
  if (user) {
    const randomBtn = document.getElementById("random-btn");
    randomBtn.hidden = false;
    randomBtn.addEventListener("click", async () => {
      try {
        const m = await api.randomMovie(filters.genre.value || undefined);
        window.location.href = `movie.html?id=${m.id}`;
      } catch (err) {
        showError(pageError, err);
      }
    });
  }
  if (user?.role === "admin") initAdmin();
  await loadMovies();
}

init();
