/* Review likes, comment threads, spoiler reveal and the report dialog, shared by every page that lists reviews. */
import { api } from "./api.js";
import { avatarHtml, escapeHtml, showError } from "./auth.js";
import { icon } from "./icons.js";
import { formatDate, timeAgo } from "./ui.js";

const REASONS = [
  ["spam", "Spam or advertising"],
  ["abuse", "Insults or harassment"],
  ["spoiler", "Unmarked spoilers"],
  ["hate", "Hate speech"],
  ["other", "Something else"],
];

/* Text of a review, hidden behind a button when it is marked as a spoiler. */
export function reviewText(review) {
  if (!review.text) return "";
  const text = `<p class="review__text" translate="no">${escapeHtml(review.text)}</p>`;
  if (!review.has_spoiler) return text;
  return `<div class="spoiler">${text}<button type="button" class="spoiler__cover" data-reveal>${icon("eye", "icon icon--sm")}<span>Spoiler — tap to reveal</span></button></div>`;
}

/* Like / comment / report buttons under a review. */
export function reviewFooter(review, user) {
  const own = user && user.id === review.user_id;
  const likeAttrs = !user ? 'data-need-login' : own ? 'disabled title="You cannot like your own review"' : "";
  return `
    <div class="review__bar">
      <button type="button" class="icon-btn${review.liked_by_me ? " is-on" : ""}" data-like="${review.id}" aria-pressed="${Boolean(review.liked_by_me)}" ${likeAttrs}
        aria-label="Like">${icon("heart", "icon icon--sm")}<span data-like-count>${review.likes_count || 0}</span></button>
      <button type="button" class="icon-btn" data-thread="${review.id}" aria-expanded="false" aria-label="Comments">${icon("comment", "icon icon--sm")}<span data-comment-count>${review.comments_count || 0}</span></button>
      ${user && !own ? `<button type="button" class="icon-btn icon-btn--quiet" data-report="review:${review.id}" aria-label="Report review" title="Report">${icon("flag", "icon icon--sm")}</button>` : ""}
    </div>
    <div class="thread" id="thread-${review.id}" hidden></div>`;
}

function commentHtml(c, user, reviewAuthorId) {
  const canDelete = user && (user.id === c.author.id || user.id === reviewAuthorId || user.role === "admin");
  const canReport = user && user.id !== c.author.id;
  return `
    <li class="comment" data-comment="${c.id}">
      ${avatarHtml(c.author, "avatar avatar--xs")}
      <div>
        <p class="comment__head"><a href="user.html?id=${c.author.id}" translate="no">${escapeHtml(c.author.username)}</a>
          <span class="meta" title="${formatDate(c.created_at)}">${timeAgo(c.created_at)}</span>
          ${canDelete ? `<button type="button" class="link-btn" data-delete-comment="${c.id}">Delete</button>` : ""}
          ${canReport ? `<button type="button" class="link-btn" data-report="comment:${c.id}">Report</button>` : ""}</p>
        <p class="comment__text" translate="no">${escapeHtml(c.text)}</p>
      </div>
    </li>`;
}

async function openThread(box, reviewId, reviewAuthorId, user) {
  box.innerHTML = `<p class="meta">Loading comments…</p>`;
  const comments = await api.listComments(reviewId);
  box.innerHTML = `
    <ul class="comments">${comments.map((c) => commentHtml(c, user, reviewAuthorId)).join("") || `<li class="meta">No comments yet.</li>`}</ul>
    ${user ? `<form class="comment-form" data-review="${reviewId}">
        <label class="sr-only" for="c-${reviewId}">Write a comment</label>
        <input class="input" id="c-${reviewId}" name="text" maxlength="500" required placeholder="Write a comment" autocomplete="off">
        <button type="submit" class="btn btn--sm btn--primary">Send</button>
      </form><p class="error" role="alert" hidden></p>`
    : `<p class="meta"><a href="login.html?next=${encodeURIComponent(location.pathname + location.search)}">Log in</a> to comment.</p>`}`;
  return comments.length;
}

/* One delegated listener for every review list on the page. */
export function bindReviewInteractions(root, { user, onError, authorOf }) {
  root.addEventListener("click", async (e) => {
    const reveal = e.target.closest("[data-reveal]");
    if (reveal) {
      reveal.closest(".spoiler").classList.add("is-open");
      reveal.remove();
      return;
    }
    if (e.target.closest("[data-need-login]")) {
      location.href = `login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
      return;
    }
    const like = e.target.closest("[data-like]");
    if (like) {
      const on = like.getAttribute("aria-pressed") === "true";
      like.disabled = true;
      try {
        const state = on ? await api.unlikeReview(like.dataset.like) : await api.likeReview(like.dataset.like);
        like.setAttribute("aria-pressed", String(state.liked));
        like.classList.toggle("is-on", state.liked);
        like.querySelector("[data-like-count]").textContent = state.likes_count;
      } catch (err) {
        onError(err);
      } finally {
        like.disabled = false;
      }
      return;
    }
    const toggle = e.target.closest("[data-thread]");
    if (toggle) {
      const id = Number(toggle.dataset.thread);
      const box = document.getElementById(`thread-${id}`);
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      box.hidden = open;
      if (!open) {
        try {
          const n = await openThread(box, id, authorOf(id), user);
          toggle.querySelector("[data-comment-count]").textContent = n;
          box.querySelector("input")?.focus();
        } catch (err) {
          box.innerHTML = "";
          onError(err);
        }
      }
      return;
    }
    const del = e.target.closest("[data-delete-comment]");
    if (del) {
      if (!confirm("Delete this comment?")) return;
      try {
        await api.deleteComment(del.dataset.deleteComment);
        const box = del.closest(".thread");
        const reviewId = Number(box.id.replace("thread-", ""));
        const n = await openThread(box, reviewId, authorOf(reviewId), user);
        root.querySelector(`[data-thread="${reviewId}"] [data-comment-count]`).textContent = n;
      } catch (err) {
        onError(err);
      }
      return;
    }
    const rep = e.target.closest("[data-report]");
    if (rep) {
      const [kind, id] = rep.dataset.report.split(":");
      openReportDialog(kind, Number(id));
    }
  });

  root.addEventListener("submit", async (e) => {
    const form = e.target.closest(".comment-form");
    if (!form) return;
    e.preventDefault();
    const errorEl = form.nextElementSibling;
    showError(errorEl, null);
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await api.addComment(form.dataset.review, form.text.value);
      const reviewId = Number(form.dataset.review);
      const box = form.closest(".thread");
      const n = await openThread(box, reviewId, authorOf(reviewId), user);
      root.querySelector(`[data-thread="${reviewId}"] [data-comment-count]`).textContent = n;
      box.querySelector("input")?.focus();
    } catch (err) {
      showError(errorEl, err);
      button.disabled = false;
    }
  });
}

/* ---------- report dialog ---------- */
let dialog = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "dialog";
  dialog.innerHTML = `
    <form method="dialog" class="report-form">
      <h2 class="serif" style="font-size:24px">Report</h2>
      <p class="muted" data-report-what style="margin:6px 0 16px"></p>
      <fieldset class="report-reasons">
        <legend class="eyebrow">What is wrong?</legend>
        ${REASONS.map(([value, label], i) => `
          <label class="radio"><input type="radio" name="reason" value="${value}"${i === 0 ? " checked" : ""}><span>${label}</span></label>`).join("")}
      </fieldset>
      <label class="field" style="margin-top:14px"><span>Details (optional)</span>
        <textarea name="note" maxlength="300" rows="3" placeholder="Anything the moderators should know"></textarea></label>
      <p class="error" role="alert" hidden></p>
      <p class="ok-note" role="status" hidden>Thanks — a moderator will take a look.</p>
      <div class="form-actions">
        <button type="submit" class="btn btn--primary" value="send">Send report</button>
        <button type="submit" class="btn btn--ghost" value="cancel" formnovalidate>Cancel</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector("form");
  form.addEventListener("submit", async (e) => {
    if (e.submitter?.value !== "send") return;
    e.preventDefault();
    const errorEl = form.querySelector(".error");
    showError(errorEl, null);
    try {
      await api.report({ target_kind: dialog.dataset.kind, target_id: Number(dialog.dataset.id),
        reason: form.reason.value, note: form.note.value });
      form.querySelector(".ok-note").hidden = false;
      form.querySelector('[value="send"]').hidden = true;
      setTimeout(() => dialog.open && dialog.close(), 1400);
    } catch (err) {
      showError(errorEl, err);
    }
  });
  return dialog;
}

const WHAT = { review: "this review", comment: "this comment", user: "this account" };

export function openReportDialog(kind, id) {
  const d = ensureDialog();
  const form = d.querySelector("form");
  form.reset();
  showError(form.querySelector(".error"), null);
  form.querySelector(".ok-note").hidden = true;
  form.querySelector('[value="send"]').hidden = false;
  d.dataset.kind = kind;
  d.dataset.id = id;
  d.querySelector("[data-report-what]").textContent = `Tell the moderators what is wrong with ${WHAT[kind]}. The author will not see who reported it.`;
  d.showModal();
}

/* ---------- following people ---------- */
export function userFollowButton(profile) {
  const label = profile.is_following ? "Following" : profile.follows_you ? "Follow back" : "Follow";
  return `<button type="button" class="btn btn--sm follow-btn${profile.is_following ? " is-on" : ""}" data-follow-user="${profile.id}" aria-pressed="${profile.is_following}">${label}</button>`;
}

export function bindUserFollow(root, { onChange, onError }) {
  root.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-follow-user]");
    if (!btn) return;
    const on = btn.getAttribute("aria-pressed") === "true";
    btn.disabled = true;
    try {
      const id = btn.dataset.followUser;
      const state = on ? await api.unfollowUser(id) : await api.followUser(id);
      btn.setAttribute("aria-pressed", String(state.following));
      btn.classList.toggle("is-on", state.following);
      btn.textContent = state.following ? "Following" : "Follow";
      onChange?.(state, btn);
    } catch (err) {
      if (err.status === 401) location.href = `login.html?next=${encodeURIComponent(location.pathname + location.search)}`;
      else onError(err);
    } finally {
      btn.disabled = false;
    }
  });
}
