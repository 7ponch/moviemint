import { api } from "./api.js";
import { escapeHtml, requireLogin, showError } from "./auth.js";
import { genreName, isHttpUrl, movieTitle, plural, setHeadArt, stars, todayIso } from "./ui.js";
import { dateString, t } from "./i18n.js";
import { icon } from "./icons.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const MONTHS = Array.from({ length: 12 }, (_, i) => dateString(new Date(2000, i, 1), { month: "short" }).replace(".", "").slice(0, 3));
let data = null;
let year = new Date().getFullYear();
let editing = null;

function hours(minutes) {
  if (!minutes) return "0";
  const h = minutes / 60;
  return h >= 10 ? Math.round(h).toString() : h.toFixed(1);
}

function renderStats() {
  const s = data.stats;
  $("diary-stats").innerHTML = [
    [s.films, plural(s.films, "film").replace(/^\d+ /, "")],
    [s.entries, plural(s.entries, "viewing").replace(/^\d+ /, "")],
    [s.rewatches, plural(s.rewatches, "rewatch", "rewatches").replace(/^\d+ /, "")],
    [hours(s.minutes), "hours"],
    [s.average_rating ? s.average_rating.toFixed(1) : "—", "average rating"],
  ].map(([n, label]) => `<li class="stat"><b>${n}</b><span>${label}</span></li>`).join("");
}

/* Bars per month: one series, so one colour and no legend; the title names it. */
function renderChart() {
  const counts = data.stats.by_month;
  const panel = $("diary-chart-panel");
  panel.hidden = !data.items.length || year === null;
  if (panel.hidden) return;
  const max = Math.max(1, ...counts);
  const best = counts.indexOf(Math.max(...counts));
  $("diary-chart-note").textContent = counts[best] ? `Busiest: ${dateString(new Date(2000, best, 1), { month: "long" })}` : "";
  $("diary-chart").innerHTML = `
    <ol class="histogram__bars month-bars" aria-label="Films watched per month">
      ${counts.map((n, i) => `
        <li title="${plural(n, "film")} in ${MONTHS[i]}">
          <span class="histogram__bar" style="--h:${Math.round((n / max) * 100)}%"><b>${n || ""}</b></span>
          <span class="histogram__label">${MONTHS[i]}</span>
        </li>`).join("")}
    </ol>`;
}

function entryRow(e) {
  const m = e.movie;
  const day = new Date(`${e.watched_on}T00:00:00`);
  return `
    <li class="diary-row" data-entry="${e.id}">
      <span class="diary-row__day"><b>${day.getDate()}</b><span>${dateString(day, { weekday: "short" })}</span></span>
      <a class="diary-row__poster" href="movie.html?id=${m.id}" tabindex="-1" aria-hidden="true">${isHttpUrl(m.poster_url) ? `<img src="${escapeHtml(m.poster_url)}" alt="" loading="lazy">` : ""}</a>
      <div class="diary-row__info">
        <a class="diary-row__title" href="movie.html?id=${m.id}" translate="no">${escapeHtml(movieTitle(m))}</a>
        <span class="meta">${m.year} · ${escapeHtml(genreName(m.genre))}${e.rewatch ? ` · <span class="badge badge--muted">rewatch</span>` : ""}</span>
        ${e.note ? `<p class="diary-row__note" translate="no">${escapeHtml(e.note)}</p>` : ""}
      </div>
      <span class="diary-row__rating">${e.rating ? stars(e.rating) : `<button type="button" class="diary-row__rate" data-edit="${e.id}">${icon("plus", "icon icon--sm")}<span>Rate</span></button>`}</span>
      <button type="button" class="icon-btn" data-edit="${e.id}" aria-label="Edit entry">Edit</button>
    </li>`;
}

function renderList() {
  const box = $("diary-list");
  if (!data.items.length) {
    box.innerHTML = `<div class="empty">
      <p class="serif" style="font-size:22px;color:var(--text)">Nothing logged${year ? ` in ${year}` : ""}</p>
      <p>Mark a film as watched, or use “Log a viewing” on any movie page — it lands here with the date.</p></div>`;
    return;
  }
  const groups = new Map();
  for (const e of data.items) {
    const key = e.watched_on.slice(0, 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  box.innerHTML = [...groups].map(([key, entries]) => {
    const d = new Date(`${key}-01T00:00:00`);
    return `<section class="diary-month">
      <h2 class="diary-month__title">${dateString(d, { month: "long" })} <span>${d.getFullYear()}</span><span class="meta">${plural(entries.length, "film")}</span></h2>
      <ol class="diary-rows">${entries.map(entryRow).join("")}</ol></section>`;
  }).join("");
}

function renderYears() {
  const select = $("diary-year");
  const years = [...new Set([new Date().getFullYear(), ...data.years])].sort((a, b) => b - a);
  select.innerHTML = years.map((y) => `<option value="${y}"${y === year ? " selected" : ""}>${y}</option>`).join("")
    + `<option value="all"${year === null ? " selected" : ""}>All years</option>`;
  select.dispatchEvent(new Event("options-changed"));
}

async function load() {
  data = await api.diary(year ? { year } : {});
  $("diary-eyebrow").textContent = year ? `Your ${year} in films` : "Every film you watched, by date";
  setHeadArt(document.querySelector(".page-head"), data.items.map((e) => e.movie.backdrop_url));
  renderYears();
  renderStats();
  renderChart();
  renderList();
}

function openEditor(entry) {
  editing = entry;
  const form = $("diary-edit");
  $("diary-edit-title").textContent = movieTitle(entry.movie);
  form.watched_on.value = entry.watched_on;
  form.watched_on.max = todayIso();
  form.rating.value = entry.rating ?? "";
  form.rewatch.checked = entry.rewatch;
  form.note.value = entry.note;
  showError($("diary-edit-error"), null);
  $("diary-dialog").showModal();
}

function initEditor() {
  const form = $("diary-edit");
  form.rating.innerHTML = `<option value="">No rating</option>` + Array.from({ length: 10 }, (_, i) => `<option value="${10 - i}">${10 - i} / 10</option>`).join("");
  form.addEventListener("submit", async (e) => {
    if (e.submitter?.value !== "save") return;
    e.preventDefault();
    try {
      await api.updateDiary(editing.id, {
        watched_on: form.watched_on.value,
        rating: form.rating.value ? Number(form.rating.value) : null,
        clear_rating: !form.rating.value,
        rewatch: form.rewatch.checked,
        note: form.note.value,
      });
      $("diary-dialog").close();
      await load();
    } catch (err) {
      showError($("diary-edit-error"), err);
    }
  });
  $("diary-delete").addEventListener("click", async () => {
    if (!confirm("Delete this diary entry? The film stays marked as watched.")) return;
    try {
      await api.deleteDiary(editing.id);
      $("diary-dialog").close();
      await load();
    } catch (err) {
      showError($("diary-edit-error"), err);
    }
  });
  $("diary-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) openEditor(data.items.find((x) => x.id === Number(b.dataset.edit)));
  });
  $("diary-year").addEventListener("change", (e) => {
    year = e.target.value === "all" ? null : Number(e.target.value);
    load().catch((err) => showError(pageError, err));
  });
}

async function init() {
  if (!(await requireLogin())) return;
  initEditor();
  try {
    await load();
  } catch (err) {
    showError(pageError, err);
  }
}

init();
