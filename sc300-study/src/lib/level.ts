import type { Difficulty, LevelInfo } from '@/types';

export const LEVELS = [
  { level: 1, title: 'Graph Beginner', minXp: 0 },
  { level: 2, title: 'Identity Operator', minXp: 300 },
  { level: 3, title: 'Entra Specialist', minXp: 900 },
  { level: 4, title: 'SC-300 Ready', minXp: 1800 },
  { level: 5, title: 'Identity Architect', minXp: 3200 },
] as const;

/** 1 問あたりの獲得 XP */
export const XP_TABLE: Record<Difficulty, { correct: number; wrong: number }> = {
  Easy: { correct: 10, wrong: 2 },
  Medium: { correct: 15, wrong: 3 },
  Hard: { correct: 25, wrong: 5 },
};

export const XP_BONUS = {
  examComplete: 50,
  examPassed: 100,
  flashcardReviewed: 2,
  /** 苦手問題を克服（復習モードで正解） */
  reviewCleared: 5,
} as const;

export function xpForAnswer(difficulty: Difficulty, correct: boolean): number {
  const row = XP_TABLE[difficulty];
  return correct ? row.correct : row.wrong;
}

export function getLevelInfo(xp: number): LevelInfo {
  let index = 0;
  LEVELS.forEach((lv, i) => {
    if (xp >= lv.minXp) index = i;
  });
  const current = LEVELS[index] ?? LEVELS[0];
  const next = LEVELS[index + 1];
  const nextXp = next ? next.minXp : null;
  const progress = nextXp === null ? 1 : (xp - current.minXp) / (nextXp - current.minXp);
  return {
    level: current.level,
    title: current.title,
    minXp: current.minXp,
    nextXp,
    progress: Math.min(1, Math.max(0, progress)),
  };
}
