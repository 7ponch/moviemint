import { dateString } from "./i18n.js";
import { api } from "./api.js";
import { avatarHtml, escapeHtml, showError } from "./auth.js";
import { formatDate, plural, timeAgo } from "./ui.js";
import { initReports, loadReports, refreshReportBadge } from "./admin-reports.js";

const $ = (id) => document.getElementById(id);
const pageError = $("page-error");

const EVENT_LABELS = {
  login_success: ["Signed in", "ok"],
  login_failed: ["Wrong password", "warn"],
  login_locked: ["Blocked: locked out", "bad"],
  login_banned: ["Blocked: banned", "bad"],
  register: ["New account", ""],
  register_limited: ["Blocked: too many sign-ups", "bad"],
  password_change: ["Password changed", ""],
  admin_role_change: ["Role changed", "admin"],
  admin_ban: ["Banned", "bad"],
  admin_unban: ["Unbanned", "admin"],
  admin_force_logout: ["Signed out everywhere", "admin"],
  admin_delete_user: ["Account deleted", "bad"],
  admin_unlock: ["Unlocked", "admin"],
  admin_moderation: ["Moderation", "admin"],
};
const MODERATION = { dismiss: "dismissed report", hide: "hid", unhide: "restored", delete: "deleted", mark_spoiler: "marked spoiler", ban: "banned for" };

let me = null;
const state = {
  users: { q: "", role: "", status: "", page: 1 },
  log: { q: "", kind: "", user_id: "", page: 1 },
};

/* ---------- small helpers ---------- */
function tag(text, tone = "") {
  return `<span class="tag${tone ? ` tag--${tone}` : ""}">${escapeHtml(text)}</span>`;
}

function when(value) {
  if (!value) return `<span class="sub">never</span>`;
  const full = dateString(new Date(value));
  return `<time datetime="${escapeHtml(value)}" title="${escapeHtml(full)}">${timeAgo(value)}</time>`;
}

function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function pager(el, page, total, pageSize, onPage) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) { el.innerHTML = ""; return; }
  el.innerHTML = `
    <span>${plural(total, "result")} · page ${page} of ${pages}</span>
    <button type="button" class="btn btn--sm" data-p="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button>
    <button type="button" class="btn btn--sm" data-p="${page + 1}" ${page >= pages ? "disabled" : ""}>Next</button>`;
  el.onclick = (e) => {
    const btn = e.target.closest("button[data-p]");
    if (btn && !btn.disabled) onPage(Number(btn.dataset.p));
  };
}

/* confirm dialog: resolves to { ok, reason } */
function confirmAction({ title, text, okLabel = "Confirm", danger = false, askReason = false }) {
  const dialog = $("confirm-dialog");
  const form = dialog.querySelector("form");
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-reason-field").hidden = !askReason;
  form.reason.value = "";
  const ok = $("confirm-ok");
  ok.textContent = okLabel;
  ok.classList.toggle("btn--danger", danger);
  ok.classList.toggle("btn--primary", !danger);
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve({ ok: dialog.returnValue === "ok", reason: form.reason.value.trim() });
    }, { once: true });
    dialog.returnValue = "";
    dialog.showModal();
    (askReason ? form.reason : ok).focus();
  });
}

/* ---------- overview ---------- */
function renderStats(o) {
  const stats = [
    [o.users, "Users", `${o.new_users_7d} new this week`],
    [o.admins, "Admins"],
    [o.banned, "Banned", "", o.banned > 0],
    [o.logins_24h, "Sign-ins, 24h"],
    [o.failed_24h, "Wrong passwords, 24h", "", o.failed_24h >= 10],
    [o.blocked_24h, "Blocked attempts, 24h", "", o.blocked_24h > 0],
    [o.locked_now, "Locked out now", "", o.locked_now > 0],
  ];
  $("sec-stats").innerHTML = stats.map(([n, label, sub, alert]) => `
    <li class="stat${alert ? " is-alert" : ""}"><b>${n}</b><span>${escapeHtml(label)}${sub ? ` · ${escapeHtml(sub)}` : ""}</span></li>`).join("");
}

function niceMax(v) {
  if (v <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
}

/* bar with a 4px rounded top, flat on the baseline */
function barPath(x, y, w, h) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function renderChart(daily) {
  const W = 640, H = 220, padL = 32, padB = 26, padT = 10;
  const plotW = W - padL, plotH = H - padB - padT;
  const max = niceMax(Math.max(1, ...daily.flatMap((d) => [d.logins, d.failed])));
  const slot = plotW / daily.length;
  const barW = Math.min(22, (slot - 18) / 2);
  const y = (v) => padT + plotH - (v / max) * plotH;
  const label = (d) => formatDate(d.day, { weekday: "short", day: "numeric" });

  const ticks = [0, max / 2, max];
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Successful and failed sign-ins per day for the last 7 days">`;
  svg += `<g class="grid">${ticks.map((t) => `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/>`).join("")}</g>`;
  svg += `<g class="axis">${ticks.map((t) => `<text x="${padL - 8}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`).join("")}`;
  svg += daily.map((d, i) => `<text x="${padL + slot * i + slot / 2}" y="${H - 6}" text-anchor="middle">${escapeHtml(label(d))}</text>`).join("");
  svg += "</g>";
  daily.forEach((d, i) => {
    const cx = padL + slot * i + slot / 2;
    const x1 = cx - barW - 1, x2 = cx + 1; // 2px gap between the pair
    svg += `<path class="bar-ok" d="${barPath(x1, y(d.logins), barW, y(0) - y(d.logins))}"/>`;
    svg += `<path class="bar-bad" d="${barPath(x2, y(d.failed), barW, y(0) - y(d.failed))}"/>`;
    svg += `<rect class="hit" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${plotH}" tabindex="0" data-i="${i}"
      aria-label="${escapeHtml(label(d))}: ${d.logins} successful, ${d.failed} failed"/>`;
  });
  svg += "</svg>";

  const chart = $("activity-chart");
  chart.innerHTML = `${svg}<div class="chart-tip" hidden></div>`;
  const tip = chart.querySelector(".chart-tip");
  const show = (rect) => {
    const d = daily[Number(rect.dataset.i)];
    const box = rect.getBoundingClientRect(), host = chart.getBoundingClientRect();
    tip.innerHTML = `<b>${escapeHtml(formatDate(d.day, { weekday: "long", day: "numeric", month: "short" }))}</b>
      <span><i class="sw sw--ok"></i>${d.logins} successful</span><span><i class="sw sw--bad"></i>${d.failed} failed</span>`;
    tip.style.left = `${box.left - host.left + box.width / 2}px`;
    tip.style.top = `${Math.max(0, y(Math.max(d.logins, d.failed)) / H * host.height)}px`;
    tip.hidden = false;
  };
  chart.querySelectorAll(".hit").forEach((rect) => {
    rect.addEventListener("mouseenter", () => show(rect));
    rect.addEventListener("focus", () => show(rect));
    rect.addEventListener("mouseleave", () => { tip.hidden = true; });
    rect.addEventListener("blur", () => { tip.hidden = true; });
  });

  $("activity-table").innerHTML = `<thead><tr><th>Day</th><th class="num">Successful</th><th class="num">Failed</th></tr></thead>
    <tbody>${daily.map((d) => `<tr><td>${escapeHtml(label(d))}</td><td class="num">${d.logins}</td><td class="num">${d.failed}</td></tr>`).join("")}</tbody>`;
}

async function loadLockouts() {
  const items = await api.admin.lockouts();
  $("lockouts").innerHTML = items.map((l) => `
    <li>
      <span class="value">${l.kind === "ip" ? "IP " : ""}${escapeHtml(l.value)}</span>
      <span class="meta">${plural(l.failures, "failed attempt")} · lifts in ${Math.max(1, Math.round(l.retry_after / 60))} min</span>
      <button type="button" class="btn btn--sm" data-unlock-kind="${l.kind}" data-unlock-value="${escapeHtml(l.value)}">Unlock</button>
    </li>`).join("");
  $("lockouts-empty").hidden = items.length > 0;
}

async function loadRecentWarnings() {
  const [failed, blocked] = await Promise.all([
    api.admin.securityEvents({ kind: "login_failed" }),
    api.admin.securityEvents({ kind: "blocked" }),
  ]);
  const items = [...failed.items, ...blocked.items]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 8);
  $("recent-warnings").innerHTML = items.length ? eventsTable(items) : "";
  $("recent-warnings").closest(".table-wrap").hidden = !items.length;
  $("recent-empty").hidden = items.length > 0;
}

async function loadOverview() {
  const o = await api.admin.securityOverview();
  renderStats(o);
  renderChart(o.daily);
  await Promise.all([loadLockouts(), loadRecentWarnings()]);
}

/* ---------- users ---------- */
function userActions(u) {
  if (u.id === me.id) return `<span class="sub">This is you</span>`;
  const banned = Boolean(u.banned_at);
  return `
    <button type="button" class="btn btn--sm" data-act="role">${u.role === "admin" ? "Remove admin" : "Make admin"}</button>
    <button type="button" class="btn btn--sm" data-act="logout">Sign out</button>
    <button type="button" class="btn btn--sm${banned ? "" : " btn--danger"}" data-act="${banned ? "unban" : "ban"}">${banned ? "Unban" : "Ban"}</button>
    <button type="button" class="btn btn--sm btn--danger" data-act="delete">Delete</button>`;
}

function userRow(u) {
  const banned = Boolean(u.banned_at);
  return `
    <tr data-id="${u.id}" data-username="${escapeHtml(u.username)}" data-role="${u.role}" class="${banned ? "is-banned" : ""}">
      <td><div class="who">${avatarHtml(u, "avatar avatar--sm")}<div>
        <a href="user.html?id=${u.id}">${escapeHtml(u.username)}</a>
        <span class="sub">${escapeHtml(u.email)}</span>
        <button type="button" class="link-btn" data-act="log">Activity log</button></div></div></td>
      <td>${u.role === "admin" ? tag("Admin", "admin") : tag("User")}</td>
      <td>${banned ? `${tag("Banned", "bad")}${u.ban_reason ? `<span class="sub">${escapeHtml(u.ban_reason)}</span>` : ""}` : tag("Active", "ok")}</td>
      <td>${when(u.last_login_at)}${u.last_login_ip ? `<span class="sub">${escapeHtml(u.last_login_ip)}</span>` : ""}</td>
      <td class="num">${u.failed_24h ? tag(String(u.failed_24h), u.failed_24h >= 5 ? "bad" : "warn") : "0"}</td>
      <td class="num opt">${u.reviews_count}</td>
      <td class="opt">${escapeHtml(formatDate(u.created_at))}</td>
      <td><div class="actions">${userActions(u)}</div></td>
    </tr>`;
}

async function loadUsers() {
  const s = state.users;
  const data = await api.admin.users({ q: s.q, role: s.role, status: s.status, page: s.page });
  $("users-table").innerHTML = data.items.length ? `
    <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last sign-in</th><th class="num">Failed 24h</th>
      <th class="num opt">Reviews</th><th class="opt">Joined</th><th><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${data.items.map(userRow).join("")}</tbody>` : "";
  $("users-table").closest(".table-wrap").hidden = !data.items.length;
  $("users-empty").hidden = data.items.length > 0;
  pager($("users-pager"), data.page, data.total, data.page_size, (p) => { s.page = p; loadUsers().catch(fail); });
}

async function onUserAction(e) {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const row = btn.closest("tr");
  const id = Number(row.dataset.id);
  const name = row.dataset.username;
  const act = btn.dataset.act;

  if (act === "log") {
    state.log = { q: "", kind: "", user_id: String(id), page: 1 };
    $("log-q").value = name;
    switchTab("log");
    return;
  }
  const isAdmin = row.dataset.role === "admin";
  const prompts = {
    role: isAdmin
      ? { title: `Remove admin from ${name}?`, text: "They lose access to this panel and are signed out everywhere.", okLabel: "Remove admin" }
      : { title: `Make ${name} an admin?`, text: "Admins can edit movies, ban people and see this panel. They are signed out so the new role takes effect.", okLabel: "Make admin" },
    logout: { title: `Sign ${name} out everywhere?`, text: "Every session on every device ends. They can sign in again with their password.", okLabel: "Sign out" },
    ban: { title: `Ban ${name}?`, text: "They are signed out at once and can't sign in until you unban them.", okLabel: "Ban", danger: true, askReason: true },
    unban: { title: `Unban ${name}?`, text: "They will be able to sign in again.", okLabel: "Unban" },
    delete: { title: `Delete ${name}?`, text: "This permanently removes the account with its reviews, watchlist and playlists. It can't be undone.", okLabel: "Delete forever", danger: true },
  };
  const { ok, reason } = await confirmAction(prompts[act]);
  if (!ok) return;
  btn.disabled = true;
  try {
    if (act === "role") await api.admin.setRole(id, isAdmin ? "user" : "admin");
    if (act === "logout") await api.admin.forceLogout(id);
    if (act === "ban") await api.admin.ban(id, reason);
    if (act === "unban") await api.admin.unban(id);
    if (act === "delete") await api.admin.deleteUser(id);
    showError(pageError, null);
    await loadUsers();
  } catch (err) {
    fail(err);
    btn.disabled = false;
  }
}

/* ---------- audit log ---------- */
function eventDetail(e) {
  const d = e.detail || {};
  const by = e.actor_username ? `by <span translate="no">${escapeHtml(e.actor_username)}</span>` : "";
  switch (e.kind) {
    case "admin_role_change": return `${escapeHtml(d.old)} → ${escapeHtml(d.new)} ${by}`;
    case "admin_ban": return `${d.reason ? `“${escapeHtml(d.reason)}” ` : ""}${by}`;
    case "admin_unlock": return `${d.target_kind === "ip" ? "IP " : ""}${escapeHtml(d.target)} ${by}`;
    case "admin_delete_user": return `${escapeHtml(d.email || "")} ${by}`;
    case "admin_moderation": return `${MODERATION[d.action] || escapeHtml(d.action)} ${escapeHtml(d.target_kind)} #${escapeHtml(d.target_id)}${d.reason ? ` “${escapeHtml(d.reason)}”` : ""} ${by}`;
    default: return by;
  }
}

function eventsTable(items) {
  return `<thead><tr><th>When</th><th>Event</th><th>Account</th><th>Details</th><th>IP</th><th>Device</th></tr></thead>
    <tbody>${items.map((e) => {
      const [label, tone] = EVENT_LABELS[e.kind] || [e.kind, ""];
      const account = e.user_id
        ? `<a href="user.html?id=${e.user_id}">${escapeHtml(e.username || `#${e.user_id}`)}</a>`
        : escapeHtml(e.username || "—");
      return `<tr>
        <td>${when(e.created_at)}</td>
        <td>${tag(label, tone)}</td>
        <td>${account}</td>
        <td>${eventDetail(e)}</td>
        <td>${e.ip ? `<button type="button" class="btn btn--sm btn--ghost ip-btn" data-ip="${escapeHtml(e.ip)}" title="Show events from this IP">${escapeHtml(e.ip)}</button>` : "—"}</td>
        <td><div class="ua" title="${escapeHtml(e.user_agent || "")}">${escapeHtml(e.user_agent || "—")}</div></td>
      </tr>`;
    }).join("")}</tbody>`;
}

async function loadLog() {
  const s = state.log;
  const data = await api.admin.securityEvents({ q: s.user_id ? "" : s.q, kind: s.kind, user_id: s.user_id, page: s.page });
  $("log-table").innerHTML = data.items.length ? eventsTable(data.items) : "";
  $("log-table").closest(".table-wrap").hidden = !data.items.length;
  $("log-empty").hidden = data.items.length > 0;
  pager($("log-pager"), data.page, data.total, data.page_size, (p) => { s.page = p; loadLog().catch(fail); });
}

function filterLogByIp(ip) {
  state.log = { q: ip, kind: "", user_id: "", page: 1 };
  $("log-q").value = ip;
  $("log-kind").value = "";
  $("log-kind").dispatchEvent(new Event("change"));
  switchTab("log");
}

/* ---------- tabs ---------- */
const loaders = { security: loadOverview, reports: loadReports, users: loadUsers, log: loadLog };

function fail(err) {
  showError(pageError, err);
}

export function switchTab(name) {
  document.querySelectorAll("#admin-tabs [role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
  document.querySelectorAll(".admin-pane").forEach((p) => { p.hidden = p.dataset.pane !== name; });
  history.replaceState(null, "", `#${name}`);
  showError(pageError, null);
  loaders[name]?.().catch(fail);
}

export function initSecurity(user) {
  me = user;
  $("admin-tabs").hidden = false;
  $("admin-tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[role=tab]");
    if (tab) switchTab(tab.dataset.tab);
  });

  $("refresh-lockouts").addEventListener("click", () => loadOverview().catch(fail));
  $("lockouts").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-unlock-kind]");
    if (!btn) return;
    btn.disabled = true;
    try {
      await api.admin.unlock(btn.dataset.unlockKind, btn.dataset.unlockValue);
      await loadOverview();
    } catch (err) {
      fail(err);
      btn.disabled = false;
    }
  });
  document.querySelector("[data-goto='log']").addEventListener("click", () => {
    state.log = { q: "", kind: "blocked", user_id: "", page: 1 };
    $("log-q").value = "";
    $("log-kind").value = "blocked";
    $("log-kind").dispatchEvent(new Event("change"));
    switchTab("log");
  });

  const userFilters = $("user-filters");
  const reloadUsers = () => {
    Object.assign(state.users, { q: userFilters.q.value.trim(), role: userFilters.role.value, status: userFilters.status.value, page: 1 });
    loadUsers().catch(fail);
  };
  userFilters.addEventListener("submit", (e) => { e.preventDefault(); reloadUsers(); });
  userFilters.q.addEventListener("input", debounce(reloadUsers));
  userFilters.role.addEventListener("change", reloadUsers);
  userFilters.status.addEventListener("change", reloadUsers);
  $("users-table").addEventListener("click", onUserAction);

  const logFilters = $("log-filters");
  let syncing = false;
  const reloadLog = () => {
    if (syncing) return;
    Object.assign(state.log, { q: logFilters.q.value.trim(), kind: logFilters.kind.value, user_id: "", page: 1 });
    loadLog().catch(fail);
  };
  logFilters.addEventListener("submit", (e) => { e.preventDefault(); reloadLog(); });
  logFilters.q.addEventListener("input", debounce(reloadLog));
  logFilters.kind.addEventListener("change", (e) => { if (e.isTrusted || !syncing) reloadLog(); });
  for (const table of ["log-table", "recent-warnings"]) {
    $(table).addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-ip]");
      if (btn) { syncing = true; filterLogByIp(btn.dataset.ip); syncing = false; }
    });
  }

  initReports(confirmAction, fail);
  refreshReportBadge();

  const fromHash = () => {
    const name = location.hash.slice(1);
    return loaders[name] || name === "content" ? name : "security";
  };
  window.addEventListener("hashchange", () => switchTab(fromHash()));
  switchTab(fromHash());
}
