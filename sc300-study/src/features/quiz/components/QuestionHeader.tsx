import type { Question } from '@/types';
import { Badge, DifficultyBadge } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/constants';

export function QuestionHeader({ question, index, total }: { question: Question; index: number; total: number }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
      <span className="font-semibold tabular-nums">
        Q{index + 1} / {total}
      </span>
      <Badge>{CATEGORY_LABELS[question.category]}</Badge>
      <DifficultyBadge difficulty={question.difficulty} />
      <span className="ml-auto font-mono opacity-70">{question.id}</span>
    </div>
  );
}
