import { useState } from 'react';
import { motion } from 'framer-motion';
import type { ExamResult, PreparedQuestion } from '@/types';
import { Button, Card, ChipGroup, SourceLink, StatCard } from '@/components/ui';
import { CATEGORY_LABELS, EXAM_PASS_PERCENT } from '@/lib/constants';
import { formatDuration } from '@/lib/date';
import { percent } from '@/lib/quiz';
import { cn } from '@/lib/cn';
import { CategoryChart } from '@/features/stats/components/CategoryChart';

type ReviewFilter = 'wrong' | 'all';

export interface ExamResultViewProps {
  result: ExamResult;
  questions: PreparedQuestion[];
  answers: (number | null)[];
  bonusXp: number;
  onRetry: () => void;
}

export function ExamResultView({ result, questions, answers, bonusXp, onRetry }: ExamResultViewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('wrong');
  const categoryData = result.byCategory.map((c) => ({ category: c.category, total: c.total, accuracy: percent(c.correct, c.total) }));
  const weakest = [...categoryData].sort((a, b) => a.accuracy - b.accuracy).filter((c) => c.accuracy < EXAM_PASS_PERCENT);
  const reviewItems = questions
    .map((q, i) => ({ q, selected: answers[i] ?? null, correct: answers[i] === q.shuffledAnswer }))
    .filter((item) => filter === 'all' || !item.correct);

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className={cn(
          'rounded-lg border-l-8 p-6 shadow-card',
          result.passed
            ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-400/10'
            : 'border-rose-500 bg-rose-50 dark:border-rose-400 dark:bg-rose-400/10',
        )}
      >
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">合格判定</p>
        <p className="mt-1 text-3xl font-bold">{result.passed ? '✔ 合格ライン到達' : '✖ 不合格'}</p>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          正答率 {result.percent}%（合格ライン {EXAM_PASS_PERCENT}%）・ +{bonusXp} XP ボーナス
        </p>
      </motion.div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="正答率" value={`${result.percent}%`} />
        <StatCard label="正解数" value={`${result.correct} / ${result.questionCount}`} />
        <StatCard label="所要時間" value={formatDuration(result.durationSec)} />
        <StatCard label="要強化分野" value={<span className="text-base">{weakest[0] ? CATEGORY_LABELS[weakest[0].category] : 'なし 🎉'}</span>} />
      </div>

      <Card title="分野別分析">
        <CategoryChart data={categoryData} height={Math.max(160, categoryData.length * 36)} />
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-1 font-medium">分野</th>
              <th className="py-1 text-right font-medium">正解 / 出題</th>
              <th className="py-1 text-right font-medium">正答率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-night-border">
            {result.byCategory.map((c) => {
              const pct = percent(c.correct, c.total);
              return (
                <tr key={c.category}>
                  <td className="py-1.5">{CATEGORY_LABELS[c.category]}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {c.correct} / {c.total}
                  </td>
                  <td className={cn('py-1.5 text-right font-semibold tabular-nums', pct < EXAM_PASS_PERCENT && 'text-rose-600 dark:text-rose-300')}>
                    {pct}%{pct < EXAM_PASS_PERCENT && ' ⚠'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card
        title="解答の見直し"
        action={
          <ChipGroup<ReviewFilter>
            ariaLabel="見直し対象"
            single
            options={['wrong', 'all']}
            value={[filter]}
            onChange={(v) => setFilter(v[0] ?? 'wrong')}
            renderLabel={(f) => (f === 'wrong' ? '不正解のみ' : 'すべて')}
          />
        }
      >
        {reviewItems.length === 0 ? (
          <p className="text-sm text-slate-500">全問正解です 🎉</p>
        ) : (
          <ol className="space-y-4">
            {reviewItems.map(({ q, selected, correct }) => (
              <li key={q.id} className="rounded-md border border-slate-200 p-4 dark:border-night-border">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {correct ? '✅' : '❌'} {CATEGORY_LABELS[q.category]} ・ {q.difficulty} ・ {q.id}
                </p>
                <p className="mt-1 font-medium">{q.question}</p>
                <p className="mt-2 text-sm">
                  あなたの回答: <span className="font-mono">{selected === null ? '（未回答）' : q.shuffledChoices[selected]}</span>
                </p>
                {!correct && (
                  <p className="text-sm text-emerald-700 dark:text-emerald-300">
                    正解: <span className="font-mono">{q.shuffledChoices[q.shuffledAnswer]}</span>
                  </p>
                )}
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{q.explanation}</p>
                <div className="mt-2">
                  <SourceLink href={q.reference} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="flex justify-center">
        <Button size="lg" onClick={onRetry}>
          もう一度受験する
        </Button>
      </div>
    </div>
  );
}
