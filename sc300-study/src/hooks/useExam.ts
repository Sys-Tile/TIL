import { useCallback, useMemo, useRef, useState } from 'react';
import type { CategoryScore, ExamResult, PreparedQuestion, Question } from '@/types';
import { CATEGORIES } from '@/types';
import { EXAM_PASS_PERCENT } from '@/lib/constants';
import { percent, pickExamQuestions, prepareQuestion } from '@/lib/quiz';
import { useProgressStore } from '@/store/useProgressStore';
import { scrollToTop } from '@/lib/scroll';

export type ExamPhase = 'setup' | 'running' | 'finished';

/**
 * 模試モード
 * - 回答中は正誤を表示しない（本番形式）
 * - 見直しフラグ / 問題間の自由な移動
 * - 提出時にまとめて採点し、各回答を学習履歴にも記録
 */
export function useExam(pool: readonly Question[]) {
  const recordAnswer = useProgressStore((s) => s.recordAnswer);
  const recordExam = useProgressStore((s) => s.recordExam);

  const [phase, setPhase] = useState<ExamPhase>('setup');
  const [questions, setQuestions] = useState<PreparedQuestion[]>([]);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [flags, setFlags] = useState<boolean[]>([]);
  const [current, setCurrent] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [bonusXp, setBonusXp] = useState(0);
  const startedAt = useRef(0);

  const start = useCallback(
    (count: number, timeLimitMin: number) => {
      const picked = pickExamQuestions(pool, count).map(prepareQuestion);
      setQuestions(picked);
      setAnswers(picked.map(() => null));
      setFlags(picked.map(() => false));
      setCurrent(0);
      setMinutes(timeLimitMin);
      setResult(null);
      startedAt.current = Date.now();
      setPhase('running');
      scrollToTop();
    },
    [pool],
  );

  const answer = useCallback(
    (choice: number) => {
      setAnswers((prev) => prev.map((a, i) => (i === current ? choice : a)));
    },
    [current],
  );

  const toggleFlag = useCallback(() => {
    setFlags((prev) => prev.map((f, i) => (i === current ? !f : f)));
  }, [current]);

  const goTo = useCallback(
    (i: number) => {
      setCurrent(Math.min(Math.max(0, i), Math.max(0, questions.length - 1)));
      scrollToTop();
    },
    [questions.length],
  );

  const submit = useCallback(() => {
    if (phase !== 'running') return;
    const byCategory: CategoryScore[] = CATEGORIES.map((category) => ({ category, total: 0, correct: 0 }));
    let correctTotal = 0;
    questions.forEach((q, i) => {
      const correct = answers[i] === q.shuffledAnswer;
      if (correct) correctTotal += 1;
      const row = byCategory.find((c) => c.category === q.category);
      if (row) {
        row.total += 1;
        if (correct) row.correct += 1;
      }
      recordAnswer(q, correct, 'exam');
    });
    const pct = percent(correctTotal, questions.length);
    const examResult: ExamResult = {
      id: `exam-${Date.now()}`,
      takenAt: new Date().toISOString(),
      questionCount: questions.length,
      correct: correctTotal,
      percent: pct,
      passed: pct >= EXAM_PASS_PERCENT,
      durationSec: Math.round((Date.now() - startedAt.current) / 1000),
      byCategory: byCategory.filter((c) => c.total > 0),
    };
    setBonusXp(recordExam(examResult));
    setResult(examResult);
    setPhase('finished');
    scrollToTop();
  }, [phase, questions, answers, recordAnswer, recordExam]);

  const reset = useCallback(() => {
    setPhase('setup');
    setResult(null);
  }, []);

  const answeredCount = useMemo(() => answers.filter((a) => a !== null).length, [answers]);

  return {
    phase,
    questions,
    answers,
    flags,
    current,
    currentQuestion: questions[current],
    minutes,
    result,
    bonusXp,
    answeredCount,
    start,
    answer,
    toggleFlag,
    goTo,
    submit,
    reset,
  };
}
