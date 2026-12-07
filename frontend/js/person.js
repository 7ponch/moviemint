import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { localized } from "./i18n.js";
import {
  bindFollowButtons, followButton, formatDate, hydrateWatchers, intParam, isFollowing, isHttpUrl, listCard,
  movieScore, setHeadArt, setPageTitle, tile,
} from "./ui.js";

const personId = intParam("id");
const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
const listEl = $("filmography");
const tabs = $("role-tabs");
let person = null;

// tab label per credit role, in display order
export const ROLE_TABS = [["actor", "Acting"], ["director", "Directing"], ["writer", "Writing"],
  ["composer", "Music"], ["cinematographer", "Cinematography"]];
// TMDB "known for" department -> what we call the person
const DEPARTMENTS = { Acting: "Actor", Directing: "Director", Writing: "Writer", Sound: "Composer",
  Camera: "Cinematographer", Production: "Producer", Editing: "Editor" };
const BIO_CLAMP = 600;

function creditSub(c) {
  if (c.role === "actor") return c.character ? ` · <span>as</span> <span translate="no">${escapeHtml(c.character)}</span>` : "";
  if (c.role === "director") return " · <span>Director</span>";
  if (c.role === "writer") return ` · <span>${escapeHtml(c.character || "Writer")}</span>`;
  if (c.role === "composer") return " · <span>Music</span>";
  return " · <span>Cinematography</span>";
}

function renderFilms(role) {
  const credits = person.credits.filter((c) => !role || c.role === role);
  // one card per film on "All", listing every role the person had in it
  const byMovie = new Map();
  const order = ["director", "writer", "actor", "composer", "cinematographer"];
  const sorted = [...credits].sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
  for (const c of sorted) {
    const entry = byMovie.get(c.movie.id) || { movie: c.movie, subs: [] };
    entry.subs.push(creditSub(c));
    byMovie.set(c.movie.id, entry);
  }
  const films = credits.map((c) => c.movie.id).filter((id, i, all) => all.indexOf(id) === i);  // newest first
  listEl.innerHTML = films.map((id) => byMovie.get(id)).map((e) => listCard(e.movie, { sub: e.subs.join("") })).join("");
  $("filmography-empty").hidden = byMovie.size > 0;
  hydrateWatchers(listEl);
}

function renderTabs() {
  const counts = {};
  for (const c of person.credits) counts[c.role] = (counts[c.role] || 0) + 1;
  const present = ROLE_TABS.filter(([r]) => counts[r]);
  if (present.length < 2) { tabs.hidden = true; return; }
  tabs.innerHTML = `<button type="button" data-role="" aria-pressed="true">All</button>`
    + present.map(([r, label]) => `<button type="button" data-role="${r}" aria-pressed="false">${label}</button>`).join("");
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-role]");
    if (!b) return;
    for (const x of tabs.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
    renderFilms(b.dataset.role);
  });
}

function ageAt(birthday, end) {
  const b = new Date(birthday);
  const e = end ? new Date(end) : new Date();
  let age = e.getFullYear() - b.getFullYear();
  if (e.getMonth() < b.getMonth() || (e.getMonth() === b.getMonth() && e.getDate() < b.getDate())) age -= 1;
  return age;
}

function factsHtml() {
  const facts = [];
  const long = { day: "numeric", month: "long", year: "numeric" };
  if (person.birthday) {
    facts.push(`<span><span>Born</span> ${formatDate(person.birthday, long)}${person.deathday ? "" : ` (${ageAt(person.birthday)})`}</span>`);
  }
  if (person.deathday) {
    facts.push(`<span><span>Died</span> ${formatDate(person.deathday, long)}${person.birthday ? ` (${ageAt(person.birthday, person.deathday)})` : ""}</span>`);
  }
  if (person.place_of_birth) facts.push(`<span translate="no">${escapeHtml(person.place_of_birth)}</span>`);
  return facts.length ? `<p class="person-hero__facts">${facts.join("")}</p>` : "";
}

function renderHead(user, following) {
  const films = new Set(person.credits.map((c) => c.movie.id)).size;
  const dept = DEPARTMENTS[person.known_for] || person.known_for || "Film";
  $("person").innerHTML = `
    <div class="person-hero__photo">${isHttpUrl(person.profile_url)
      ? `<img src="${escapeHtml(person.profile_url.replace("/w185/", "/h632/"))}" alt="">`
      : `<span aria-hidden="true">${escapeHtml(person.name.slice(0, 1))}</span>`}</div>
    <div class="person-hero__info">
      <p class="eyebrow">${escapeHtml(dept)}</p>
      <h1 class="person-hero__name" translate="no">${escapeHtml(person.name)}</h1>
      ${factsHtml()}
      <div class="stats person-hero__stats">
        <div><b>${films}</b><span>Films in MovieMint</span></div>
        <div><b id="followers-count">${person.followers_count}</b><span>Followers</span></div>
      </div>
      ${user ? `<div class="form-actions">${followButton("people", personId, following)}<span class="meta">Get notified about new films</span></div>` : ""}
    </div>`;
  bindFollowButtons($("person"), (err) => showError(pageError, err), (_, now) => {
    person.followers_count = Math.max(0, person.followers_count + (now ? 1 : -1));
    $("followers-count").textContent = person.followers_count;
  });
}

function renderBio() {
  const bio = localized(person, "biography").trim();
  if (!bio) return;
  $("person-bio").hidden = false;
  const text = $("bio-text");
  const more = $("bio-more");
  const set = (full) => {
    text.textContent = full || bio.length <= BIO_CLAMP ? bio : `${bio.slice(0, BIO_CLAMP).replace(/\s+\S*$/, "")}…`;
    more.hidden = full || bio.length <= BIO_CLAMP;
  };
  set(false);
  more.addEventListener("click", () => set(true));
}

function renderBest() {
  const seen = new Set();
  const best = person.credits.map((c) => c.movie)
    .filter((m) => movieScore(m) && !seen.has(m.id) && seen.add(m.id))
    .sort((a, b) => movieScore(b) - movieScore(a)).slice(0, 10);
  if (best.length < 3) return;
  $("best-section").hidden = false;
  $("best-films").innerHTML = best.map((m) => tile(m, `★ ${movieScore(m).toFixed(1)} · ${m.year}`)).join("");
}

async function init() {
  if (!personId) return showError(pageError, new Error("Person not specified"));
  try {
    const user = await getCurrentUser();
    person = await api.getPerson(personId);
    setPageTitle(person.name);
    const following = await isFollowing(user, "people", personId);
    renderHead(user, following);
    setHeadArt($("person"), [...person.credits].sort((a, b) => movieScore(b.movie) - movieScore(a.movie)).map((c) => c.movie.backdrop_url));
    renderBio();
    renderBest();
    renderTabs();
    renderFilms("");
  } catch (err) {
    showError(pageError, err);
  }
}

init();
