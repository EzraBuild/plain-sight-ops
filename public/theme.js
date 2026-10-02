// Applies the saved theme before the app loads, so dark mode doesn't flash
// white first. It's a file rather than an inline script because the Content
// Security Policy only allows same-origin scripts. Keep the storage key in
// sync with src/components/theme.tsx.
(function () {
  try {
    var theme = localStorage.getItem('atlasops.theme');
    var system = theme !== 'light' && theme !== 'dark';
    var dark = theme === 'dark' || (system && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
  } catch (error) {
    // Storage or matchMedia unavailable: the app applies the theme once it loads.
  }
})();
