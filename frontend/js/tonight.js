import { api } from "./api.js";
import { avatarHtml, escapeHtml, requireLogin, showError } from "./auth.js";
import { genreName, isHttpUrl, movieScore, movieTitle, posterHtml, stars } from "./ui.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");

const MOODS = [
  ["", "Anything"], ["light", "Light & fun"], ["thrill", "Edge of the seat"], ["scary", "Scary"],
  ["deep", "Something deep"], ["romance", "Romantic"], ["epic", "Big adventure"], ["mind", "Mind-bending"],
];
const TIMES = [["", "No limit"], ["100", "Under 1h 40"], ["120", "Under 2h"], ["150", "Under 2h 30"]];
const PROVIDERS = [
  ["Netflix", "Netflix"], ["Amazon Prime Video", "Prime Video"], ["Disney Plus", "Disney+"], ["HBO Max", "HBO Max"],
  ["Hulu", "Hulu"], ["Apple TV", "Apple TV"], ["free", "Free"],
];

const state = { mood: "", max_runtime: "", provider: new Set(), friend: new Set() };

function radioChips(container, options, key) {
  container.innerHTML = options.map(([value, label]) => `
    <button type="button" class="chip" role="radio" data-value="${value}" aria-checked="${state[key] === value}" aria-pressed="${state[key] === value}">${label}</button>`).join("");
  container.addEventListener("click", (e) => {
    const b = e.target.closest("[data-value]");
    if (!b) return;
    state[key] = b.dataset.value;
    for (const c of container.children) {
      const on = c === b;
      c.setAttribute("aria-checked", String(on));
      c.setAttribute("aria-pressed", String(on));
    }
  });
}

function toggleChips(container, options, key, render = (label) => label) {
  container.innerHTML = options.map(([value, label, extra]) => `
    <button type="button" class="chip" data-value="${value}" aria-pressed="${state[key].has(String(value))}">${render(label, extra)}</button>`).join("");
  container.addEventListener("click", (e) => {
    const b = e.target.closest("[data-value]");
    if (!b) return;
    const v = b.dataset.value;
    if (state[key].has(v)) state[key].delete(v); else state[key].add(v);
    b.setAttribute("aria-pressed", String(state[key].has(v)));
  });
}

function providersLine(p) {
  return p.providers.length ? `<span class="meta">On ${p.providers.map(escapeHtml).join(", ")}</span>` : "";
}

function heroCard(p, group) {
  const m = p.movie;
  const bg = isHttpUrl(m.backdrop_url) ? m.backdrop_url : isHttpUrl(m.poster_url) ? m.poster_url : null;
  return `
    <article class="tonight-pick"${bg ? ` style="--bg:url('${encodeURI(bg)}')"` : ""}>
      <div class="tonight-pick__body">
        <p class="eyebrow">${group.length > 1 ? `Tonight for ${group.length}` : "Tonight's pick"}</p>
        <h2 class="tonight-pick__title" translate="no">${escapeHtml(movieTitle(m))}</h2>
        <p class="tonight-pick__meta">${movieScore(m) ? stars(movieScore(m)) : ""}<span>${m.year} · ${escapeHtml(genreName(m.genre))}</span></p>
        <ul class="reasons">${p.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
        ${p.planned_by.length && group.length > 1 ? `<p class="avatars">${p.planned_by.map((u) => avatarHtml(u, "avatar avatar--xs")).join("")}<span class="meta">want to see it</span></p>` : ""}
        ${providersLine(p)}
        <div class="form-actions"><a class="btn btn--primary" href="movie.html?id=${m.id}">Open film</a></div>
      </div>
    </article>`;
}

function row(p, i) {
  const m = p.movie;
  return `
    <li class="tonight-row">
      <span class="tonight-row__n">${String(i + 2).padStart(2, "0")}</span>
      <a href="movie.html?id=${m.id}" class="tonight-row__poster" tabindex="-1" aria-hidden="true">${posterHtml(m)}</a>
      <div class="tonight-row__info">
        <a class="tonight-row__title" href="movie.html?id=${m.id}" translate="no">${escapeHtml(movieTitle(m))}</a>
        <span class="meta">${m.year} · ${escapeHtml(genreName(m.genre))}</span>
        <p class="reasons reasons--inline">${p.reasons.map((r) => `<span>${escapeHtml(r)}</span>`).join("")}</p>
        ${providersLine(p)}
      </div>
    </li>`;
}

async function find(shuffle = false) {
  showError(pageError, null);
  const hero = $("tonight-hero");
  const list = $("tonight-list");
  list.innerHTML = `<li class="meta">Looking…</li>`;
  try {
    const out = await api.tonight({
      mood: state.mood || null,
      max_runtime: state.max_runtime || null,
      provider: [...state.provider],
      friend: [...state.friend],
      shuffle,
    });
    if (!out.picks.length) {
      hero.hidden = true;
      list.innerHTML = `<li class="empty">Nothing fits all of that. Try a different mood, a longer running time or fewer services.</li>`;
      return;
    }
    let picks = out.picks;
    if (shuffle) {
      // the server already jittered the scores; pick one of the top five so "surprise me" really surprises
      const i = Math.floor(Math.random() * Math.min(5, picks.length));
      picks = [picks[i], ...picks.filter((_, j) => j !== i)];
    }
    hero.hidden = false;
    hero.innerHTML = heroCard(picks[0], out.group);
    list.innerHTML = picks.slice(1).map(row).join("");
    hero.scrollIntoView({ behavior: document.documentElement.dataset.motion === "reduce" ? "auto" : "smooth", block: "start" });
  } catch (err) {
    list.innerHTML = "";
    showError(pageError, err);
  }
}

async function init() {
  if (!(await requireLogin())) return;
  radioChips($("mood-chips"), MOODS, "mood");
  radioChips($("time-chips"), TIMES, "max_runtime");
  toggleChips($("provider-chips"), PROVIDERS, "provider");
  try {
    const friends = await api.friends();
    if (friends.length) {
      toggleChips($("friend-chips"), friends.map((f) => [f.id, f.username, f]),
        "friend", (label, f) => `${avatarHtml(f, "avatar avatar--xs")}<span translate="no">${escapeHtml(label)}</span>`);
      $("friends-hint").textContent = "We skip anything one of you has seen, and favour films you both want to watch.";
    } else {
      $("friends-hint").innerHTML = `Pick together with friends: <a href="feed.html#people">follow each other</a> and they show up here.`;
    }
  } catch (err) {
    showError(pageError, err);
  }
  $("tonight-form").addEventListener("submit", (e) => { e.preventDefault(); find(false); });
  $("spin").addEventListener("click", () => find(true));
}

init();
