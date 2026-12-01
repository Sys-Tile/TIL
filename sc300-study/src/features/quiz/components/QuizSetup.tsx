import { useMemo, useState } from 'react';
import type { Category, Difficulty, Question } from '@/types';
import { CATEGORIES, DIFFICULTIES } from '@/types';
import { Button, Card, ChipGroup } from '@/components/ui';
import { CATEGORY_LABELS } from '@/lib/constants';
import type { QuizFilter } from '@/lib/quiz';

const COUNTS = [5, 10, 20, 30] as const;

export function QuizSetup({ pool, onStart }: { pool: readonly Question[]; onStart: (filter: QuizFilter) => void }) {
  const availableCategories = useMemo(() => CATEGORIES.filter((c) => pool.some((q) => q.category === c)), [pool]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [difficulties, setDifficulties] = useState<Difficulty[]>([]);
  const [count, setCount] = useState<number>(10);

  const matched = pool.filter(
    (q) =>
      (categories.length === 0 || categories.includes(q.category)) &&
      (difficulties.length === 0 || difficulties.includes(q.difficulty)),
  ).length;

  return (
    <Card title="出題設定">
      <div className="space-y-5">
        {availableCategories.length > 1 && (
          <div>
            <p className="mb-2 text-sm font-medium">カテゴリ（未選択 = すべて）</p>
            <ChipGroup
              ariaLabel="カテゴリ"
              options={availableCategories}
              value={categories}
              onChange={setCategories}
              renderLabel={(c) => CATEGORY_LABELS[c]}
            />
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">難易度（未選択 = すべて）</p>
          <ChipGroup ariaLabel="難易度" options={DIFFICULTIES} value={difficulties} onChange={setDifficulties} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">問題数</p>
          <ChipGroup
            ariaLabel="問題数"
            single
            options={COUNTS}
            value={[count]}
            onChange={(v) => setCount(v[0] ?? 10)}
            renderLabel={(n) => `${n} 問`}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-night-border">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            該当 <span className="font-semibold tabular-nums">{matched}</span> 問から {Math.min(count, matched)} 問を出題します
          </p>
          <Button size="lg" disabled={matched === 0} onClick={() => onStart({ categories, difficulties, count })}>
            学習を開始
          </Button>
        </div>
      </div>
    </Card>
  );
}
