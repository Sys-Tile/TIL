import { useEffect } from 'react';

/**
 * キーボード操作: 1-4 / A-D で選択、Enter で次へ
 */
export function useKeyboardChoices(options: {
  enabled: boolean;
  onSelect: (index: number) => void;
  onNext?: () => void;
}): void {
  const { enabled, onSelect, onNext } = options;
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toLowerCase();
      const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, a: 0, b: 1, c: 2, d: 3 };
      const idx = map[key];
      if (idx !== undefined) {
        onSelect(idx);
      } else if (key === 'enter' && onNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onSelect, onNext]);
}
