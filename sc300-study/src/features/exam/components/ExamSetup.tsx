import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { EXAM_PASS_PERCENT, EXAM_PRESETS, SOURCES } from '@/lib/constants';
import { cn } from '@/lib/cn';

export function ExamSetup({ poolSize, onStart }: { poolSize: number; onStart: (count: number, minutes: number) => void }) {
  const [presetIndex, setPresetIndex] = useState(0);
  const preset = EXAM_PRESETS[presetIndex] ?? EXAM_PRESETS[0];
  return (
    <Card title="模試の設定">
      <div className="grid gap-3 sm:grid-cols-3">
        {EXAM_PRESETS.map((p, i) => (
          <button
            key={p.count}
            type="button"
            aria-pressed={i === presetIndex}
            onClick={() => setPresetIndex(i)}
            className={cn(
              'rounded-lg border p-4 text-left transition',
              i === presetIndex
                ? 'border-azure-500 bg-azure-50 ring-2 ring-azure-500/30 dark:border-night-accent dark:bg-sky-400/10 dark:ring-night-accent/30'
                : 'border-slate-200 hover:border-azure-300 dark:border-night-border dark:hover:border-sky-700',
            )}
          >
            <p className="text-2xl font-semibold tabular-nums">{p.count} 問</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">制限時間 {p.minutes} 分</p>
          </button>
        ))}
      </div>
      <ul className="mt-5 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>全 {poolSize} 問から、8 分野が均等になるように出題します。</li>
        <li>本番と同様、回答中は正誤を表示しません。「見直し」フラグで後から戻れます。</li>
        <li>
          正答率 {EXAM_PASS_PERCENT}% 以上を合格と判定します（本番は 1000 点満点中 700 点で合格。ただし素点の割合とは一致しません —{' '}
          <a className="text-azure-600 underline dark:text-night-accent" href={SOURCES.scoring} target="_blank" rel="noreferrer noopener">
            出典
          </a>
          ）。
        </li>
        <li>時間切れになると自動的に採点されます。</li>
      </ul>
      <div className="mt-5 flex justify-end">
        <Button size="lg" onClick={() => onStart(preset.count, preset.minutes)}>
          模試を開始（{preset.count} 問 / {preset.minutes} 分）
        </Button>
      </div>
    </Card>
  );
}
