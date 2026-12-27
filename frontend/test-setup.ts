import { afterEach } from 'vitest';

/** Test files share one page, so nothing a test stores may reach the next one. */
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
});
