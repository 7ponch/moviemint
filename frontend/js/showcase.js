/* Home hero: a full-bleed film still with the title on the left and the next films as cards on the right.
   Every few seconds the first card opens up into the background and the row moves along. */
import { api } from "./api.js";
import { escapeHtml, getCurrentUser } from "./auth.js";
import { icon } from "./icons.js";
import { genreName, isHttpUrl, movieDescription, movieScore, movieTitle } from "./ui.js";

const DURATION = 7000;
const OPEN_MS = 900;
const CARDS = 4;

const reduceMotion = () =>
  document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;

const still = (m) => (isHttpUrl(m.backdrop_url) ? m.backdrop_url : m.poster_url);
const bgStyle = (url) => (isHttpUrl(url) ? ` style="background-image:url('${encodeURI(url)}')"` : "");

function infoHtml(m, index, total) {
  const desc = movieDescription(m) || "";
  const score = movieScore(m);
  return `
    <p class="showcase__eyebrow"><span class="showcase__rule"></span>${escapeHtml(genreName(m.genre))} · ${m.year}</p>
    <h2 class="showcase__title${movieTitle(m).length > 22 ? " showcase__title--long" : ""}" translate="no"><a href="movie.html?id=${m.id}">${escapeHtml(movieTitle(m))}</a></h2>
    ${desc ? `<p class="showcase__desc" translate="no">${escapeHtml(desc)}</p>` : ""}
    <div class="showcase__actions">
      ${score ? `<span class="showcase__score" title="Rating">${score.toFixed(1)}</span>` : ""}
      <a class="showcase__btn showcase__btn--primary" href="movie.html?id=${m.id}">Open film</a>
      <button type="button" class="showcase__btn" data-plan="${m.id}">${icon("plus", "icon icon--sm")}<span>Want to watch</span></button>
    </div>
    <span class="sr-only">${index + 1} / ${total}</span>`;
}

function cardHtml(m) {
  return `
    <li class="showcase__card" data-id="${m.id}">
      <a href="movie.html?id=${m.id}" tabindex="-1">
        <span class="showcase__card-img"${bgStyle(still(m))}></span>
        <span class="showcase__card-text">
          <span class="showcase__card-eyebrow">${escapeHtml(genreName(m.genre))} · ${m.year}</span>
          <span class="showcase__card-title" translate="no">${escapeHtml(movieTitle(m))}</span>
        </span>
      </a>
    </li>`;
}

export function setupShowcase(root, movies) {
  const films = movies.filter((m) => isHttpUrl(m.backdrop_url));
  if (films.length < 2) {
    root.hidden = true;
    return;
  }
  root.innerHTML = `
    <div class="showcase__bg is-on"${bgStyle(still(films[0]))}></div>
    <div class="showcase__bg"></div>
    <div class="showcase__shade"></div>
    <div class="showcase__info" aria-live="polite"></div>
    <ul class="showcase__cards" aria-label="Up next"></ul>
    <div class="showcase__controls">
      <button type="button" class="showcase__nav" data-step="-1" aria-label="Previous film">${icon("left", "icon icon--sm")}</button>
      <button type="button" class="showcase__nav" data-step="1" aria-label="Next film">${icon("right", "icon icon--sm")}</button>
      <span class="showcase__progress"><span></span></span>
      <span class="showcase__count" aria-hidden="true"></span>
    </div>`;

  const bgs = [...root.querySelectorAll(".showcase__bg")];
  const info = root.querySelector(".showcase__info");
  const cards = root.querySelector(".showcase__cards");
  const bar = root.querySelector(".showcase__progress span");
  const count = root.querySelector(".showcase__count");
  let current = 0;
  let busy = false;
  let timer = null;
  let paused = false;
  let startedAt = 0;
  let remaining = DURATION;

  const upNext = () => Array.from({ length: Math.min(CARDS, films.length - 1) }, (_, k) => films[(current + 1 + k) % films.length]);

  function renderText(animate) {
    info.innerHTML = infoHtml(films[current], current, films.length);
    count.textContent = String(current + 1).padStart(2, "0");
    if (animate && !reduceMotion()) {
      info.classList.remove("is-in");
      void info.offsetWidth;
      info.classList.add("is-in");
    }
  }

  function renderCards() {
    cards.innerHTML = upNext().map(cardHtml).join("");
  }

  function restartProgress() {
    clearTimeout(timer);
    bar.style.animation = "none";
    void bar.offsetWidth;
    if (reduceMotion() || paused) {
      bar.style.animation = "";
      bar.style.width = "0";
      return;
    }
    bar.style.width = "";
    bar.style.animation = `showcase-progress ${DURATION}ms linear forwards`;
    remaining = DURATION;
    startedAt = performance.now();
    timer = setTimeout(() => go(1), DURATION);
  }

  function swapBackground(url) {
    const [on, off] = bgs[0].classList.contains("is-on") ? bgs : [bgs[1], bgs[0]];
    off.style.backgroundImage = `url('${encodeURI(url)}')`;
    off.classList.add("is-on");
    on.classList.remove("is-on");
  }

  /* Forward: the first card grows from its place to fill the hero, then becomes the background. */
  async function openFirstCard() {
    const card = cards.firstElementChild;
    const from = card.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    const clone = document.createElement("div");
    clone.className = "showcase__opening";
    clone.style.backgroundImage = card.querySelector(".showcase__card-img").style.backgroundImage;
    root.insertBefore(clone, info);
    card.classList.add("is-leaving");
    const anim = clone.animate([
      { left: `${from.left - box.left}px`, top: `${from.top - box.top}px`, width: `${from.width}px`, height: `${from.height}px`, borderRadius: "14px" },
      { left: "0px", top: "0px", width: `${box.width}px`, height: `${box.height}px`, borderRadius: "0px" },
    ], { duration: OPEN_MS, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" });
    // the other cards slide left into the gap while it opens
    const shift = card.offsetWidth + parseFloat(getComputedStyle(cards).columnGap || 0);
    [...cards.children].slice(1).forEach((c) => c.animate(
      [{ transform: "translateX(0)" }, { transform: `translateX(${-shift}px)` }],
      { duration: OPEN_MS, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" }));
    // background tabs do not run animations, so never wait longer than the animation should take
    await Promise.race([anim.finished.catch(() => {}), new Promise((r) => setTimeout(r, OPEN_MS + 150))]);
    return clone;
  }

  async function go(step) {
    if (busy) return;
    busy = true;
    clearTimeout(timer);
    const next = (current + step + films.length) % films.length;
    const forwardOpen = step === 1 && !reduceMotion() && cards.firstElementChild;
    info.classList.remove("is-in");
    info.classList.add("is-out");
    if (forwardOpen) {
      const clone = await openFirstCard();
      current = next;
      swapBackground(still(films[current]));
      bgs.forEach((b) => b.classList.add("no-fade"));
      void root.offsetWidth;
      clone.remove();
      bgs.forEach((b) => b.classList.remove("no-fade"));
    } else {
      current = next;
      swapBackground(still(films[current]));
      await new Promise((r) => setTimeout(r, reduceMotion() ? 0 : 350));
    }
    renderCards();
    info.classList.remove("is-out");
    renderText(true);
    busy = false;
    restartProgress();
  }

  root.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.step))));
  cards.addEventListener("click", (e) => {
    const li = e.target.closest(".showcase__card");
    if (!li || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const idx = [...cards.children].indexOf(li);
    if (idx === 0) go(1);
    else { current = (current + idx) % films.length; go(1); }
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") go(1);
    if (e.key === "ArrowLeft") go(-1);
  });
  info.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-plan]");
    if (!b) return;
    if (!(await getCurrentUser())) {
      location.href = `login.html?next=${encodeURIComponent("index.html")}`;
      return;
    }
    b.disabled = true;
    try {
      await api.addToWatchlist(Number(b.dataset.plan), "planned");
      b.classList.add("is-on");
      b.innerHTML = `${icon("check", "icon icon--sm")}<span>In your list</span>`;
    } catch (err) {
      b.disabled = false;
      if (err.status === 409) { b.classList.add("is-on"); b.innerHTML = `${icon("check", "icon icon--sm")}<span>In your list</span>`; }
    }
  });

  // pause while the pointer or focus is inside, or the tab is hidden
  const pause = (on) => {
    if (on === paused) return;
    paused = on;
    clearTimeout(timer);
    if (on) {
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
      bar.style.animationPlayState = "paused";
    } else if (!busy && !reduceMotion()) {
      startedAt = performance.now();
      bar.style.animationPlayState = "running";
      timer = setTimeout(() => go(1), Math.max(300, remaining));
    }
  };
  root.addEventListener("pointerenter", () => pause(true));
  root.addEventListener("pointerleave", () => pause(false));
  root.addEventListener("focusin", () => pause(true));
  root.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) pause(false); });
  document.addEventListener("visibilitychange", () => pause(document.hidden));

  renderText(false);
  renderCards();
  restartProgress();

  // the top bar and rail stay see-through until the page scrolls past the hero
  document.body.classList.add("is-immersive");
  const header = document.querySelector(".topbar");
  // 100vw counts the scrollbar; tell the CSS how wide it is so the hero lines up with the window
  const measure = () => document.documentElement.style.setProperty("--sbw", `${window.innerWidth - document.documentElement.clientWidth}px`);
  measure();
  window.addEventListener("resize", measure);
  const onScroll = () => {
    const over = window.scrollY < root.offsetHeight - (header?.offsetHeight || 0) - 8;
    document.body.classList.toggle("over-hero", over);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();
}
