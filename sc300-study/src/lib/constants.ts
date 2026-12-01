import type { Category, Difficulty, QuizMode } from '@/types';

export const CATEGORY_LABELS: Record<Category, string> = {
  'Graph Commands': 'Graph コマンド',
  Permissions: '権限 (Permissions)',
  PIM: 'PIM',
  'Conditional Access': '条件付きアクセス',
  'Access Reviews': 'アクセスレビュー',
  'Service Principals': 'サービスプリンシパル',
  'Application Registrations': 'アプリの登録',
  'Role Management': 'ロール管理',
};

export const DIFFICULTY_STYLES: Record<Difficulty, string> = {
  Easy: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/30',
  Medium: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/30',
  Hard: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-400/30',
};

export interface ModeMeta {
  mode: QuizMode;
  title: string;
  description: string;
  icon: string;
}

export const QUIZ_MODES: ModeMeta[] = [
  { mode: 'graph', title: 'Graph コマンド 4 択', description: 'Get-MgUser などのコマンドを用途から選ぶ', icon: '⌨️' },
  { mode: 'permission', title: 'Permission 学習', description: 'コマンドに必要な Graph 権限と同意モデル', icon: '🔑' },
  { mode: 'scenario', title: 'シナリオ問題', description: 'SC-300 試験風のケーススタディ', icon: '🧭' },
  { mode: 'comparison', title: '頻出比較問題', description: 'App vs SP / Delegated vs Application など', icon: '⚖️' },
  { mode: 'all', title: '全分野ミックス', description: 'カテゴリ・難易度を指定して演習', icon: '🎯' },
];

export const EXAM_PASS_PERCENT = 70;

/** 模試の制限時間（分）: 本番 SC-300 の 100 分前後を問題数で按分 */
export const EXAM_PRESETS = [
  { count: 20, minutes: 30 },
  { count: 40, minutes: 60 },
  { count: 60, minutes: 100 },
] as const;

export const SOURCES = {
  studyGuide: 'https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/sc-300',
  scoring: 'https://learn.microsoft.com/en-us/credentials/certifications/exam-scoring-reports',
} as const;
