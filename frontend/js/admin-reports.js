/* Admin moderation queue: reports grouped by what was reported, with the content shown inline. */
import { api } from "./api.js";
import { avatarHtml, escapeHtml, showError } from "./auth.js";
import { plural, timeAgo } from "./ui.js";

const $ = (id) => document.getElementById(id);
const REMOVED = { review: "This review has already been removed.", comment: "This comment has already been removed.", user: "This account no longer exists." };
const REASON_LABELS = { spam: "Spam", abuse: "Insults", spoiler: "Spoilers", hate: "Hate speech", other: "Other" };
const ACTION_LABELS = {
  dismiss: "Dismissed", hide: "Hidden", unhide: "Restored", delete: "Deleted", mark_spoiler: "Marked as spoiler", ban: "Author banned",
};
const KIND_LABELS = { review: "Review", comment: "Comment", user: "Account" };
const state = { status: "open", page: 1 };
let confirm = null;
let items = [];

function actionsFor(r) {
  if (r.status !== "open") {
    return r.target.exists && r.target.hidden && r.target_kind !== "user"
      ? `<button type="button" class="btn btn--sm" data-act="unhide">Restore</button>` : "";
  }
  if (!r.target.exists) return `<button type="button" class="btn btn--sm" data-act="dismiss">Close — already gone</button>`;
  const b = (act, label, cls = "") => `<button type="button" class="btn btn--sm ${cls}" data-act="${act}">${label}</button>`;
  const list = [b("dismiss", "Dismiss", "btn--ghost")];
  if (r.target_kind === "review" && !r.target.has_spoiler) list.push(b("mark_spoiler", "Mark spoiler"));
  if (r.target_kind !== "user") list.push(b("hide", "Hide"), b("delete", "Delete", "btn--danger"));
  list.push(b("ban", "Ban author", "btn--danger"));
  return list.join("");
}

function card(r) {
  const t = r.target;
  const author = t.author
    ? `<a class="report__author" href="user.html?id=${t.author.id}">${avatarHtml(t.author, "avatar avatar--xs")}<span translate="no">${escapeHtml(t.author.username)}</span></a>` : "";
  const where = t.movie
    ? `<span class="meta">·</span> <a href="movie.html?id=${t.movie.id}${t.review_id ? `#review-${t.review_id}` : ""}" translate="no">${escapeHtml(t.movie.title)}</a>` : "";
  const reasons = Object.entries(r.reasons).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `<span class="tag tag--warn">${REASON_LABELS[k] || k}${n > 1 ? ` ×${n}` : ""}</span>`).join("");
  return `
    <li class="report" data-report="${r.id}">
      <div class="report__head">
        <span class="tag">${KIND_LABELS[r.target_kind]}</span>
        ${reasons}
        <span class="meta">${plural(r.reporters, "report")} · ${timeAgo(r.created_at)}</span>
        ${r.status !== "open" ? `<span class="meta report__done">${ACTION_LABELS[r.action] || r.status}${r.resolved_by_username ? ` · <span translate="no">${escapeHtml(r.resolved_by_username)}</span>` : ""}${r.resolved_at ? ` · ${timeAgo(r.resolved_at)}` : ""}</span>` : ""}
      </div>
      ${t.exists ? `
        <div class="report__target">
          <p class="report__by">${author} ${where} ${t.rating ? `<span class="meta">· ${t.rating}/10</span>` : ""}${t.hidden ? ` <span class="tag tag--bad">${r.target_kind === "user" ? "Banned" : "Hidden"}</span>` : ""}${t.has_spoiler ? ` <span class="tag">Spoiler</span>` : ""}</p>
          ${t.text ? `<blockquote class="report__text" translate="no">${escapeHtml(t.text)}</blockquote>` : ""}
        </div>` : `<p class="meta">${REMOVED[r.target_kind]}</p>`}
      ${r.notes.length ? `<ul class="report__notes">${r.notes.map((n) => `<li translate="no">“${escapeHtml(n)}”</li>`).join("")}</ul>` : ""}
      <div class="report__actions">${actionsFor(r)}</div>
    </li>`;
}

export async function loadReports() {
  const data = await api.admin.reports(state);
  items = data.items;
  $("reports-list").innerHTML = items.map(card).join("");
  $("reports-empty").hidden = items.length > 0;
  $("reports-empty").textContent = state.status === "open" ? "Nothing to review. The queue is empty." : "No reports here.";
  setBadge(data.open);
  const pager = $("reports-pager");
  pager.innerHTML = data.pages > 1 ? `
    <span>page ${data.page} of ${data.pages}</span>
    <button type="button" class="btn btn--sm" data-p="${data.page - 1}" ${data.page <= 1 ? "disabled" : ""}>Previous</button>
    <button type="button" class="btn btn--sm" data-p="${data.page + 1}" ${data.page >= data.pages ? "disabled" : ""}>Next</button>` : "";
}

function setBadge(n) {
  const tab = document.querySelector('#admin-tabs [data-tab="reports"]');
  if (tab) tab.dataset.count = n ? (n > 99 ? "99+" : n) : "";
}

export async function refreshReportBadge() {
  try {
    setBadge((await api.admin.reports({ status: "open" })).open);
  } catch { /* the badge is a nicety */ }
}

export function initReports(confirmAction, fail) {
  confirm = confirmAction;
  $("reports-status").addEventListener("click", (e) => {
    const b = e.target.closest("[data-status]");
    if (!b) return;
    state.status = b.dataset.status;
    state.page = 1;
    for (const x of $("reports-status").children) x.setAttribute("aria-pressed", String(x === b));
    loadReports().catch(fail);
  });
  $("reports-pager").addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]");
    if (b && !b.disabled) { state.page = Number(b.dataset.p); loadReports().catch(fail); }
  });
  $("reports-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const r = items.find((x) => x.id === Number(btn.closest("[data-report]").dataset.report));
    const act = btn.dataset.act;
    const who = r.target.author?.username || "this user";
    if (act === "delete" || act === "ban") {
      const answer = await confirm(act === "ban"
        ? { title: `Ban ${who}?`, text: "They are signed out everywhere and cannot sign in until an admin unbans them. Their reviews and comments disappear from the site.", okLabel: "Ban", danger: true, askReason: true }
        : { title: `Delete this ${r.target_kind}?`, text: "This cannot be undone. Use Hide if you might want it back.", okLabel: "Delete", danger: true });
      if (!answer.ok) return;
      btn.disabled = true;
      try {
        await api.admin.resolveReport(r.id, act, answer.reason || "");
      } catch (err) { fail(err); btn.disabled = false; return; }
    } else {
      btn.disabled = true;
      try {
        await api.admin.resolveReport(r.id, act);
      } catch (err) { fail(err); btn.disabled = false; return; }
    }
    showError($("page-error"), null);
    loadReports().catch(fail);
  });
}
