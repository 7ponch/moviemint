import { api } from "./api.js";
import { avatarHtml, escapeHtml, showError } from "./auth.js";
import { hydrateWatchers, icon, isHttpUrl, listCard, movieTitle, param, playlistCard, posterHtml } from "./ui.js";

const pageError = document.getElementById("page-error");
const results = document.getElementById("results");
const input = document.getElementById("sq");

function group(title, html) {
  return html ? `<section><div class="section__head"><h2>${title}</h2></div>${html}</section>` : "";
}

async function run(q) {
  if (!q) {
    results.innerHTML = `<p class="empty">Type something to search the whole site.</p>`;
    return;
  }
  document.title = `${q} — Search — MovieMint`;
  try {
    const r = await api.search(q);
    const total = r.movies.length + r.users.length + r.series.length + r.people.length + r.studios.length + r.playlists.length;
    if (!total) {
      results.innerHTML = `<p class="empty">Nothing found for “${escapeHtml(q)}”.</p>`;
      return;
    }
    results.innerHTML = [
      group("Movies", r.movies.length && `<ul class="cards">${r.movies.map((m) => listCard(m)).join("")}</ul>`),
      group("Members", r.users.length && `<ul class="people-list">${r.users.map((u) => `
        <li class="person-row"><a href="user.html?id=${u.id}">${avatarHtml(u, "avatar avatar--round")}</a>
          <div class="person-row__info"><a class="name" href="user.html?id=${u.id}" translate="no">${escapeHtml(u.username)}</a>
          <span class="meta">Lv ${u.level.level} · ${escapeHtml(u.level.rank)}</span></div></li>`).join("")}</ul>`),
      group("Series", r.series.length && `<ul class="tiles">${r.series.map((s) => `
        <li class="tile"><a href="series.html?id=${s.id}">${posterHtml(s)}<h3 translate="no">${escapeHtml(movieTitle(s))}</h3></a>
        <span class="meta">${escapeHtml(s.genre)}</span></li>`).join("")}</ul>`),
      group("People", r.people.length && `<ul class="list-plain">${r.people.map((p) => `
        <li>${isHttpUrl(p.profile_url) ? `<img class="avatar avatar--round" src="${escapeHtml(p.profile_url)}" alt="">` : `<span class="avatar avatar--round">${escapeHtml(p.name.slice(0, 1))}</span>`}
          <a href="person.html?id=${p.id}">${escapeHtml(p.name)}</a><span class="meta">${escapeHtml(p.known_for)}</span></li>`).join("")}</ul>`),
      group("Dubbing studios", r.studios.length && `<ul class="list-plain">${r.studios.map((s) => `
        <li>${icon("mic", "icon icon--sm")}<a href="studios.html?id=${s.id}">${escapeHtml(s.name)}</a></li>`).join("")}</ul>`),
      group("Playlists", r.playlists.length && `<ul class="grid-2" style="list-style:none;margin:0;padding:0">${r.playlists.map(playlistCard).join("")}</ul>`),
    ].join("");
    hydrateWatchers(results);
  } catch (err) {
    showError(pageError, err);
  }
}

const q = (param("q") || "").trim();
input.value = q;
run(q);
