/** ローカルタイムゾーンの YYYY-MM-DD */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** 直近 n 日分の日付キー（古い順） */
export function lastNDays(n: number, today: Date = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => toDateKey(addDays(today, i - (n - 1))));
}

/**
 * 連続学習日数
 * 今日まだ学習していなくても、昨日まで続いていれば継続中とみなす
 */
export function calcStreak(studiedDays: ReadonlySet<string>, today: Date = new Date()): number {
  let cursor = studiedDays.has(toDateKey(today)) ? today : addDays(today, -1);
  let streak = 0;
  while (studiedDays.has(toDateKey(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatShortDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  return `${Number(m)}/${Number(d)}`;
}
