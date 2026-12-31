import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'minigpt-theme';

function resolveIsDark(mode) {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useTheme() {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'dark';
    } catch {
      return 'dark';
    }
  });

  const [isDark, setIsDark] = useState(() => resolveIsDark(theme));

  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(theme);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      const meta = document.getElementById('theme-color-meta');
      if (meta) {
        meta.setAttribute('content', dark ? '#0B1220' : '#F8FAFC');
      }
    };

    apply();
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }

    if (theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => apply();
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [theme]);

  const setTheme = useCallback((next) => {
    if (['dark', 'light', 'system'].includes(next)) {
      setThemeState(next);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const dark = resolveIsDark(prev);
      return dark ? 'light' : 'dark';
    });
  }, []);

  return { theme, isDark, setTheme, toggleTheme };
}
