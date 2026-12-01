import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ThemeMode } from '@/types';
import { safeStorage, STORAGE_PREFIX } from '@/lib/storage';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: 'system',
      setMode: (mode) => set({ mode }),
    }),
    {
      // index.html のインラインスクリプトと同じキー
      name: `${STORAGE_PREFIX}theme`,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ mode: state.mode }),
    },
  ),
);
