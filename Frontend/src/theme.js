// Stores the colour theme the user picked in Settings and applies it to <html data-theme="...">.
// The CSS in index.css switches its colour variables based on that attribute.

const THEME_KEY = 'tournamenthub-theme'
const THEME_CHOICES = ['light', 'dark', 'system']

export function getSavedTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    return THEME_CHOICES.includes(saved) ? saved : 'light'
  } catch {
    return 'light'
  }
}

export function applyTheme(choice) {
  let theme = choice
  if (choice === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    theme = prefersDark ? 'dark' : 'light'
  }
  document.documentElement.dataset.theme = theme
}

export function saveTheme(choice) {
  try {
    window.localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Private browsing can block localStorage; the theme still applies for this visit.
  }
  applyTheme(choice)
}
