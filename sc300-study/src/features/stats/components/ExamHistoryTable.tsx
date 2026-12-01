import type { ExamResult } from '@/types';
import { Badge } from '@/components/ui';
import { formatDuration } from '@/lib/date';

export function ExamHistoryTable({ history }: { history: ExamResult[] }) {
  if (history.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">まだ模試を受験していません。</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500 dark:text-slate-400">
          <tr>
            <th className="py-2 pr-4 font-medium">受験日時</th>
            <th className="py-2 pr-4 font-medium">問題数</th>
            <th className="py-2 pr-4 font-medium">正答率</th>
            <th className="py-2 pr-4 font-medium">所要時間</th>
            <th className="py-2 font-medium">判定</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-night-border">
          {history.map((r) => (
            <tr key={r.id}>
              <td className="py-2 pr-4 tabular-nums">{new Date(r.takenAt).toLocaleString('ja-JP')}</td>
              <td className="py-2 pr-4 tabular-nums">{r.questionCount}</td>
              <td className="py-2 pr-4 tabular-nums">
                {r.percent}% ({r.correct}/{r.questionCount})
              </td>
              <td className="py-2 pr-4 tabular-nums">{formatDuration(r.durationSec)}</td>
              <td className="py-2">
                {r.passed ? (
                  <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/30">✔ 合格</Badge>
                ) : (
                  <Badge className="bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-400/30">✖ 不合格</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
