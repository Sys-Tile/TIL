export interface NavItem {
  to: string;
  label: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'ダッシュボード', icon: '🏠' },
  { to: '/quiz/graph', label: 'Graph コマンド', icon: '⌨️' },
  { to: '/quiz/permission', label: 'Permission', icon: '🔑' },
  { to: '/quiz/scenario', label: 'シナリオ問題', icon: '🧭' },
  { to: '/quiz/comparison', label: '頻出比較', icon: '⚖️' },
  { to: '/quiz/all', label: '全分野ミックス', icon: '🎯' },
  { to: '/flashcards', label: 'フラッシュカード', icon: '🃏' },
  { to: '/review', label: '苦手復習', icon: '🔁' },
  { to: '/exam', label: '模試', icon: '📝' },
  { to: '/stats', label: '学習統計', icon: '📊' },
  { to: '/settings', label: '設定', icon: '⚙️' },
];
