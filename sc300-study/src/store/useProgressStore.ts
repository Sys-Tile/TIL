import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AttemptRecord, DailyLog, ExamResult, Question, QuestionStat, QuizMode } from '@/types';
import { safeStorage, STORAGE_PREFIX } from '@/lib/storage';
import { toDateKey } from '@/lib/date';
import { XP_BONUS, xpForAnswer } from '@/lib/level';

/** 何回連続で正解したら「苦手」から外すか */
export const MASTERY_STREAK = 2;
const MAX_ATTEMPTS = 5000;
const MAX_EXAMS = 50;

export interface ProgressState {
  xp: number;
  attempts: AttemptRecord[];
  questionStats: Record<string, QuestionStat>;
  daily: Record<string, DailyLog>;
  examHistory: ExamResult[];
  flashcardKnown: Record<string, boolean>;
}

export interface ProgressActions {
  /** 回答を記録し、獲得 XP を返す */
  recordAnswer: (question: Question, correct: boolean, mode: QuizMode) => number;
  /** 模試結果を記録し、ボーナス XP を返す */
  recordExam: (result: ExamResult) => number;
  markFlashcard: (id: string, known: boolean) => void;
  resetProgress: () => void;
}

const initialState: ProgressState = {
  xp: 0,
  attempts: [],
  questionStats: {},
  daily: {},
  examHistory: [],
  flashcardKnown: {},
};

function addDaily(daily: Record<string, DailyLog>, patch: Partial<DailyLog>): Record<string, DailyLog> {
  const key = toDateKey();
  const prev = daily[key] ?? { answered: 0, correct: 0, xp: 0 };
  return {
    ...daily,
    [key]: {
      answered: prev.answered + (patch.answered ?? 0),
      correct: prev.correct + (patch.correct ?? 0),
      xp: prev.xp + (patch.xp ?? 0),
    },
  };
}

export const useProgressStore = create<ProgressState & ProgressActions>()(
  persist(
    (set, get) => ({
      ...initialState,

      recordAnswer: (question, correct, mode) => {
        const now = new Date().toISOString();
        const prevStat = get().questionStats[question.id];
        const wasWeak = prevStat !== undefined && prevStat.correct < prevStat.attempts && prevStat.streak < MASTERY_STREAK;
        const streak = correct ? (prevStat?.streak ?? 0) + 1 : 0;

        let gained = xpForAnswer(question.difficulty, correct);
        if (mode === 'review' && correct && wasWeak && streak >= MASTERY_STREAK) gained += XP_BONUS.reviewCleared;

        const stat: QuestionStat = {
          attempts: (prevStat?.attempts ?? 0) + 1,
          correct: (prevStat?.correct ?? 0) + (correct ? 1 : 0),
          streak,
          lastAnsweredAt: now,
          lastWrongAt: correct ? prevStat?.lastWrongAt : now,
        };
        const attempt: AttemptRecord = { questionId: question.id, category: question.category, correct, mode, at: now };

        set((state) => ({
          xp: state.xp + gained,
          attempts: [...state.attempts, attempt].slice(-MAX_ATTEMPTS),
          questionStats: { ...state.questionStats, [question.id]: stat },
          daily: addDaily(state.daily, { answered: 1, correct: correct ? 1 : 0, xp: gained }),
        }));
        return gained;
      },

      recordExam: (result) => {
        const bonus = XP_BONUS.examComplete + (result.passed ? XP_BONUS.examPassed : 0);
        set((state) => ({
          xp: state.xp + bonus,
          examHistory: [result, ...state.examHistory].slice(0, MAX_EXAMS),
          daily: addDaily(state.daily, { xp: bonus }),
        }));
        return bonus;
      },

      markFlashcard: (id, known) => {
        set((state) => ({
          xp: state.xp + XP_BONUS.flashcardReviewed,
          flashcardKnown: { ...state.flashcardKnown, [id]: known },
          daily: addDaily(state.daily, { xp: XP_BONUS.flashcardReviewed }),
        }));
      },

      resetProgress: () => set({ ...initialState }),
    }),
    {
      name: `${STORAGE_PREFIX}progress`,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state): ProgressState => ({
        xp: state.xp,
        attempts: state.attempts,
        questionStats: state.questionStats,
        daily: state.daily,
        examHistory: state.examHistory,
        flashcardKnown: state.flashcardKnown,
      }),
      migrate: (persisted) => ({ ...initialState, ...(persisted as Partial<ProgressState>) }),
    },
  ),
);

/** 苦手問題判定: 誤答歴があり、その後 MASTERY_STREAK 回連続正解していない */
export function isWeak(stat: QuestionStat | undefined): boolean {
  return stat !== undefined && stat.correct < stat.attempts && stat.streak < MASTERY_STREAK;
}
