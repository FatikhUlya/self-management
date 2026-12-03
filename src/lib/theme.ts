// Shared by the server layout (init script) and the client theme hook.
export type ThemePreference = 'light' | 'dark' | 'system';
export const THEME_KEY = 'lifeos_theme';

/** Inline script for <head>: applies the saved theme before first paint (no flash). Light is the default. */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${THEME_KEY}');var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;
