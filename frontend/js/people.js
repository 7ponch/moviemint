import { api, request } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { isHttpUrl, plural, tile } from "./ui.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const PAGE = 48;
const ROLE_LABELS = { actor: "Actor", director: "Director", writer: "Writer", composer: "Composer", cinematographer: "Cinematographer" };

const state = { role: "", q: "", offset: 0 };
let token = 0;

function face(person, cls) {
  return isHttpUrl(person.profile_url)
    ? `<img class="${cls}" src="${escapeHtml(person.profile_url)}" alt="" loading="lazy">`
    : `<span class="${cls}" aria-hidden="true">${escapeHtml(person.name.slice(0, 1))}</span>`;
}

function card(item) {
  const p = item.person;
  return `
    <li class="person-card">
      <a href="person.html?id=${p.id}">
        ${face(p, "person-card__face")}
        <span class="person-card__name" translate="no">${escapeHtml(p.name)}</span>
      </a>
      <span class="person-card__roles">${item.roles.map((r) => `<span>${ROLE_LABELS[r]}</span>`).join(" · ")}</span>
      <span class="meta">${plural(item.films_count, "film")}</span>
    </li>`;
}

async function load(reset) {
  const mine = ++token;
  if (reset) state.offset = 0;
  const grid = $("people-grid");
  const params = new URLSearchParams({ limit: PAGE, offset: state.offset });
  if (state.role) params.set("role", state.role);
  if (state.q) params.set("q", state.q);
  try {
    const items = await request("GET", `/people?${params}`);
    if (mine !== token) return;
    grid.innerHTML = (reset ? "" : grid.innerHTML) + items.map(card).join("");
    state.offset += items.length;
    $("people-empty").hidden = grid.children.length > 0;
    $("people-more").hidden = items.length < PAGE;
  } catch (err) {
    showError(pageError, err);
  }
}

async function loadFollowing(user) {
  if (!user) return;
  try {
    const [follows, films] = await Promise.all([api.myFollows(), request("GET", "/me/followed-people/films")]);
    if (!follows.people.length) return;
    $("following-section").hidden = false;
    $("following-people").innerHTML = follows.people.map((p) => `
      <li><a href="person.html?id=${p.id}" title="${escapeHtml(p.name)}">${face(p, "people-row__face")}<span translate="no">${escapeHtml(p.name)}</span></a></li>`).join("");
    $("following-films").innerHTML = films.map((f) => tile(f.movie,
      `<span translate="no">${escapeHtml(f.people.map((x) => x.person.name).join(", "))}</span> · ${f.movie.year}`)).join("");
  } catch (err) {
    showError(pageError, err);
  }
}

async function init() {
  const user = await getCurrentUser();
  const tabs = $("role-tabs");
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-role]");
    if (!b) return;
    for (const x of tabs.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
    state.role = b.dataset.role;
    load(true);
  });
  let timer = null;
  $("p-q").addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.q = e.target.value.trim(); load(true); }, 250);
  });
  $("people-search").addEventListener("submit", (e) => e.preventDefault());
  $("people-more").addEventListener("click", () => load(false));
  await Promise.all([load(true), loadFollowing(user)]);
}

init();
