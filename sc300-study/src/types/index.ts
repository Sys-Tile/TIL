/** 出題カテゴリ（SC-300 の主要分野） */
export const CATEGORIES = [
  'Graph Commands',
  'Permissions',
  'PIM',
  'Conditional Access',
  'Access Reviews',
  'Service Principals',
  'Application Registrations',
  'Role Management',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/**
 * 問題タイプ
 * - command    : Graph PowerShell コマンド4択
 * - permission : Microsoft Graph 権限
 * - scenario   : SC-300 試験風シナリオ
 * - comparison : 頻出比較（Application vs SP など）
 * - concept    : 概念理解
 */
export const QUESTION_TYPES = ['command', 'permission', 'scenario', 'comparison', 'concept'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export interface Question {
  id: string;
  category: Category;
  type: QuestionType;
  difficulty: Difficulty;
  question: string;
  /** 4 択 */
  choices: [string, string, string, string];
  /** choices の正解インデックス (0-3) */
  answer: number;
  explanation: string;
  /** 出典 (Microsoft Learn 等) */
  reference?: string;
  tags?: string[];
}

export interface Flashcard {
  id: string;
  category: Category;
  front: string;
  back: string;
  note: string;
  reference?: string;
}

/** 出題時に選択肢をシャッフルした問題 */
export interface PreparedQuestion extends Question {
  /** シャッフル後の正解インデックス */
  shuffledAnswer: number;
  shuffledChoices: string[];
}

export type QuizMode = 'graph' | 'permission' | 'scenario' | 'comparison' | 'all' | 'review' | 'exam';

export interface AttemptRecord {
  questionId: string;
  category: Category;
  correct: boolean;
  mode: QuizMode;
  /** ISO 8601 */
  at: string;
}

export interface QuestionStat {
  attempts: number;
  correct: number;
  /** 直近で連続正解した回数。誤答で 0 に戻る */
  streak: number;
  lastAnsweredAt: string;
  lastWrongAt?: string;
}

export interface DailyLog {
  answered: number;
  correct: number;
  xp: number;
}

export interface CategoryScore {
  category: Category;
  total: number;
  correct: number;
}

export interface ExamResult {
  id: string;
  takenAt: string;
  questionCount: number;
  correct: number;
  percent: number;
  passed: boolean;
  durationSec: number;
  byCategory: CategoryScore[];
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface LevelInfo {
  level: number;
  title: string;
  minXp: number;
  /** 次レベルの必要XP。最大レベルなら null */
  nextXp: number | null;
  /** 現レベル内の進捗 (0-1) */
  progress: number;
}
