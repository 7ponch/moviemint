// Colour themes, all named after film looks, genres, eras and film stocks.
// One source of truth: settings previews and the live page both read this file.
// Keep the ids in sync with THEMES in app/preferences.py (a test checks it).
//
// Each theme: bg → bg2 is the page gradient, glow is the soft light in the top corner,
// surf is solid panels/menus, text/muted/faint are the three text levels, accent + ink is
// the highlight colour and the text that sits on it.

export const THEMES = [
  // ---------- dark ----------
  { id: "mint", name: "Mint Night", note: "Cool mint after the credits roll", dark: true,
    bg: "#2b5a4e", bg2: "#173830", glow: "#3d7a69", surf: "#264f45", text: "#eef8f3", muted: "#a6cbbd", faint: "#77a191", accent: "#7ff0c4", ink: "#073528" },
  { id: "indigo", name: "Indigo Hour", note: "Blue hour before the lights go down", dark: true,
    bg: "#3a4672", bg2: "#252e4f", glow: "#4a5890", surf: "#36426c", text: "#eef0fa", muted: "#a7afd3", faint: "#7c86b1", accent: "#8f9fff", ink: "#1d2350" },
  { id: "midnight", name: "Midnight Screening", note: "The last show of the night", dark: true,
    bg: "#141d34", bg2: "#0a101e", glow: "#1f2c4f", surf: "#18223b", text: "#e3e8f5", muted: "#93a0c4", faint: "#5f6c91", accent: "#7fa2ff", ink: "#0b1430" },
  { id: "espresso", name: "Espresso", note: "Coffee, cigarettes and a long take", dark: true,
    bg: "#2e231d", bg2: "#1a1411", glow: "#4a352a", surf: "#33271f", text: "#f3ece6", muted: "#c2ad9c", faint: "#8a7565", accent: "#d6b26a", ink: "#2e2108" },
  { id: "graphite", name: "Graphite", note: "A quiet edit suite", dark: true,
    bg: "#1c1d22", bg2: "#111215", glow: "#2a2c33", surf: "#222329", text: "#ededf0", muted: "#a3a5ae", faint: "#6c6e78", accent: "#5ccfa6", ink: "#06291c" },
  { id: "noir", name: "Film Noir", note: "Venetian-blind shadows, black and white", dark: true,
    bg: "#161616", bg2: "#0a0a0a", glow: "#2e2e2e", surf: "#1c1c1c", text: "#f2f2f2", muted: "#a8a8a8", faint: "#6b6b6b", accent: "#e8e8e8", ink: "#111111" },
  { id: "neon-noir", name: "Neon Noir", note: "Rain-slick streets under pink signs", dark: true,
    bg: "#160f22", bg2: "#0b0812", glow: "#3e1d56", surf: "#1f1633", text: "#f4eefc", muted: "#b4a5cf", faint: "#76699a", accent: "#ff4fa3", ink: "#2a0016" },
  { id: "cyberpunk", name: "Cyberpunk", note: "Chrome, smog and a yellow warning light", dark: true,
    bg: "#0f1e24", bg2: "#061015", glow: "#12454f", surf: "#10262e", text: "#e6fbff", muted: "#8bb6c0", faint: "#557c86", accent: "#f3e600", ink: "#1a1800" },
  { id: "synthwave", name: "Synthwave", note: "An 80s night drive", dark: true,
    bg: "#1d1238", bg2: "#0d0820", glow: "#55206f", surf: "#261848", text: "#fbeaff", muted: "#c5a6e0", faint: "#8768a6", accent: "#29e8ff", ink: "#002b30" },
  { id: "technicolor", name: "Technicolor", note: "Saturated red and studio gold", dark: true,
    bg: "#2c1016", bg2: "#170609", glow: "#621c27", surf: "#36141a", text: "#fbeff0", muted: "#d7a9ae", faint: "#9a6a70", accent: "#ffcf3f", ink: "#3a2a00" },
  { id: "giallo", name: "Giallo", note: "Yellow paperbacks and red gloves", dark: true,
    bg: "#1d1408", bg2: "#0e0903", glow: "#523812", surf: "#261c0c", text: "#fff6df", muted: "#d2bf8f", faint: "#8e7d55", accent: "#e8382f", ink: "#ffffff" },
  { id: "velvet", name: "Velvet Curtain", note: "Crimson seats and gilded trim", dark: true,
    bg: "#300b14", bg2: "#19050a", glow: "#6e1628", surf: "#3b101a", text: "#fbecef", muted: "#d9a2ad", faint: "#9b6371", accent: "#e6c27a", ink: "#2f1f00" },
  { id: "award-night", name: "Award Night", note: "Black tie and a golden statue", dark: true,
    bg: "#171512", bg2: "#0a0908", glow: "#3d311a", surf: "#1f1c17", text: "#f7f1e3", muted: "#c9bd9e", faint: "#8a805f", accent: "#d4af37", ink: "#221a00" },
  { id: "sepia", name: "Sepia", note: "A silent film found in an attic", dark: true,
    bg: "#2e2419", bg2: "#1c160f", glow: "#58462e", surf: "#362b1f", text: "#f1e6d2", muted: "#c5b392", faint: "#8b7a5d", accent: "#d9a55c", ink: "#2b1c05" },
  { id: "silver-screen", name: "Silver Screen", note: "Nitrate glow, Hollywood's golden age", dark: true,
    bg: "#2e323a", bg2: "#1d2026", glow: "#4d5560", surf: "#363a43", text: "#f1f3f6", muted: "#b2b8c2", faint: "#7d8490", accent: "#cfd8e3", ink: "#1b1f25" },
  { id: "darkroom", name: "Darkroom", note: "Developing under the red safelight", dark: true,
    bg: "#160909", bg2: "#080303", glow: "#430d0d", surf: "#1f0e0e", text: "#f6e3e3", muted: "#c08f8f", faint: "#7f5555", accent: "#ff4040", ink: "#ffffff" },
  { id: "spaghetti-western", name: "Spaghetti Western", note: "High noon, dust and a harmonica", dark: true,
    bg: "#2d1c11", bg2: "#170e08", glow: "#6e3d1d", surf: "#38241a", text: "#fbeedd", muted: "#d4b291", faint: "#96755a", accent: "#e0a040", ink: "#2b1600" },
  { id: "desert-epic", name: "Desert Epic", note: "Endless dunes in widescreen", dark: true,
    bg: "#3c2918", bg2: "#23170c", glow: "#8a5a2b", surf: "#46301c", text: "#fdf1e1", muted: "#e0bf96", faint: "#a5835e", accent: "#ff8a3d", ink: "#2f1400" },
  { id: "wasteland", name: "Wasteland", note: "Orange and teal blockbuster grade", dark: true,
    bg: "#12262e", bg2: "#08151a", glow: "#1d4d58", surf: "#16313b", text: "#eaf6f8", muted: "#9cc0c8", faint: "#5f858e", accent: "#ff7a2e", ink: "#2b0f00" },
  { id: "digital-rain", name: "Digital Rain", note: "Green code falling on black", dark: true,
    bg: "#07110a", bg2: "#020603", glow: "#0f2e17", surf: "#0b1b0f", text: "#d7ffe0", muted: "#7fcf92", faint: "#4b8a5a", accent: "#39ff6a", ink: "#002b0b" },
  { id: "space-opera", name: "Space Opera", note: "A long time ago, among the stars", dark: true,
    bg: "#0e1024", bg2: "#04050f", glow: "#2d2364", surf: "#131633", text: "#eceefe", muted: "#a4a8d6", faint: "#6a6e9e", accent: "#ffd36e", ink: "#2b1f00" },
  { id: "moonlit", name: "Moonlit", note: "Blue skin under a Miami moon", dark: true,
    bg: "#121940", bg2: "#070b22", glow: "#3d2c7e", surf: "#18204a", text: "#eef0ff", muted: "#a7aee0", faint: "#6d74a8", accent: "#5be0ff", ink: "#002632" },
  { id: "anti-hero", name: "Anti-Hero", note: "Green suit, purple coat, city stairs", dark: true,
    bg: "#16291f", bg2: "#0b1712", glow: "#382253", surf: "#1c3228", text: "#eef7f1", muted: "#a5c6b4", faint: "#6a8d7b", accent: "#b678ff", ink: "#1d0038" },
  { id: "kodachrome", name: "Kodachrome", note: "Warm slides from a family projector", dark: true,
    bg: "#212d31", bg2: "#121b1e", glow: "#6b4a2a", surf: "#29363a", text: "#f6efe3", muted: "#c9bba5", faint: "#8a8170", accent: "#ef5d3f", ink: "#ffffff" },
  { id: "popcorn", name: "Popcorn", note: "Butter yellow and a red-striped bucket", dark: true,
    bg: "#201e1c", bg2: "#121110", glow: "#4e221c", surf: "#282522", text: "#fff8e8", muted: "#d2c6a8", faint: "#8f8670", accent: "#ffd24a", ink: "#2b2000" },
  { id: "drive-in", name: "Drive-In", note: "Dusk, a car hood and a double feature", dark: true,
    bg: "#2c1838", bg2: "#170b20", glow: "#8a3d4f", surf: "#361e45", text: "#fdeef5", muted: "#d5a8c4", faint: "#976f8a", accent: "#ff9e4a", ink: "#2f1400" },
  { id: "animation", name: "Animation", note: "Saturday-morning colour", dark: true,
    bg: "#1e2040", bg2: "#0f1126", glow: "#5c2c72", surf: "#252852", text: "#f4f3ff", muted: "#b3b0e0", faint: "#7472a6", accent: "#ff7ad9", ink: "#330024" },
  { id: "nouvelle-vague", name: "Nouvelle Vague", note: "Paris, jump cuts and a striped shirt", dark: true,
    bg: "#212633", bg2: "#12161e", glow: "#3c4659", surf: "#292f3d", text: "#f2f2f0", muted: "#b4b8c2", faint: "#787e8c", accent: "#e63946", ink: "#ffffff" },
  { id: "horror-night", name: "Horror Night", note: "Something glows in the basement", dark: true,
    bg: "#150e19", bg2: "#08050a", glow: "#33143e", surf: "#1c1322", text: "#f0e8f3", muted: "#b19bb9", faint: "#73607b", accent: "#9cff3a", ink: "#142b00" },
  { id: "bollywood", name: "Bollywood", note: "Magenta silk and a gold finale", dark: true,
    bg: "#2e0b2c", bg2: "#170416", glow: "#701862", surf: "#3a1038", text: "#fdeefb", muted: "#dba6d4", faint: "#9c6a95", accent: "#ffc53d", ink: "#2f2000" },
  { id: "deep-sea", name: "Deep Sea", note: "A submarine thriller in teal", dark: true,
    bg: "#062d37", bg2: "#01161c", glow: "#0c5768", surf: "#0b3842", text: "#e3fbff", muted: "#8cc8d4", faint: "#5a8f9a", accent: "#5ef2d6", ink: "#00261f" },
  { id: "arthouse", name: "Arthouse", note: "Olive walls and a slow, quiet ending", dark: true,
    bg: "#26281f", bg2: "#151610", glow: "#4d4c31", surf: "#2e3027", text: "#f1efe4", muted: "#bfbca6", faint: "#84826d", accent: "#d9784f", ink: "#2b0f00" },

  // ---------- light ----------
  { id: "frost", name: "Frost", note: "Clean daylight", dark: false,
    bg: "#f3f5fb", bg2: "#e9edf6", glow: "#ffffff", surf: "#ffffff", text: "#3a4263", muted: "#8e96b4", faint: "#b4bad0", accent: "#6f7ff0", ink: "#ffffff" },
  { id: "linen", name: "Linen", note: "Warm paper and soft light", dark: false,
    bg: "#f7f3ec", bg2: "#efe8de", glow: "#ffffff", surf: "#fffdf9", text: "#3b322b", muted: "#97887a", faint: "#c3b6a8", accent: "#2fa57c", ink: "#f2fff9" },
  { id: "screenplay", name: "Screenplay", note: "Courier on white, notes in red", dark: false,
    bg: "#f6f5f1", bg2: "#ecebe5", glow: "#ffffff", surf: "#ffffff", text: "#1f1f1f", muted: "#6f6f6a", faint: "#b5b4ad", accent: "#c0392b", ink: "#ffffff" },
  { id: "pastel-hotel", name: "Pastel Hotel", note: "Symmetry, pink facades and lavender", dark: false,
    bg: "#f8e4e6", bg2: "#f1d3d8", glow: "#fff4f6", surf: "#fff6f7", text: "#4a2c3a", muted: "#a57b8c", faint: "#d2b2bd", accent: "#7a4fa0", ink: "#ffffff" },
  { id: "golden-hour", name: "Golden Hour", note: "Shot in the last hour of sun", dark: false,
    bg: "#fbeee0", bg2: "#f6dfc6", glow: "#fff7ee", surf: "#fff8f0", text: "#4a3220", muted: "#a4836a", faint: "#d4bda6", accent: "#d96d1f", ink: "#ffffff" },
  { id: "storyboard", name: "Storyboard", note: "Pencil sketches and a yellow marker", dark: false,
    bg: "#eef0f2", bg2: "#e2e5e9", glow: "#ffffff", surf: "#ffffff", text: "#24292f", muted: "#6e7781", faint: "#b3bac2", accent: "#c98a00", ink: "#ffffff" },
  { id: "fresh-mint", name: "Fresh Mint", note: "The house colour", dark: false,
    bg: "#eaf7f1", bg2: "#d9efe5", glow: "#f7fffb", surf: "#fbfffd", text: "#1f3a30", muted: "#6a8c7f", faint: "#a9c6ba", accent: "#1f9d6f", ink: "#ffffff" },
  { id: "cotton-candy", name: "Cotton Candy", note: "A pastel cartoon matinee", dark: false,
    bg: "#f2ecff", bg2: "#e5dcfb", glow: "#fbf8ff", surf: "#fdfbff", text: "#3a2f5c", muted: "#8b80b3", faint: "#c2b9e0", accent: "#d94690", ink: "#ffffff" },
  { id: "sepia-print", name: "Sepia Print", note: "An old poster in the sun", dark: false,
    bg: "#f1e6d0", bg2: "#e6d6b8", glow: "#fbf4e6", surf: "#faf3e4", text: "#3d2e1a", muted: "#8f7a58", faint: "#c4b08c", accent: "#9a5b2b", ink: "#ffffff" },
  { id: "indie-morning", name: "Indie Morning", note: "Festival sage and rust", dark: false,
    bg: "#eef0e6", bg2: "#e1e5d4", glow: "#fbfcf6", surf: "#fafbf6", text: "#2f3427", muted: "#7b8370", faint: "#b8bfaa", accent: "#b5562f", ink: "#ffffff" },
];

export const THEME_IDS = THEMES.map((t) => t.id);
export const DEFAULT_THEME = "mint";

// Optional accent override; each has a variant tuned for dark and for light backgrounds.
export const ACCENTS = {
  gold: { name: "Gold", dark: ["#d6b26a", "#2e2108"], light: ["#b58a35", "#fffaf0"] },
  mint: { name: "Mint", dark: ["#5ccfa6", "#06291c"], light: ["#2fa57c", "#f2fff9"] },
  periwinkle: { name: "Periwinkle", dark: ["#8f9fff", "#1d2350"], light: ["#5d6ee8", "#ffffff"] },
  cyan: { name: "Cyan", dark: ["#33c6e8", "#062b36"], light: ["#0f97b8", "#ffffff"] },
  coral: { name: "Coral", dark: ["#ff7f6e", "#3a0e08"], light: ["#e0533f", "#ffffff"] },
  rose: { name: "Rose", dark: ["#f06ba8", "#3a0a22"], light: ["#d1437f", "#ffffff"] },
  amber: { name: "Amber", dark: ["#f5a83a", "#3a2603"], light: ["#d98a1c", "#fffaf0"] },
  ivory: { name: "Ivory", dark: ["#ece3d0", "#2a241a"], light: ["#8a7350", "#fffaf0"] },
};

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function resolveThemeId(id) {
  if (id === "auto") return window.matchMedia("(prefers-color-scheme: light)").matches ? "frost" : DEFAULT_THEME;
  return THEME_IDS.includes(id) ? id : DEFAULT_THEME;
}

/** CSS custom properties for a theme + optional accent override. */
export function themeVars(themeId, accentId = "auto") {
  const t = getTheme(resolveThemeId(themeId));
  const [accent, ink] = ACCENTS[accentId] ? ACCENTS[accentId][t.dark ? "dark" : "light"] : [t.accent, t.ink];
  const vars = {
    "--bg": t.bg2,
    "--bg-grad": t.dark
      ? `radial-gradient(1100px 650px at 75% -15%, ${t.glow} 0%, transparent 60%), linear-gradient(165deg, ${t.bg} 0%, ${t.bg2} 100%)`
      : `radial-gradient(1100px 600px at 80% -20%, ${t.glow} 0%, transparent 60%), linear-gradient(180deg, ${t.bg} 0%, ${t.bg2} 100%)`,
    "--surface-solid": t.surf,
    "--text": t.text,
    "--muted": t.muted,
    "--faint": t.faint,
    "--accent": accent,
    "--accent-ink": ink,
    "--chrome": t.bg,
  };
  if (t.dark) {
    Object.assign(vars, {
      "--rail-bg": `color-mix(in srgb, ${t.bg2} 60%, transparent)`,
      "--surface": "rgba(255, 255, 255, .055)",
      "--surface-2": "rgba(255, 255, 255, .09)",
      "--border": "rgba(255, 255, 255, .09)",
      "--input-bg": "rgba(255, 255, 255, .06)",
    });
  } else {
    Object.assign(vars, {
      "--rail-bg": t.surf,
      "--surface": t.surf,
      "--surface-2": `color-mix(in srgb, ${t.text} 5%, ${t.surf})`,
      "--border": `color-mix(in srgb, ${t.text} 11%, transparent)`,
      "--input-bg": t.surf,
    });
  }
  return { id: t.id, dark: t.dark, vars };
}
