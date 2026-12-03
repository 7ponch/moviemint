import { api } from "./api.js";
import { avatarHtml, escapeHtml, requireLogin, showError } from "./auth.js";
import { emptyLi, formatDate, isHttpUrl, levelBadge, movieTitle, setHeadArt, stars, timeAgo } from "./ui.js";
import { bindReviewInteractions, bindUserFollow, reviewFooter, reviewText } from "./social.js";
import { personRow } from "./user.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");
let user = null;
let items = [];

function poster(movie) {
  return isHttpUrl(movie.poster_url)
    ? `<img src="${escapeHtml(movie.poster_url)}" alt="" loading="lazy">`
    : `<span class="feed-item__noposter">${escapeHtml(movie.title.slice(0, 1))}</span>`;
}

function feedItem(item) {
  const who = `<a class="name" href="user.html?id=${item.user.id}" translate="no">${escapeHtml(item.user.username)}</a>`;
  const film = `<a class="feed-item__film" href="movie.html?id=${item.movie.id}" translate="no">${escapeHtml(movieTitle(item.movie))}</a>`;
  const verb = item.kind === "review" ? "reviewed" : item.rewatch ? "rewatched" : "watched";
  const when = item.kind === "diary" && item.watched_on ? formatDate(item.watched_on) : timeAgo(item.created_at);
  const asReview = { ...item, user_id: item.user.id };
  return `
    <li class="feed-item feed-item--${item.kind}" id="${item.kind === "review" ? `review-${item.id}` : `diary-${item.id}`}">
      <a class="feed-item__poster" href="movie.html?id=${item.movie.id}" tabindex="-1" aria-hidden="true">${poster(item.movie)}</a>
      <div class="feed-item__body">
        <p class="feed-item__head">${avatarHtml(item.user, "avatar avatar--xs")} ${who} <span class="muted">${verb}</span></p>
        <h3>${film} <span class="meta">${item.movie.year}</span></h3>
        <p class="feed-item__meta">${item.rating ? stars(item.rating) : ""}<span class="meta" title="${formatDate(item.created_at)}">${when}</span>${levelBadge(item.user.level)}</p>
        ${item.kind === "review" ? reviewText(asReview) : item.text ? `<p class="review__text" translate="no">${escapeHtml(item.text)}</p>` : ""}
        ${item.kind === "review" ? reviewFooter(asReview, user) : ""}
      </div>
    </li>`;
}

async function loadFeed(more = false) {
  const before = more && items.length ? items[items.length - 1].created_at : undefined;
  const page = await api.feed(before);
  items = more ? items.concat(page) : page;
  if (!more) setHeadArt(document.querySelector(".page-head"), items.map((i) => i.movie?.backdrop_url));
  const list = $("feed");
  if (!items.length) {
    list.innerHTML = `
      <li class="empty feed-empty">
        <p class="serif" style="font-size:22px;color:var(--text)">Your feed is quiet</p>
        <p>Follow people to see their reviews and what they watch. Try the suggestions on the right, or open someone's profile from a review.</p>
      </li>`;
  } else if (more) {
    list.insertAdjacentHTML("beforeend", page.map(feedItem).join(""));
  } else {
    list.innerHTML = items.map(feedItem).join("");
  }
  $("feed-more").hidden = page.length < 30;
}

async function showPeople(tab) {
  for (const b of document.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
  const list = $("people-list");
  list.innerHTML = `<li class="meta">Loading…</li>`;
  try {
    let people;
    if (tab === "suggested") {
      people = (await api.suggestedUsers()).map((u) => ({ ...u, you_follow: false }));
    } else {
      people = tab === "followers" ? await api.followers(user.id) : await api.following(user.id);
    }
    const empty = { suggested: "No suggestions yet — check back once more people join.", following: "You are not following anyone yet.", followers: "Nobody follows you yet." };
    list.innerHTML = people.length ? people.map((u) => personRow(u, user)).join("") : emptyLi(empty[tab]);
  } catch (err) {
    showError(pageError, err);
  }
}

async function init() {
  user = await requireLogin();
  if (!user) return;
  bindReviewInteractions($("feed"), {
    user,
    onError: (err) => showError(pageError, err),
    authorOf: (id) => items.find((i) => i.kind === "review" && i.id === id)?.user.id,
  });
  bindUserFollow($("people-list"), { onError: (err) => showError(pageError, err), onChange: () => loadFeed() });
  document.querySelector(".feed-side .segmented").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) showPeople(b.dataset.tab);
  });
  $("feed-more").addEventListener("click", () => loadFeed(true).catch((err) => showError(pageError, err)));
  try {
    await Promise.all([loadFeed(), showPeople(location.hash === "#people" ? "following" : "suggested")]);
  } catch (err) {
    showError(pageError, err);
  }
}

init();
