import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import type { PreparedQuestion } from '@/types';
import { Button, Card } from '@/components/ui';
import { percent } from '@/lib/quiz';
import type { QuizAnswer } from '@/hooks/useQuiz';

export interface QuizSummaryProps {
  questions: PreparedQuestion[];
  answers: QuizAnswer[];
  xpEarned: number;
  onRetry: () => void;
  onNewSet: () => void;
}

export function QuizSummary({ questions, answers, xpEarned, onRetry, onNewSet }: QuizSummaryProps) {
  const correct = answers.filter((a) => a.correct).length;
  const pct = percent(correct, answers.length);
  const wrong = questions.filter((q) => answers.find((a) => a.questionId === q.id)?.correct === false);
  return (
    <div className="space-y-4">
      <Card>
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
          <div className="text-5xl" aria-hidden>
            {pct >= 80 ? '🏆' : pct >= 60 ? '👍' : '📚'}
          </div>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{pct}%</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {answers.length} 問中 {correct} 問正解 ・ +{xpEarned} XP
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={onRetry}>同じ問題をもう一度</Button>
            <Button variant="secondary" onClick={onNewSet}>
              新しいセット
            </Button>
            {wrong.length > 0 && (
              <Link to="/review">
                <Button variant="secondary">苦手問題を復習</Button>
              </Link>
            )}
          </div>
        </motion.div>
      </Card>
      {wrong.length > 0 && (
        <Card title={`間違えた問題 (${wrong.length})`}>
          <ul className="divide-y divide-slate-200 dark:divide-night-border">
            {wrong.map((q) => (
              <li key={q.id} className="py-3 text-sm">
                <p className="font-medium">{q.question}</p>
                <p className="mt-1 text-emerald-700 dark:text-emerald-300">
                  正解: <span className="font-mono">{q.choices[q.answer]}</span>
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
