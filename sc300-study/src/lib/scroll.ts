/** 問題切り替え時に先頭へ戻す（スマホで解説を読んだ後、次の問題が画面外にならないように） */
export function scrollToTop(): void {
  if (typeof window === 'undefined') return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
}
