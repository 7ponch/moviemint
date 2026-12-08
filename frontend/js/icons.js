// Small hand-drawn stroke icon set (24x24 grid).
const PATHS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h5v-6h3v6h5V10"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21"/>',
  tv: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="m8 3 4 4 4-4M8 22h8"/>',
  playlist: '<path d="M4 6h12M4 11h12M4 16h7"/><path d="m15 14 6 3.5-6 3.5z" fill="currentColor" stroke="none"/>',
  bookmark: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4.5M16 6h3a3 3 0 0 1-3 4.5M12 13v3.5M8.5 20.5h7M10 16.5h4v4h-4z"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.8 1.8H4.2z"/><path d="M10 21h4"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.8-4.8"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.4-3.8 4.6-5.8 8-5.8s6.6 2 8 5.8"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M2 12h42M38 7l6 5-6 5"/>',
  thumb: '<path d="M7.5 10.5v9.5H4v-9.5z"/><path d="M7.5 10.5 11 3.5c1.4 0 2.5 1 2.5 2.4V9h5.2a2 2 0 0 1 2 2.3l-1.1 6.9A2 2 0 0 1 17.6 20H7.5"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
  logout: '<path d="M14.5 4H19v16h-4.5M10 8l-4 4 4 4M6 12h10"/>',
  dots: '<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  comment: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5H4.5z"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c1-3.4 3.6-5.2 6.5-5.2s5.5 1.8 6.5 5.2"/><path d="M15.5 5.2a3.4 3.4 0 0 1 0 6.6M18 14.9c1.7.7 2.9 2.4 3.5 5.1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  book: '<path d="M5 4.5h10.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10.5M9 8.5h6"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  stack: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z"/>',
  level: '<path d="M4 20V14M10 20V9M16 20V4M20 20H3"/>',
};

export function icon(name, cls = "icon") {
  const body = PATHS[name] ?? "";
  const viewBox = name === "arrow" ? "0 0 48 24" : "0 0 24 24";
  return `<svg class="${cls}" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const STAR = '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>';

export function stars(rating10, cls = "stars") {
  if (!rating10) return `<span class="${cls} stars--none">Not rated yet</span>`;
  const pct = Math.max(0, Math.min(100, rating10 * 10));
  const row = Array.from({ length: 5 }, () => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${STAR}</svg>`).join("");
  return `<span class="${cls}" role="img" aria-label="${(rating10 / 2).toFixed(1)} out of 5">`
    + `<span class="stars__base">${row}</span><span class="stars__fill" style="width:${pct}%">${row}</span></span>`;
}

/* Logo: a serrated mint leaf with a popcorn kernel resting on it. Fixed colours (it is the brand mark). */
const LOGO_SVG = `<path d="M95 300C72 280 62 250 65 220C68 175 90 140 117 113C140 90 160 75 185 60L270 20L271 30L350 20L352 25L415 20L418 24L468 20L465 28L512 25L482 60L500 58L470 101L488 103L460 146L478 148L442 192L452 194L420 236L431 238L378 288L390 292C360 340 280 365 210 362C150 360 115 330 95 300Z" fill="#0a8650"/><g stroke="#0a6a40" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M95 300L160 250L205 215L250 185L310 148L380 100L512 25"/><path d="M95 300L385 290M95 300L117 113M120 282L185 60M160 250L270 20M205 215L350 20M310 148L418 22M380 100L468 20"/><path d="M160 250L430 237M205 215L452 194M250 185L478 148M310 148L488 103M380 100L500 58"/></g><g transform="translate(285 200) rotate(-10) scale(3)"><ellipse cx="4" cy="24" rx="25" ry="6.5" fill="#02331d" opacity=".45"/><circle cx="-12" cy="7" r="11" fill="#f3e1b8"/><circle cx="12" cy="9" r="11" fill="#efd9ac"/><circle cx="-8" cy="-8" r="12" fill="#fff6e3"/><circle cx="9" cy="-9" r="11" fill="#fffaf0"/><circle cx="0" cy="2" r="12" fill="#fffdf7"/><circle cx="-17" cy="-2" r="7" fill="#fff1d6"/><circle cx="19" cy="-1" r="7" fill="#f8e7c6"/><path d="M-6 -14c4-3 9-2 11 2M-18 -4c0-4 3-7 7-7M8 -2c3 2 4 6 2 9M-10 8c3 3 8 3 11 0" stroke="#dfc292" stroke-width="1.5" fill="none" stroke-linecap="round"/><path d="M-5 13c3-6 12-6 14 0 1 5-4 8-8 8s-7-4-6-8z" fill="#efae3e" stroke="#bb7a20" stroke-width="1"/><ellipse cx="-9" cy="-12" rx="4.5" ry="2.6" fill="#fff"/><ellipse cx="8" cy="-13" rx="3" ry="1.8" fill="#fff"/></g>`;
export function logoMark(cls = "logo-mark") {
  return `<svg class="${cls}" viewBox="55 10 465 360" aria-hidden="true">${LOGO_SVG}</svg>`;
}

export function logoFull() {
  return `<span class="logo">${logoMark()}<span class="logo-word" translate="no">Movie<em>Mint</em></span></span>`;
}
