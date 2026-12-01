import type { StateStorage } from 'zustand/middleware';

/**
 * localStorage ラッパー
 * - すべてのキーに名前空間を付与
 * - プライベートブラウズ / 容量超過 / 無効化時でも例外を投げない
 */
export const STORAGE_PREFIX = 'sc300:';

function getLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const testKey = `${STORAGE_PREFIX}__test__`;
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

const memoryFallback = new Map<string, string>();

export const safeStorage: StateStorage = {
  getItem: (name) => {
    const ls = getLocalStorage();
    try {
      return ls ? ls.getItem(name) : (memoryFallback.get(name) ?? null);
    } catch {
      return memoryFallback.get(name) ?? null;
    }
  },
  setItem: (name, value) => {
    const ls = getLocalStorage();
    try {
      if (ls) ls.setItem(name, value);
      else memoryFallback.set(name, value);
    } catch (error) {
      // QuotaExceededError 等: メモリに退避して学習を継続
      console.warn('[storage] localStorage への保存に失敗しました', error);
      memoryFallback.set(name, value);
    }
  },
  removeItem: (name) => {
    const ls = getLocalStorage();
    try {
      ls?.removeItem(name);
    } finally {
      memoryFallback.delete(name);
    }
  },
};

/** 学習データを JSON ファイルとしてエクスポート */
export function exportStorage(): string {
  const data: Record<string, unknown> = {};
  const ls = getLocalStorage();
  if (!ls) return '{}';
  for (let i = 0; i < ls.length; i += 1) {
    const key = ls.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) {
      const raw = ls.getItem(key);
      try {
        data[key] = raw ? (JSON.parse(raw) as unknown) : null;
      } catch {
        data[key] = raw;
      }
    }
  }
  return JSON.stringify(data, null, 2);
}

/** エクスポートした JSON を復元。成功時 true */
export function importStorage(json: string): boolean {
  const ls = getLocalStorage();
  if (!ls) return false;
  try {
    const parsed = JSON.parse(json) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return false;
    for (const [key, value] of Object.entries(parsed)) {
      if (key.startsWith(STORAGE_PREFIX)) ls.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}
