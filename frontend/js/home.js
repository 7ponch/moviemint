import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { renderTasteBanner } from "./taste.js";
import {
  emptyLi, formatDate, movieScore, movieTitle, playlistCard, plural, posterHtml, ratingHtml, reviewCard, tile,
} from "./ui.js";
import { setupShowcase } from "./showcase.js";

const pageError = document.getElementById("page-error");
let home = null;

/* ---------- pick of the week ---------- */
function renderPick(source) {
  const pool = { best: home.best_new, gem: home.hidden_gems, fresh: home.new_releases }[source];
  const m = pool[0] || home.pick;
  const box = document.getElementById("pick");
  if (!m) {
    box.innerHTML = `<p class="empty">Nothing to pick yet.</p>`;
    return;
  }
  box.innerHTML = `
    <article class="pick">
      <a href="movie.html?id=${m.id}">${posterHtml(m)}</a>
      <div>
        <h3>${escapeHtml(m.title)}</h3>
        <p class="meta">${escapeHtml(m.genre)} · ${m.release_date ? formatDate(m.release_date) : m.year}</p>
        ${ratingHtml(m, "stars stars--lg")}
        ${m.description ? `<p class="desc">${escapeHtml(m.description)}</p>` : `<p class="desc">No description yet.</p>`}
        <a class="btn" href="movie.html?id=${m.id}">Read more</a>
      </div>
    </article>
    ${morePicks(pool.filter((x) => x.id !== m.id).slice(0, 10))}`;
  fitMorePicks();
}

/* Hide the rows that would be cut off at the bottom of the panel. */
function fitMorePicks() {
  const ul = document.querySelector("#pick .pick-more ul");
  if (!ul) return;
  const rows = [...ul.children];
  rows.forEach((li) => { li.hidden = false; });
  if (getComputedStyle(ul).contain === "none") return;
  const bottom = ul.getBoundingClientRect().bottom;
  rows.forEach((li) => { li.hidden = li.getBoundingClientRect().bottom > bottom + 1; });
}
new ResizeObserver(fitMorePicks).observe(document.querySelector(".home-panels"));

function morePicks(movies) {
  if (!movies.length) return "";
  return `
    <div class="pick-more">
      <p class="eyebrow">More from this pick</p>
      <ul>
        ${movies.map((x) => {
          const score = movieScore(x);
          return `
          <li>
            <a href="movie.html?id=${x.id}">
              ${posterHtml(x)}
              <span class="pick-more__text">
                <span class="pick-more__title" translate="no">${escapeHtml(movieTitle(x))}</span>
                <span class="meta">${escapeHtml(x.genre)} · ${x.year}</span>
              </span>
              ${score ? `<span class="pick-more__score">★ ${score.toFixed(1)}</span>` : ""}
            </a>
          </li>`;
        }).join("")}
      </ul>
    </div>`;
}

/* ---------- popular ---------- */
async function loadPopular() {
  const days = document.getElementById("popular-days").value;
  const genre = document.getElementById("popular-genre").value;
  const list = document.getElementById("popular");
  try {
    const items = await api.trending({ days, genre, limit: 8 });
    list.innerHTML = items.length
      ? items.map((p) => tile(p.movie, `${escapeHtml(p.movie.genre)} · ${p.viewers ? plural(p.viewers, "viewer") : `★ ${(p.movie.tmdb_rating || 0).toFixed(1)}`}`)).join("")
      : emptyLi("Nobody added movies in this period yet.");
  } catch (err) {
    showError(pageError, err);
  }
}

async function loadGenres() {
  const select = document.getElementById("popular-genre");
  const genres = await api.genres();
  select.insertAdjacentHTML("beforeend", genres.map((g) => `<option value="${escapeHtml(g.name)}">${escapeHtml(g.name)}</option>`).join(""));
}

async function loadForYou() {
  const user = await getCurrentUser();
  if (!user) return;
  const recs = await api.recommendations(12);
  if (!recs.length) return;
  document.getElementById("for-you-section").hidden = false;
  document.getElementById("for-you").innerHTML = recs.map((r) => tile(r.movie, escapeHtml(r.reason))).join("");
}

function fillRow(id, movies, empty) {
  document.getElementById(id).innerHTML = movies.length ? movies.map((m) => tile(m)).join("") : emptyLi(empty);
}

async function init() {
  try {
    home = await api.home();
  } catch (err) {
    showError(pageError, err);
    return;
  }
  const seen = new Set();
  const carousel = [...home.best_new, ...home.new_releases, ...home.hidden_gems]
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .slice(0, 9);
  setupShowcase(document.getElementById("showcase"), carousel);

  const pickSource = document.getElementById("pick-source");
  renderPick(pickSource.value);
  pickSource.addEventListener("change", () => renderPick(pickSource.value));

  fillRow("new-releases", home.new_releases, "No releases yet.");
  fillRow("hidden-gems", home.hidden_gems, "No hidden gems yet — rate a few great, little-known films.");

  const featured = home.reviews.featured;
  document.getElementById("featured-wrap").hidden = featured.length === 0;
  document.getElementById("featured-reviews").innerHTML = featured.map((r) => reviewCard(r, { showMovie: true })).join("");
  const { praised, criticized } = home.reviews;
  document.getElementById("praised-reviews").innerHTML = praised.map((r) => reviewCard(r, { showMovie: true })).join("");
  document.getElementById("criticized-reviews").innerHTML = criticized.map((r) => reviewCard(r, { showMovie: true })).join("");
  // show only the columns that have something in them; drop the section when nobody has written anything
  document.getElementById("praised-reviews").parentElement.hidden = !praised.length;
  document.getElementById("criticized-reviews").parentElement.hidden = !criticized.length;
  document.getElementById("review-columns").classList.toggle("is-single", !praised.length || !criticized.length);
  document.getElementById("reviews-section").hidden = !featured.length && !praised.length && !criticized.length;
  document.getElementById("playlists").innerHTML = home.playlists.length
    ? home.playlists.map(playlistCard).join("") : emptyLi("No playlists yet.");

  document.getElementById("popular-days").addEventListener("change", loadPopular);
  document.getElementById("popular-genre").addEventListener("change", loadPopular);
  await Promise.all([loadGenres(), loadPopular(), loadForYou(), renderTasteBanner(document.getElementById("taste-banner"))])
    .catch((err) => showError(pageError, err));
}

init();
