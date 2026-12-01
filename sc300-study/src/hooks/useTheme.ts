import { useEffect, useSyncExternalStore } from 'react';
import { useThemeStore } from '@/store/useThemeStore';
import type { ThemeMode } from '@/types';

const QUERY = '(prefers-color-scheme: dark)';

function subscribe(callback: () => void): () => void {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getSystemDark(): boolean {
  return window.matchMedia(QUERY).matches;
}

/**
 * テーマ管理
 * - 'system' のときは OS 設定に追従
 * - <html> に dark クラスを付与（Tailwind darkMode: 'class'）
 */
export function useTheme(): {
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
} {
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const systemDark = useSyncExternalStore(subscribe, getSystemDark, () => false);
  const isDark = mode === 'dark' || (mode === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark]);

  return { mode, isDark, setMode, toggle: () => setMode(isDark ? 'light' : 'dark') };
}
