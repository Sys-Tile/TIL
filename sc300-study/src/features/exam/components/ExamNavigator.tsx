import { cn } from '@/lib/cn';

export interface ExamNavigatorProps {
  total: number;
  current: number;
  answers: (number | null)[];
  flags: boolean[];
  onJump: (index: number) => void;
}

export function ExamNavigator({ total, current, answers, flags, onJump }: ExamNavigatorProps) {
  return (
    <div>
      <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
        {Array.from({ length: total }, (_, i) => {
          const answered = answers[i] !== null && answers[i] !== undefined;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onJump(i)}
              aria-label={`問題 ${i + 1}${answered ? ' 回答済み' : ' 未回答'}${flags[i] ? ' 見直し' : ''}`}
              aria-current={i === current ? 'step' : undefined}
              className={cn(
                'relative h-8 rounded text-xs font-semibold tabular-nums ring-1 ring-inset transition',
                i === current && 'ring-2 ring-azure-500 dark:ring-night-accent',
                answered
                  ? 'bg-azure-500 text-white ring-azure-500 dark:bg-night-accent dark:text-night-bg dark:ring-night-accent'
                  : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50 dark:bg-night-bg dark:text-slate-300 dark:ring-night-border',
              )}
            >
              {i + 1}
              {flags[i] && <span className="absolute -right-1 -top-1 text-[10px]" aria-hidden>🚩</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded bg-azure-500 dark:bg-night-accent" /> 回答済み
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded ring-1 ring-slate-300 dark:ring-night-border" /> 未回答
        </span>
        <span>🚩 見直し</span>
      </div>
    </div>
  );
}
