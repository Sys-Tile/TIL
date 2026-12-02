import { useCallback, useMemo, useState } from 'react';
import type { PreparedQuestion, Question, QuizMode } from '@/types';
import { prepareQuestion } from '@/lib/quiz';
import { useProgressStore } from '@/store/useProgressStore';
import { scrollToTop } from '@/lib/scroll';

export interface QuizAnswer {
  questionId: string;
  selected: number;
  correct: boolean;
  xp: number;
}

/**
 * 1 問ずつ即時採点する演習モード用のロジック
 * （模試は useExam を使用）
 */
export function useQuiz(questions: readonly Question[], mode: QuizMode) {
  const recordAnswer = useProgressStore((s) => s.recordAnswer);
  // 開始時に 1 度だけ選択肢をシャッフル
  const prepared = useMemo<PreparedQuestion[]>(() => questions.map(prepareQuestion), [questions]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [selected, setSelected] = useState<number | null>(null);

  const current = prepared[index];
  const isAnswered = selected !== null;
  const isFinished = prepared.length > 0 && index >= prepared.length;
  const lastAnswer = answers[answers.length - 1];

  const select = useCallback(
    (choice: number) => {
      if (!current || selected !== null) return;
      const correct = choice === current.shuffledAnswer;
      const xp = recordAnswer(current, correct, mode);
      setSelected(choice);
      setAnswers((prev) => [...prev, { questionId: current.id, selected: choice, correct, xp }]);
    },
    [current, selected, recordAnswer, mode],
  );

  const next = useCallback(() => {
    setSelected(null);
    setIndex((i) => i + 1);
    scrollToTop();
  }, []);

  const restart = useCallback(() => {
    setIndex(0);
    setAnswers([]);
    setSelected(null);
  }, []);

  const correctCount = answers.filter((a) => a.correct).length;
  const xpEarned = answers.reduce((sum, a) => sum + a.xp, 0);

  return {
    questions: prepared,
    current,
    index,
    total: prepared.length,
    selected,
    isAnswered,
    isCorrect: isAnswered && lastAnswer?.correct === true,
    isFinished,
    answers,
    correctCount,
    xpEarned,
    select,
    next,
    restart,
  };
}
