/* Interface language (English, Russian, Kazakh).
   Pages are written in English; this module swaps UI text for the chosen language as it is rendered.
   Anything inside [translate="no"] (usernames, review text, film titles) is left alone. */
import { DICT, GENRES, PLURALS } from "./i18n-dict.js";

export const LANGUAGES = { en: "English", ru: "Русский", kk: "Қазақша" };
const KEY = "moviemint_lang";
const LOCALES = { en: "en-GB", ru: "ru-RU", kk: "kk-KZ" };
const INDEX = { ru: 0, kk: 1 };

function initialLang() {
  const saved = localStorage.getItem(KEY);
  if (saved in LANGUAGES) return saved;
  const nav = (navigator.language || "en").slice(0, 2);
  return nav in LANGUAGES ? nav : "en";
}

let current = initialLang();
document.documentElement.lang = current;

export function lang() { return current; }
export function locale() { return LOCALES[current]; }

/* Switch language; the page reloads so everything renders once in the new language. */
export function setLang(next, { reload = true } = {}) {
  if (!(next in LANGUAGES) || next === current) return false;
  localStorage.setItem(KEY, next);
  if (reload) location.reload();
  else current = next;
  return true;
}

const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const KK_DAYS = ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сб"];

/* Date.toLocaleString for the current language. Browsers ship no Kazakh calendar names, so Kazakh is built by hand. */
export function dateString(date, opts = {}) {
  if (current !== "kk") return date.toLocaleString(locale(), opts);
  const month = opts.month ? (opts.month === "short" ? KK_MONTHS[date.getMonth()].slice(0, 3) : KK_MONTHS[date.getMonth()]) : "";
  const parts = [];
  if (opts.weekday) parts.push(KK_DAYS[date.getDay()]);
  if (opts.year && opts.month && !opts.day) return `${date.getFullYear()} ж. ${month}`;
  if (opts.day) parts.push(String(date.getDate()));
  if (month) parts.push(month);
  if (opts.year) parts.push(`${date.getFullYear()} ж.`);
  if (!parts.length) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getDate()} ${KK_MONTHS[date.getMonth()]} ${date.getFullYear()} ж., ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return parts.join(" ");
}

export function t(text) {
  if (current === "en" || !text) return text;
  const hit = DICT[text];
  return hit ? hit[INDEX[current]] : text;
}

export function genre(name) {
  if (current === "en") return name;
  return GENRES[name]?.[INDEX[current]] ?? name;
}

/* "3 reviews" in the current language */
export function pluralWord(count, one, many) {
  if (current === "en") return count === 1 ? one : many;
  const forms = PLURALS[one];
  if (!forms) return count === 1 ? one : many;
  if (current === "kk") return forms[1];
  const [f1, f2, f5] = forms[0];
  const n = Math.abs(count) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return f5;
  if (n1 === 1) return f1;
  if (n1 >= 2 && n1 <= 4) return f2;
  return f5;
}

/* film title / description in the chosen language when TMDB has a translation (Kazakh falls back to Russian) */
export function localized(item, field) {
  const base = item?.[field] ?? "";
  if (current === "en" || !item?.translations) return base;
  const tr = item.translations[current]?.[field] || (current === "kk" ? item.translations.ru?.[field] : "");
  return tr || base;
}

/* ---------- patterns for text that mixes fixed words with numbers or names ---------- */
const R = (ru, kk) => (current === "ru" ? ru : kk);
const PATTERNS = [
  [/^(.+) — MovieMint$/, (m) => `${tr(m[1])} — MovieMint`],
  [/^Add at least (\d+) films to your watchlist \(watched or planned\), or take a short quiz, and we'll describe your film type and pick films for you\.$/,
    (m) => R(`Добавь в свой список хотя бы ${m[1]} фильма (просмотренные или в планах) или пройди короткий тест — и мы опишем твой кинотип и подберём фильмы.`,
      `Тізіміңе кемінде ${m[1]} фильм қос (көрген не жоспардағы) немесе қысқа тест тапсыр — біз кино түріңді сипаттап, фильмдер таңдаймыз.`)],
  [/^Add at least (\d+) films to your watchlist or take the quiz first$/,
    (m) => R(`Сначала добавь в список хотя бы ${m[1]} фильма или пройди тест`, `Алдымен тізімге кемінде ${m[1]} фильм қос немесе тест тапсыр`)],
  [/^Films seen so far: (\d+)$/, (m) => R(`Просмотрено фильмов: ${m[1]}`, `Көрілген фильмдер: ${m[1]}`)],
  [/^(\d+) refreshes left today$/, (m) => R(`Обновлений на сегодня: ${m[1]}`, `Бүгінгі жаңартулар: ${m[1]}`)],
  [/^member since (.+)$/, (m) => R(`на сайте с ${m[1]}`, `${m[1]} бастап сайтта`)],
  [/^(\d+) XP to level (\d+)$/, (m) => R(`${m[1]} XP до уровня ${m[2]}`, `${m[2]}-деңгейге ${m[1]} XP`)],
  [/^Lv (\d+)$/, (m) => R(`Ур. ${m[1]}`, `${m[1]}-дең.`)],
  [/^Lv (\d+)\+$/, (m) => R(`Ур. ${m[1]}+`, `${m[1]}+ дең.`)],
  [/^Rated (\d+(?:\.\d)?)$/, (m) => R(`Оценка ${m[1]}`, `Бағасы ${m[1]}`)],
  [/^(.+) — a favourite genre$/, (m) => R(`${genre(m[1])} — любимый жанр`, `${genre(m[1])} — сүйікті жанр`)],
  [/^Wanted by (.+)$/, (m) => R(`Хотят посмотреть: ${m[1].replace(/\byou\b/, "вы")}`, `Көргісі келеді: ${m[1].replace(/\byou\b/, "сіз")}`)],
  [/^Tonight for (\d+)$/, (m) => R(`Вечер на ${m[1]}`, `${m[1]} адамға кеш`)],
  [/^You have seen (\d+) of (\d+)$/, (m) => R(`Вы посмотрели ${m[1]} из ${m[2]}`, `${m[2]} фильмнің ${m[1]}-ін көрдіңіз`)],
  [/^Your (\d{4}) in films$/, (m) => R(`Ваш ${m[1]} год в кино`, `Сіздің ${m[1]} жылыңыз кинода`)],
  [/^Busiest: (.+)$/, (m) => R(`Больше всего: ${m[1]}`, `Ең көп: ${m[1]}`)],
  [/^Calendar · (.+)$/, (m) => `${tr("Calendar")} · ${m[1]}`],
  [/^\+(\d+) more$/, (m) => R(`ещё ${m[1]}`, `тағы ${m[1]}`)],
  [/^On (.+)$/, (m) => R(`Есть на: ${m[1]}`, `Қайда бар: ${m[1]}`)],
  [/^(\d+) h (\d+) min$/, (m) => R(`${m[1]} ч ${m[2]} мин`, `${m[1]} сағ ${m[2]} мин`)],
  [/^(\d+) min$/, (m) => R(`${m[1]} мин`, `${m[1]} мин`)],
  [/^(\d+)h (\d+)m$/, (m) => R(`${m[1]} ч ${m[2]} мин`, `${m[1]} сағ ${m[2]} мин`)],
  [/^(\d+)m$/, (m) => `${m[1]} ${R("мин", "мин")}`],
  [/^Nothing logged in (\d{4})$/, (m) => R(`В ${m[1]} году записей нет`, `${m[1]} жылы жазба жоқ`)],
  [/^Nothing logged$/, () => R("Записей нет", "Жазба жоқ")],
  [/^No premieres in our catalogue for (.+) yet\.$/, (m) => R(`На ${m[1]} премьер в каталоге пока нет.`, `${m[1]} айына каталогта премьера әзірге жоқ.`)],
  [/^Nothing found for “(.+)”\.$/, (m) => R(`По запросу «${m[1]}» ничего не найдено.`, `«${m[1]}» бойынша ештеңе табылмады.`)],
  [/^Tell the moderators what is wrong with this (review|comment|account)\. The author will not see who reported it\.$/,
    (m) => R(`Расскажите модераторам, что не так с ${{ review: "этой рецензией", comment: "этим комментарием", account: "этим аккаунтом" }[m[1]]}. Автор не узнает, кто пожаловался.`,
      `Модераторларға ${{ review: "бұл рецензияның", comment: "бұл пікірдің", account: "бұл аккаунттың" }[m[1]]} не дұрыс емес екенін айтыңыз. Автор кім шағымданғанын білмейді.`)],
  [/^(\d+) (\w+) ago$/, (m) => relative(-Number(m[1]), m[2].replace(/s$/, ""))],
  [/^Because you like (.+)$/, (m) => R(`Потому что вы любите жанр «${genre(m[1])}»`, `Сіз «${genre(m[1])}» жанрын ұнатасыз`)],
  [/^More (.+), like what you watched$/, (m) => R(`Ещё «${genre(m[1])}» — как то, что вы смотрели`, `Көргеніңізге ұқсас: «${genre(m[1])}»`)],
  [/^(\d+) of (\d+) selected$/, (m) => R(`Выбрано ${m[1]} из ${m[2]}`, `${m[2]} ішінен ${m[1]} таңдалды`)],
  [/^just now$/, () => R("только что", "жаңа ғана")],
  [/^(.+) — Search$/, (m) => `${m[1]} — ${tr("Search")}`],
  [/^(.+) \((\d+)\)$/, (m) => (GENRES[m[1]] ? `${genre(m[1])} (${m[2]})` : null)],
  [/^Open scene (\d+)$/, (m) => R(`Открыть кадр ${m[1]}`, `${m[1]}-кадрды ашу`)],
  [/^(.+) rated (\d+)$/, (m) => R(`Оценка ${m[2]}: ${m[1]}`, `${m[2]} баға: ${m[1]}`)],
  [/^Season (\d+)$/, (m) => R(`Сезон ${m[1]}`, `${m[1]}-маусым`)],
  [/^Episode (\d+)$/, (m) => R(`Серия ${m[1]}`, `${m[1]}-серия`)],
  [/^Next: (.+)$/, (m) => R(`Следующая: ${m[1]}`, `Келесісі: ${m[1]}`)],
  [/^Level (\d+)$/, (m) => R(`Уровень ${m[1]}`, `${m[1]}-деңгей`)],
  [/^(\d+) new this week$/, (m) => R(`${m[1]} новых за неделю`, `осы аптада ${m[1]} жаңа`)],
  [/^(.+): (\d+) successful, (\d+) failed$/, (m) => R(`${m[1]}: успешно ${m[2]}, неудачно ${m[3]}`, `${m[1]}: сәтті ${m[2]}, сәтсіз ${m[3]}`)],
  [/^(Planned|Watched|Seen) (\d.+)$/, (m) => `${tr(m[1])} ${m[2]}`],
  [/^(\d+) films? in MovieMint$/, (m) => R(`${m[1]} ${pluralWord(Number(m[1]), "film", "films")} в MovieMint`, `MovieMint-те ${m[1]} фильм`)],
  [/^(.+) overrides the theme's accent\.$/, (m) => R(`Цвет «${tr(m[1])}» заменяет акцент темы.`, `«${tr(m[1])}» түсі тақырып акцентін ауыстырады.`)],
  [/^Hidden gems pay ×([\d.]+) for watching and reviewing\. A review counts as long at (\d+) characters\. Undoing an action takes its XP back\.$/,
    (m) => R(`Скрытые жемчужины дают ×${m[1]} за просмотр и рецензию. Рецензия считается длинной от ${m[2]} символов. Если отменить действие, опыт вернётся.`,
      `Жасырын інжулер көру мен рецензия үшін ×${m[1]} береді. ${m[2]} таңбадан асқан рецензия ұзақ деп саналады. Әрекетті болдырмасаңыз, тәжірибе қайтарылады.`)],
  /* notification titles are written by the server in English */
  [/^You reached level (\d+) \((.+)\)$/, (m) => R(`Вы достигли уровня ${m[1]} (${tr(m[2])})`, `Сіз ${m[1]}-деңгейге жеттіңіз (${tr(m[2])})`)],
  [/^(.+) started following you$/, (m) => R(`${m[1]} подписался(-ась) на вас`, `${m[1]} сізге жазылды`)],
  [/^(.+) liked your review of (.+)$/, (m) => R(`${m[1]} оценил(а) вашу рецензию на «${m[2]}»`, `${m[1]} «${m[2]}» туралы рецензияңызды ұнатты`)],
  [/^(.+) commented on your review of (.+)$/, (m) => R(`${m[1]} прокомментировал(а) вашу рецензию на «${m[2]}»`, `${m[1]} «${m[2]}» туралы рецензияңызға пікір қалдырды`)],
  [/^(.+) liked your playlist (.+)$/, (m) => R(`${m[1]} оценил(а) вашу подборку «${m[2]}»`, `${m[1]} «${m[2]}» топтамаңызды ұнатты`)],
  [/^(.+) has a new film: (.+)$/, (m) => R(`У ${m[1]} новый фильм: ${m[2]}`, `${m[1]} жаңа фильм: ${m[2]}`)],
  [/^New episode of (.+?): (S\d+E\d+.*)$/, (m) => R(`Новая серия «${m[1]}»: ${m[2]}`, `«${m[1]}» жаңа сериясы: ${m[2]}`)],
  [/^(.+) is out now — it is on your watchlist$/, (m) => R(`«${m[1]}» уже вышел — он есть в вашем списке`, `«${m[1]}» шықты — ол сіздің тізіміңізде`)],
  [/^(.+) dubbed (.+) \((.+)\)$/, (m) => R(`${m[1]} озвучили «${m[2]}» (${m[3]})`, `${m[1]} «${m[2]}» фильмін дыбыстады (${m[3]})`)],
  [/^([\d.]+) average$/, (m) => R(`${m[1]} в среднем`, `орташа ${m[1]}`)],
  [/^([\d.]+) out of 5$/, (m) => R(`${m[1]} из 5`, `5-тен ${m[1]}`)],
  [/^yours is (\d+)$/, (m) => R(`ваша — ${m[1]}`, `сіздікі — ${m[1]}`)],
  [/^(\d+) \/ 10 · (.+)$/, (m) => `${m[1]} / 10 · ${m[2]}`],
];

const KK_UNITS = { second: "секунд", minute: "минут", hour: "сағат", day: "күн", week: "апта", month: "ай", year: "жыл" };

/* "3 days ago" in the current language; n is negative for the past.
   Browsers ship no Kazakh relative-time data, so Kazakh is spelled out here. */
export function relative(n, unit) {
  if (current === "kk") return `${Math.abs(n)} ${KK_UNITS[unit] || unit} бұрын`;
  try {
    return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(n, unit);
  } catch {
    return `${-n} ${unit}`;
  }
}

/* translate one string: exact match, then a pattern, then " · "-separated parts */
function tr(text) {
  const exact = DICT[text];
  if (exact) return exact[INDEX[current]];
  if (GENRES[text]) return GENRES[text][INDEX[current]];
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(text);
    const out = m && fn(m);
    if (out != null) return out;
  }
  const edge = /^(· )?(.*?)( ·)?$/.exec(text);
  if (edge[1] || edge[3]) {
    const inner = tr(edge[2]);
    if (inner !== edge[2]) return `${edge[1] || ""}${inner}${edge[3] || ""}`;
  }
  if (text.includes(" · ")) {
    const parts = text.split(" · ");
    const out = parts.map((p) => tr(p.trim()));
    if (out.some((p, i) => p !== parts[i].trim())) return out.join(" · ");
  }
  return text;
}

/* ---------- DOM translator ---------- */
const ATTRS = ["placeholder", "aria-label", "title", "data-title"];
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "svg"]);
const done = new WeakMap(); // text node -> the translated value we wrote (so we do not re-translate it)

function skipped(el) {
  return !el || el.closest?.('[translate="no"], .notranslate, [contenteditable="true"]') || SKIP.has(el.nodeName);
}

function translateText(node) {
  const value = node.nodeValue;
  if (!value || done.get(node) === value) return;
  const trimmed = value.trim();
  if (!trimmed || !/[A-Za-z]/.test(trimmed)) return;
  if (skipped(node.parentElement)) return;
  const out = tr(trimmed.replace(/\s+/g, " "));
  if (out !== trimmed) {
    const next = value.replace(trimmed, out);
    done.set(node, next);
    node.nodeValue = next;
  }
}

function translateOwn(el, name) {
  const v = el.getAttribute(name);
  if (v && /[A-Za-z]/.test(v)) {
    const out = tr(v.trim());
    if (out !== v.trim()) el.setAttribute(name, out);
  }
}

function translateAttrs(el) {
  if (skipped(el)) return;
  for (const name of ATTRS) {
    const v = el.getAttribute?.(name);
    if (v && /[A-Za-z]/.test(v)) {
      const out = tr(v.trim());
      if (out !== v.trim()) el.setAttribute(name, out);
    }
  }
}

export function translateTree(root) {
  if (current === "en" || !root) return;
  if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  if (root.nodeType === Node.ELEMENT_NODE) {
    if (root.closest('[translate="no"]')) return;
    if (root.nodeName === "svg") { [root, ...root.querySelectorAll("[aria-label]")].forEach((x) => translateOwn(x, "aria-label")); return; }
    translateAttrs(root);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        if (n.nodeName === "TEXTAREA" && n.getAttribute("translate") !== "no") { translateOwn(n, "placeholder"); return NodeFilter.FILTER_REJECT; }
        // charts: only their labels are text
        if (n.nodeName === "svg") { [n, ...n.querySelectorAll("[aria-label]")].forEach((x) => translateOwn(x, "aria-label")); return NodeFilter.FILTER_REJECT; }
        if (SKIP.has(n.nodeName) || n.getAttribute("translate") === "no" || n.classList.contains("notranslate")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n);
    else translateAttrs(n);
    n = walker.nextNode();
  }
}

function translateTitle() {
  const out = tr(document.title);
  if (out !== document.title) document.title = out;
}

export function startTranslator() {
  if (current === "en") return;
  translateTree(document.body);
  translateTitle();
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") translateText(r.target);
      else if (r.type === "attributes") translateAttrs(r.target);
      else for (const node of r.addedNodes) translateTree(node);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const titleEl = document.querySelector("title");
  if (titleEl) new MutationObserver(translateTitle).observe(titleEl, { childList: true, characterData: true, subtree: true });
}

/* Error messages from the API are English sentences; translate the ones we know. */
export function translateMessage(message) {
  return current === "en" ? message : tr(message);
}
