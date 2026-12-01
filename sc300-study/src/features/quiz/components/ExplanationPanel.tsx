import { motion } from 'framer-motion';
import type { PreparedQuestion } from '@/types';
import { SourceLink } from '@/components/ui';
import { cn } from '@/lib/cn';

export function ExplanationPanel({ question, correct, xp }: { question: PreparedQuestion; correct: boolean; xp?: number }) {
  const answerText = question.shuffledChoices[question.shuffledAnswer];
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'mt-4 rounded-md border-l-4 p-4',
        correct
          ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-400/10'
          : 'border-rose-500 bg-rose-50 dark:border-rose-400 dark:bg-rose-400/10',
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold">{correct ? '✅ 正解' : '❌ 不正解'}</p>
        {xp !== undefined && <span className="text-xs font-semibold text-azure-700 dark:text-night-accent">+{xp} XP</span>}
      </div>
      {!correct && (
        <p className="mt-1 text-sm">
          正解: <span className="font-mono font-semibold">{answerText}</span>
        </p>
      )}
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">{question.explanation}</p>
      <div className="mt-3">
        <SourceLink href={question.reference} />
      </div>
    </motion.div>
  );
}
