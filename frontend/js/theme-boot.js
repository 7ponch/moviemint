// Runs synchronously in <head> so the page paints in the chosen theme on the first frame.
// auth.js (paintTheme / applyPrefs) caches the resolved CSS variables under "moviemint_theme";
// here we only copy them onto <html>. Without a cache the stylesheet default (Mint Night) is used,
// and "auto" picks Mint Night or Frost from the device setting (style.css has Frost for that case).
(function () {
  var root = document.documentElement;
  var theme = null;
  var prefs = {};
  try {
    theme = JSON.parse(localStorage.getItem("moviemint_theme") || "null");
    prefs = JSON.parse(localStorage.getItem("moviemint_prefs") || "{}");
  } catch (e) { /* fall back to the stylesheet */ }

  if (theme && theme.vars) {
    for (var k in theme.vars) root.style.setProperty(k, theme.vars[k]);
    root.dataset.theme = theme.dark ? "dark" : "light";
  } else {
    var light = prefs.background === "auto" && window.matchMedia("(prefers-color-scheme: light)").matches;
    root.dataset.theme = light ? "light" : "dark";
    root.dataset.bg = light ? "frost" : "mint";
  }
  if (prefs.reduce_motion) root.dataset.motion = "reduce";

  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme && theme.vars ? theme.vars["--chrome"] : "#2b5a4e");
})();
