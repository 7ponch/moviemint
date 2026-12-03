import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import {
  bindFollowButtons, emptyLi, followButton, formatDate, intParam, isFollowing, isHttpUrl, movieDescription, movieTitle, plural,
  posterHtml, setPageTitle, todayIso,
} from "./ui.js";

const seriesId = intParam("id");
const pageError = document.getElementById("page-error");
const $ = (id) => document.getElementById(id);

function seriesTile(s) {
  return `
    <li class="tile">
      <a href="series.html?id=${s.id}">${posterHtml(s)}<h3 translate="no">${escapeHtml(movieTitle(s))}</h3></a>
      <span class="meta">${[s.first_air_date ? s.first_air_date.slice(0, 4) : "", s.genre, s.status].filter(Boolean).map(escapeHtml).join(" · ")}</span>
    </li>`;
}

async function showList() {
  $("series-list-view").hidden = false;
  const form = $("series-search");
  const load = async () => {
    const list = await api.listSeries({ q: form.q.value.trim() });
    $("series-list").innerHTML = list.map(seriesTile).join("");
    $("series-empty").hidden = list.length > 0;
  };
  let typing = 0;
  form.q.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(() => load().catch((err) => showError(pageError, err)), 300);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    load().catch((err) => showError(pageError, err));
  });
  $("series-list").innerHTML = emptyLi("Loading…");
  await load();
}

async function showDetail() {
  const [series, user] = await Promise.all([api.getSeries(seriesId), getCurrentUser()]);
  $("series-main").hidden = true;
  $("series-detail-view").hidden = false;
  setPageTitle(movieTitle(series));

  const bg = isHttpUrl(series.backdrop_url) ? series.backdrop_url : isHttpUrl(series.poster_url) ? series.poster_url : null;
  if (bg) $("hero-bg").style.backgroundImage = `url("${encodeURI(bg)}")`;
  $("hero-eyebrow").textContent = ["Series", series.genre, series.first_air_date?.slice(0, 4)].filter(Boolean).join(" · ");
  $("series-title").textContent = movieTitle(series);
  $("hero-desc").textContent = movieDescription(series) || "No description yet.";

  const today = todayIso();
  const seasons = new Set(series.episodes.map((e) => e.season));
  const upcoming = series.episodes.find((e) => e.air_date && e.air_date > today);
  const facts = [
    ["First aired", series.first_air_date ? formatDate(series.first_air_date, { day: "numeric", month: "long", year: "numeric" }) : null],
    ["Status", escapeHtml(series.status) || null],
    ["Seasons", seasons.size ? `${plural(seasons.size, "season")} · ${plural(series.episodes.length, "episode")}` : null],
    ["TMDB rating", series.tmdb_rating ? series.tmdb_rating.toFixed(1) : null],
    ["Next episode", upcoming ? `S${upcoming.season}E${upcoming.number} · ${formatDate(upcoming.air_date)}` : null],
  ];
  $("hero-facts").innerHTML = facts.filter(([, v]) => v)
    .map(([k, v]) => `<div><dt class="eyebrow">${k}</dt><dd style="margin:0"><p>${v}</p></dd></div>`).join("");
  $("next-episode").textContent = upcoming ? `Next: ${formatDate(upcoming.air_date)}` : "";

  const bySeason = new Map();
  for (const ep of series.episodes) {
    if (!bySeason.has(ep.season)) bySeason.set(ep.season, []);
    bySeason.get(ep.season).push(ep);
  }
  const latest = Math.max(...bySeason.keys());
  $("episodes").innerHTML = [...bySeason].map(([season, eps]) => `
    <details ${season === latest ? "open" : ""}>
      <summary>Season ${season} <span class="meta">${plural(eps.length, "episode")}</span></summary>
      <ol>${eps.map((ep) => `
        <li value="${ep.number}"><b>${escapeHtml(ep.title) || `Episode ${ep.number}`}</b>
          <span class="meta"> · ${ep.air_date ? formatDate(ep.air_date) : "TBA"}</span>
          ${ep.air_date && ep.air_date > today ? `<span class="badge">Upcoming</span>` : ""}</li>`).join("")}</ol>
    </details>`).join("") || `<p class="empty">No episodes listed.</p>`;

  const slot = $("follow-slot");
  if (user) {
    slot.innerHTML = `${followButton("series", seriesId, await isFollowing(user, "series", seriesId))}
      <span style="font-size:12px;color:rgba(255,255,255,.7);align-self:center">Get new-episode alerts</span>`;
    bindFollowButtons(slot, (err) => showError(pageError, err));
  }
}

(seriesId ? showDetail() : showList()).catch((err) => {
  $("series-main").hidden = false;
  showError(pageError, err);
});
