import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { intParam, isHttpUrl, movieScore, movieTitle, plural, posterHtml, setPageTitle, stars } from "./ui.js";
import { lang } from "./i18n.js";

const cname = (c) => c.translations?.[lang()]?.title || (lang() === "kk" && c.translations?.ru?.title) || c.name;
const cdesc = (c) => c.translations?.[lang()]?.overview || (lang() === "kk" && c.translations?.ru?.overview) || c.overview;

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const collectionId = intParam("id");

function card(c) {
  const covers = c.movies.slice(0, 3);
  return `
    <li class="tile">
      <a href="collection.html?id=${c.id}">
        ${posterHtml({ title: cname(c), poster_url: c.poster_url || covers[0]?.poster_url })}
        <h3 translate="no">${escapeHtml(cname(c))}</h3>
      </a>
      <span class="meta">${plural(c.movies.length, "film")}</span>
    </li>`;
}

async function init() {
  try {
    const user = await getCurrentUser();
    const [collections, watchlist] = await Promise.all([api.collections(), user ? api.listWatchlist() : Promise.resolve([])]);
    const c = collectionId ? await api.getCollection(collectionId) : collections[0];
    if (!c) {
      $("collection-hero").innerHTML = `<p class="empty">No franchises in the catalogue yet.</p>`;
      return;
    }
    setPageTitle(cname(c));
    const status = new Map(watchlist.map((w) => [w.movie_id ?? w.movie?.id, w.status]));
    const seen = c.movies.filter((m) => status.get(m.id) === "watched").length;
    const bg = isHttpUrl(c.backdrop_url) ? c.backdrop_url : null;
    $("collection-hero").innerHTML = `
      <div class="collection-hero__bg"${bg ? ` style="background-image:url('${encodeURI(bg)}')"` : ""}></div>
      <div class="collection-hero__body">
        <p class="eyebrow">Franchise · ${plural(c.movies.length, "film")}${c.movies.length ? ` · ${c.movies[0].year}–${c.movies[c.movies.length - 1].year}` : ""}</p>
        <h1 class="hero__title collection-hero__title" translate="no">${escapeHtml(cname(c))}</h1>
        ${cdesc(c) ? `<p class="hero__desc" translate="no">${escapeHtml(cdesc(c))}</p>` : ""}
      </div>`;
    $("collection-progress").textContent = user ? `You have seen ${seen} of ${c.movies.length}` : "";
    $("collection-list").innerHTML = c.movies.map((m, i) => {
      const st = status.get(m.id);
      return `
      <li class="${st === "watched" ? "is-seen" : ""}">
        <a href="movie.html?id=${m.id}">
          <span class="watch-order__n">${String(i + 1).padStart(2, "0")}</span>
          <span class="watch-order__poster">${posterHtml(m)}</span>
          <span class="watch-order__text">
            <span class="watch-order__title" translate="no">${escapeHtml(movieTitle(m))}</span>
            <span class="meta">${m.year}${m.runtime ? ` · ${m.runtime} min` : ""}${movieScore(m) ? ` · ${stars(movieScore(m))}` : ""}</span>
          </span>
          <span class="badge${st === "watched" ? "" : " badge--muted"}">${st === "watched" ? "Seen" : st === "planned" ? "Planned" : ""}</span>
        </a>
      </li>`;
    }).join("");
    for (const b of document.querySelectorAll(".watch-order .badge")) if (!b.textContent) b.remove();
    const others = collections.filter((x) => x.id !== c.id);
    if (others.length) {
      $("collections-more").hidden = false;
      $("collections-row").innerHTML = others.map(card).join("");
    }
  } catch (err) {
    showError(pageError, err);
  }
}

init();
