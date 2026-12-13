// Electron supplies the host palette to both companion surfaces.
let receivedTheme = false;
function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light') document.documentElement.dataset.pcTheme = theme;
}
companion.onTheme((theme) => { receivedTheme = true; applyTheme(theme); });
companion.theme().then((theme) => { if (!receivedTheme) applyTheme(theme); }).catch(console.error);
