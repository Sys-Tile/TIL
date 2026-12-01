import { useMemo } from 'react';
import type { Category, CategoryScore, Question } from '@/types';
import { CATEGORIES } from '@/types';
import { calcStreak, formatShortDate, lastNDays, toDateKey } from '@/lib/date';
import { getLevelInfo } from '@/lib/level';
import { percent } from '@/lib/quiz';
import { QUESTIONS, QUESTION_MAP } from '@/lib/questions';
import { isWeak, useProgressStore } from '@/store/useProgressStore';

export interface CategoryAccuracy extends CategoryScore {
  accuracy: number;
  label: Category;
}

/** ダッシュボード / 統計画面で使う集計値 */
export function useStudyStats(days = 14) {
  const attempts = useProgressStore((s) => s.attempts);
  const daily = useProgressStore((s) => s.daily);
  const xp = useProgressStore((s) => s.xp);
  const questionStats = useProgressStore((s) => s.questionStats);
  const examHistory = useProgressStore((s) => s.examHistory);

  return useMemo(() => {
    const totalAnswered = attempts.length;
    const totalCorrect = attempts.filter((a) => a.correct).length;
    const today = daily[toDateKey()] ?? { answered: 0, correct: 0, xp: 0 };
    const studiedDays = new Set(Object.entries(daily).filter(([, d]) => d.answered > 0).map(([k]) => k));

    const categoryAccuracy: CategoryAccuracy[] = CATEGORIES.map((category) => {
      const list = attempts.filter((a) => a.category === category);
      const correct = list.filter((a) => a.correct).length;
      return { category, label: category, total: list.length, correct, accuracy: percent(correct, list.length) };
    });

    // 苦手分野: 3 問以上回答し、正答率が低い順
    const weakCategories = categoryAccuracy
      .filter((c) => c.total >= 3)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3)
      .filter((c) => c.accuracy < 80);

    const dailySeries = lastNDays(days).map((key) => {
      const d = daily[key];
      return {
        date: formatShortDate(key),
        answered: d?.answered ?? 0,
        correct: d?.correct ?? 0,
        accuracy: d && d.answered > 0 ? percent(d.correct, d.answered) : null,
      };
    });

    // 正答率推移: 回答 20 件ごとの移動ウィンドウ
    const WINDOW = 20;
    const trend: { n: number; accuracy: number }[] = [];
    for (let end = WINDOW; end <= attempts.length; end += Math.max(1, Math.floor(WINDOW / 2))) {
      const slice = attempts.slice(end - WINDOW, end);
      trend.push({ n: end, accuracy: percent(slice.filter((a) => a.correct).length, slice.length) });
    }

    const weakQuestions: Question[] = Object.entries(questionStats)
      .filter(([, stat]) => isWeak(stat))
      .map(([id]) => QUESTION_MAP.get(id))
      .filter((q): q is Question => q !== undefined);

    const answeredUnique = Object.keys(questionStats).length;

    return {
      totalQuestions: QUESTIONS.length,
      answeredUnique,
      coverage: percent(answeredUnique, QUESTIONS.length),
      totalAnswered,
      totalCorrect,
      accuracy: percent(totalCorrect, totalAnswered),
      todayAnswered: today.answered,
      todayAccuracy: percent(today.correct, today.answered),
      streak: calcStreak(studiedDays),
      studyDays: studiedDays.size,
      xp,
      level: getLevelInfo(xp),
      categoryAccuracy,
      weakCategories,
      weakQuestions,
      dailySeries,
      trend,
      examHistory,
    };
  }, [attempts, daily, xp, questionStats, examHistory, days]);
}
