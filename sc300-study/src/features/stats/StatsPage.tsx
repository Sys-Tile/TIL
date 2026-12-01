import { useState } from 'react';
import { Card, ChipGroup, EmptyState, PageHeader, StatCard } from '@/components/ui';
import { useStudyStats } from '@/hooks/useStudyStats';
import { CATEGORY_LABELS } from '@/lib/constants';
import { AccuracyTrendChart } from './components/AccuracyTrendChart';
import { CategoryChart } from './components/CategoryChart';
import { DailyChart } from './components/DailyChart';
import { ExamHistoryTable } from './components/ExamHistoryTable';

const RANGES = [7, 14, 30] as const;

export default function StatsPage() {
  const [range, setRange] = useState<number>(14);
  const [showTable, setShowTable] = useState(false);
  const stats = useStudyStats(range);

  return (
    <div className="space-y-6">
      <PageHeader
        title="📊 学習統計"
        description="回答履歴はブラウザの localStorage に保存されています。"
        action={<ChipGroup ariaLabel="期間" single options={RANGES} value={[range]} onChange={(v) => setRange(v[0] ?? 14)} renderLabel={(n) => `${n} 日`} />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="総回答数" value={stats.totalAnswered} />
        <StatCard label="正答率" value={`${stats.accuracy}%`} />
        <StatCard label="網羅率" value={`${stats.coverage}%`} sub={`${stats.answeredUnique}/${stats.totalQuestions} 問`} />
        <StatCard label="獲得 XP" value={stats.xp} sub={`Lv.${stats.level.level} ${stats.level.title}`} />
      </div>

      {stats.totalAnswered === 0 ? (
        <EmptyState icon="📈" title="まだデータがありません" description="問題を解くと、日別学習数・正答率推移・分野別正答率がグラフで表示されます。" />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`日別学習数（直近 ${range} 日）`}>
              <DailyChart data={stats.dailySeries} />
            </Card>
            <Card title="正答率推移（直近 20 問ごとの移動平均）">
              {stats.trend.length >= 2 ? (
                <AccuracyTrendChart data={stats.trend} />
              ) : (
                <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">30 問以上回答すると推移が表示されます（現在 {stats.totalAnswered} 問）</p>
              )}
            </Card>
          </div>

          <Card
            title="分野別正答率"
            action={
              <button type="button" className="text-xs text-azure-600 hover:underline dark:text-night-accent" onClick={() => setShowTable((v) => !v)}>
                {showTable ? 'グラフで表示' : '表で表示'}
              </button>
            }
          >
            {showTable ? (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2 font-medium">分野</th>
                    <th className="py-2 text-right font-medium">回答数</th>
                    <th className="py-2 text-right font-medium">正解</th>
                    <th className="py-2 text-right font-medium">正答率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-night-border">
                  {stats.categoryAccuracy.map((c) => (
                    <tr key={c.category}>
                      <td className="py-2">{CATEGORY_LABELS[c.category]}</td>
                      <td className="py-2 text-right tabular-nums">{c.total}</td>
                      <td className="py-2 text-right tabular-nums">{c.correct}</td>
                      <td className="py-2 text-right tabular-nums">{c.total > 0 ? `${c.accuracy}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <CategoryChart data={stats.categoryAccuracy} />
            )}
          </Card>
        </>
      )}

      <Card title="模試履歴">
        <ExamHistoryTable history={stats.examHistory} />
      </Card>
    </div>
  );
}
