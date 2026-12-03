import { api } from "./api.js";
import { escapeHtml, getCurrentUser, showError } from "./auth.js";
import {
  bindFollowButtons, followButton, hasPerk, hydrateWatchers, icon, intParam, isFollowing, isHttpUrl, listCard, perkLevel, setPageTitle,
} from "./ui.js";

const studioId = intParam("id");
const pageError = document.getElementById("page-error");

async function showList() {
  document.getElementById("studio-list-view").hidden = false;
  const user = await getCurrentUser();
  const render = async () => {
    const studios = await api.listStudios();
    document.getElementById("studio-list").innerHTML = studios.map((s) => `
      <li>${icon("mic", "icon icon--sm")}<a href="studios.html?id=${s.id}">${escapeHtml(s.name)}</a></li>`).join("");
    document.getElementById("studio-empty").hidden = studios.length > 0;
  };
  await render();

  const hint = document.getElementById("studio-hint");
  if (!user) {
    hint.innerHTML = `<a href="login.html?next=/studios.html" style="color:var(--accent)">Log in</a> to add studios.`;
    hint.hidden = false;
    return;
  }
  if (!(await hasPerk(user, "add_dubs"))) {
    hint.textContent = `Adding studios and dubs unlocks at level ${await perkLevel("add_dubs")}.`;
    hint.hidden = false;
    return;
  }
  const form = document.getElementById("studio-form");
  form.hidden = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById("studio-error");
    showError(errorEl, null);
    try {
      await api.createStudio({ name: form.name.value, url: form.url.value.trim() || null, description: form.description.value });
      form.reset();
      await render();
    } catch (err) {
      showError(errorEl, err);
    }
  });
}

async function showDetail() {
  document.getElementById("studio-detail-view").hidden = false;
  const [studio, user] = await Promise.all([api.getStudio(studioId), getCurrentUser()]);
  setPageTitle(studio.name);
  const following = await isFollowing(user, "studios", studioId);
  const head = document.getElementById("studio");
  head.innerHTML = `
    <span class="avatar avatar--lg">${icon("mic")}</span>
    <div class="profile-head__info">
      <p class="eyebrow">Dubbing studio</p>
      <h1>${escapeHtml(studio.name)}</h1>
      ${studio.description ? `<p class="muted">${escapeHtml(studio.description)}</p>` : ""}
      ${isHttpUrl(studio.url) ? `<p><a class="link-more" href="${escapeHtml(studio.url)}" target="_blank" rel="noopener">Website</a></p>` : ""}
    </div>
    ${user ? `<div>${followButton("studios", studioId, following)}<p class="meta" style="margin-top:6px">Get notified about new dubs</p></div>` : ""}`;
  bindFollowButtons(head, (err) => showError(pageError, err));
  const list = document.getElementById("studio-dubs");
  list.innerHTML = studio.dubs.map((d) => listCard(d.movie, { sub: ` · ${escapeHtml(d.language)} dub` })).join("")
    || `<li class="empty">No dubs listed yet.</li>`;
  hydrateWatchers(list);
}

(studioId ? showDetail() : showList()).catch((err) => showError(pageError, err));
