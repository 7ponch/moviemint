import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { formatDate, isHttpUrl, movieTitle, param, setHeadArt, setPageTitle, tile } from "./ui.js";
import { dateString } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => dateString(new Date(2024, 0, 1 + i), { weekday: "short" }));
let month = /^\d{4}-\d{2}$/.test(param("month") || "") ? param("month") : thisMonth();
let user = null;

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function shift(m, by) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function chip(m, planned) {
  return `<a class="cal-film${planned ? " is-planned" : ""}" translate="no" href="movie.html?id=${m.id}" title="${escapeHtml(movieTitle(m))}">
    ${isHttpUrl(m.poster_url) ? `<img src="${escapeHtml(m.poster_url.replace("/w500/", "/w92/"))}" alt="" loading="lazy">` : "<span></span>"}
    <span class="cal-film__title">${escapeHtml(movieTitle(m))}</span></a>`;
}

function render(data) {
  const [y, mo] = data.month.split("-").map(Number);
  const first = new Date(y, mo - 1, 1);
  const days = new Date(y, mo, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const byDay = new Map(data.days.map((d) => [Number(d.date.slice(8, 10)), d.movies]));
  const planned = new Set(data.planned_ids);
  const today = new Date();
  const isThisMonth = today.getFullYear() === y && today.getMonth() === mo - 1;
  const label = dateString(first, { month: "long", year: "numeric" });
  $("cal-title").textContent = label;
  setPageTitle(`Calendar · ${label}`);

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(`<li class="cal-day is-pad" aria-hidden="true"></li>`);
  for (let d = 1; d <= days; d++) {
    const films = byDay.get(d) || [];
    const shown = films.slice(0, 3);
    const more = films.length - shown.length;
    const date = new Date(y, mo - 1, d);
    cells.push(`
      <li class="cal-day${isThisMonth && d === today.getDate() ? " is-today" : ""}${films.length ? " has-films" : ""}${date < new Date(today.toDateString()) ? " is-past" : ""}">
        <span class="cal-day__n"><b>${d}</b><span class="cal-day__wd">${dateString(date, { weekday: "short" })}</span></span>
        ${shown.map((m) => chip(m, planned.has(m.id))).join("")}
        ${more > 0 ? `<span class="meta cal-more">+${more} more</span>` : ""}
      </li>`);
  }
  const planFirst = data.days.flatMap((d) => d.movies).sort((a, b) => planned.has(b.id) - planned.has(a.id));
  setHeadArt(document.querySelector(".page-head"), [...planFirst, ...data.upcoming].map((m) => m.backdrop_url));
  const total = data.days.reduce((n, d) => n + d.movies.length, 0);
  $("cal").innerHTML = `
    <ol class="cal-head" aria-hidden="true">${WEEKDAYS.map((w) => `<li>${w}</li>`).join("")}</ol>
    <ol class="cal-grid" aria-label="${label}">${cells.join("")}</ol>
    ${total ? "" : `<p class="empty">No premieres in our catalogue for ${escapeHtml(label)} yet.</p>`}`;

  $("upcoming").innerHTML = data.upcoming.map((m) => tile(m, `${formatDate(m.release_date, { day: "numeric", month: "short" })}${planned.has(m.id) ? " · planned" : ""}`)).join("")
    || `<li class="meta">Nothing announced yet.</li>`;
  $("cal-hint").textContent = user
    ? "Films on your watchlist are highlighted. You get a notification on their premiere day."
    : "Log in and add films to your watchlist to get a notification on their premiere day.";
}

async function load() {
  try {
    render(await api.calendar(month));
    history.replaceState(null, "", month === thisMonth() ? "calendar.html" : `calendar.html?month=${month}`);
  } catch (err) {
    showError(pageError, err);
  }
}

async function init() {
  user = await getCurrentUser();
  $("cal-prev").addEventListener("click", () => { month = shift(month, -1); load(); });
  $("cal-next").addEventListener("click", () => { month = shift(month, 1); load(); });
  $("cal-today").addEventListener("click", () => { month = thisMonth(); load(); });
  load();
}

init();
