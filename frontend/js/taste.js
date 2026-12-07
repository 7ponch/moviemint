/* "Your film type": the AI taste portrait on the profile page, with the optional quiz. */
import { api } from "./api.js";
import { escapeHtml, getCurrentUser } from "./auth.js";
import { lang } from "./i18n.js";
import { icon } from "./icons.js";
import { genreName, posterHtml } from "./ui.js";

const QUIZ = [
  ["pace", "Pace", [["slow", "Slow and thoughtful"], ["fast", "Fast and dynamic"]]],
  ["ending", "Endings", [["open", "Open, leave me guessing"], ["clear", "Clear and satisfying"]]],
  ["feeling", "I watch films to…", [["laugh", "Laugh"], ["cry", "Cry"], ["fear", "Be scared"], ["think", "Think"]]],
  ["era", "Era", [["classic", "Old classics"], ["modern", "Recent films"], ["any", "Doesn't matter"]]],
  ["company", "Usually I watch", [["alone", "Alone"], ["friends", "With friends"], ["date", "As a couple"]]],
];

let box = null;
let state = null;
let quizOpen = false;
let busy = false;
let error = "";

const aiText = (text) => `<span translate="no">${escapeHtml(text)}</span>`;

function pickHtml(p) {
  const m = p.movie;
  return `
    <li class="taste-pick">
      <a class="taste-pick__poster" href="movie.html?id=${m.id}" tabindex="-1" aria-hidden="true">${posterHtml(m)}</a>
      <div>
        <a class="taste-pick__title" href="movie.html?id=${m.id}" translate="no">${escapeHtml(m.title)}</a>
        <span class="meta">${m.year} · ${escapeHtml(genreName(m.genre))}</span>
        <p class="taste-pick__why">${aiText(p.reason)}</p>
      </div>
    </li>`;
}

function quizHtml() {
  const answers = state.quiz || {};
  return `
    <form class="taste-quiz" id="taste-quiz">
      <p class="meta">Five quick questions. Skip any you like: the answers only sharpen your portrait.</p>
      ${QUIZ.map(([key, label, options]) => `
        <fieldset>
          <legend class="eyebrow">${label}</legend>
          <div class="chips" role="radiogroup" aria-label="${label}" data-q="${key}">
            ${options.map(([value, text]) => `
              <button type="button" class="chip" role="radio" data-value="${value}" aria-checked="${answers[key] === value}" aria-pressed="${answers[key] === value}">${text}</button>`).join("")}
          </div>
        </fieldset>`).join("")}
      <div class="form-actions">
        <button type="submit" class="btn btn--primary">Save answers</button>
        <button type="button" class="btn btn--ghost" data-act="quiz-close">Not now</button>
      </div>
    </form>`;
}

function noteHtml() {
  const p = state.portrait;
  if (busy) return `<p class="taste__status">${icon("spark", "icon icon--sm")} Reading your taste…</p>`;
  if (error) return `<p class="error" role="alert">${escapeHtml(error)}</p>`;
  if (p?.source === "basic") {
    return `<p class="meta">${state.ai_enabled
      ? "The AI didn't answer this time, so this is a simple sketch. Try refreshing later."
      : "AI is switched off on this server, so this is a simple sketch from your genres and ratings."}</p>`;
  }
  return "";
}

function portraitHtml() {
  const p = state.portrait;
  const traits = p.source === "basic" ? p.traits.map((g) => escapeHtml(genreName(g))) : p.traits.map(aiText);
  return `
    <div class="taste__head">
      <p class="eyebrow">${icon("spark", "icon icon--sm")} Your film type${p.source === "ai" ? ` <span class="badge">AI</span>` : ""}</p>
      <h2 class="taste__name" translate="no">${escapeHtml(p.type_name)}</h2>
      ${p.tagline ? `<p class="taste__tagline">${aiText(p.tagline)}</p>` : ""}
    </div>
    ${p.summary ? `<p class="taste__summary">${aiText(p.summary)}</p>` : ""}
    ${traits.length ? `<ul class="taste__traits">${traits.map((t) => `<li>${t}</li>`).join("")}</ul>` : ""}
    ${p.loves.length || p.avoids.length ? `
      <div class="taste__cols">
        ${p.loves.length ? `<div><p class="eyebrow">You love</p><ul class="list-dash">${p.loves.map((x) => `<li>${aiText(x)}</li>`).join("")}</ul></div>` : ""}
        ${p.avoids.length ? `<div><p class="eyebrow">Not your thing</p><ul class="list-dash">${p.avoids.map((x) => `<li>${aiText(x)}</li>`).join("")}</ul></div>` : ""}
      </div>` : ""}
    ${p.picks.length ? `
      <h3 class="taste__sub">Picked for you</h3>
      <ul class="taste__picks">${p.picks.map(pickHtml).join("")}</ul>` : ""}`;
}

function emptyHtml() {
  return `
    <div class="taste__head">
      <p class="eyebrow">${icon("spark", "icon icon--sm")} Your film type</p>
      <h2 class="taste__name">Who are you as a viewer?</h2>
    </div>
    <p class="taste__summary">Add at least ${state.min_signals} films to your watchlist (watched or planned), or take a short quiz, and we'll describe your film type and pick films for you.</p>
    <p class="meta">Films seen so far: ${state.signals}</p>`;
}

function actionsHtml() {
  const quizDone = Object.keys(state.quiz || {}).length > 0;
  const canRefresh = state.enough_data && (!state.ai_enabled || state.refreshes_left > 0);
  return `
    <div class="form-actions taste__actions">
      ${state.portrait ? `<button type="button" class="btn btn--sm" data-act="refresh"${canRefresh && !busy ? "" : " disabled"}>Refresh</button>` : ""}
      ${!quizOpen ? `<button type="button" class="btn btn--sm${state.enough_data ? "" : " btn--primary"}" data-act="quiz-open">${quizDone ? "Retake the quiz" : "Take the quiz"}</button>` : ""}
      ${state.enough_data ? "" : `<a class="btn btn--sm" href="catalog.html">Browse movies</a>`}
      <a class="btn btn--sm btn--ghost" href="tonight.html">Ask for tonight</a>
      ${state.ai_enabled && state.portrait ? `<span class="meta">${state.refreshes_left} refreshes left today</span>` : ""}
    </div>`;
}

function render() {
  box.hidden = false;
  box.innerHTML = `
    ${state.portrait ? portraitHtml() : emptyHtml()}
    ${noteHtml()}
    ${quizOpen ? quizHtml() : ""}
    ${actionsHtml()}`;
}

async function refresh() {
  busy = true;
  error = "";
  render();
  try {
    state = await api.refreshTaste(lang());
  } catch (err) {
    error = err.message;
  }
  busy = false;
  render();
}

function needsRefresh() {
  if (!state.enough_data || busy) return false;
  if (state.ai_enabled && state.refreshes_left <= 0) return false;
  return state.stale || (state.portrait && state.portrait.lang !== lang());
}

function bind() {
  box.addEventListener("click", async (e) => {
    const chip = e.target.closest(".taste-quiz [data-value]");
    if (chip) {
      const group = chip.parentElement;
      const on = chip.getAttribute("aria-checked") !== "true";  // a second click clears the answer
      for (const c of group.children) {
        c.setAttribute("aria-checked", String(on && c === chip));
        c.setAttribute("aria-pressed", String(on && c === chip));
      }
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "refresh") refresh();
    if (act === "quiz-open") { quizOpen = true; error = ""; render(); box.querySelector(".taste-quiz")?.scrollIntoView({ block: "nearest" }); }
    if (act === "quiz-close") { quizOpen = false; render(); }
  });
  box.addEventListener("submit", async (e) => {
    if (e.target.id !== "taste-quiz") return;
    e.preventDefault();
    const answers = {};
    for (const group of e.target.querySelectorAll("[data-q]")) {
      const on = group.querySelector('[aria-checked="true"]');
      if (on) answers[group.dataset.q] = on.dataset.value;
    }
    try {
      state = await api.saveTasteQuiz(answers);
      quizOpen = false;
      if (needsRefresh()) await refresh(); else render();
    } catch (err) {
      error = err.message;
      render();
    }
  });
}

export async function initTaste(container) {
  box = container;
  state = await api.taste();
  bind();
  render();
  if (location.hash === "#taste") box.scrollIntoView({ block: "start" });
  if (needsRefresh()) refresh();
}

/* ---------- the banner on the home page ---------- */

function fan(picks) {
  const posters = picks.filter((p) => p.movie.poster_url).slice(0, 3);
  if (!posters.length) return `<div class="taste-banner__art taste-banner__art--empty" aria-hidden="true">${icon("spark")}</div>`;
  return `<div class="taste-banner__art" aria-hidden="true">${posters.map((p, i) =>
    `<span class="taste-banner__poster" style="--i:${i - (posters.length - 1) / 2}">${posterHtml(p.movie)}</span>`).join("")}</div>`;
}

export async function renderTasteBanner(container) {
  const user = await getCurrentUser();
  let portrait = null;
  if (user) {
    try { portrait = (await api.taste()).portrait; } catch { /* the banner still invites them in */ }
  }
  const traits = portrait
    ? (portrait.source === "basic" ? portrait.traits.map((g) => escapeHtml(genreName(g))) : portrait.traits.map(aiText)).slice(0, 4)
    : [];
  container.innerHTML = portrait ? `
    <div class="taste-banner__body">
      <p class="eyebrow">${icon("spark", "icon icon--sm")} Your film type${portrait.source === "ai" ? ` <span class="badge">AI</span>` : ""}</p>
      <h2 class="taste-banner__name" translate="no">${escapeHtml(portrait.type_name)}</h2>
      ${portrait.tagline ? `<p class="taste-banner__text">${aiText(portrait.tagline)}</p>` : ""}
      ${traits.length ? `<ul class="taste__traits">${traits.map((t) => `<li>${t}</li>`).join("")}</ul>` : ""}
      <div class="form-actions">
        <a class="btn btn--primary" href="profile.html#taste">Open my film type</a>
        <a class="btn" href="tonight.html">${icon("spark", "icon icon--sm")}Ask AI for tonight</a>
      </div>
    </div>
    ${fan(portrait.picks)}` : `
    <div class="taste-banner__body">
      <p class="eyebrow">${icon("spark", "icon icon--sm")} New · AI</p>
      <h2 class="taste-banner__name">What kind of viewer are you?</h2>
      <p class="taste-banner__text">The AI reads your ratings, reviews and lists, describes your film type and picks films that suit you.</p>
      <div class="form-actions">
        ${user
          ? `<a class="btn btn--primary" href="profile.html#taste">Find out my film type</a>`
          : `<a class="btn btn--primary" href="register.html">Sign up and find out</a><a class="btn" href="login.html?next=/profile.html%23taste">Log in</a>`}
      </div>
    </div>
    ${fan([])}`;
  container.hidden = false;
}
