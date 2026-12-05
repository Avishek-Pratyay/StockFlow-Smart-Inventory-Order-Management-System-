/** Dark mode: follows the system until the user chooses, then remembers the choice. */
const KEY = 'stockflow:theme';

export function initTheme(button) {
  const apply = (theme) => {
    document.documentElement.dataset.theme = theme;
    button.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
  };
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked: use system theme */ }
  apply(saved ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  button.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next);
    try { localStorage.setItem(KEY, next); } catch { /* preference is optional */ }
  });
}
