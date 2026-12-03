import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import { bindFollowButtons, followButton, hydrateWatchers, intParam, isFollowing, isHttpUrl, listCard, setPageTitle } from "./ui.js";

const personId = intParam("id");
const pageError = document.getElementById("page-error");
const listEl = document.getElementById("filmography");
const tabs = document.getElementById("role-tabs");
let person = null;

function renderFilms(role) {
  const credits = person.credits.filter((c) => !role || c.role === role);
  listEl.innerHTML = credits.map((c) => listCard(c.movie, {
    sub: c.role === "director" ? " · Director" : c.character ? ` · as ${escapeHtml(c.character)}` : "",
  })).join("");
  document.getElementById("filmography-empty").hidden = credits.length > 0;
  hydrateWatchers(listEl);
}

async function init() {
  if (!personId) return showError(pageError, new Error("Person not specified"));
  try {
    const user = await getCurrentUser();
    person = await api.getPerson(personId);
    setPageTitle(person.name);
    const following = await isFollowing(user, "people", personId);
    document.getElementById("person").innerHTML = `
      ${isHttpUrl(person.profile_url)
        ? `<img class="avatar avatar--lg" src="${escapeHtml(person.profile_url)}" alt="">`
        : `<span class="avatar avatar--lg">${escapeHtml(person.name.slice(0, 1))}</span>`}
      <div class="profile-head__info">
        <p class="eyebrow">${escapeHtml(person.known_for || "Film")}</p>
        <h1>${escapeHtml(person.name)}</h1>
        <p class="meta">${person.credits.length} ${person.credits.length === 1 ? "film" : "films"} in MovieMint</p>
      </div>
      ${user ? `<div>${followButton("people", personId, following)}<p class="meta" style="margin-top:6px">Get notified about new films</p></div>` : ""}`;
    bindFollowButtons(document.getElementById("person"), (err) => showError(pageError, err));

    const roles = new Set(person.credits.map((c) => c.role));
    if (roles.size < 2) tabs.hidden = true;
    tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-role]");
      if (!b) return;
      for (const x of tabs.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x === b));
      renderFilms(b.dataset.role);
    });
    renderFilms("");
  } catch (err) {
    showError(pageError, err);
  }
}

init();
